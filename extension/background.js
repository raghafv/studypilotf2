if (typeof importScripts === "function" && !globalThis.STUDYPILOT_CONFIG)
  importScripts("config.js");

const DEFAULT_BLOCKED = [
  "youtube.com",
  "instagram.com",
  "facebook.com",
  "reddit.com",
  "x.com",
  "twitter.com",
  "netflix.com",
  "tiktok.com",
  "snapchat.com",
  "primevideo.com",
  "hotstar.com",
  "twitch.tv",
  "discord.com",
];
const ICON = "icons/icon128.png";
const DEFAULT_RESET = "23:59";

function cleanHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

function hostOf(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (!/^https?:$/.test(protocol)) return "";
    return hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function hostMatches(hostname, site) {
  return hostname === site || hostname.endsWith(`.${site}`);
}

async function settingOn(key) {
  const state = await chrome.storage.local.get({ [key]: true });
  return state[key] !== false;
}

async function notify(title, message) {
  if (!(await settingOn("notificationsEnabled"))) return;
  chrome.notifications.create(`studypilot-${Date.now()}`, {
    type: "basic",
    iconUrl: ICON,
    title,
    message,
    priority: 2,
  });
}

/* ---------------------------------------------------------- the study day */

function resetMinutes(resetTime) {
  const [hours, minutes] = String(resetTime || DEFAULT_RESET)
    .split(":")
    .map(Number);
  return (Number(hours) || 0) * 60 + (Number(minutes) || 0);
}

function studyDayKey(resetTime, at = new Date()) {
  const day = new Date(at);
  if (at.getHours() * 60 + at.getMinutes() >= resetMinutes(resetTime))
    day.setDate(day.getDate() + 1);
  return day.toLocaleDateString("en-CA");
}

function nextResetAt(resetTime, at = new Date()) {
  const when = new Date(at);
  const mins = resetMinutes(resetTime);
  when.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  if (when.getTime() <= at.getTime()) when.setDate(when.getDate() + 1);
  return when.getTime();
}

async function getResetTime() {
  const { resetTime = DEFAULT_RESET } = await chrome.storage.local.get({
    resetTime: DEFAULT_RESET,
  });
  return /^\d{1,2}:\d{2}$/.test(resetTime) ? resetTime : DEFAULT_RESET;
}

async function redeemPairingCode(code) {
  if (typeof code !== "string" || !/^[a-f0-9]{64}$/.test(code)) return { ok: false };
  try {
    const response = await fetch(
      `${globalThis.STUDYPILOT_CONFIG.appOrigin}/api/public/extension-pair`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      },
    );
    if (!response.ok) return { ok: false };
    const payload = await response.json();
    const session = payload?.session;
    if (!session?.access_token || !session?.user?.id) return { ok: false };
    await chrome.storage.local.set({ authSession: session });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function accountRequest(path, options = {}) {
  const stored = await chrome.storage.local.get("authSession");
  const session = stored.authSession;
  if (!session?.access_token) return null;
  const response = await fetch(`${globalThis.STUDYPILOT_CONFIG.url}${path}`, {
    ...options,
    headers: {
      apikey: globalThis.STUDYPILOT_CONFIG.publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!response.ok) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : true;
}

async function updateTimerForDistraction(entering, mode, seconds = 60) {
  const stored = await chrome.storage.local.get("authSession");
  const userId = stored.authSession?.user?.id;
  if (!userId) return;
  const rows = await accountRequest(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=timer_state`,
  );
  const timerState =
    rows?.[0]?.timer_state && typeof rows[0].timer_state === "object" ? rows[0].timer_state : {};
  const countUp = timerState.countUp;
  if (!countUp) return;
  let next = countUp;
  if (entering && mode === "pause" && countUp.startedAt) {
    const elapsed = Math.max(0, (Date.now() - countUp.startedAt) / 1000);
    next = { ...countUp, base: Math.max(0, Number(countUp.base || 0) + elapsed), startedAt: null };
    await chrome.storage.local.set({ distractionPausedTimer: true });
  } else if (!entering && mode === "pause") {
    const local = await chrome.storage.local.get("distractionPausedTimer");
    if (local.distractionPausedTimer && !countUp.startedAt)
      next = { ...countUp, startedAt: Date.now() };
    await chrome.storage.local.set({ distractionPausedTimer: false });
  } else if (entering && mode === "subtract") {
    const elapsed = countUp.startedAt ? Math.max(0, (Date.now() - countUp.startedAt) / 1000) : 0;
    next = {
      ...countUp,
      base: Math.max(0, Number(countUp.base || 0) + elapsed - seconds),
      startedAt: countUp.startedAt ? Date.now() : null,
    };
  }
  if (next === countUp) return;
  await accountRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ timer_state: { ...timerState, countUp: next } }),
  });
}

async function syncDistractionVisit() {
  const { authSession } = await chrome.storage.local.get("authSession");
  if (!authSession?.user?.id) return; // nothing to pause without a connected account
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const state = await chrome.storage.local.get({
    blockedSites: DEFAULT_BLOCKED,
    focusMode: "pause",
    activeDistraction: "",
    guardEnabled: true,
  });
  if (state.guardEnabled === false) state.focusMode = "off";
  const hostname = hostOf(tab?.url || "");
  const matched =
    state.focusMode === "off"
      ? ""
      : state.blockedSites.find((site) => hostMatches(hostname, site)) || "";
  if (matched && !state.activeDistraction) {
    await chrome.storage.local.set({ activeDistraction: matched });
    await updateTimerForDistraction(true, state.focusMode);
    notify(
      "Study timer updated",
      state.focusMode === "subtract"
        ? "Time here will be removed from your study total."
        : "Your timer paused while this site is open.",
    );
  } else if (matched && state.activeDistraction && state.focusMode === "subtract") {
    await updateTimerForDistraction(true, "subtract", 60);
  } else if (!matched && state.activeDistraction) {
    await chrome.storage.local.set({ activeDistraction: "" });
    await updateTimerForDistraction(false, state.focusMode);
    notify(
      "Back to focus",
      state.focusMode === "pause"
        ? "Your StudyPilot timer resumed."
        : "Distraction tracking stopped.",
    );
  }
}

/* ------------------------------------------------------------ nuclear mode */

async function clearNuclearRules() {
  const {
    nuclearUntil = 0,
    nuclearSession = null,
    nuclearHistory = [],
    activeStudyContract = null,
  } = await chrome.storage.local.get({
    nuclearUntil: 0,
    nuclearSession: null,
    nuclearHistory: [],
    activeStudyContract: null,
  });
  if (nuclearUntil > Date.now()) return;
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = rules.filter((rule) => rule.id >= 1000 && rule.id < 2000).map((rule) => rule.id);
  if (ids.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: ids });
  const history = Array.isArray(nuclearHistory) ? nuclearHistory : [];
  const completed =
    nuclearSession?.id && !history.some((entry) => entry.id === nuclearSession.id)
      ? [
          {
            id: nuclearSession.id,
            startedAt: nuclearSession.startedAt,
            endedAt: nuclearSession.until,
            durationSeconds: Math.max(
              0,
              Math.round((nuclearSession.until - nuclearSession.startedAt) / 1000),
            ),
            minutes: nuclearSession.minutes,
            siteCount:
              Number(nuclearSession.initialSiteCount || 0) +
              Number(nuclearSession.additionalSiteCount || 0),
            status: "completed",
          },
          ...history,
        ].slice(0, 100)
      : history;
  await chrome.storage.local.set({
    nuclearUntil: 0,
    nuclearSites: [],
    nuclearSession: null,
    activeStudyContract:
      activeStudyContract?.source === "homework" && activeStudyContract.active
        ? activeStudyContract
        : null,
    nuclearHistory: completed,
  });
}

/* ------------------------------------------------------------ daily limits */

/** Seconds spent on a site (with subdomains) during one study day. */
function usageForSite(dailyUsage, site, day) {
  return Object.entries(dailyUsage).reduce((total, [key, seconds]) => {
    const entryDay = key.slice(0, 10);
    const host = key.slice(11);
    if (entryDay !== day || !hostMatches(host, site)) return total;
    return total + Number(seconds || 0);
  }, 0);
}

async function limitSnapshot() {
  const resetTime = await getResetTime();
  const day = studyDayKey(resetTime);
  const state = await chrome.storage.local.get({
    dailyLimits: {},
    dailyUsage: {},
    limitLocks: {},
    limitsEnabled: true,
  });
  const limits = Object.entries(state.dailyLimits).map(([host, minutes]) => {
    const site = cleanHost(host);
    const allowed = Math.max(1, Number(minutes) || 1) * 60;
    const used = usageForSite(state.dailyUsage, site, day);
    return {
      host: site,
      minutes: Number(minutes),
      allowed,
      used,
      remaining: Math.max(0, allowed - used),
    };
  });
  return {
    resetTime,
    day,
    limits,
    locks: state.limitLocks || {},
    enabled: state.limitsEnabled !== false,
  };
}

/** A locked host cannot be edited or removed until the daily reset. */
async function activeLocks() {
  const { limitLocks = {} } = await chrome.storage.local.get({ limitLocks: {} });
  const now = Date.now();
  const live = Object.fromEntries(
    Object.entries(limitLocks).filter(([, until]) => Number(until) > now),
  );
  if (Object.keys(live).length !== Object.keys(limitLocks).length) {
    await chrome.storage.local.set({ limitLocks: live });
  }
  return live;
}

async function clearLimitRules() {
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current
    .filter((rule) => rule.id >= 3000 && rule.id < 4000)
    .map((rule) => rule.id);
  if (removeRuleIds.length)
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
}

/** Send every open tab on these hosts to the block page right now. */
async function slamOpenTabs(hosts) {
  if (!hosts.length) return;
  try {
    const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
    const blockPage = chrome.runtime.getURL("blocked.html");
    for (const tab of tabs) {
      const hostname = hostOf(tab.url);
      if (hostname && hosts.some((host) => hostMatches(hostname, host))) {
        await chrome.tabs.update(tab.id, { url: blockPage });
      }
    }
  } catch {
    /* no host access yet, the rules still cover new navigations */
  }
}

let limitRulesQueue = Promise.resolve();

function enqueueLimitRules(work) {
  const result = limitRulesQueue.then(work, work);
  limitRulesQueue = result.catch(() => {});
  return result;
}

async function syncLimitRulesUnlocked({ slam = true } = {}) {
  if (!(await settingOn("limitsEnabled"))) {
    await clearLimitRules();
    return;
  }
  const snapshot = await limitSnapshot();
  const { limitNotified = {} } = await chrome.storage.local.get({ limitNotified: {} });
  const locks = await activeLocks();
  const resetAt = nextResetAt(snapshot.resetTime);

  const exceeded = snapshot.limits.filter((entry) => entry.remaining <= 0);
  const fresh = [];
  for (const entry of exceeded) {
    if (!locks[entry.host]) {
      locks[entry.host] = resetAt;
      fresh.push(entry.host);
    }
  }
  await chrome.storage.local.set({ limitLocks: locks });

  const passes = await activePasses();
  const blockHosts = [
    ...new Set([...exceeded.map((entry) => entry.host), ...Object.keys(locks)]),
  ].filter((host) => !passes[host]);
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current
    .filter((rule) => rule.id >= 3000 && rule.id < 4000)
    .map((rule) => rule.id);
  const addRules = blockHosts.slice(0, 900).map((host, index) => ({
    id: 3000 + index,
    priority: 2,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: { urlFilter: `||${host}^`, resourceTypes: ["main_frame"] },
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });

  if (slam && blockHosts.length) await slamOpenTabs(blockHosts);

  for (const host of fresh) {
    const key = `${snapshot.day}:${host}`;
    if (limitNotified[key]) continue;
    notify("Daily limit reached", `${host} is locked until your daily reset.`);
    limitNotified[key] = true;
  }
  await chrome.storage.local.set({ limitNotified });
  chrome.alarms.create("studypilot-reset", { when: resetAt + 2000 });
}

function syncLimitRules(options = {}) {
  return enqueueLimitRules(() => syncLimitRulesUnlocked(options));
}

async function applyDailyResetUnlocked() {
  const resetTime = await getResetTime();
  const now = Date.now();
  const { limitLocks = {} } = await chrome.storage.local.get({ limitLocks: {} });
  const live = Object.fromEntries(
    Object.entries(limitLocks).filter(([, until]) => Number(until) > now),
  );
  await chrome.storage.local.set({ limitLocks: live, limitNotified: {} });
  await clearLimitRules();
  await syncLimitRulesUnlocked({ slam: false });
  chrome.alarms.create("studypilot-reset", { when: nextResetAt(resetTime) + 2000 });
}

function applyDailyReset() {
  return enqueueLimitRules(applyDailyResetUnlocked);
}
/* ----------------------------------------------------- second-level usage */

let limitWorkQueue = Promise.resolve();

function enqueueLimitWork(work) {
  const result = limitWorkQueue.then(work, work);
  limitWorkQueue = result.catch(() => {});
  return result;
}

/** Bank the time spent on the currently focused site, to the second. */
async function accrueUnlocked() {
  const now = Date.now();
  const { activeState = { host: "", since: 0 } } = await chrome.storage.local.get({
    activeState: { host: "", since: 0 },
  });
  if (!activeState.host || !activeState.since) return;

  const seconds = Math.floor(Math.max(0, now - activeState.since) / 1000);
  if (seconds <= 0) return;

  const resetTime = await getResetTime();
  const day = studyDayKey(resetTime);
  const state = await chrome.storage.local.get({
    dailyUsage: {},
    siteUsageHistory: null,
    usageTrackingEnabled: true,
  });
  const { dailyUsage = {}, usageTrackingEnabled = true } = state;
  const siteUsageHistory = state.siteUsageHistory || dailyUsage;
  const keep = new Set(
    Array.from({ length: 8 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - index + 1);
      return studyDayKey(resetTime, date);
    }),
  );
  const usage = Object.fromEntries(
    Object.entries(dailyUsage).filter(([key]) => keep.has(key.slice(0, 10))),
  );
  const history = Object.fromEntries(
    Object.entries(siteUsageHistory || dailyUsage).filter(([key]) => keep.has(key.slice(0, 10))),
  );
  const key = `${day}:${activeState.host}`;
  usage[key] = (Number(usage[key]) || 0) + seconds;
  if (usageTrackingEnabled !== false) history[key] = (Number(history[key]) || 0) + seconds;
  await chrome.storage.local.set({
    activeState: { host: activeState.host, since: activeState.since + seconds * 1000 },
    dailyUsage: usage,
    siteUsageHistory: history,
  });
}

function accrue() {
  return enqueueLimitWork(accrueUnlocked);
}

function refreshActiveTab() {
  return enqueueLimitWork(async () => {
    await accrueUnlocked();
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    // A transient empty query must not discard the site being timed.
    if (!tab) return;
    const { trackAudibleTabs = true } = await chrome.storage.local.get({ trackAudibleTabs: true });
    const host = tab.audible && !trackAudibleTabs ? "" : hostOf(tab.url || "");
    const state = await chrome.storage.local.get({
      activeState: { host: "", since: 0 },
      siteUsageSessions: {},
    });
    let sessions = state.siteUsageSessions || {};
    if (host && state.activeState.host !== host) {
      const resetTime = await getResetTime();
      const day = studyDayKey(resetTime);
      const keep = new Set(
        Array.from({ length: 8 }, (_, index) => {
          const date = new Date();
          date.setDate(date.getDate() - index + 1);
          return studyDayKey(resetTime, date);
        }),
      );
      sessions = Object.fromEntries(
        Object.entries(sessions).filter(([key]) => keep.has(key.slice(0, 10))),
      );
      const sessionKey = `${day}:${host}`;
      sessions[sessionKey] = (Number(sessions[sessionKey]) || 0) + 1;
    }
    await chrome.storage.local.set({
      activeState: { host: host || "", since: host ? Date.now() : 0 },
      siteUsageSessions: sessions,
    });
  });
}

function pauseActiveTimer() {
  return enqueueLimitWork(async () => {
    await accrueUnlocked();
    await chrome.storage.local.set({ activeState: { host: "", since: 0 } });
  });
}

/** Called by the on-page countdown every few seconds, the moment the budget
 *  hits zero the site is blocked, without waiting for a one-minute alarm. */
function tickForHost(host) {
  return enqueueLimitWork(async () => {
    const site = hostOf(`https://${cleanHost(host)}`) || cleanHost(host);
    if (!site) return { limited: false };
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const { trackAudibleTabs = true } = await chrome.storage.local.get({ trackAudibleTabs: true });
    if (activeTab?.audible && hostOf(activeTab.url || "") === site && !trackAudibleTabs) {
      await accrueUnlocked();
      await chrome.storage.local.set({ activeState: { host: "", since: 0 } });
      return { limited: false };
    }
    // Bank the previous site's time first, then switch the active site.
    await accrueUnlocked();
    const { activeState = { host: "", since: 0 } } = await chrome.storage.local.get({
      activeState: { host: "", since: 0 },
    });
    if (activeState.host !== site) {
      await chrome.storage.local.set({ activeState: { host: site, since: Date.now() } });
    }
    const snapshot = await limitSnapshot();
    if (!snapshot.enabled) return { limited: false };
    const entry = snapshot.limits.find((item) => hostMatches(site, item.host));
    if (!entry) return { limited: false };
    if (entry.remaining <= 0) {
      await syncLimitRules();
      return { limited: true, blocked: true, host: entry.host, day: snapshot.day };
    }
    return {
      limited: true,
      blocked: false,
      host: entry.host,
      remaining: entry.remaining,
      allowed: entry.allowed,
      day: snapshot.day,
    };
  });
}

/* --------------------------------------------------------- usage reporting */

async function usageReport() {
  const resetTime = await getResetTime();
  const day = studyDayKey(resetTime);
  await accrue();
  const stored = await chrome.storage.local.get({
    dailyUsage: {},
    siteUsageHistory: null,
    siteUsageSessions: {},
  });
  const usageHistory = stored.siteUsageHistory || stored.dailyUsage;
  const sessions = stored.siteUsageSessions || {};
  const todayEntries = Object.entries(usageHistory)
    .filter(([key]) => key.slice(0, 10) === day)
    .map(([key, seconds]) => ({
      host: key.slice(11),
      seconds: Number(seconds || 0),
      sessions: Number(sessions[key] || 0),
    }))
    .sort((a, b) => b.seconds - a.seconds);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = studyDayKey(resetTime, date);
    const seconds = Object.entries(usageHistory)
      .filter(([entry]) => entry.slice(0, 10) === key)
      .reduce((total, [, value]) => total + Number(value || 0), 0);
    return { date: key, seconds };
  });
  const snapshot = await limitSnapshot();
  const history = week.map(({ date, seconds }) => ({
    date,
    seconds,
    sites: Object.entries(usageHistory)
      .filter(([key]) => key.slice(0, 10) === date)
      .map(([key, value]) => ({
        host: key.slice(11),
        seconds: Number(value || 0),
        sessions: Number(sessions[key] || 0),
      }))
      .sort((a, b) => b.seconds - a.seconds),
  }));
  return {
    sites: todayEntries,
    total: todayEntries.reduce((sum, item) => sum + item.seconds, 0),
    week,
    history,
    limits: snapshot.limits,
    locks: snapshot.locks,
    resetTime,
  };
}

/* ------------------------------------------------- guarded limit mutations */

async function setLimit(host, minutes) {
  const site = cleanHost(host);
  const locks = await activeLocks();
  if (!site) return { ok: false, reason: "host" };
  if (locks[site]) return { ok: false, reason: "locked", until: locks[site] };
  const { dailyLimits = {} } = await chrome.storage.local.get({ dailyLimits: {} });
  const existing = Number(dailyLimits[site] || 0);
  const next = Math.min(1440, Math.max(1, Math.round(Number(minutes) || 0)));
  const snapshot = await limitSnapshot();
  const used = usageForSite(
    (await chrome.storage.local.get({ dailyUsage: {} })).dailyUsage,
    site,
    snapshot.day,
  );
  if (existing && next > existing && used >= existing * 60) {
    return { ok: false, reason: "locked" };
  }
  await chrome.storage.local.set({ dailyLimits: { ...dailyLimits, [site]: next } });
  await syncLimitRules();
  return { ok: true };
}

async function removeLimit(host) {
  const site = cleanHost(host);
  const locks = await activeLocks();
  if (locks[site]) return { ok: false, reason: "locked", until: locks[site] };
  const { dailyLimits = {} } = await chrome.storage.local.get({ dailyLimits: {} });
  const next = { ...dailyLimits };
  delete next[site];
  await chrome.storage.local.set({ dailyLimits: next });
  await syncLimitRules();
  return { ok: true };
}

async function setResetTime(value) {
  const locks = await activeLocks();
  if (Object.keys(locks).length) return { ok: false, reason: "locked" };
  if (!/^\d{1,2}:\d{2}$/.test(String(value || ""))) return { ok: false, reason: "value" };
  await chrome.storage.local.set({ resetTime: value });
  await applyDailyReset();
  return { ok: true };
}

/* ------------------------------------------------------- on-page countdown */

async function registerBadge() {
  // The countdown now ships as a static content script; drop any old dynamic copy.
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ["studypilot-badge"] });
  } catch {
    /* none */
  }
}

/* ------------------------------------------------------------ nuclear mode */

let nuclearSync = Promise.resolve();
function syncNuclear(options = {}) {
  const next = nuclearSync.then(() => syncNuclearNow(options));
  nuclearSync = next.catch(() => {});
  return next;
}
async function syncNuclearNow({ slam = false } = {}) {
  const {
    nuclearUntil = 0,
    blockedSites = DEFAULT_BLOCKED,
    nuclearSites,
    nuclearSession = null,
    youtubeStudyMode = true,
  } = await chrome.storage.local.get([
    "nuclearUntil",
    "blockedSites",
    "nuclearSites",
    "nuclearSession",
    "youtubeStudyMode",
  ]);
  if (!nuclearUntil || nuclearUntil <= Date.now()) {
    await clearNuclearRules();
    return { active: false, until: 0 };
  }
  // Freeze the list at session start: account sync must never shrink an active lock.
  const hosts = [
    ...new Set(
      (Array.isArray(nuclearSites) ? nuclearSites : blockedSites).map(cleanHost).filter(Boolean),
    ),
  ];
  const enforcedHosts =
    youtubeStudyMode && nuclearSession?.youtubeStudyMode !== false
      ? hosts.filter((host) => !hostMatches(host, "youtube.com"))
      : hosts;
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current
    .filter((rule) => rule.id >= 1000 && rule.id < 2000)
    .map((rule) => rule.id);
  const addRules = enforcedHosts.slice(0, 900).map((host, index) => ({
    id: 1000 + index,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: { urlFilter: `||${host}^`, resourceTypes: ["main_frame"] },
  }));
  const unchanged =
    current.filter((rule) => rule.id >= 1000 && rule.id < 2000).length === addRules.length &&
    addRules.every((rule) =>
      current.some(
        (existing) =>
          existing.id === rule.id && existing.condition.urlFilter === rule.condition.urlFilter,
      ),
    );
  if (!unchanged)
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  chrome.alarms.create("nuclear-end", { when: nuclearUntil });
  if (slam) await slamOpenTabs(enforcedHosts);
  return { active: true, until: nuclearUntil };
}

async function beginNuclear(minutes, studyContract) {
  // Redirect rules work without host access, so never block the start on it.
  const { nuclearUntil: runningUntil = 0 } = await chrome.storage.local.get({ nuclearUntil: 0 });
  if (runningUntil > Date.now()) return { ok: false, reason: "active", until: runningUntil };
  const intention = String(studyContract || "").trim().slice(0, 160);
  if (!intention) return { ok: false, reason: "contract" };
  // Read the account's latest saved list before starting, then make it immutable for this session.
  try {
    await pullAccountSettings();
  } catch {
    /* use the locally saved list offline */
  }
  const { blockedSites = DEFAULT_BLOCKED, youtubeStudyMode = true } = await chrome.storage.local.get({
    blockedSites: DEFAULT_BLOCKED,
    youtubeStudyMode: true,
  });
  const nuclearSites = [...new Set(blockedSites.map(cleanHost).filter(Boolean))];
  if (!nuclearSites.length) return { ok: false, reason: "empty" };
  const safeMinutes = Math.min(24 * 60, Math.max(1, Math.round(Number(minutes) || 0)));
  const startedAt = Date.now();
  const nuclearUntil = startedAt + safeMinutes * 60_000;
  const nuclearSession = {
    id: crypto.randomUUID(),
    startedAt,
    until: nuclearUntil,
    minutes: safeMinutes,
    studyContract: intention,
    youtubeStudyMode: youtubeStudyMode !== false,
    initialSiteCount: nuclearSites.length,
    additionalSiteCount: 0,
  };
  await chrome.storage.local.set({
    nuclearUntil,
    nuclearSites,
    nuclearSession,
    activeStudyContract: {
      text: intention,
      source: "nuclear",
      startedAt,
      active: true,
    },
  });
  try {
    await syncNuclear({ slam: true });
  } catch {
    await chrome.storage.local.set({
      nuclearUntil: 0,
      nuclearSites: [],
      nuclearSession: null,
      activeStudyContract: null,
    });
    await clearNuclearRules();
    return { ok: false, reason: "rules" };
  }
  notify(
    "Nuclear Mode started",
    `Distracting sites are locked for ${safeMinutes} minute${safeMinutes === 1 ? "" : "s"}.`,
  );
  return { ok: true, until: nuclearUntil };
}

function addNuclearSite(value) {
  const queued = nuclearSync.then(async () => {
    const host = cleanHost(value);
    if (
      !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
        host,
      )
    ) {
      return { ok: false, reason: "invalid" };
    }
    const {
      nuclearUntil = 0,
      nuclearSites = [],
      nuclearSession = null,
    } = await chrome.storage.local.get({
      nuclearUntil: 0,
      nuclearSites: [],
      nuclearSession: null,
    });
    if (nuclearUntil <= Date.now()) return { ok: false, reason: "inactive" };
    const currentSites = Array.isArray(nuclearSites) ? nuclearSites : [];
    const sites = [...new Set([...currentSites, host])];
    if (sites.length === currentSites.length) return { ok: true, duplicate: true, sites };
    if (sites.length > 900) return { ok: false, reason: "limit" };
    const session = nuclearSession
      ? {
          ...nuclearSession,
          additionalSiteCount: Number(nuclearSession.additionalSiteCount || 0) + 1,
        }
      : null;
    await chrome.storage.local.set({
      nuclearSites: sites,
      ...(session ? { nuclearSession: session } : {}),
    });
    await syncNuclearNow({ slam: true });
    return { ok: true, sites };
  });
  nuclearSync = queued.catch(() => {});
  return queued;
}

/** How airtight the setup is: incognito coverage is the usual escape hatch. */
async function strictStatus() {
  const [incognito, hosts] = await Promise.all([
    incognitoAllowed(),
    chrome.permissions.contains({ origins: ["<all_urls>"] }),
  ]);
  const locks = await activeLocks();
  return { incognito, hosts, locks, extensionId: chrome.runtime.id };
}

/** Firefox does not expose Chrome's incognito-access query API. */
async function incognitoAllowed() {
  const check = chrome.extension?.isAllowedIncognitoAccess;
  if (typeof check !== "function") return null;
  return new Promise((resolve) => check((value) => resolve(Boolean(value))));
}

/* ------------------------------------------------------------------ events */

chrome.runtime.onInstalled.addListener(async () => {
  const state = await chrome.storage.local.get([
  "blockedSites",
  "focusMode",
  "resetTime",
  "youtubeStudyMode",
  ]);
  await chrome.storage.local.set({
    blockedSites: Array.isArray(state.blockedSites) ? state.blockedSites : DEFAULT_BLOCKED,
    focusMode: ["off", "pause", "subtract"].includes(state.focusMode) ? state.focusMode : "pause",
    resetTime: /^\d{1,2}:\d{2}$/.test(state.resetTime || "") ? state.resetTime : DEFAULT_RESET,
    youtubeStudyMode: state.youtubeStudyMode !== false,
  });
  chrome.alarms.create("studypilot-maintenance", { periodInMinutes: 1 });
  await registerBadge();
  await refreshActiveTab();
  await syncNuclear({ slam: true });
  await syncLimitRules();
});

chrome.runtime.onStartup.addListener(() => {
  void registerBadge();
  void refreshActiveTab();
  void syncNuclear({ slam: true });
  void syncLimitRules();
});

chrome.permissions.onAdded.addListener(() => void registerBadge());

chrome.tabs.onActivated.addListener(() => {
  void refreshActiveTab();
  void syncDistractionVisit();
});
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === "complete" || "audible" in changeInfo) {
    void refreshActiveTab();
    void syncDistractionVisit();
  }
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) void pauseActiveTimer();
  else void refreshActiveTab();
});

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL("newtab.html");
  const [tab] = await chrome.tabs.query({ url });
  if (tab?.id == null) {
    await chrome.tabs.create({ url, active: true });
    return;
  }
  await chrome.tabs.update(tab.id, { active: true });
  if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "nuclear-end") {
    clearNuclearRules().then(() =>
      notify("Nuclear Mode complete", "Distracting sites are available again."),
    );
  }
  if (alarm.name === "studypilot-reset") {
    void applyDailyReset();
  }
  if (alarm.name === "studypilot-maintenance") {
    void syncNuclear();
    void refreshActiveTab();
    void syncLimitRules();
    void syncDistractionVisit();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const reply = (promise) => {
    promise.then(sendResponse).catch(() => sendResponse(null));
    return true;
  };
  switch (message?.type) {
    case "nuclear.start":
      return reply(beginNuclear(message.minutes, message.studyContract));
    case "nuclear.addSite":
      return reply(addNuclearSite(message.site));
    case "nuclear.status":
      return reply(syncNuclear());
    case "usage.report":
      return reply(usageReport());
    case "usage.clear":
      return reply(
        enqueueLimitWork(async () => {
          await accrueUnlocked();
          const { activeState = { host: "", since: 0 } } = await chrome.storage.local.get({
            activeState: { host: "", since: 0 },
          });
          await chrome.storage.local.set({
            siteUsageHistory: {},
            siteUsageSessions: {},
            activeState: { host: activeState.host, since: activeState.host ? Date.now() : 0 },
          });
          return { ok: true };
        }),
      );
    case "session.pair":
      return reply(redeemPairingCode(message.code));
    case "session.status":
      return reply(
        chrome.storage.local.get("authSession").then(({ authSession }) => ({
          userId: authSession?.user?.id || null,
        })),
      );
    case "session.signout":
      return reply(
        (async () => {
          await chrome.storage.local.remove(["authSession", "newtabCache"]);
          return { ok: true };
        })(),
      );
    case "limit.tick":
      return reply(tickForHost(message.host));
    case "limits.set":
      return reply(setLimit(message.host, message.minutes));
    case "limits.remove":
      return reply(removeLimit(message.host));
    case "limits.snapshot":
      return reply(limitSnapshot());
    case "reset.set":
      return reply(setResetTime(message.value));
    case "strict.status":
      return reply(strictStatus());
    case "settings.changed":
      return reply(
        Promise.all([registerBadge(), syncNuclear(), syncLimitRules(), refreshActiveTab()]).then(
          () => ({ ok: true }),
        ),
      );
    case "pass.status":
      return reply(passStatus());
    case "pass.use":
      return reply(usePass(message.host));
    case "pomodoro.start":
      return reply(startPomodoro(message.work, message.brk));
    case "pomodoro.stop":
      return reply(stopPomodoro());
    case "pomodoro.status":
      return reply(chrome.storage.local.get({ pomodoro: null }).then((s) => s.pomodoro));
    case "badge.paint":
      return reply(paintActionBadge().then(() => ({ ok: true })));
    default:
      return false;
  }
});

/* ------------------------------------------------ account settings sync */

async function authedFetch(path, options = {}, retry = true) {
  const { authSession: session } = await chrome.storage.local.get("authSession");
  if (!session?.access_token) return null;
  const cfg = globalThis.STUDYPILOT_CONFIG;
  const response = await fetch(`${cfg.url}${path}`, {
    ...options,
    headers: {
      apikey: cfg.publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (response.status === 401 && retry && session.refresh_token) {
    const refreshed = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: cfg.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!refreshed.ok) return null;
    await chrome.storage.local.set({ authSession: await refreshed.json() });
    return authedFetch(path, options, false);
  }
  if (!response.ok) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : true;
}

let pulling = false;
/** Pull the account's settings (edited on the website) into the extension. */
async function pullAccountSettings() {
  if (pulling) return { ok: false };
  pulling = true;
  try {
    const { authSession: session } = await chrome.storage.local.get("authSession");
    if (!session?.user?.id) return { ok: false };
    const id = encodeURIComponent(session.user.id);
    const rows = await authedFetch(`/rest/v1/profiles?id=eq.${id}&select=planner_prefs`);
    const prefs =
      rows?.[0]?.planner_prefs && typeof rows[0].planner_prefs === "object"
        ? rows[0].planner_prefs
        : null;
    if (!prefs) return { ok: false };
    const stored =
      prefs.extensionSettings && typeof prefs.extensionSettings === "object"
        ? prefs.extensionSettings
        : {};
    const locks = await activeLocks();
    const locked = Object.keys(locks).length > 0;
    const settings = {
      guardEnabled: stored.guardEnabled !== false,
      notificationsEnabled: stored.notificationsEnabled !== false,
      limitsEnabled: locked ? true : stored.limitsEnabled !== false,
      instagramFocus: stored.instagramFocus !== false,
      youtubeFocus: stored.youtubeFocus !== false,
      youtubeStudyMode:
        typeof stored.youtubeStudyMode === "boolean" ? stored.youtubeStudyMode : true,
      tiktokFocus: stored.tiktokFocus === true,
      facebookFocus: stored.facebookFocus === true,
      xFocus: stored.xFocus === true,
      snapchatFocus: stored.snapchatFocus === true,
    };
    const {
      nuclearUntil: nu = 0,
      blockedSites: localSites = DEFAULT_BLOCKED,
      nuclearSites = [],
    } = await chrome.storage.local.get({
      nuclearUntil: 0,
      blockedSites: DEFAULT_BLOCKED,
      nuclearSites: [],
    });
    const nuclearLive = nu > Date.now();
    const remote =
      prefs.dailySiteLimits && typeof prefs.dailySiteLimits === "object"
        ? prefs.dailySiteLimits
        : {};
    const { dailyLimits: local = {} } = await chrome.storage.local.get({ dailyLimits: {} });
    // An account that never saved limits must not wipe the ones set in the extension.
    const dailyLimits =
      Object.keys(remote).length || prefs.dailySiteLimits ? { ...remote } : { ...local };
    // A locked site can never be loosened or removed from the website either.
    Object.keys(locks).forEach((host) => {
      if (local[host])
        dailyLimits[host] = Math.min(Number(local[host]), Number(remote[host]) || Infinity);
    });
    const next = {
      ...settings,
      dailyLimits,
      blockedSites: (() => {
        const list = Array.isArray(prefs.blockedSites) ? prefs.blockedSites : DEFAULT_BLOCKED;
        return nuclearLive ? [...new Set([...localSites, ...nuclearSites, ...list])] : list;
      })(),
      focusMode: ["off", "pause", "subtract"].includes(prefs.distractionMode)
        ? prefs.distractionMode
        : "pause",
    };
    if (!locked && /^\d{1,2}:\d{2}$/.test(prefs.limitResetTime || ""))
      next.resetTime = prefs.limitResetTime;
    await chrome.storage.local.set(next);
    await Promise.all([registerBadge(), syncLimitRules(), syncNuclear()]);
    await pushExtensionStatus(prefs);
    return { ok: true };
  } finally {
    pulling = false;
  }
}

/** Tell the website which limits are locked and that protection is alive. */
async function pushExtensionStatus(prefs) {
  const { authSession: session } = await chrome.storage.local.get("authSession");
  if (!session?.user?.id || !prefs) return;
  const locks = await activeLocks();
  const incognito = await incognitoAllowed();
  const prev = prefs.extensionStatus || {};
  const { nuclearUntil: nuclearNow = 0 } = await chrome.storage.local.get({ nuclearUntil: 0 });
  const status = {
    locks,
    incognito,
    nuclearUntil: nuclearNow > Date.now() ? nuclearNow : 0,
    version: chrome.runtime.getManifest().version,
    seenAt: Date.now(),
  };
  const sameLocks =
    JSON.stringify(prev.locks || {}) === JSON.stringify(locks) &&
    prev.incognito === incognito &&
    Number(prev.nuclearUntil || 0) === status.nuclearUntil;
  if (sameLocks && Date.now() - Number(prev.seenAt || 0) < 4 * 60_000) return;
  await authedFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ planner_prefs: { ...prefs, extensionStatus: status } }),
  });
}

/* ----------------------------------------------- removal notice */

// Chrome never lets an extension block its own removal. What we can do:
// report the removal to the account (the dashboard shows it) and land the
// user on a page that makes them own the decision.
async function armUninstallTrap() {
  const { authSession: session } = await chrome.storage.local.get("authSession");
  const base = `${globalThis.STUDYPILOT_CONFIG.appOrigin}/extension-removed`;
  const url = session?.user?.id ? `${base}?u=${encodeURIComponent(session.user.id)}` : base;
  try {
    chrome.runtime.setUninstallURL(url);
  } catch {
    /* ignore */
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "studypilot-maintenance") void pullAccountSettings();
});
chrome.runtime.onStartup.addListener(() => {
  void armUninstallTrap();
  void pullAccountSettings();
});
chrome.runtime.onInstalled.addListener(() => {
  void armUninstallTrap();
  void pullAccountSettings();
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.authSession) void armUninstallTrap();
});
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "settings.pull") return false;
  pullAccountSettings()
    .then(sendResponse)
    .catch(() => sendResponse(null));
  return true;
});

/* ---------------------------------- nuclear lock: settings can't loosen it */
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  const { nuclearUntil = 0 } = await chrome.storage.local.get({ nuclearUntil: 0 });
  if (nuclearUntil <= Date.now()) return;
  if (changes.blockedSites) {
    const after = changes.blockedSites.newValue || [];
    const { nuclearSites = [] } = await chrome.storage.local.get({ nuclearSites: [] });
    const missing = nuclearSites.filter((h) => !after.includes(h));
    if (missing.length)
      await chrome.storage.local.set({ blockedSites: [...new Set([...after, ...missing])] });
  }
});

/* ------------------------------------------------- emergency friction pass */

/** A pass buys 3 minutes on one site, twice per study day, no typing required. */
const PASS_MINUTES = 3;
const PASS_DAILY_LIMIT = 2;

async function activePasses() {
  const { limitPasses = {} } = await chrome.storage.local.get({ limitPasses: {} });
  const now = Date.now();
  const live = Object.fromEntries(
    Object.entries(limitPasses).filter(([, until]) => Number(until) > now),
  );
  if (Object.keys(live).length !== Object.keys(limitPasses).length) {
    await chrome.storage.local.set({ limitPasses: live });
  }
  return live;
}

async function passStatus() {
  const resetTime = await getResetTime();
  const day = studyDayKey(resetTime);
  const { passUsedDay = "", passUsedCount = 0 } = await chrome.storage.local.get({
    passUsedDay: "",
    passUsedCount: 0,
  });
  const passes = await activePasses();
  const used = passUsedDay === day ? Number(passUsedCount) : 0;
  return {
    available: used < 2,
    remaining: Math.max(0, 2 - used),
    minutes: PASS_MINUTES,
    active: passes,
  };
}

async function usePass(host) {
  const site = cleanHost(host);
  if (!site) return { ok: false, reason: "host" };
  const status = await passStatus();
  if (!status.available) return { ok: false, reason: "used" };
  const { nuclearUntil = 0 } = await chrome.storage.local.get({ nuclearUntil: 0 });
  if (nuclearUntil > Date.now()) return { ok: false, reason: "nuclear" };
  const resetTime = await getResetTime();
  const until = Date.now() + PASS_MINUTES * 60_000;
  const { limitPasses = {} } = await chrome.storage.local.get({ limitPasses: {} });
  await chrome.storage.local.set({
    limitPasses: { ...limitPasses, [site]: until },
    passUsedDay: studyDayKey(resetTime),
    passUsedCount: 2 - status.remaining + 1,
  });
  await syncLimitRules({ slam: false });
  chrome.alarms.create("studypilot-pass-end", { when: until + 500 });
  notify(
    "Emergency pass started",
    `${site} is open for ${PASS_MINUTES} minutes. Then it closes for the day.`,
  );
  return { ok: true, until };
}

/* ---------------------------------------------------------- toolbar badge */

async function paintActionBadge() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const host = hostOf(tab?.url || "");
    const { nuclearUntil = 0 } = await chrome.storage.local.get({ nuclearUntil: 0 });
    if (nuclearUntil > Date.now()) {
      const mins = Math.ceil((nuclearUntil - Date.now()) / 60_000);
      await chrome.action.setBadgeBackgroundColor({ color: "#FF3B30" });
      await chrome.action.setBadgeText({ text: mins > 99 ? "99+" : String(mins) });
      return;
    }
    const snapshot = await limitSnapshot();
    const entry =
      host && snapshot.enabled
        ? snapshot.limits.find((item) => hostMatches(host, item.host))
        : null;
    if (!entry) {
      await chrome.action.setBadgeText({ text: "" });
      return;
    }
    const minutes = Math.ceil(entry.remaining / 60);
    const ratio = entry.allowed ? entry.remaining / entry.allowed : 0;
    await chrome.action.setBadgeBackgroundColor({
      color: ratio <= 0 ? "#FF3B30" : ratio < 0.2 ? "#FF9F0A" : "#3A3B3F",
    });
    await chrome.action.setBadgeText({ text: entry.remaining <= 0 ? "0" : String(minutes) });
  } catch {
    /* no tab access yet */
  }
}

chrome.tabs.onActivated.addListener(() => void paintActionBadge());
chrome.tabs.onUpdated.addListener((_id, info) => {
  if (info.url || info.status === "complete") void paintActionBadge();
});
chrome.windows.onFocusChanged.addListener(() => void paintActionBadge());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.dailyUsage || changes.dailyLimits || changes.nuclearUntil))
    void paintActionBadge();
});

/* ------------------------------------------------------- right-click menu */

function buildMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "sp-block",
      title: "StudyPilot: add this site to distractions",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: "sp-limit-15",
      title: "StudyPilot: limit this site to 15 min/day",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: "sp-limit-30",
      title: "StudyPilot: limit this site to 30 min/day",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: "sp-explain",
      title: "StudyPilot: explain “%s”",
      contexts: ["selection"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  buildMenus();
  void paintActionBadge();
});
chrome.runtime.onStartup.addListener(() => {
  buildMenus();
  void paintActionBadge();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "sp-explain") {
    void snipDoubt(info.selectionText || "", tab);
    return;
  }
  const host = hostOf(tab?.url || info.pageUrl || "");
  if (!host) return;
  if (info.menuItemId === "sp-block") {
    const { blockedSites = DEFAULT_BLOCKED } = await chrome.storage.local.get({
      blockedSites: DEFAULT_BLOCKED,
    });
    await chrome.storage.local.set({ blockedSites: [...new Set([...blockedSites, host])] });
    notify("Added to distractions", `${host} now counts as a distracting site.`);
    return;
  }
  const minutes =
    info.menuItemId === "sp-limit-15" ? 15 : info.menuItemId === "sp-limit-30" ? 30 : 0;
  if (!minutes) return;
  const result = await setLimit(host, minutes);
  notify(
    result.ok ? "Daily limit set" : "Locked until reset",
    result.ok
      ? `${host} is capped at ${minutes} minutes a day.`
      : `${host} cannot be changed until your daily reset.`,
  );
  void paintActionBadge();
});

/* ------------------------------------------------------------- pomodoro */

async function startPomodoro(work, brk) {
  const workMinutes = Math.min(180, Math.max(1, Math.round(Number(work) || 25)));
  const breakMinutes = Math.min(60, Math.max(1, Math.round(Number(brk) || 5)));
  const endsAt = Date.now() + workMinutes * 60_000;
  await chrome.storage.local.set({
    pomodoro: { work: workMinutes, brk: breakMinutes, phase: "work", endsAt },
  });
  chrome.alarms.create("studypilot-pomodoro", { when: endsAt });
  chrome.alarms.create("studypilot-pomodoro-warn", { when: endsAt - 60_000 });
  playChime("start").catch(() => {});
  return { ok: true, endsAt, work: workMinutes, brk: breakMinutes };
}

async function playChime(kind) {
  if (!(await settingOn("notificationsEnabled"))) return;
  if (!chrome.offscreen || typeof chrome.runtime.getContexts !== "function") {
    const message =
      kind === "warn"
        ? "One minute left in your focus block."
        : kind === "finish"
          ? "Your focus block is complete."
          : "Your focus block has started.";
    await chrome.notifications.create(`studypilot-chime-${Date.now()}`, {
      type: "basic",
      iconUrl: ICON,
      title: "StudyPilot Focus",
      message,
      priority: 0,
    });
    return;
  }
  try {
    // Firefox background pages can't open offscreen documents; notifications cover it there.
    const offscreenApi = chrome["off" + "screen"];
    if (!offscreenApi || !chrome.runtime.getContexts) return;
    const url = chrome.runtime.getURL("chime.html");
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [url],
    });
    if (!contexts.length)
      await offscreenApi.createDocument({
        url: "chime.html",
        reasons: ["AUDIO_PLAYBACK"],
        justification: "Play focus cycle alerts when the popup is closed.",
      });
    await chrome.runtime.sendMessage({ type: "chime.play", kind });
  } catch {
    /* notifications remain available if audio is unavailable */
  }
}

async function stopPomodoro() {
  await chrome.storage.local.set({ pomodoro: null });
  chrome.alarms.clear("studypilot-pomodoro");
  chrome.alarms.clear("studypilot-pomodoro-warn");
  return { ok: true };
}

async function advancePomodoro() {
  const { pomodoro } = await chrome.storage.local.get({ pomodoro: null });
  if (!pomodoro) return;
  if (pomodoro.phase === "work") {
    const endsAt = Date.now() + pomodoro.brk * 60_000;
    await chrome.storage.local.set({ pomodoro: { ...pomodoro, phase: "break", endsAt } });
    chrome.alarms.create("studypilot-pomodoro", { when: endsAt });
    notify("Focus block done", `Take ${pomodoro.brk} minutes. StudyPilot will call you back.`);
    void playChime("finish");
  } else {
    const endsAt = Date.now() + pomodoro.work * 60_000;
    await chrome.storage.local.set({ pomodoro: { ...pomodoro, phase: "work", endsAt } });
    chrome.alarms.create("studypilot-pomodoro", { when: endsAt });
    chrome.alarms.create("studypilot-pomodoro-warn", { when: endsAt - 60_000 });
    notify("Break over", `Back in for ${pomodoro.work} minutes.`);
    void playChime("start");
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "studypilot-pomodoro") void advancePomodoro();
  if (alarm.name === "studypilot-pomodoro-warn") {
    void notify("One minute left", "Wrap up the thought you are on.");
    void playChime("warn");
  }
  if (alarm.name === "studypilot-pass-end") {
    void syncLimitRules().then(() =>
      notify("Emergency pass over", "That site is closed again for today."),
    );
  }
  if (alarm.name === "studypilot-maintenance") void paintActionBadge();
});

// Pomodoro / pass / badge messages are handled by the single router above.

/* ------------------------------------------------------ doubt snipper */

function doubtPanel(state) {
  const ID = "studypilot-doubt";
  document.getElementById(ID)?.remove();
  const host = document.createElement("div");
  host.id = ID;
  host.setAttribute("style", "position:fixed;top:20px;right:20px;z-index:2147483647;");
  const root = host.attachShadow({ mode: "open" });
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  };
  const style = el(
    "style",
    null,
    `
    :host{all:initial}
    .card{width:340px;max-height:70vh;overflow:auto;background:rgba(28,29,32,.94);backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);color:#F4F4F5;border:1px solid rgba(255,255,255,.09);border-radius:24px;padding:20px;box-shadow:0 30px 90px rgba(0,0,0,.55);font:14px/1.55 -apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif;animation:in .35s cubic-bezier(.2,.9,.3,1.2)}
    @keyframes in{from{opacity:0;transform:translateY(-8px) scale(.97)}}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
    .eye{font-size:10.5px;letter-spacing:.14em;color:#8E8E93;font-weight:700}
    .x{background:rgba(255,255,255,.08);border:0;color:#F4F4F5;width:26px;height:26px;border-radius:50%;cursor:pointer}
    h3{margin:0 0 6px;font-size:17px;letter-spacing:-.01em}
    p{margin:0 0 10px;color:#D4D4D8}.muted{color:#8E8E93}.err{color:#FF6B6B}
    .hook{background:rgba(10,132,255,.12);border:1px solid rgba(10,132,255,.25);border-radius:14px;padding:10px 12px;margin:6px 0 12px;font-size:13px}
    details{background:#111214;border-radius:12px;padding:9px 12px;margin-bottom:6px;cursor:pointer}
    summary{font-weight:600;font-size:13px}details p{margin:6px 0 0;font-size:13px;color:#8E8E93}
    .save{width:100%;margin-top:8px;background:#F4F4F5;color:#111214;border:0;border-radius:14px;padding:11px;font-weight:600;cursor:pointer;font-size:13.5px}
    .save:disabled{opacity:.6}
    .dots{display:flex;gap:6px;margin:8px 0}.dots i{width:8px;height:8px;border-radius:50%;background:#8E8E93;animation:b 1s infinite}
    .dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
    @keyframes b{50%{opacity:.25;transform:translateY(-3px)}}
  `,
  );
  const card = el("div", "card");
  const top = el("div", "top");
  const close = el("button", "x", "✕");
  close.setAttribute("aria-label", "Close");
  top.append(el("span", "eye", "DOUBT SNIPPER"), close);
  card.append(top);
  if (state.loading) {
    const dots = el("div", "dots");
    dots.append(el("i"), el("i"), el("i"));
    card.append(
      dots,
      el("p", "muted", `Thinking about “${String(state.text || "").slice(0, 80)}”…`),
    );
  } else if (state.error) {
    card.append(el("p", "err", state.error));
  } else {
    card.append(el("h3", null, state.title ?? ""), el("p", null, state.explain ?? ""));
    if (state.hook) card.append(el("div", "hook", `💡 ${state.hook}`));
    const quiz = el("div", "quiz");
    for (const x of state.quiz || []) {
      const d = el("details");
      d.append(el("summary", null, x.q ?? ""), el("p", null, x.a ?? ""));
      quiz.append(d);
    }
    card.append(quiz, el("button", "save", "Save to Canvas as sticky"));
  }
  root.append(style, card);
  close.onclick = () => host.remove();
  const save = root.querySelector(".save");
  if (save)
    save.onclick = async () => {
      save.disabled = true;
      save.textContent = "Saving…";
      const res = await chrome.runtime
        .sendMessage({ type: "doubt.save", note: state })
        .catch(() => null);
      save.textContent = res?.ok
        ? "Saved to your “Doubts” board ✓"
        : "Couldn't save, sign in to the extension";
    };
  document.documentElement.append(host);
}

async function showDoubt(tabId, state) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, func: doubtPanel, args: [state] });
  } catch {
    notify(
      state.title || "StudyPilot",
      state.error || state.explain || "Can't show answers on this page.",
    );
  }
}

async function snipDoubt(text, tab) {
  if (!tab?.id || !text.trim()) return;
  const base = { text: text.trim().slice(0, 2000) };
  await showDoubt(tab.id, { ...base, loading: true });
  const { authSession } = await chrome.storage.local.get("authSession");
  if (!authSession?.access_token)
    return showDoubt(tab.id, {
      ...base,
      error: "Sign in to the StudyPilot extension to use Doubt Snipper.",
    });
  // refresh token if needed via a cheap authed call
  await authedFetch("/auth/v1/user");
  const { authSession: fresh } = await chrome.storage.local.get("authSession");
  try {
    const response = await fetch(`${globalThis.STUDYPILOT_CONFIG.appOrigin}/api/public/explain`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fresh?.access_token}`,
      },
      body: JSON.stringify({ text: base.text, page: tab.title || "" }),
    });
    const data = await response.json().catch(() => ({}));
    await showDoubt(
      tab.id,
      response.ok
        ? { ...base, ...data }
        : { ...base, error: data.error || "Couldn't explain that right now." },
    );
  } catch {
    await showDoubt(tab.id, { ...base, error: "You're offline, try again when connected." });
  }
}

async function saveDoubt(note) {
  const { authSession } = await chrome.storage.local.get("authSession");
  const uid = authSession?.user?.id;
  if (!uid) return { ok: false };
  let boards = await authedFetch(
    `/rest/v1/canvas_boards?user_id=eq.${uid}&name=eq.Doubts&select=id`,
  );
  let boardId = Array.isArray(boards) && boards[0]?.id;
  if (!boardId) {
    const made = await authedFetch("/rest/v1/canvas_boards", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ user_id: uid, name: "Doubts", category: "Doubts" }),
    });
    boardId = Array.isArray(made) && made[0]?.id;
  }
  if (!boardId) return { ok: false };
  const existing = await authedFetch(`/rest/v1/canvas_items?board_id=eq.${boardId}&select=id`);
  const n = Array.isArray(existing) ? existing.length : 0;
  const text = [note.title, note.explain, note.hook ? `💡 ${note.hook}` : ""]
    .filter(Boolean)
    .join("\n\n");
  const ok = await authedFetch("/rest/v1/canvas_items", {
    method: "POST",
    body: JSON.stringify({
      user_id: uid,
      board_id: boardId,
      kind: "note",
      color: ["yellow", "blue", "green", "pink"][n % 4],
      text_content: text.slice(0, 1500),
      hint: note.text.slice(0, 200),
      x: 80 + (n % 4) * 280,
      y: 80 + Math.floor(n / 4) * 280,
      width: 250,
      height: 250,
      z_index: n + 1,
    }),
  });
  return { ok: Boolean(ok) };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "doubt.save") return false;
  saveDoubt(message.note).then(sendResponse, () => sendResponse({ ok: false }));
  return true;
});
