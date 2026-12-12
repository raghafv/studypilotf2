async function confirmLoosen(what) {
  const pledge =
    "I am intentionally unlocking this distraction, acknowledging that doing so weakens my discipline, delays my exam preparation, and wastes valuable hours that I will never get back.";
  const norm = (s) =>
    String(s || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .replace(/^ /, "");
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.setAttribute(
      "style",
      "width:340px;max-width:92vw;border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:18px;background:rgba(28,29,32,.96);color:#F4F4F5;font:13px/1.5 -apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif",
    );
    const title = document.createElement("strong");
    title.textContent = `Remove ${what}?`;
    const help = document.createElement("p");
    help.textContent = "Type this exactly. One typo wipes it.";
    help.style.cssText = "margin:6px 0;color:#8E8E93";
    const quote = document.createElement("p");
    quote.textContent = pledge;
    quote.style.cssText =
      "user-select:none;margin:8px 0;padding:10px;border-radius:12px;background:rgba(255,255,255,.06);font-size:12px";
    const box = document.createElement("textarea");
    box.rows = 5;
    box.spellcheck = false;
    box.setAttribute("autocomplete", "off");
    box.style.cssText =
      "width:100%;box-sizing:border-box;border-radius:12px;padding:8px;background:rgba(0,0,0,.3);color:inherit;border:1px solid rgba(255,255,255,.12);font:inherit;font-size:12px;resize:none";
    const count = document.createElement("p");
    count.style.cssText = "margin:6px 0;color:#8E8E93;font-size:11px";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const keep = document.createElement("button");
    keep.className = "button";
    keep.textContent = "Keep locked";
    const go = document.createElement("button");
    go.className = "button danger";
    go.textContent = "Unlock";
    go.disabled = true;
    row.append(keep, go);
    dlg.append(title, help, quote, box, count, row);
    document.body.append(dlg);
    const paintCount = () => {
      count.textContent = `${box.value.length} / ${pledge.length}`;
      go.disabled = box.value !== pledge;
    };
    box.addEventListener("paste", (e) => e.preventDefault());
    box.addEventListener("input", () => {
      const v = norm(box.value);
      if (!pledge.startsWith(v)) {
        box.value = "";
        toast(
          "The time you will spend trying to remove your block can be used better somewhere else.",
        );
      } else box.value = v;
      paintCount();
    });
    const done = (ok) => {
      dlg.close();
      dlg.remove();
      resolve(ok);
    };
    keep.onclick = () => done(false);
    go.onclick = () => done(box.value === pledge);
    dlg.addEventListener("cancel", () => done(false));
    paintCount();
    dlg.showModal();
    box.focus();
  });
}

const API = globalThis.STUDYPILOT_CONFIG;
const APP_ORIGIN = API.appOrigin;
const CLEAN_KEY = "settingsCleanBrowsing";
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
const DEFAULT_SETTINGS = {
  guardEnabled: true,
  notificationsEnabled: true,
  limitsEnabled: true,
  instagramFocus: true,
  youtubeFocus: true,
};
const DEFAULT_CLEAN = {
  hideHome: true,
  hideTrending: true,
  hideRecommendations: true,
  hideComments: true,
  hideEndCredits: true,
  youtubeBlackAndWhite: false,
  youtubeShorts: true,
  youtubeRecommendations: true,
  instagramFeed: true,
  instagramStories: false,
  instagramReels: true,
  instagramExplore: true,
  instagramComments: false,
  instagramSuggested: false,
  instagramGrayscale: false,
};
const SITE_FOCUS_KEYS = ["tiktokFocus", "facebookFocus", "xFocus", "snapchatFocus", "redditFocus"];
const $ = (selector) => document.querySelector(selector);

let session = null;
let profile = null;
let timer = null;
let selectedMinutes = 25;
let busy = false;
let lastLocalWrite = 0;
let settings = { ...DEFAULT_SETTINGS };
let cleanSettings = { ...DEFAULT_CLEAN };

async function applyTimerControlPreference() {
  const { hideTimerControls = false } = await chrome.storage.local.get({
    hideTimerControls: false,
  });
  $("#timerStart").hidden = hideTimerControls;
  $("#timerPause").hidden = hideTimerControls;
}
void applyTimerControlPreference();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.hideTimerControls) void applyTimerControlPreference();
});

/* ---------------------------------------------------------------- utils */

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  setTimeout(() => node.classList.remove("show"), 1800);
}
function show(id) {
  document.querySelectorAll(".view").forEach((view) => view.classList.add("hidden"));
  $(id).classList.remove("hidden");
}
function cleanHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}
function format(seconds) {
  const n = Math.max(0, Math.floor(seconds));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
function currentSeconds() {
  if (!timer) return 0;
  return Number(timer.base || 0) + (timer.startedAt ? (Date.now() - timer.startedAt) / 1000 : 0);
}

/* ------------------------------------------------------------- backend */

function authHeaders(extra = {}) {
  return { ...extra, apikey: API.publishableKey, Authorization: `Bearer ${session.access_token}` };
}
async function api(path, options = {}, retry = true) {
  const response = await fetch(`${API.url}${path}`, {
    ...options,
    headers: authHeaders({ "Content-Type": "application/json", ...(options.headers || {}) }),
  });
  if (response.status === 401 && retry && session?.refresh_token) {
    await refreshSession();
    return api(path, options, false);
  }
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok)
    throw new Error(body?.message || body?.error_description || body?.msg || "Request failed");
  return body;
}
async function saveSession(next) {
  session = next;
  await chrome.storage.local.set({ authSession: next });
}
async function refreshSession() {
  const response = await fetch(`${API.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: API.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!response.ok) throw new Error("Your session expired. Sign in again.");
  await saveSession(await response.json());
}
async function login(email, password) {
  const response = await fetch(`${API.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: API.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error_description || body.msg || body.message || "Sign in failed");
  await saveSession(body);
}
async function patchProfile(patch) {
  await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(patch),
  });
}

/* -------------------------------------------------------------- profile */

async function loadProfile() {
  const rows = await api(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=id,name,email,subjects,tracked_exams,planner_prefs,timer_state`,
  );
  profile = rows[0];
  if (!profile) throw new Error("StudyPilot profile not found");
  timer = normalizeTimer(profile.timer_state?.countUp);
  await syncSettingsFromProfile();
  paintApp();
}
function normalizeTimer(value) {
  if (!value || typeof value !== "object") return null;
  return {
    subject: value.subject || "Study",
    base: Number(value.base || 0),
    startedAt: value.startedAt ? Number(value.startedAt) : null,
    firstStartedAt: Number(value.firstStartedAt || value.startedAt || Date.now()),
  };
}
async function syncSettingsFromProfile() {
  const prefs =
    profile.planner_prefs && typeof profile.planner_prefs === "object" ? profile.planner_prefs : {};
  const stored =
    prefs.extensionSettings && typeof prefs.extensionSettings === "object"
      ? prefs.extensionSettings
      : {};
  settings = {
    guardEnabled: stored.guardEnabled !== false,
    notificationsEnabled: stored.notificationsEnabled !== false,
    limitsEnabled: stored.limitsEnabled !== false,
    instagramFocus: stored.instagramFocus !== false,
    youtubeFocus: stored.youtubeFocus !== false,
  };
  const localClean = (await chrome.storage.local.get({ [CLEAN_KEY]: DEFAULT_CLEAN }))[CLEAN_KEY];
  cleanSettings = {
    ...DEFAULT_CLEAN,
    ...(localClean || {}),
    ...(prefs.cleanBrowsing && typeof prefs.cleanBrowsing === "object" ? prefs.cleanBrowsing : {}),
  };
  const blockedSites = Array.isArray(prefs.blockedSites) ? prefs.blockedSites : DEFAULT_BLOCKED;
  const focusMode = ["off", "pause", "subtract"].includes(prefs.distractionMode)
    ? prefs.distractionMode
    : "pause";
  const remote =
    prefs.dailySiteLimits && typeof prefs.dailySiteLimits === "object" ? prefs.dailySiteLimits : {};
  const snap = await chrome.runtime.sendMessage({ type: "limits.snapshot" }).catch(() => null);
  const locks = snap?.locks || {};
  const local = (await chrome.storage.local.get({ dailyLimits: {} })).dailyLimits;
  const dailyLimits = { ...remote };
  Object.keys(locks).forEach((host) => {
    if (local[host]) dailyLimits[host] = Math.min(local[host], remote[host] || Infinity);
  });
  const locked = Object.keys(locks).length > 0;
  if (locked) settings.limitsEnabled = true;
  const extra = {};
  if (!locked && /^\d{1,2}:\d{2}$/.test(prefs.limitResetTime || ""))
    extra.resetTime = prefs.limitResetTime;
  const localSiteFocus = await chrome.storage.local.get(
    Object.fromEntries(SITE_FOCUS_KEYS.map((key) => [key, key === "redditFocus"])),
  );
  const siteFocus = Object.fromEntries(
    SITE_FOCUS_KEYS.map((key) => [
      key,
      typeof stored[key] === "boolean" ? stored[key] : localSiteFocus[key],
    ]),
  );
  const { nuclearUntil = 0, nuclearSites = [] } = await chrome.storage.local.get({
    nuclearUntil: 0,
    nuclearSites: [],
  });
  await chrome.storage.local.set({
    blockedSites:
      nuclearUntil > Date.now() ? [...new Set([...blockedSites, ...nuclearSites])] : blockedSites,
    focusMode,
    dailyLimits,
    [CLEAN_KEY]: cleanSettings,
    ...settings,
    ...siteFocus,
    ...extra,
  });
  chrome.runtime.sendMessage({ type: "settings.changed" });
}
function subjects() {
  return Array.isArray(profile?.subjects) && profile.subjects.length ? profile.subjects : ["Study"];
}

/* ---------------------------------------------------------------- paint */

function paintApp() {
  show("#appView");
  $("#identity").textContent = profile.name || session.user.email;
  const select = $("#subject");
  select.innerHTML = "";
  subjects().forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
  if (timer?.subject && subjects().includes(timer.subject)) select.value = timer.subject;
  paintTimer();
  void paintNuclear();
  void paintUsage();
  void paintExam();
  void paintPomodoro();
}
async function paintExam() {
  const card = $("#examCard");
  const ids = Array.isArray(profile?.tracked_exams) ? profile.tracked_exams : [];
  if (!ids.length) {
    card.classList.add("hidden");
    return;
  }
  try {
    const response = await fetch(`${APP_ORIGIN}/api/public/exams`);
    if (!response.ok) throw new Error("Exam calendar unavailable");
    const exams = await response.json();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const next = exams
      .filter((exam) => ids.includes(exam.id) && /^\d{4}-\d{2}-\d{2}$/.test(exam.date))
      .map((exam) => ({ ...exam, at: new Date(`${exam.date}T00:00:00`) }))
      .filter((exam) => exam.at >= today)
      .sort((a, b) => a.at - b.at)[0];
    if (!next) {
      card.classList.add("hidden");
      return;
    }
    $("#examName").textContent = next.name;
    const days = Math.ceil((next.at - today) / 86_400_000);
    $("#examDays").textContent = `${days} ${days === 1 ? "day" : "days"}`;
    $("#examDate").textContent = next.at.toLocaleDateString(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    $("#examTag").textContent = next.tentative ? "Tentative" : "Scheduled";
    card.classList.remove("hidden");
  } catch {
    card.classList.add("hidden");
  }
}
async function paintPomodoro() {
  const state = await chrome.runtime.sendMessage({ type: "pomodoro.status" }).catch(() => null);
  const active = state && state.endsAt > Date.now();
  document
    .querySelectorAll(".pomo[data-work]")
    .forEach((node) =>
      node.classList.toggle(
        "active",
        Boolean(
          active &&
            Number(node.dataset.work) === state.work &&
            Number(node.dataset.brk) === state.brk,
        ),
      ),
    );
  $("#pomoStop").classList.toggle("active", !active);
  $("#pomoState").textContent = active
    ? `${state.phase === "break" ? "Break" : "Focus"} · ${Math.ceil((state.endsAt - Date.now()) / 60_000)}m left`
    : "";
}
function paintTimer() {
  const running = Boolean(timer?.startedAt);
  const hasTime = Boolean(timer) && currentSeconds() >= 1;
  $("#clock").textContent = format(currentSeconds());
  $("#timerStart").disabled = busy || running;
  $("#timerStart").textContent = timer && !running && currentSeconds() > 0 ? "Resume" : "Start";
  $("#timerPause").disabled = busy || !running;
  $("#timerSave").disabled = busy || !hasTime;
  $("#timerReset").disabled = busy || !timer;
  $("#timerNote").textContent = busy
    ? "Syncing…"
    : running
      ? "Running, synced to your StudyPilot account."
      : "Synced to your StudyPilot account.";
}
async function paintNuclear() {
  const card = $("#nuclearCard");
  card.classList.remove("hidden");
  const status = await new Promise((resolve) =>
    chrome.runtime.sendMessage({ type: "nuclear.status" }, resolve),
  );
  const active = Boolean(status?.active);
  $("#durationRow").classList.toggle("hidden", active);
  $("#nuclearStart").classList.toggle("hidden", active);
  $("#nuclearStatus").textContent = active ? "Locked" : "Ready";
  $("#nuclearTitle").textContent = active
    ? format(Math.ceil((status.until - Date.now()) / 1000))
    : "Lock distractions";
  $("#nuclearCopy").textContent = active
    ? "Distracting sites and non-study YouTube are locked. Session runs until the countdown ends."
    : "Choose a duration. Once started, the session cannot be stopped inside StudyPilot.";
}

/* ---------------------------------------------------------------- timer */

async function persistTimer() {
  lastLocalWrite = Date.now();
  const timerState = { ...(profile.timer_state || {}), countUp: timer };
  profile.timer_state = timerState;
  await patchProfile({ timer_state: timerState });
  lastLocalWrite = Date.now();
}
async function withBusy(action) {
  if (busy) return;
  busy = true;
  paintTimer();
  try {
    await action();
  } catch (error) {
    toast(error.message || "Something went wrong");
  } finally {
    busy = false;
    paintTimer();
  }
}
function startTimer() {
  return withBusy(async () => {
    const subject = $("#subject").value || "Study";
    const previous = timer;
    const sameSubject = previous && previous.subject === subject;
    timer = {
      subject,
      base: sameSubject ? Number(previous.base || 0) : 0,
      startedAt: Date.now(),
      firstStartedAt: sameSubject ? previous.firstStartedAt : Date.now(),
    };
    paintTimer();
    await persistTimer();
    toast("Timer started");
  });
}
function pauseTimer() {
  return withBusy(async () => {
    if (!timer?.startedAt) return;
    timer = { ...timer, base: currentSeconds(), startedAt: null };
    paintTimer();
    await chrome.storage.local.set({ distractionPausedTimer: false });
    await persistTimer();
    toast("Timer paused");
  });
}
function resetTimer() {
  return withBusy(async () => {
    timer = null;
    paintTimer();
    await chrome.storage.local.set({ distractionPausedTimer: false });
    await persistTimer();
    toast("Timer reset");
  });
}
function saveTimer() {
  return withBusy(async () => {
    if (!timer) return;
    const seconds = Math.round(currentSeconds());
    const finished = timer;
    timer = null;
    paintTimer();
    try {
      await chrome.storage.local.set({ distractionPausedTimer: false });
      await persistTimer();
      if (seconds >= 5) {
        const now = new Date();
        await api("/rest/v1/study_sessions", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            user_id: session.user.id,
            subject: finished.subject,
            mode: "countup",
            seconds,
            day: now.toLocaleDateString("en-CA"),
            started_at: new Date(finished.firstStartedAt).toISOString(),
            ended_at: now.toISOString(),
          }),
        });
        toast(`Saved ${format(seconds)} to ${finished.subject}`);
      } else {
        toast("Timer cleared, too short to save");
      }
    } catch (error) {
      timer = finished;
      paintTimer();
      throw error;
    }
  });
}

async function refreshTimerFromAccount() {
  if (!session || busy || Date.now() - lastLocalWrite < 4000) return;
  try {
    const rows = await api(
      `/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=timer_state`,
    );
    const remote = normalizeTimer(rows?.[0]?.timer_state?.countUp);
    profile.timer_state = rows?.[0]?.timer_state || profile.timer_state;
    if (JSON.stringify(remote) !== JSON.stringify(timer)) {
      timer = remote;
      paintTimer();
    }
  } catch {
    /* offline */
  }
}

/* ---------------------------------------------------------------- usage */

function shortTime(seconds) {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

async function studySecondsToday() {
  try {
    const day = new Date().toLocaleDateString("en-CA");
    const rows = await api(
      `/rest/v1/study_sessions?user_id=eq.${encodeURIComponent(session.user.id)}&day=eq.${day}&select=seconds`,
    );
    const saved = (rows || []).reduce((total, row) => total + Number(row.seconds || 0), 0);
    return saved + currentSeconds();
  } catch {
    return currentSeconds();
  }
}

async function paintUsage() {
  const report = await new Promise((resolve) =>
    chrome.runtime.sendMessage({ type: "usage.report" }, resolve),
  );
  if (!report) return;
  const { blockedSites = DEFAULT_BLOCKED } = await chrome.storage.local.get({
    blockedSites: DEFAULT_BLOCKED,
  });
  const isDistraction = (host) =>
    blockedSites.some((site) => host === site || host.endsWith(`.${site}`));

  $("#usageTotal").textContent = shortTime(report.total);
  $("#siteCount").textContent = String(report.sites.length);
  $("#distractToday").textContent = shortTime(
    report.sites
      .filter((item) => isDistraction(item.host))
      .reduce((total, item) => total + item.seconds, 0),
  );
  $("#studyToday").textContent = shortTime(await studySecondsToday());

  const list = $("#usageList");
  list.innerHTML = "";
  const top = report.sites.slice(0, 5);
  if (!top.length) {
    const empty = document.createElement("p");
    empty.className = "settings-copy";
    empty.textContent = "No browsing tracked yet today.";
    list.append(empty);
  }
  const peak = top[0]?.seconds || 1;
  top.forEach((item) => {
    const limit = report.limits.find(
      (entry) => entry.host === item.host || item.host.endsWith(`.${entry.host}`),
    );
    const row = document.createElement("div");
    row.className = `usage-row${isDistraction(item.host) ? " distracting" : ""}`;
    const name = document.createElement("span");
    name.className = "usage-host";
    name.textContent = item.host;
    const time = document.createElement("span");
    time.className = "usage-time";
    time.textContent = limit
      ? `${shortTime(item.seconds)} / ${limit.minutes}m`
      : shortTime(item.seconds);
    const bar = document.createElement("div");
    bar.className = "bar";
    const fill = document.createElement("i");
    fill.style.width = `${Math.max(4, Math.round((item.seconds / peak) * 100))}%`;
    bar.append(fill);
    row.append(name, time, bar);
    list.append(row);
  });

  const week = $("#weekBars");
  week.innerHTML = "";
  const weekPeak = Math.max(1, ...report.week.map((day) => day.seconds));
  report.week.forEach((day) => {
    const column = document.createElement("div");
    column.className = "week-col";
    column.title = `${day.date}: ${shortTime(day.seconds)}`;
    const bar = document.createElement("i");
    bar.style.height = `${Math.max(3, Math.round((day.seconds / weekPeak) * 46))}px`;
    const label = document.createElement("small");
    label.textContent = new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
      weekday: "narrow",
    });
    column.append(bar, label);
    week.append(column);
  });
}

/* -------------------------------------------------------------- nuclear */

function chosenMinutes() {
  return Math.min(1440, Math.max(1, Number($("#customMinutes").value) || selectedMinutes));
}

function syncNuclearConfirmState() {
  const typed = String($("#nuclearConfirmInput").value || "")
    .trim()
    .toLowerCase();
  const topic = String($("#studyContractInput").value || "").trim();
  $("#warningConfirm").disabled = typed !== "i understand" || !topic;
}

function closeNuclearDialog() {
  $("#warningDialog").close();
  $("#popupShell").classList.remove("blurred");
}

async function startNuclear() {
  const studyContract = $("#studyContractInput").value.trim();
  const typed = String($("#nuclearConfirmInput").value || "")
    .trim()
    .toLowerCase();
  if (!studyContract) {
    toast("Enter what you will study before starting");
    $("#studyContractInput").focus();
    return;
  }
  if (typed !== "i understand") {
    toast('Type "I understand" to confirm');
    $("#nuclearConfirmInput").focus();
    return;
  }
  try {
    chrome.permissions.request({ origins: ["<all_urls>"] }).catch(() => {});
  } catch (_) {
    /* already granted */
  }
  const result = await new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(
        { type: "nuclear.start", minutes: chosenMinutes(), studyContract },
        (r) => {
          void chrome.runtime.lastError;
          resolve(r);
        },
      );
    } catch {
      resolve(null);
    }
  });
  if (!result?.ok) {
    toast(
      result?.reason === "permission"
        ? "Allow StudyPilot to access all sites, then try again"
        : result?.reason === "empty"
          ? "Add distracting sites in settings first"
          : result?.reason === "active"
            ? "Nuclear Mode is already running"
            : result?.reason === "contract"
              ? "Enter what you will study before starting"
              : "Could not start Nuclear Mode, reload the extension",
    );
    return;
  }
  closeNuclearDialog();
  $("#studyContractInput").value = "";
  $("#nuclearConfirmInput").value = "";
  syncNuclearConfirmState();
  toast("Nuclear Mode started");
  void paintNuclear();
}

/* ------------------------------------------------------------- settings */

function readCleanToggles() {
  return {
    ...DEFAULT_CLEAN,
    ...cleanSettings,
    hideHome: Boolean($("#cleanHideHome")?.checked),
    hideTrending: Boolean($("#cleanHideTrending")?.checked),
    hideRecommendations: Boolean($("#cleanHideRecommendations")?.checked),
    hideComments: Boolean($("#cleanHideComments")?.checked),
    hideEndCredits: Boolean($("#cleanHideEndCredits")?.checked),
    youtubeBlackAndWhite: Boolean($("#cleanYoutubeBlackAndWhite")?.checked),
    instagramFeed: Boolean($("#cleanHideHome")?.checked),
    instagramReels: Boolean($("#cleanHideTrending")?.checked),
    instagramExplore: Boolean($("#cleanHideTrending")?.checked),
    instagramComments: Boolean($("#cleanHideComments")?.checked),
    instagramSuggested: Boolean($("#cleanHideRecommendations")?.checked),
    youtubeShorts: Boolean($("#cleanHideTrending")?.checked),
    youtubeRecommendations: Boolean($("#cleanHideRecommendations")?.checked),
  };
}

async function paintSettings() {
  const state = await chrome.storage.local.get({
    blockedSites: DEFAULT_BLOCKED,
    focusMode: "pause",
    dailyLimits: {},
    [CLEAN_KEY]: DEFAULT_CLEAN,
    ...DEFAULT_SETTINGS,
  });
  cleanSettings = { ...DEFAULT_CLEAN, ...(state[CLEAN_KEY] || {}) };
  $("#guardEnabled").checked = state.guardEnabled;
  $("#notificationsEnabled").checked = state.notificationsEnabled;
  $("#limitsEnabled").checked = state.limitsEnabled;
  $("#instagramFocus").checked = state.instagramFocus !== false;
  $("#youtubeFocus").checked = state.youtubeFocus !== false;
  $("#cleanHideHome").checked = cleanSettings.hideHome !== false;
  $("#cleanHideTrending").checked = cleanSettings.hideTrending !== false;
  $("#cleanHideRecommendations").checked = cleanSettings.hideRecommendations !== false;
  $("#cleanHideComments").checked = cleanSettings.hideComments !== false;
  $("#cleanHideEndCredits").checked = cleanSettings.hideEndCredits !== false;
  $("#cleanYoutubeBlackAndWhite").checked = Boolean(cleanSettings.youtubeBlackAndWhite);
  $("#focusMode").value = state.focusMode;
  $("#focusMode").disabled = !state.guardEnabled;

  const { nuclearUntil: nuclearAt = 0, nuclearSites = [] } = await chrome.storage.local.get({
    nuclearUntil: 0,
    nuclearSites: [],
  });
  const nuclearLive = nuclearAt > Date.now();
  const list = $("#siteList");
  list.innerHTML = "";
  [...new Set([...state.blockedSites, ...(nuclearLive ? nuclearSites : [])])].forEach((host) => {
    const chip = document.createElement("span");
    chip.className = "site";
    chip.append(host);
    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.title = nuclearLive ? "Locked while Nuclear Mode runs" : `Remove ${host}`;
    if (nuclearLive) {
      remove.textContent = "🔒";
      remove.disabled = true;
    }
    remove.onclick = async () => {
      if (nuclearLive) return toast("Locked while Nuclear Mode runs");
      if (!(await confirmLoosen(host))) return;
      await chrome.storage.local.set({
        blockedSites: state.blockedSites.filter((site) => site !== host),
      });
      void paintSettings();
    };
    chip.append(remove);
    list.append(chip);
  });

  const snap = await chrome.runtime.sendMessage({ type: "limits.snapshot" }).catch(() => null);
  const locks = snap?.locks || {};
  const anyLock = Object.keys(locks).length > 0;
  $("#resetTime").value = snap?.resetTime || "23:59";
  $("#resetTime").disabled = anyLock;
  $("#resetSave").disabled = anyLock;
  $("#limitsEnabled").disabled = anyLock;
  const strict = await chrome.runtime.sendMessage({ type: "strict.status" }).catch(() => null);
  const notes = [];
  if (anyLock)
    notes.push(
      `🔒 ${Object.keys(locks).join(", ")} locked until reset, limits and reset time can't change.`,
    );
  if (strict?.incognito === false)
    notes.push(
      `⚠️ Incognito is an escape hatch: ${typeof browser !== "undefined" ? "open about:addons → StudyPilot → turn on “Run in Private Windows”" : "open chrome://extensions → StudyPilot → Details → turn on “Allow in Incognito”"}.`,
    );
  $("#strictPanel").textContent = notes.join(" ");
  const limits = $("#limitList");
  limits.innerHTML = "";
  const entries = Object.entries(state.dailyLimits);
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "settings-copy";
    empty.textContent = "No daily limits yet.";
    limits.append(empty);
  }
  entries.forEach(([host, minutes]) => {
    const row = document.createElement("div");
    row.className = "limit";
    const name = document.createElement("strong");
    name.textContent = host;
    const amount = document.createElement("span");
    const value = Number(minutes);
    amount.textContent = value >= 60 ? `${Math.floor(value / 60)}h ${value % 60}m` : `${value} min`;
    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.title = `Remove ${host} limit`;
    if (locks[host]) {
      remove.textContent = "🔒";
      remove.title = "Locked until the daily reset";
      remove.disabled = true;
    }
    remove.onclick = async () => {
      if (!(await confirmLoosen(`${host} limit`))) return;
      const result = await chrome.runtime.sendMessage({ type: "limits.remove", host });
      if (!result?.ok) toast("Locked until the daily reset");
      else await persistSettings({ quiet: true });
      void paintSettings();
    };
    row.append(name, amount, remove);
    limits.append(row);
  });
}

function readToggles() {
  return {
    guardEnabled: $("#guardEnabled").checked,
    notificationsEnabled: $("#notificationsEnabled").checked,
    limitsEnabled: $("#limitsEnabled").checked,
    instagramFocus: $("#instagramFocus").checked,
    youtubeFocus: $("#youtubeFocus").checked,
  };
}

async function persistSettings({ quiet = false } = {}) {
  const next = readToggles();
  const nextClean = readCleanToggles();
  const focusMode = $("#focusMode").value;
  settings = next;
  cleanSettings = nextClean;
  await chrome.storage.local.set({ focusMode, [CLEAN_KEY]: nextClean, ...next });
  chrome.runtime.sendMessage({ type: "settings.changed" });
  void paintNuclear();

  const state = await chrome.storage.local.get({ blockedSites: DEFAULT_BLOCKED, dailyLimits: {} });
  const siteFocus = await chrome.storage.local.get(
    Object.fromEntries(SITE_FOCUS_KEYS.map((key) => [key, key === "redditFocus"])),
  );
  const prefs = {
    ...(profile?.planner_prefs || {}),
    blockedSites: state.blockedSites,
    distractionMode: focusMode,
    autoPauseDistractions: focusMode !== "off" && next.guardEnabled,
    dailySiteLimits: state.dailyLimits,
    cleanBrowsing: nextClean,
    extensionSettings: {
      ...(profile?.planner_prefs?.extensionSettings || {}),
      ...siteFocus,
      ...next,
    },
    limitResetTime: (await chrome.storage.local.get({ resetTime: "23:59" })).resetTime,
  };
  const saved = await patchProfile({ planner_prefs: prefs }).catch(() => null);
  if (saved === null) {
    if (!quiet) toast("Saved on this device, could not sync to your account");
    return false;
  }
  if (profile) profile.planner_prefs = prefs;
  return true;
}

async function onToggleChanged(id) {
  const labels = {
    guardEnabled: "Distraction guard",
    notificationsEnabled: "Notifications",
    limitsEnabled: "Daily limits",
    instagramFocus: "Instagram cleanser",
    youtubeFocus: "YouTube study mode",
    cleanHideHome: "Hide home page",
    cleanHideTrending: "Hide trending / explore",
    cleanHideRecommendations: "Hide recommendations",
    cleanHideComments: "Hide comments",
    cleanHideEndCredits: "Hide end screen & next cards",
    cleanYoutubeBlackAndWhite: "YouTube black & white",
  };
  const on = $(`#${id}`)?.checked;
  const synced = await persistSettings({ quiet: true });
  toast(`${labels[id] || "Setting"} ${on ? "on" : "off"}${synced ? "" : " (this device only)"}`);
}

async function saveSettings() {
  await persistSettings();
  show("#appView");
  toast("Focus settings saved");
}

/* ------------------------------------------------------------ sign-in UX */

function openConnectTab(provider) {
  const url = `${APP_ORIGIN}/connect-extension${provider ? `?provider=${provider}` : ""}`;
  chrome.tabs.create({ url });
  $("#handoffNote").classList.remove("hidden");
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.authSession) return;
  if (!changes.authSession.newValue) {
    session = null;
    profile = null;
    timer = null;
    show("#loginView");
    return;
  }
  if (session) return;
  session = changes.authSession.newValue;
  loadProfile().catch((error) => toast(error.message));
});

/* ----------------------------------------------------------------- boot */

async function boot() {
  const stored = await chrome.storage.local.get("authSession");
  session = stored.authSession || null;
  if (session) {
    try {
      if ((session.expires_at || 0) * 1000 < Date.now() + 30_000) await refreshSession();
      await loadProfile();
    } catch {
      session = null;
      await chrome.storage.local.remove("authSession");
      show("#loginView");
    }
  } else {
    show("#loginView");
  }
  setInterval(() => {
    if (!session) return;
    paintTimer();
    void paintNuclear();
    void paintPomodoro();
  }, 1000);
  setInterval(() => void refreshTimerFromAccount(), 5000);
  setInterval(() => {
    if (session) void paintUsage();
  }, 15000);
}

/* -------------------------------------------------------------- wiring */

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#loginError").textContent = "";
  $("#loginButton").disabled = true;
  try {
    await login($("#email").value, $("#password").value);
    await loadProfile();
  } catch (error) {
    $("#loginError").textContent = error.message;
  } finally {
    $("#loginButton").disabled = false;
  }
});
$("#togglePassword").onclick = () => {
  const input = $("#password");
  const reveal = input.type === "password";
  input.type = reveal ? "text" : "password";
  $("#togglePassword").style.opacity = reveal ? "1" : ".55";
  $("#togglePassword").setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  input.focus();
};
$("#googleSignIn").onclick = () => openConnectTab("google");
$("#browserSignIn").onclick = () => openConnectTab("");
$("#forgotPassword").onclick = () =>
  chrome.tabs.create({ url: `${APP_ORIGIN}/?reset=1#get-started` });
$("#openHome").onclick = () => chrome.tabs.create({ url: `${APP_ORIGIN}/#get-started` });
$("#settingsButton").onclick = () => {
  if (!session) {
    toast("Sign in first");
    return;
  }
  show("#settingsView");
  void Promise.resolve(paintSettings()).then(applySessionLock);
};

async function applySessionLock() {
  const [nuke, pomo] = await Promise.all([
    chrome.runtime.sendMessage({ type: "nuclear.status" }).catch(() => null),
    chrome.runtime.sendMessage({ type: "pomodoro.status" }).catch(() => null),
  ]);
  const until = Math.max(
    nuke?.active ? Number(nuke.until || nuke.endsAt || 0) : 0,
    pomo?.phase === "work" ? Number(pomo.endsAt || 0) : 0,
  );
  const view = $("#settingsView");
  view.querySelector(".session-lock")?.remove();
  const locked = until > Date.now() || nuke?.active;
  view.querySelectorAll("input, select, button:not(.back)").forEach((el) => {
    el.disabled = Boolean(locked) || el.disabled;
  });
  if (!locked) return;
  const box = document.createElement("div");
  box.className = "session-lock";
  const t = document.createElement("strong");
  t.textContent = "🔒 Locked while you focus";
  const s = document.createElement("small");
  const paint = () => {
    const left = Math.max(0, until - Date.now());
    s.textContent = left
      ? `Settings unlock in ${Math.floor(left / 60000)}m ${Math.floor((left % 60000) / 1000)}s`
      : "Session ending…";
  };
  paint();
  const iv = setInterval(() => {
    if (!document.body.contains(box)) return clearInterval(iv);
    paint();
    if (until && Date.now() > until) {
      clearInterval(iv);
      location.reload();
    }
  }, 1000);
  box.append(t, s);
  view.querySelector(".view-title").after(box);
}

$(".back").onclick = () => show("#appView");

const PROTECTIVE = {
  guardEnabled: "the distraction guard",
  limitsEnabled: "daily limits",
  instagramFocus: "the Instagram cleanser",
  youtubeFocus: "YouTube study mode",
  cleanHideHome: "hiding the home page",
  cleanHideTrending: "hiding trending and explore",
  cleanHideRecommendations: "hiding recommendations",
  cleanHideComments: "hiding comments",
  cleanHideEndCredits: "hiding end screen and next cards",
};

Object.keys(PROTECTIVE).forEach((id) => {
  $(`#${id}`)?.addEventListener(
    "change",
    async (event) => {
      const el = $(`#${id}`);
      if (el.checked || el.dataset.unlocked === "1") {
        el.dataset.unlocked = "";
        return;
      }
      event.stopImmediatePropagation();
      el.checked = true;
      if (await confirmLoosen(PROTECTIVE[id])) {
        el.dataset.unlocked = "1";
        el.checked = false;
        el.dispatchEvent(new Event("change"));
      }
    },
    { capture: true },
  );
});

[
  "guardEnabled",
  "notificationsEnabled",
  "limitsEnabled",
  "instagramFocus",
  "youtubeFocus",
  "cleanHideHome",
  "cleanHideTrending",
  "cleanHideRecommendations",
  "cleanHideComments",
  "cleanHideEndCredits",
  "cleanYoutubeBlackAndWhite",
].forEach((id) => {
  const el = $(`#${id}`);
  if (!el) return;
  el.onchange = () => {
    if (id === "guardEnabled") $("#focusMode").disabled = !$("#guardEnabled").checked;
    if (id === "limitsEnabled" && $("#limitsEnabled").checked) {
      chrome.permissions.request({ origins: ["<all_urls>"] }).catch(() => false);
    }
    onToggleChanged(id).catch((error) => toast(error.message));
  };
});

if ($("#focusMode")) $("#focusMode").onchange = () => void persistSettings({ quiet: true });
$("#timerStart").onclick = () => startTimer();
$("#timerPause").onclick = () => pauseTimer();
$("#timerSave").onclick = () => saveTimer();
$("#timerReset").onclick = () => resetTimer();
document.querySelectorAll(".pomo[data-work]").forEach((button) => {
  button.onclick = async () => {
    const result = await chrome.runtime.sendMessage({
      type: "pomodoro.start",
      work: Number(button.dataset.work),
      brk: Number(button.dataset.brk),
    });
    if (!result?.ok) return toast("Could not start focus cycle");
    toast(`${result.work}/${result.brk} focus cycle started`);
    void paintPomodoro();
  };
});
$("#pomoStop").onclick = async () => {
  await chrome.runtime.sendMessage({ type: "pomodoro.stop" });
  void paintPomodoro();
};
document.querySelectorAll("[data-path]").forEach((button) => {
  button.onclick = () => chrome.tabs.create({ url: APP_ORIGIN + button.dataset.path });
});
document.querySelectorAll(".duration").forEach((button) => {
  button.onclick = () => {
    document.querySelectorAll(".duration").forEach((node) => node.classList.remove("active"));
    button.classList.add("active");
    selectedMinutes = Number(button.dataset.minutes);
    $("#customMinutes").value = "";
  };
});
$("#customMinutes").oninput = () =>
  document.querySelectorAll(".duration").forEach((node) => node.classList.remove("active"));

$("#nuclearStart").onclick = () => {
  $("#studyContractInput").value = "";
  $("#nuclearConfirmInput").value = "";
  $("#warningConfirm").disabled = true;
  $("#warningText").textContent =
    `Your distracting sites will be locked for ${chosenMinutes()} minutes. You cannot end this session from StudyPilot.`;
  $("#popupShell").classList.add("blurred");
  $("#warningDialog").showModal();
  $("#studyContractInput").focus();
};
$("#studyContractInput").addEventListener("input", syncNuclearConfirmState);
$("#nuclearConfirmInput").addEventListener("input", syncNuclearConfirmState);
$("#warningCancel").onclick = () => closeNuclearDialog();
$("#warningDialog").addEventListener("cancel", () => closeNuclearDialog());
$("#warningConfirm").onclick = () => startNuclear();

$("#siteAdd").onclick = async () => {
  const host = cleanHost($("#siteInput").value);
  if (!host) return;
  const state = await chrome.storage.local.get({ blockedSites: DEFAULT_BLOCKED });
  await chrome.storage.local.set({ blockedSites: [...new Set([...state.blockedSites, host])] });
  await persistSettings({ quiet: true });
  $("#siteInput").value = "";
  void paintSettings();
};
$("#limitAdd").onclick = async () => {
  const host = cleanHost($("#limitSite").value);
  const minutes = Math.min(1440, Math.max(1, Math.round(Number($("#limitMinutes").value) || 0)));
  if (!host || !minutes) return;
  const result = await chrome.runtime.sendMessage({ type: "limits.set", host, minutes });
  if (!result?.ok) {
    toast(
      result?.reason === "locked"
        ? "That site is locked until the daily reset"
        : "Could not set limit",
    );
    return;
  }
  await persistSettings({ quiet: true });
  $("#limitSite").value = "";
  $("#limitMinutes").value = "";
  void paintSettings();
};
$("#resetSave").onclick = async () => {
  const result = await chrome.runtime.sendMessage({
    type: "reset.set",
    value: $("#resetTime").value,
  });
  if (!result?.ok)
    return toast(result?.reason === "locked" ? "Locked until the daily reset" : "Invalid time");
  await persistSettings({ quiet: true });
  toast("Daily reset updated");
};
$("#settingsSave").onclick = () => saveSettings().catch((error) => toast(error.message));
$("#signOut").onclick = async () => {
  await chrome.storage.local.remove("authSession");
  session = null;
  profile = null;
  timer = null;
  $("#identity").textContent = "Focus extension";
  show("#loginView");
};

boot().catch((error) => {
  show("#loginView");
  $("#loginError").textContent = error.message;
});
