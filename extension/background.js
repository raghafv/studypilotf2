importScripts("config.js");

const DEFAULT_BLOCKED = [
  "youtube.com", "instagram.com", "facebook.com", "reddit.com", "x.com", "twitter.com",
  "netflix.com", "tiktok.com", "snapchat.com", "primevideo.com", "hotstar.com", "twitch.tv", "discord.com",
];
const ICON = "icons/icon128.png";

function cleanHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
}

async function settingOn(key) {
  const state = await chrome.storage.local.get({ [key]: true });
  return state[key] !== false;
}

async function notify(title, message) {
  if (!(await settingOn("notificationsEnabled"))) return;
  chrome.notifications.create(`studypilot-${Date.now()}`, { type: "basic", iconUrl: ICON, title, message, priority: 2 });
}

async function redeemPairingCode(code) {
  if (typeof code !== "string" || !/^[a-f0-9]{64}$/.test(code)) return { ok: false };
  try {
    const response = await fetch(`${globalThis.STUDYPILOT_CONFIG.appOrigin}/api/public/extension-pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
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
  const rows = await accountRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=timer_state`);
  const timerState = rows?.[0]?.timer_state && typeof rows[0].timer_state === "object" ? rows[0].timer_state : {};
  const countUp = timerState.countUp;
  if (!countUp) return;
  let next = countUp;
  if (entering && mode === "pause" && countUp.startedAt) {
    const elapsed = Math.max(0, (Date.now() - countUp.startedAt) / 1000);
    next = { ...countUp, base: Math.max(0, Number(countUp.base || 0) + elapsed), startedAt: null };
    await chrome.storage.local.set({ distractionPausedTimer: true });
  } else if (!entering && mode === "pause") {
    const local = await chrome.storage.local.get("distractionPausedTimer");
    if (local.distractionPausedTimer && !countUp.startedAt) next = { ...countUp, startedAt: Date.now() };
    await chrome.storage.local.set({ distractionPausedTimer: false });
  } else if (entering && mode === "subtract") {
    const elapsed = countUp.startedAt ? Math.max(0, (Date.now() - countUp.startedAt) / 1000) : 0;
    next = { ...countUp, base: Math.max(0, Number(countUp.base || 0) + elapsed - seconds), startedAt: countUp.startedAt ? Date.now() : null };
  }
  if (next === countUp) return;
  await accountRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ timer_state: { ...timerState, countUp: next } }),
  });
}

async function syncDistractionVisit() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const state = await chrome.storage.local.get({ blockedSites: DEFAULT_BLOCKED, focusMode: "pause", activeDistraction: "", guardEnabled: true });
  if (state.guardEnabled === false) state.focusMode = "off";
  let hostname = "";
  try { hostname = new URL(tab?.url || "").hostname.replace(/^www\./, ""); } catch { hostname = ""; }
  const matched = state.focusMode === "off" ? "" : state.blockedSites.find((site) => hostname === site || hostname.endsWith(`.${site}`)) || "";
  if (matched && !state.activeDistraction) {
    await chrome.storage.local.set({ activeDistraction: matched });
    await updateTimerForDistraction(true, state.focusMode);
    notify("Study timer updated", state.focusMode === "subtract" ? "Time here will be removed from your study total." : "Your timer paused while this site is open.");
  } else if (matched && state.activeDistraction && state.focusMode === "subtract") {
    await updateTimerForDistraction(true, "subtract", 60);
  } else if (!matched && state.activeDistraction) {
    await chrome.storage.local.set({ activeDistraction: "" });
    await updateTimerForDistraction(false, state.focusMode);
    notify("Back to focus", state.focusMode === "pause" ? "Your StudyPilot timer resumed." : "Distraction tracking stopped.");
  }
}

async function clearNuclearRules() {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = rules.filter((rule) => rule.id >= 1000 && rule.id < 2000).map((rule) => rule.id);
  if (ids.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: ids });
  await chrome.storage.local.set({ nuclearUntil: 0 });
}

function todayKey() {
  return new Date().toLocaleDateString("en-CA");
}

function dayKey(offset) {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  return date.toLocaleDateString("en-CA");
}

function hostMatches(hostname, site) {
  return hostname === site || hostname.endsWith(`.${site}`);
}

/** Seconds spent today on a site (including its subdomains). */
function usageForSite(dailyUsage, site, day = todayKey()) {
  return Object.entries(dailyUsage).reduce((total, [key, seconds]) => {
    const [entryDay, host] = [key.slice(0, 10), key.slice(11)];
    if (entryDay !== day || !hostMatches(host, site)) return total;
    return total + Number(seconds || 0);
  }, 0);
}

async function clearLimitRules() {
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current.filter((rule) => rule.id >= 3000 && rule.id < 4000).map((rule) => rule.id);
  if (removeRuleIds.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
}

async function syncLimitRules() {
  if (!(await settingOn("limitsEnabled"))) {
    await clearLimitRules();
    return;
  }
  const { dailyLimits = {}, dailyUsage = {}, limitNotified = {} } = await chrome.storage.local.get([
    "dailyLimits", "dailyUsage", "limitNotified",
  ]);
  const day = todayKey();
  const exceeded = Object.entries(dailyLimits).filter(
    ([host, minutes]) => usageForSite(dailyUsage, cleanHost(host), day) >= Number(minutes) * 60,
  );
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current.filter((rule) => rule.id >= 3000 && rule.id < 4000).map((rule) => rule.id);
  const addRules = exceeded.slice(0, 900).map(([host], index) => ({
    id: 3000 + index,
    priority: 2,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: { urlFilter: `||${cleanHost(host)}^`, resourceTypes: ["main_frame"] },
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  for (const [host] of exceeded) {
    const key = `${day}:${host}`;
    if (limitNotified[key]) continue;
    notify("Daily limit reached", `${host} is blocked for the rest of today.`);
    limitNotified[key] = true;
  }
  await chrome.storage.local.set({ limitNotified });
}

/** Counts one minute of active use on the focused tab, for every website. */
async function countActiveUse() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.url || !/^https?:/.test(tab.url)) return;
  let hostname;
  try {
    hostname = new URL(tab.url).hostname.replace(/^www\./, "");
  } catch {
    return;
  }
  if (!hostname) return;
  const { dailyUsage = {} } = await chrome.storage.local.get("dailyUsage");
  const keep = new Set(Array.from({ length: 7 }, (_, index) => dayKey(index)));
  const usage = Object.fromEntries(Object.entries(dailyUsage).filter(([key]) => keep.has(key.slice(0, 10))));
  const key = `${todayKey()}:${hostname}`;
  usage[key] = (usage[key] || 0) + 60;
  await chrome.storage.local.set({ dailyUsage: usage });
  await syncLimitRules();
}

/** Screen-time summary for the popup dashboard. */
async function usageReport() {
  const { dailyUsage = {}, dailyLimits = {} } = await chrome.storage.local.get(["dailyUsage", "dailyLimits"]);
  const day = todayKey();
  const todayEntries = Object.entries(dailyUsage)
    .filter(([key]) => key.slice(0, 10) === day)
    .map(([key, seconds]) => ({ host: key.slice(11), seconds: Number(seconds || 0) }))
    .sort((a, b) => b.seconds - a.seconds);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dayKey(6 - index);
    const seconds = Object.entries(dailyUsage)
      .filter(([key]) => key.slice(0, 10) === date)
      .reduce((total, [, value]) => total + Number(value || 0), 0);
    return { date, seconds };
  });
  const limits = Object.entries(dailyLimits).map(([host, minutes]) => ({
    host: cleanHost(host),
    minutes: Number(minutes),
    used: usageForSite(dailyUsage, cleanHost(host), day),
  }));
  return {
    sites: todayEntries,
    total: todayEntries.reduce((sum, item) => sum + item.seconds, 0),
    week,
    limits,
  };
}

async function syncNuclear() {
  const { nuclearUntil = 0, blockedSites = DEFAULT_BLOCKED } = await chrome.storage.local.get(["nuclearUntil", "blockedSites"]);
  if (!nuclearUntil || nuclearUntil <= Date.now()) {
    await clearNuclearRules();
    return { active: false, until: 0 };
  }
  const hosts = [...new Set(blockedSites.map(cleanHost).filter(Boolean))];
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current.filter((rule) => rule.id >= 1000 && rule.id < 2000).map((rule) => rule.id);
  const addRules = hosts.slice(0, 900).map((host, index) => ({
    id: 1000 + index,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: { urlFilter: `||${host}^`, resourceTypes: ["main_frame"] },
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  chrome.alarms.create("nuclear-end", { when: nuclearUntil });
  await closeOpenDistractions(hosts);
  return { active: true, until: nuclearUntil };
}

/** Rules only catch new navigations — send already-open distracting tabs to the block page. */
async function closeOpenDistractions(hosts) {
  try {
    const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
    const blockPage = chrome.runtime.getURL("blocked.html");
    for (const tab of tabs) {
      let hostname = "";
      try { hostname = new URL(tab.url).hostname.replace(/^www\./, ""); } catch { continue; }
      if (hosts.some((host) => hostMatches(hostname, host))) {
        await chrome.tabs.update(tab.id, { url: blockPage });
      }
    }
  } catch {
    /* no host access yet — rules still cover new navigations */
  }
}

async function beginNuclear(minutes) {
  if (!(await settingOn("nuclearEnabled"))) return { ok: false, reason: "disabled" };
  const allowed = await chrome.permissions.contains({ origins: ["<all_urls>"] });
  if (!allowed) return { ok: false, reason: "permission" };
  const safeMinutes = Math.min(24 * 60, Math.max(1, Math.round(Number(minutes) || 0)));
  const nuclearUntil = Date.now() + safeMinutes * 60_000;
  await chrome.storage.local.set({ nuclearUntil });
  await syncNuclear();
  notify("Nuclear Mode started", `Distracting sites are locked for ${safeMinutes} minute${safeMinutes === 1 ? "" : "s"}.`);
  return { ok: true, until: nuclearUntil };
}

chrome.runtime.onInstalled.addListener(async () => {
  const state = await chrome.storage.local.get(["blockedSites", "focusMode"]);
  await chrome.storage.local.set({
    blockedSites: Array.isArray(state.blockedSites) ? state.blockedSites : DEFAULT_BLOCKED,
    focusMode: ["off", "pause", "subtract"].includes(state.focusMode) ? state.focusMode : "pause",
  });
  chrome.alarms.create("studypilot-maintenance", { periodInMinutes: 1 });
  await syncNuclear();
  await syncLimitRules();
});

chrome.runtime.onStartup.addListener(() => {
  void syncNuclear();
  void syncLimitRules();
});
chrome.tabs.onActivated.addListener(() => void syncDistractionVisit());
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === "complete") void syncDistractionVisit();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "nuclear-end") {
    clearNuclearRules().then(() => notify("Nuclear Mode complete", "Distracting sites are available again."));
  }
  if (alarm.name === "studypilot-maintenance") {
    void syncNuclear();
    void countActiveUse();
    void syncDistractionVisit();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "nuclear.start") {
    beginNuclear(message.minutes).then(sendResponse);
    return true;
  }
  if (message?.type === "nuclear.status") {
    syncNuclear().then(sendResponse);
    return true;
  }
  if (message?.type === "usage.report") {
    usageReport().then(sendResponse);
    return true;
  }
  if (message?.type === "session.pair") {
    redeemPairingCode(message.code).then(sendResponse);
    return true;
  }
  if (message?.type === "settings.changed") {
    Promise.all([syncNuclear(), syncLimitRules()]).then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});