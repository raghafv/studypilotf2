const CFG = globalThis.STUDYPILOT_CONFIG;
const $ = (s) => document.querySelector(s);

let use24h = false;
function tick() {
  const now = new Date();
  const time = now
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    .replace(/\s*(AM|PM)/i, "");
  $("#clock").textContent = use24h
    ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
    : time;
}
tick();
setInterval(tick, 10_000);

async function api(path, retry = true, init = {}) {
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.access_token) return null;
  const r = await fetch(`${CFG.url}${path}`, { ...init, headers: { apikey: CFG.publishableKey, Authorization: `Bearer ${s.access_token}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 401 && retry && s.refresh_token) {
    const f = await fetch(`${CFG.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: CFG.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!f.ok) return null;
    await chrome.storage.local.set({ authSession: await f.json() });
    return api(path, false, init);
  }
  if (!r.ok) return null;
  const txt = await r.text();
  return txt ? JSON.parse(txt) : true;
}

const fmt = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; };
const mmss = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")) + `:${String(s).padStart(2, "0")}`; };

function paint(d) {
  if (!d) return;
  if (d.exam) {
    $("#examDays").textContent = `${d.exam.days}d`;
    $("#examName").textContent = d.exam.name;
    $("#examDate").textContent = d.exam.dateLabel + (d.exam.tentative ? " · tentative" : "");
  }
  $("#studied").textContent = fmt(d.studied);
  $("#goal").textContent = `of ${fmt(d.goal)}`;
  $("#ringFill").style.strokeDashoffset = String(326.7 * (1 - Math.min(1, d.studied / d.goal)));
  paintHabits(d.habits || []);
  paintTasks(d.tasks || []);
}

async function uidOf() { const { authSession: s } = await chrome.storage.local.get("authSession"); return s?.user?.id || null; }

let taskList = [];
function paintTasks(tasks) {
  taskList = tasks;
  const list = $("#tasks");
  const rows = tasks.map((t, i) => {
    const li = document.createElement("li"); li.className = "task";
    const box = document.createElement("button"); box.className = "check"; box.type = "button"; box.title = "Mark done"; box.textContent = "";
    box.addEventListener("click", () => taskAction(i, "done"));
    const title = document.createElement("span"); title.className = "editable"; title.textContent = t.title; title.title = "Click to edit";
    title.addEventListener("click", () => editTask(i, title));
    const meta = document.createElement("small"); meta.textContent = t.meta || "";
    const del = document.createElement("button"); del.className = "del"; del.type = "button"; del.title = "Delete"; del.textContent = "×";
    del.addEventListener("click", () => taskAction(i, "delete"));
    li.append(box, title, meta, del); return li;
  });
  const add = document.createElement("li"); add.className = "task add";
  const form = document.createElement("form");
  const input = document.createElement("input"); input.className = "inline-edit"; input.placeholder = "+ Add a task"; input.maxLength = 120;
  form.append(input);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const v = input.value.trim(); if (v) await addTask(v); });
  add.append(form);
  list.replaceChildren(...rows, add);
}

async function saveTasksCache() {
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache) await chrome.storage.local.set({ newtabCache: { ...newtabCache, tasks: taskList } });
}
async function addTask(title) {
  const uid = await uidOf(); if (!uid) { $("#note").textContent = "Sign in to the extension to add tasks."; return; }
  const rows = await api(`/rest/v1/assignments`, true, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid, title, subject: "General", done: false }) });
  if (!rows) { $("#note").textContent = "Couldn't add that task."; return; }
  const r = Array.isArray(rows) ? rows[0] : rows;
  taskList = [...taskList, { id: r.id, title: r.title, meta: r.subject }];
  paintTasks(taskList); await saveTasksCache();
}
async function taskAction(i, kind) {
  const t = taskList[i]; if (!t?.id) return;
  const q = `/rest/v1/assignments?id=eq.${encodeURIComponent(t.id)}`;
  const ok = kind === "delete"
    ? await api(q, true, { method: "DELETE" })
    : await api(q, true, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ done: true }) });
  if (!ok) { $("#note").textContent = "Couldn't update that task."; return; }
  taskList = taskList.filter((_, j) => j !== i);
  paintTasks(taskList); await saveTasksCache();
}
function editTask(i, span) {
  const t = taskList[i]; if (!t) return;
  const input = document.createElement("input"); input.className = "inline-edit"; input.value = t.title; input.maxLength = 120;
  span.replaceWith(input); input.focus();
  let done = false;
  const commit = async (save) => {
    if (done) return; done = true;
    const v = input.value.trim();
    if (save && v && v !== t.title && t.id) {
      const ok = await api(`/rest/v1/assignments?id=eq.${encodeURIComponent(t.id)}`, true, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ title: v }) });
      if (ok) { t.title = v; await saveTasksCache(); }
    }
    paintTasks(taskList);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") commit(true); if (e.key === "Escape") commit(false); });
  input.addEventListener("blur", () => commit(true));
}

async function load() {
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  paint(newtabCache);
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.user?.id) { $("#note").textContent = "Sign in to the StudyPilot extension to see your plan here."; return; }
  const uid = encodeURIComponent(s.user.id);
  const day = new Date().toLocaleDateString("en-CA");
  try {
    const since = new Date(Date.now() - 60 * 86_400_000).toLocaleDateString("en-CA");
    const [profiles, sessions, tasks, exams, habits, logs] = await Promise.all([
      api(`/rest/v1/profiles?id=eq.${uid}&select=name,tracked_exams,planner_prefs`),
      api(`/rest/v1/study_sessions?user_id=eq.${uid}&day=eq.${day}&select=seconds`),
      api(`/rest/v1/assignments?user_id=eq.${uid}&done=eq.false&select=id,title,subject,due_date&order=due_date.asc.nullslast&limit=5`),
      fetch(`${CFG.appOrigin}/api/public/exams`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      api(`/rest/v1/habits?user_id=eq.${uid}&archived=eq.false&select=id,name,icon,target,mode&order=sort_order.asc&limit=8`),
      api(`/rest/v1/habit_logs?user_id=eq.${uid}&day=gte.${since}&select=habit_id,day,done`),
    ]);
    const p = profiles?.[0] || {};
    const ids = Array.isArray(p.tracked_exams) ? p.tracked_exams : [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const next = exams.filter((e) => ids.includes(e.id) && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
      .map((e) => ({ ...e, at: new Date(`${e.date}T00:00:00`) })).filter((e) => e.at >= today).sort((a, b) => a.at - b.at)[0];
    const goalHours = Number(p.planner_prefs?.dailyGoalHours || p.planner_prefs?.hoursPerDay) || 4;
    const data = {
      name: p.name || "",
      exam: next ? { name: next.name, days: Math.ceil((next.at - today) / 86_400_000), tentative: next.tentative, dateLabel: next.at.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) } : null,
      studied: (sessions || []).reduce((t, r) => t + Number(r.seconds || 0), 0),
      goal: goalHours * 3600,
      habits: (habits || []).map((h) => ({ ...h, ...habitStats(h.id, logs || [], day) })),
      tasks: (tasks || []).map((t) => ({ id: t.id, title: t.title, meta: t.due_date ? new Date(`${t.due_date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : t.subject })),
    };
    data.syncedAt = new Date().toISOString();
    paint(data);
    await chrome.storage.local.set({ newtabCache: data });
  } catch {
    $("#note").textContent = "Offline, showing your last saved plan.";
  }
}
void load();

/* ------------------------------------------------ session sounds (Web Audio, no files) */
let soundOn = true;
let actx = null;
function tone(freq, dur = 0.05, type = "sine", vol = 0.06) {
  if (!soundOn) return;
  actx ||= new AudioContext();
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
  o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}
const click = () => { tone(1800, 0.025, "square", 0.025); tone(900, 0.04, "sine", 0.04); };
const chime = () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.5, "sine", 0.05), i * 120));
chrome.storage.local.get({ newtabSound: true }).then(({ newtabSound }) => { soundOn = newtabSound; });
document.addEventListener("pointerdown", (e) => { if (e.target.closest("button, a, .chip")) click(); });

/* ------------------------------------------------ app links */
document.querySelectorAll("[data-path]").forEach((a) => { a.href = `${CFG.appOrigin}${a.dataset.path}`; });

/* ------------------------------------------------ habits */
function habitStats(id, logs, day) {
  const done = new Set(logs.filter((l) => l.habit_id === id && l.done).map((l) => l.day));
  let streak = 0; const d = new Date();
  if (!done.has(day)) d.setDate(d.getDate() - 1);
  while (done.has(d.toLocaleDateString("en-CA"))) { streak++; d.setDate(d.getDate() - 1); }
  return { doneToday: done.has(day), streak };
}
let habitList = [];
function paintHabits(list) {
  habitList = list;
  const ul = $("#habits");
  if (!list.length) return;
  $("#habitCount").textContent = `${list.filter((h) => h.doneToday).length}/${list.length}`;
  ul.replaceChildren(...list.map((h) => {
    const li = document.createElement("li");
    const b = document.createElement("button"); b.type = "button"; b.className = `habit${h.doneToday ? " done" : ""}`;
    const check = document.createElement("span"); check.className = "check"; check.textContent = h.doneToday ? "✓" : "";
    const name = document.createElement("span"); name.className = "hname"; name.textContent = `${h.icon || ""} ${h.name}`.trim();
    const st = document.createElement("small"); st.textContent = h.streak ? `🔥 ${h.streak}` : "";
    b.append(check, name, st);
    b.addEventListener("click", () => toggleHabit(h));
    li.append(b); return li;
  }));
}
async function toggleHabit(h) {
  const day = new Date().toLocaleDateString("en-CA");
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.user?.id) return;
  const next = !h.doneToday;
  h.doneToday = next; h.streak = Math.max(0, h.streak + (next ? 1 : -1));
  paintHabits(habitList); if (next) chime();
  const ok = await api(`/rest/v1/habit_logs?on_conflict=habit_id,day`, true, {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ habit_id: h.id, user_id: s.user.id, day, done: next, value: next ? Number(h.target) || 1 : 0 }),
  });
  if (!ok) { $("#note").textContent = "Couldn't save that habit, check your connection."; void load(); return; }
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache) await chrome.storage.local.set({ newtabCache: { ...newtabCache, habits: habitList } });
}

/* ------------------------------------------------ drawer & scratchpad */
const drawer = $("#drawer");
const scrim = $("#scrim");

$("#openDrawer")?.addEventListener("click", () => {
  drawer?.classList.add("open");
  scrim?.classList.remove("hidden");
});

$("#closeDrawer")?.addEventListener("click", () => {
  drawer?.classList.remove("open");
  scrim?.classList.add("hidden");
});

scrim?.addEventListener("click", () => {
  drawer?.classList.remove("open");
  scrim?.classList.add("hidden");
});

/* Wallpaper rotation */
const wallpapers = ["1.jpg", "2.jpg", "3.jpg", "4.jpg"];
const wallpaperCredits = [
  "Bosco Nordio, Italy",
  "Mount Rainier, Washington",
  "Swiss Alps, Switzerland",
  "Lake Bled, Slovenia",
];
const wallpaperDetails = [
  {
    title: "Bosco Nordio",
    author: "View on Wikipedia",
    url: "https://en.wikipedia.org/wiki/Bosco_Nordio",
  },
  {
    title: "Mount Rainier",
    author: "View on Wikipedia",
    url: "https://en.wikipedia.org/wiki/Mount_Rainier",
  },
  {
    title: "Swiss Alps",
    author: "View on Wikipedia",
    url: "https://en.wikipedia.org/wiki/Swiss_Alps",
  },
  {
    title: "Lake Bled",
    author: "View on Wikipedia",
    url: "https://en.wikipedia.org/wiki/Lake_Bled",
  },
];
const PHOTO_FAVORITE_KEY = "studypilot_favorite_wallpaper";
let photoMenuState = { favoriteWallpaper: -1 };
const wallpaperLayers = [$("#bgA"), $("#bgB")];
let currentWp = 0, activeWpLayer = 0, wpTimer = 0, wpRequest = 0, wpAuto = true;
const WALLPAPER_INTERVAL_MS = 25_000;

function scheduleWallpaper() {
  clearTimeout(wpTimer);
  if (!wpAuto || document.visibilityState !== "visible") return;
  wpTimer = setTimeout(() => setWallpaper(currentWp + 1), WALLPAPER_INTERVAL_MS);
}

function paintPhotoCredit() {
  const credit = $("#photoCreditText");
  if (credit) credit.textContent = wallpaperCredits[currentWp];
  const details = wallpaperDetails[currentWp];
  $("#photoTitle").textContent = details.title;
  $("#photoAuthor").textContent = details.author;
  $("#photoAuthor").href = details.url;
  const { favoriteWallpaper = -1 } = photoMenuState;
  $("#favoritePhoto").setAttribute("aria-pressed", String(favoriteWallpaper === currentWp));
  $("#favoritePhoto span").textContent =
    favoriteWallpaper === currentWp ? "Favorited" : "Favorite photo";
}

function setWallpaper(idx, instant = false) {
  if (!wallpaperLayers.every(Boolean)) return;
  const nextWp = (idx + wallpapers.length) % wallpapers.length;
  const request = ++wpRequest;
  const img = new Image();
  img.onload = () => {
    if (request !== wpRequest) return;
    const incoming = instant ? wallpaperLayers[0] : wallpaperLayers[1 - activeWpLayer];
    const outgoing = instant ? wallpaperLayers[1] : wallpaperLayers[activeWpLayer];
    incoming.style.backgroundImage = `url("wallpapers/${wallpapers[nextWp]}")`;
    incoming.classList.add("is-active");
    if (instant) {
      outgoing.classList.remove("is-active");
      activeWpLayer = 0;
    } else {
      outgoing.classList.remove("is-active");
      activeWpLayer = 1 - activeWpLayer;
    }
    currentWp = nextWp;
    paintPhotoCredit();
    scheduleWallpaper();
  };
  img.src = `wallpapers/${wallpapers[nextWp]}`;
}

document.addEventListener("keydown", (e) => {
  const target = e.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) return;
  if (e.key === "ArrowLeft") { e.preventDefault(); setWallpaper(currentWp - 1); }
  if (e.key === "ArrowRight") { e.preventDefault(); setWallpaper(currentWp + 1); }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") scheduleWallpaper();
  else clearTimeout(wpTimer);
});
setWallpaper(Math.floor(Math.random() * wallpapers.length), true);

function setPhotoMenu(open) {
  $("#photoMenu").classList.toggle("open", open);
  $("#photoMenu").setAttribute("aria-hidden", String(!open));
  $("#photoCredit").setAttribute("aria-expanded", String(open));
}
$("#photoCredit").addEventListener("click", () => setPhotoMenu(!$("#photoMenu").classList.contains("open")));
$("#favoritePhoto").addEventListener("click", async () => {
  photoMenuState.favoriteWallpaper = photoMenuState.favoriteWallpaper === currentWp ? -1 : currentWp;
  await chrome.storage.local.set({ [PHOTO_FAVORITE_KEY]: photoMenuState.favoriteWallpaper });
  paintPhotoCredit();
});
$("#skipPhoto").addEventListener("click", () => {
  setPhotoMenu(false);
  setWallpaper(currentWp + 1);
});
$("#photoSettings").addEventListener("click", () => {
  setPhotoMenu(false);
  openSettings();
});
chrome.storage.local.get({ [PHOTO_FAVORITE_KEY]: -1 }).then((saved) => {
  photoMenuState.favoriteWallpaper = Number(saved[PHOTO_FAVORITE_KEY]);
  if (!Number.isInteger(photoMenuState.favoriteWallpaper)) photoMenuState.favoriteWallpaper = -1;
  paintPhotoCredit();
});

/* ------------------------------------------------ greeting, daily goal, search, and focus summary */
const GOAL_KEY = "studypilot_daily_goal";
const GREETING_KEY = "studypilot_greeting";
const ENGINE_KEY = "studypilot_search_engine";
const SEARCH_ENGINES = {
  brave: "https://search.brave.com/search?q=",
  google: "https://www.google.com/search?q=",
  duckduckgo: "https://duckduckgo.com/?q=",
};
const todayKey = () => new Date().toLocaleDateString("en-CA");
let searchEngine = "brave";
let todayGoal = null;
let savedGreeting = "Live what you love.";

$("#greeting").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("#greeting").blur();
  } else if (e.key === "Escape") {
    e.preventDefault();
    $("#greeting").textContent = savedGreeting;
    $("#greeting").blur();
  }
});
$("#greeting").addEventListener("blur", async () => {
  savedGreeting = $("#greeting").textContent.trim() || "Live what you love.";
  $("#greeting").textContent = savedGreeting;
  await chrome.storage.local.set({ [GREETING_KEY]: savedGreeting });
});
$("#dailyGoalForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#dailyGoalInput").value.trim();
  if (!text) return;
  todayGoal = { day: todayKey(), text, done: false };
  await chrome.storage.local.set({ [GOAL_KEY]: todayGoal });
});

function setSearchOpen(open) {
  $("#searchPopover").classList.toggle("open", open);
  $("#searchPopover").setAttribute("aria-hidden", String(!open));
  $("#searchBtn").setAttribute("aria-expanded", String(open));
  if (open) $("#searchQuery").focus();
}
$("#searchBtn").addEventListener("click", () => {
  const open = !$("#searchPopover").classList.contains("open");
  if (open) setTopPopover(null);
  setSearchOpen(open);
});
$("#searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const query = $("#searchQuery").value.trim();
  if (query) location.href = `${SEARCH_ENGINES[searchEngine]}${encodeURIComponent(query)}`;
});

function paintFocusTime(seconds) {
  $("#focusTime").textContent = `${Math.round((Number(seconds) || 0) / 60)}m`;
}
chrome.storage.local
  .get(["todayFocusSeconds", GOAL_KEY, GREETING_KEY, ENGINE_KEY])
  .then((saved) => {
    paintFocusTime(saved.todayFocusSeconds);
    todayGoal = saved[GOAL_KEY];
    if (todayGoal?.day === todayKey()) $("#dailyGoalInput").value = todayGoal.text || "";
    savedGreeting = saved[GREETING_KEY] || "Live what you love.";
    $("#greeting").textContent = savedGreeting;
    searchEngine = Object.hasOwn(SEARCH_ENGINES, saved[ENGINE_KEY]) ? saved[ENGINE_KEY] : "brave";
    paintSearchDisplay();
  });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.todayFocusSeconds)
    paintFocusTime(changes.todayFocusSeconds.newValue);
});

/* Weather is cached locally; geolocation is only used to request the current forecast. */
const WEATHER_CACHE_KEY = "studypilot_weather_cache";
const WEATHER_CACHE_MS = 30 * 60 * 1000;
const weatherLabel = (code) => {
  if (code === 0) return "Clear";
  if (code === 1 || code === 2 || code === 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 67) return "Drizzle";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 95) return "Thunderstorms";
  return "Weather";
};
function paintWeather(weather) {
  if (!weather) return;
  $("#weatherTemp").textContent = `${Math.round(weather.temperature)}°`;
  $("#weatherCity").textContent = weather.city || "Your location";
  $("#weatherIcon").setAttribute("aria-label", weatherLabel(weather.code));
}
async function updateWeather() {
  const cached = await chrome.storage.local.get(WEATHER_CACHE_KEY);
  const weatherCache = cached[WEATHER_CACHE_KEY];
  if (weatherCache?.savedAt && Date.now() - weatherCache.savedAt < WEATHER_CACHE_MS) {
    paintWeather(weatherCache);
    return;
  }
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: String(coords.latitude),
      longitude: String(coords.longitude),
      current: "temperature_2m,weather_code",
      timezone: "auto",
    }).toString();
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Weather request failed: ${response.status}`);
      const data = await response.json();
      const current = data.current;
      if (!current || !Number.isFinite(current.temperature_2m) || !Number.isFinite(current.weather_code)) {
        throw new Error("Weather response is missing current conditions.");
      }
      const weather = {
        temperature: current.temperature_2m,
        code: current.weather_code,
        city: data.timezone?.split("/").pop()?.replaceAll("_", " ") || "Your location",
        savedAt: Date.now(),
      };
      paintWeather(weather);
      await chrome.storage.local.set({ [WEATHER_CACHE_KEY]: weather });
    } catch (error) {
      console.warn("Couldn't update local weather.", error);
    }
  }, (error) => {
    console.info("Weather location is unavailable.", error.message);
  }, { maximumAge: WEATHER_CACHE_MS, timeout: 8000 });
}
void updateWeather();

/* ------------------------------------------------ mode switcher */
$("#modeSeg").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mode]"); if (!b) return;
  const opening = !b.classList.contains("on");
  $("#modeSeg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", opening && x === b));
  document.querySelectorAll(".opts").forEach((o) => o.classList.add("hidden"));
  const panel = document.querySelector(`.opts[data-for="${b.dataset.mode}"]`);
  if (opening && panel) panel.classList.remove("hidden");
  $("#hwBackdrop").classList.toggle("hidden", !(opening && b.dataset.mode === "count"));
});
// Homework opens as a popup over the home page.
{ const s = document.querySelector(".hwset"); if (s) document.body.appendChild(s); }
const closeHw = () => {
  $("#hwBackdrop").classList.add("hidden");
  $(".hwset").classList.add("hidden");
  $("#nukeModal").classList.add("hidden");
  $("#modeSeg").querySelectorAll("button").forEach((button) => button.classList.remove("on"));
};
$("#hwClose").addEventListener("click", closeHw);
$("#hwBackdrop").addEventListener("click", closeHw);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#hwBackdrop").classList.contains("hidden")) closeHw(); });

/* ------------------------------------------------ homework set: question-by-question timer */
// state: { subject, qStart (ms|null), splits: [ms] } persisted so new tabs keep the run
let hw = { subject: "Physics", qStart: null, splits: [] };
const hms = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":"); };
const short = (ms) => { const t = Math.round(ms / 1000); const m = Math.floor(t / 60), s = t % 60; return m ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`; };
const saveHw = () => chrome.storage.local.set({ homeworkSet: hw });
function paintHw() {
  const n = hw.splits.length, running = Boolean(hw.qStart);
  document.querySelectorAll("#hwSubjects button").forEach((b) => { b.classList.toggle("on", b.dataset.sub === hw.subject); b.disabled = running || n > 0; });
  $("#hwQLabel").textContent = running ? "In progress" : `Question ${n + 1}`;
  $("#hwNext").textContent = running ? `Next question (Q${n + 2})` : n ? `Resume question ${n + 1}` : "Start question 1";
  $("#hwFinish").classList.toggle("hidden", !running && !n);
  $("#hwDone").textContent = n ? String(n) : running ? "In progress" : "0";
  $("#hwAvg").textContent = n ? short(hw.splits.reduce((a, b) => a + b, 0) / n) : "-";
  const fastIdx = n ? hw.splits.indexOf(Math.min(...hw.splits)) : -1;
  const slowIdx = n ? hw.splits.indexOf(Math.max(...hw.splits)) : -1;
  $("#hwFast").textContent = fastIdx >= 0 ? `Q${fastIdx + 1} · ${short(hw.splits[fastIdx])}` : "-";
  $("#hwSlow").textContent = slowIdx >= 0 ? `Q${slowIdx + 1} · ${short(hw.splits[slowIdx])}` : "-";
  $("#hwClock").textContent = hms(running ? Date.now() - hw.qStart : 0);
}
setInterval(() => { if (hw.qStart) $("#hwClock").textContent = hms(Date.now() - hw.qStart); }, 250);
$("#hwSubjects").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-sub]"); if (!b || b.disabled) return;
  hw.subject = b.dataset.sub; saveHw(); paintHw();
});
$("#hwNext").addEventListener("click", () => {
  if (hw.qStart) hw.splits.push(Date.now() - hw.qStart);
  hw.qStart = Date.now(); saveHw(); paintHw(); chime();
});
$("#hwFinish").addEventListener("click", async () => {
  if (hw.qStart) hw.splits.push(Date.now() - hw.qStart);
  const n = hw.splits.length, total = hw.splits.reduce((a, b) => a + b, 0);
  $("#note").textContent = n ? `${hw.subject} set complete: ${n} question${n === 1 ? "" : "s"} in ${Math.round(total / 60000)}m (avg ${short(total / n)}).` : "";
  if (n) {
    const entry = { subject: hw.subject, count: n, total, at: Date.now(), splits: [...hw.splits] };
    const { homeworkHistory = [] } = await chrome.storage.local.get("homeworkHistory");
    homeworkHistory.unshift(entry);
    await chrome.storage.local.set({ homeworkHistory: homeworkHistory.slice(0, 50) });
    paintHistory(homeworkHistory.slice(0, 50));
    if (total >= 1000) {
      const uid = await uidOf();
      if (uid) {
        const end = new Date(), start = new Date(end.getTime() - total);
        const ok = await api(`/rest/v1/study_sessions`, true, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: uid, day: end.toLocaleDateString("en-CA"), seconds: Math.round(total / 1000), subject: hw.subject, mode: "homework", started_at: start.toISOString(), ended_at: end.toISOString() }) }).catch(() => null);
        if (ok) void load();
      }
    }
    showSummary(entry);
  }
  const subject = hw.subject; hw = { subject, qStart: null, splits: [] }; saveHw(); paintHw();
});

/* Finished sets keep their numbers on screen until a new set starts. */
function showSummary(entry) {
  const splits = entry.splits || [];
  $("#hwCurrent").classList.add("hidden");
  $("#hwHistory").classList.add("hidden");
  document.querySelectorAll(".hw-tabs button").forEach((b) => {
    const on = b.dataset.hwTab === "summary";
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("#hwSummary").classList.remove("hidden");
  $("#hwSummarySubject").textContent = entry.subject;
  $("#hwSumCount").textContent = String(entry.count);
  $("#hwSumTotal").textContent = short(entry.total);
  $("#hwSumAvg").textContent = entry.count ? short(entry.total / entry.count) : "-";
  const fastest = splits.length ? splits.indexOf(Math.min(...splits)) : -1;
  const slowest = splits.length ? splits.indexOf(Math.max(...splits)) : -1;
  $("#hwSumFast").textContent = fastest >= 0 ? `Q${fastest + 1} · ${short(splits[fastest])}` : "-";
  $("#hwSumSlow").textContent = slowest >= 0 ? `Q${slowest + 1} · ${short(splits[slowest])}` : "-";
}

function showHwTab(tab) {
  document.querySelectorAll(".hw-tabs button").forEach((b) => {
    const on = b.dataset.hwTab === tab;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("#hwCurrent").classList.toggle("hidden", tab !== "current");
  $("#hwSummary").classList.toggle("hidden", tab !== "summary");
  $("#hwHistory").classList.toggle("hidden", tab !== "history");
}

document.querySelector(".hw-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-hw-tab]"); if (!b) return;
  showHwTab(b.dataset.hwTab === "history" ? "history" : "current");
});

let historyList = [];
function paintHistory(rows) {
  historyList = rows;
  const list = $("#hwHistoryList");
  if (!rows.length) {
    const empty = document.createElement("li");
    empty.className = "hw-history-empty";
    empty.textContent = "No completed sets yet.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...rows.map((entry) => {
    const li = document.createElement("li");
    li.className = "hw-history-row";
    const head = document.createElement("div");
    head.className = "hw-history-top";
    const subject = document.createElement("strong");
    subject.textContent = entry.subject;
    const when = document.createElement("small");
    when.textContent = new Date(entry.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: !use24h });
    head.append(subject, when);
    const meta = document.createElement("div");
    meta.className = "hw-history-meta";
    const avg = entry.count ? entry.total / entry.count : 0;
    meta.textContent = `${entry.count} question${entry.count === 1 ? "" : "s"} · ${short(entry.total)} · ${short(avg)} per question`;
    li.append(head, meta);
    return li;
  }));
}

$("#hwClearHistory").addEventListener("click", async () => {
  historyList = [];
  await chrome.storage.local.set({ homeworkHistory: [] });
  paintHistory([]);
});

$("#hwNewSet").addEventListener("click", () => {
  hw = { subject: hw.subject, qStart: null, splits: [] };
  saveHw(); paintHw();
  showHwTab("current");
  $("#hwNext").focus();
});
$("#hwSummaryClose").addEventListener("click", () => {
  closeHw();
});
chrome.storage.local.get({ homeworkSet: null, homeworkHistory: [] }).then(({ homeworkSet, homeworkHistory }) => {
  if (homeworkSet?.splits) hw = homeworkSet;
  paintHw();
  paintHistory(Array.isArray(homeworkHistory) ? homeworkHistory : []);
});

/* ------------------------------------------------ nuclear mode on home */
let nukeUntil = 0;
function paintNuke() {
  const live = nukeUntil > Date.now();
  $("#nukeHud").classList.toggle("hidden", !live);
  document.querySelectorAll(".nchip").forEach((c) => { c.disabled = live; c.style.opacity = live ? ".4" : ""; });
  if (live) $("#nukeLeft").textContent = mmss(nukeUntil - Date.now());
}
async function refreshNuke() {
  const s = await chrome.runtime.sendMessage({ type: "nuclear.status" }).catch(() => null);
  nukeUntil = Number(s?.until) || 0; paintNuke();
}
// Tap once to arm, tap again to lock. Native confirm() dialogs get swallowed on new tab pages.
let armed = null, armTimer = 0;
const nukeMsg = (t) => { const el = $("#nukeMsg"); if (el) el.textContent = t || ""; };
document.querySelectorAll(".nchip").forEach((b) => {
  b.dataset.label = b.textContent;
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    if (armed !== b) {
      document.querySelectorAll(".nchip").forEach((c) => { c.classList.remove("armed"); c.textContent = c.dataset.label; });
      armed = b; b.classList.add("armed"); b.textContent = "Tap to lock";
      nukeMsg(`Blocks your distraction list for ${b.dataset.label}. It can't be stopped.`);
      clearTimeout(armTimer);
      armTimer = setTimeout(() => { armed = null; b.classList.remove("armed"); b.textContent = b.dataset.label; nukeMsg(""); }, 4000);
      return;
    }
    clearTimeout(armTimer); armed = null; b.classList.remove("armed"); b.textContent = b.dataset.label;
    nukeMsg("Starting...");
    const r = await chrome.runtime.sendMessage({ type: "nuclear.start", minutes: Number(b.dataset.min) }).catch(() => null);
    if (!r || r.ok === false) {
      nukeMsg({ empty: "Add sites to your block list first.", active: "Nuclear Mode is already running.", rules: "Chrome refused the block rules. Reload the extension." }[r?.reason] || "Couldn't start. Reload the extension and try again.");
      return;
    }
    nukeMsg(""); chime(); nukeUntil = Number(r.until) || 0; paintNuke();
    $("#nukeModal").classList.add("hidden");
    $("#hwBackdrop").classList.add("hidden");
  });
});
chrome.storage.onChanged.addListener((c) => { if (c.nuclearUntil) { nukeUntil = Number(c.nuclearUntil.newValue) || 0; paintNuke(); } });
setInterval(paintNuke, 1000);
void refreshNuke();

/* ------------------------------------------------ floating frosted dock: habits & tasks */
const HABITS_KEY = "studypilot_habits";
const TASKS_KEY = "studypilot_tasks";
const dayKey = (d = new Date()) => d.toLocaleDateString("en-CA");
const yesterdayKey = () => dayKey(new Date(Date.now() - 86_400_000));

const DEFAULT_HABITS = ["Deep Work", "Revision", "Physical"].map((name) => ({ id: name.toLowerCase().replace(/\s+/g, "-"), name, doneToday: false, streak: 0, lastDay: null }));

let dockHabits = [];
let dockTasks = [];

// A streak only survives if the habit was last done yesterday or today.
function rolloverHabits(list) {
  const today = dayKey(), yest = yesterdayKey();
  return list.map((h) => {
    if (h.doneToday && h.lastDay === today) return h;
    const keep = h.lastDay === today || h.lastDay === yest;
    return { ...h, doneToday: false, streak: keep ? h.streak : 0 };
  });
}

const saveHabits = () => chrome.storage.local.set({ [HABITS_KEY]: dockHabits });
const saveTasks = () => chrome.storage.local.set({ [TASKS_KEY]: dockTasks });

const CHECK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const X_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

function paintDockHabits() {
  const done = dockHabits.filter((h) => h.doneToday).length;
  $("#habitDoneCount").textContent = `${done} of ${dockHabits.length} done`;
  $("#dockHabitList").replaceChildren(...dockHabits.map((h) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button"; b.className = `dock-habit${h.doneToday ? " done" : ""}`;
    b.setAttribute("aria-pressed", String(h.doneToday));
    const dot = document.createElement("span"); dot.className = "hdot"; dot.innerHTML = CHECK_SVG;
    const name = document.createElement("span"); name.className = "hname"; name.textContent = h.name;
    const st = document.createElement("span"); st.className = "streak"; st.textContent = `${h.streak} day streak`;
    b.append(dot, name, st);
    b.addEventListener("click", () => {
      h.doneToday = !h.doneToday;
      h.lastDay = dayKey();
      h.streak = h.doneToday ? h.streak + 1 : Math.max(0, h.streak - 1);
      if (h.doneToday) chime();
      saveHabits(); paintDockHabits();
    });
    li.append(b); return li;
  }));
}

function paintDockTasks() {
  const open = dockTasks.filter((t) => !t.done).length;
  $("#taskOpenCount").textContent = open ? `${open} open` : "all clear";
  $("#dockTaskEmpty").classList.toggle("hidden", dockTasks.length > 0);
  $("#dockTaskList").replaceChildren(...dockTasks.map((t) => {
    const li = document.createElement("li");
    li.className = `dock-task${t.done ? " done" : ""}`;
    const dot = document.createElement("button");
    dot.type = "button"; dot.className = "tdot"; dot.innerHTML = CHECK_SVG;
    dot.setAttribute("aria-label", t.done ? "Mark as not done" : "Mark as done");
    dot.addEventListener("click", () => { t.done = !t.done; saveTasks(); paintDockTasks(); });
    const name = document.createElement("span"); name.className = "tname"; name.textContent = t.title; name.title = t.title;
    const del = document.createElement("button");
    del.type = "button"; del.className = "tdel"; del.innerHTML = X_SVG; del.setAttribute("aria-label", "Delete task");
    del.addEventListener("click", () => { dockTasks = dockTasks.filter((x) => x !== t); saveTasks(); paintDockTasks(); });
    li.append(dot, name, del); return li;
  }));
}

$("#dockTaskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("#dockTaskInput");
  const title = input.value.trim();
  if (!title) return;
  dockTasks.push({ id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, done: false });
  input.value = "";
  saveTasks(); paintDockTasks();
});

const dockPops = { habits: { pop: $("#habitsPop"), btn: $("#dockHabits") }, tasks: { pop: $("#tasksPop"), btn: $("#dockTasks") } };
let openDock = null;

function setDockOpen(which) {
  openDock = which;
  for (const [key, { pop, btn }] of Object.entries(dockPops)) {
    const on = key === which;
    pop.classList.toggle("open", on);
    pop.classList.toggle("hidden-pop", which !== null && !on);
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-expanded", String(on));
  }
}

for (const [key, { btn }] of Object.entries(dockPops)) {
  btn.addEventListener("click", () => setDockOpen(openDock === key ? null : key));
}

document.addEventListener("pointerdown", (e) => {
  if (!openDock) return;
  if (e.target.closest(".dock-pop") || e.target.closest(".dock")) return;
  setDockOpen(null);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && openDock) { setDockOpen(null); e.stopPropagation(); }
}, true);

chrome.storage.local.get({ [HABITS_KEY]: DEFAULT_HABITS, [TASKS_KEY]: [] }).then((saved) => {
  dockHabits = rolloverHabits(Array.isArray(saved[HABITS_KEY]) ? saved[HABITS_KEY] : DEFAULT_HABITS);
  dockTasks = Array.isArray(saved[TASKS_KEY]) ? saved[TASKS_KEY] : [];
  saveHabits();
  paintDockHabits(); paintDockTasks();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[HABITS_KEY] && Array.isArray(changes[HABITS_KEY].newValue)) {
    dockHabits = changes[HABITS_KEY].newValue; paintDockHabits();
  }
  if (changes[TASKS_KEY] && Array.isArray(changes[TASKS_KEY].newValue)) {
    dockTasks = changes[TASKS_KEY].newValue; paintDockTasks();
  }
});

/* ------------------------------------------------ settings window */
const SETTINGS_PHRASE = "I choose to be distracted";
const LIMIT_KEY = "settingsDistractionLimits";
const CLEAN_KEY = "settingsCleanBrowsing";
const WALLPAPER_AUTO_KEY = "settingsWallpaperAutoRotate";
const CLOCK_24H_KEY = "settingsClock24h";
const CLEAN_DEFAULTS = { youtubeShorts: false, youtubeRecommendations: false, instagramExplore: false, redditStrict: false };
const DEFAULT_LIMIT_MINUTES = 30;
const LIMIT_STEP = { min: 15, max: 60, step: 15 };
const settingsLayer = $("#settingsLayer");

let distractionLimits = [];
let cleanBrowsing = { ...CLEAN_DEFAULTS };
let pendingChange = null; // { domain, kind: "remove" | "raise", minutes } waiting for the confirmation phrase
let settingsReturnFocus = null;

const isTypingTarget = (el) => el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"));
const saveLimits = () => chrome.storage.local.set({ [LIMIT_KEY]: distractionLimits });

function paintSettings() {
  renderLimits();
  paintCleanBrowsing();
  paintSearchDisplay();
  void paintAccount();
}

function openSettings() {
  if (!settingsLayer.classList.contains("hidden")) return;
  settingsReturnFocus = document.activeElement;
  paintSettings();
  settingsLayer.classList.remove("hidden");
  $('[data-settings-tab][aria-pressed="true"]').focus();
}

function closeSettings() {
  if (settingsLayer.classList.contains("hidden")) return;
  settingsLayer.classList.add("hidden");
  pendingChange = null;
  settingsReturnFocus?.focus?.();
}

function showSettingsTab(name) {
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    const on = tab.dataset.settingsTab === name;
    tab.classList.toggle("on", on);
    tab.setAttribute("aria-pressed", String(on));
  });
  document.querySelectorAll("[data-settings-panel]").forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== name; });
}

function normalizeDomain(raw) {
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : "";
}

function renderLimits() {
  const list = $("#limitList");
  if (!distractionLimits.length) {
    const empty = document.createElement("li");
    empty.className = "limit-empty"; empty.textContent = "No sites limited yet.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...distractionLimits.map(limitRow));
  list.querySelector(".unlock input")?.focus();
}

function limitRow(item) {
  const pending = pendingChange?.domain === item.domain ? pendingChange : null;
  const minutes = pending?.kind === "raise" ? pending.minutes : item.minutes;

  const li = document.createElement("li"); li.className = "limit-row";
  const head = document.createElement("div"); head.className = "limit-head";
  const domain = document.createElement("span"); domain.className = "limit-domain"; domain.textContent = item.domain;
  const value = document.createElement("span"); value.className = "limit-value"; value.textContent = `${minutes}m`;
  const remove = document.createElement("button");
  remove.type = "button"; remove.className = "limit-remove"; remove.textContent = "Remove";
  remove.addEventListener("click", () => requestUnlock(item.domain, "remove", item.minutes));
  head.append(domain, value, remove);

  const slider = document.createElement("input");
  slider.type = "range"; slider.className = "limit-slider";
  slider.min = String(LIMIT_STEP.min); slider.max = String(LIMIT_STEP.max); slider.step = String(LIMIT_STEP.step);
  slider.value = String(minutes);
  slider.setAttribute("aria-label", `Daily limit for ${item.domain}, in minutes`);
  slider.addEventListener("input", () => { value.textContent = `${slider.value}m`; });
  slider.addEventListener("change", () => onLimitChange(item, Number(slider.value)));

  li.append(head, slider);
  if (pending) li.append(unlockForm(pending));
  return li;
}

// Lowering a limit is free. Raising it needs the confirmation phrase.
function onLimitChange(item, minutes) {
  if (minutes <= item.minutes) {
    item.minutes = minutes;
    if (pendingChange?.domain === item.domain) pendingChange = null;
    void saveLimits();
    renderLimits();
    return;
  }
  requestUnlock(item.domain, "raise", minutes);
}

function requestUnlock(domain, kind, minutes) {
  pendingChange = { domain, kind, minutes };
  renderLimits();
}

function unlockForm(pending) {
  const form = document.createElement("form"); form.className = "unlock";

  const hint = document.createElement("p");
  const action = pending.kind === "remove" ? "remove this limit" : `raise this limit to ${pending.minutes}m`;
  const phrase = document.createElement("strong"); phrase.textContent = `"${SETTINGS_PHRASE}"`;
  hint.append("Type ", phrase, ` exactly to ${action}.`);

  const input = document.createElement("input");
  input.className = "settings-input"; input.type = "text";
  input.autocomplete = "off"; input.spellcheck = false;
  input.placeholder = "Type the phrase here";
  input.setAttribute("aria-label", "Confirmation phrase");

  const actions = document.createElement("div"); actions.className = "unlock-actions";
  const cancel = document.createElement("button");
  cancel.type = "button"; cancel.className = "settings-btn"; cancel.textContent = "Cancel";
  const confirm = document.createElement("button");
  confirm.type = "submit"; confirm.className = "settings-btn primary"; confirm.textContent = "Unlock"; confirm.disabled = true;

  // Pasting is blocked so the phrase has to be typed out in full.
  input.addEventListener("paste", (e) => e.preventDefault());
  input.addEventListener("input", () => { confirm.disabled = input.value !== SETTINGS_PHRASE; });
  cancel.addEventListener("click", () => { pendingChange = null; renderLimits(); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (input.value === SETTINGS_PHRASE) applyPendingChange(pending);
  });

  actions.append(cancel, confirm);
  form.append(hint, input, actions);
  return form;
}

function applyPendingChange(pending) {
  const item = distractionLimits.find((limit) => limit.domain === pending.domain);
  if (!item) return;
  if (pending.kind === "remove") distractionLimits = distractionLimits.filter((limit) => limit !== item);
  else item.minutes = pending.minutes;
  pendingChange = null;
  void saveLimits();
  renderLimits();
}

$("#limitForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#limitDomain");
  const error = $("#limitError");
  const domain = normalizeDomain(input.value);
  if (!domain) { error.textContent = "Enter a website like youtube.com."; return; }
  if (distractionLimits.some((limit) => limit.domain === domain)) { error.textContent = `${domain} already has a limit.`; return; }
  distractionLimits = [...distractionLimits, { domain, minutes: DEFAULT_LIMIT_MINUTES }];
  input.value = ""; error.textContent = "";
  await saveLimits();
  renderLimits();
});

function paintCleanBrowsing() {
  document.querySelectorAll("[data-clean]").forEach((input) => { input.checked = cleanBrowsing[input.dataset.clean] === true; });
}
document.querySelectorAll("[data-clean]").forEach((input) => {
  input.addEventListener("change", () => {
    cleanBrowsing = { ...cleanBrowsing, [input.dataset.clean]: input.checked };
    void chrome.storage.local.set({ [CLEAN_KEY]: cleanBrowsing });
  });
});

function paintSearchDisplay() {
  document.querySelectorAll("[data-settings-engine]").forEach((b) => {
    const on = b.dataset.settingsEngine === searchEngine;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
  $("#wallpaperAuto").checked = wpAuto;
  $("#clock24h").checked = use24h;
}
$("#settingsEngines").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-settings-engine]"); if (!b) return;
  searchEngine = b.dataset.settingsEngine;
  void chrome.storage.local.set({ [ENGINE_KEY]: searchEngine });
  paintSearchDisplay();
});
$("#wallpaperAuto").addEventListener("change", (e) => {
  wpAuto = e.target.checked;
  void chrome.storage.local.set({ [WALLPAPER_AUTO_KEY]: wpAuto });
  scheduleWallpaper();
});
$("#clock24h").addEventListener("change", (e) => {
  use24h = e.target.checked;
  void chrome.storage.local.set({ [CLOCK_24H_KEY]: use24h });
  tick();
});

async function paintAccount() {
  const { authSession, newtabCache } = await chrome.storage.local.get(["authSession", "newtabCache"]);
  const signedIn = Boolean(authSession?.user?.id);
  $("#accountStatus").textContent = signedIn ? "Connected" : "Not connected";
  $("#accountEmail").textContent = authSession?.user?.email || "None";
  $("#accountName").textContent = newtabCache?.name || "Not set";
  $("#accountSynced").textContent = newtabCache?.syncedAt
    ? new Date(newtabCache.syncedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: !use24h })
    : "Never";
  $("#signOut").disabled = !signedIn;
}
$("#signOut").addEventListener("click", async () => {
  await chrome.storage.local.remove(["authSession", "newtabCache"]);
  location.reload();
});

$("#closeSettings").addEventListener("click", closeSettings);
$("#settingsScrim").addEventListener("click", closeSettings);
$(".settings-nav").addEventListener("click", (e) => {
  const tab = e.target.closest("[data-settings-tab]"); if (tab) showSettingsTab(tab.dataset.settingsTab);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !settingsLayer.classList.contains("hidden")) { closeSettings(); return; }
  if (e.key !== "," || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
  e.preventDefault();
  openSettings();
});

chrome.storage.local.get({ [LIMIT_KEY]: [], [CLEAN_KEY]: CLEAN_DEFAULTS, [WALLPAPER_AUTO_KEY]: true, [CLOCK_24H_KEY]: false }).then((saved) => {
  distractionLimits = Array.isArray(saved[LIMIT_KEY]) ? saved[LIMIT_KEY] : [];
  cleanBrowsing = { ...CLEAN_DEFAULTS, ...saved[CLEAN_KEY] };
  wpAuto = saved[WALLPAPER_AUTO_KEY] !== false;
  use24h = saved[CLOCK_24H_KEY] === true;
  tick();
  scheduleWallpaper();
});

/* ------------------------------------------------ top-left controls: Links & Focus */
const LINKS_KEY = "studypilot_links";
const DEFAULT_LINKS = [
  { id: "github", url: "https://github.com", title: "GitHub" },
  { id: "youtube", url: "https://youtube.com", title: "YouTube" },
  { id: "google", url: "https://google.com", title: "Google" },
  { id: "wikipedia", url: "https://wikipedia.org", title: "Wikipedia" },
];
let links = [];

function normalizeLinkUrl(raw) {
  const value = raw.trim();
  if (!value) throw new Error("Enter a website address.");
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let parsed;
  try { parsed = new URL(withProtocol); } catch { throw new Error("That address doesn't look right."); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Only http and https links are allowed.");
  if (!parsed.hostname.includes(".")) throw new Error("Enter a full website like youtube.com.");
  return parsed.href;
}

function faviconFor(url) {
  try { return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=64`; }
  catch { return ""; }
}

function paintBookmarks() {
  const grid = $("#bookmarkGrid");
  grid.replaceChildren(...links.map((link) => {
    const tile = document.createElement("a");
    tile.className = "bookmark-tile";
    tile.href = link.url;
    tile.target = "_blank";
    tile.rel = "noopener";
    const icon = document.createElement("span");
    icon.className = "bookmark-icon";
    const src = faviconFor(link.url);
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => {
        const initial = document.createElement("span");
        initial.className = "bookmark-initial";
        initial.textContent = (link.title || "?").charAt(0).toUpperCase();
        img.replaceWith(initial);
      }, { once: true });
      icon.append(img);
    } else {
      const initial = document.createElement("span");
      initial.className = "bookmark-initial";
      initial.textContent = (link.title || "?").charAt(0).toUpperCase();
      icon.append(initial);
    }
    const title = document.createElement("span");
    title.className = "bookmark-title";
    title.textContent = link.title;
    const del = document.createElement("button");
    del.className = "bookmark-delete";
    del.type = "button";
    del.title = "Remove link";
    del.setAttribute("aria-label", `Remove ${link.title}`);
    del.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    del.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); removeLink(link.id); });
    del.addEventListener("keydown", (e) => e.stopPropagation());
    tile.addEventListener("contextmenu", (e) => { e.preventDefault(); removeLink(link.id); });
    tile.append(icon, title, del);
    return tile;
  }));
}

async function saveLinks() {
  await chrome.storage.local.set({ [LINKS_KEY]: links });
}

function removeLink(id) {
  links = links.filter((link) => link.id !== id);
  void saveLinks();
  paintBookmarks();
}

function setTopPopover(which) {
  const targets = {
    links: { pop: $("#linksPopover"), btn: $("#linksBtn") },
    focus: { pop: $("#focusPopover"), btn: $("#focusBtn") },
  };
  for (const [key, { pop, btn }] of Object.entries(targets)) {
    const on = key === which;
    pop.classList.toggle("open", on);
    pop.setAttribute("aria-hidden", String(!on));
    btn.setAttribute("aria-expanded", String(on));
  }
}

$("#linksBtn").addEventListener("click", () => {
  const open = !$("#linksPopover").classList.contains("open");
  setTopPopover(open ? "links" : null);
  if (open)
    (($("#linkUrl").value = ""), ($("#linkTitle").value = ""), ($("#linkError").textContent = ""));
});
$("#focusBtn").addEventListener("click", () =>
  setTopPopover($("#focusPopover").classList.contains("open") ? null : "focus"),
);
$("#closeLinks").addEventListener("click", () => setTopPopover(null));
$("#closeFocus").addEventListener("click", () => setTopPopover(null));

$("#addLinkButton").addEventListener("click", () => {
  $("#addLinkButton").classList.add("hidden");
  $("#addLinkForm").classList.remove("hidden");
  $("#linkUrl").focus();
});
$("#cancelLink").addEventListener("click", () => {
  $("#addLinkForm").classList.add("hidden");
  $("#addLinkButton").classList.remove("hidden");
  $("#linkError").textContent = "";
});
$("#addLinkForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = $("#linkError");
  try {
    const url = normalizeLinkUrl($("#linkUrl").value);
    const title = $("#linkTitle").value.trim() || new URL(url).hostname.replace(/^www\./, "");
    links = [...links, { id: `link-${Date.now()}`, url, title }];
    await saveLinks();
    paintBookmarks();
    $("#addLinkForm").classList.add("hidden");
    $("#addLinkButton").classList.remove("hidden");
    $("#linkUrl").value = ""; $("#linkTitle").value = ""; error.textContent = "";
  } catch (err) {
    error.textContent = err instanceof Error ? err.message : "Couldn't save that link.";
  }
});

function openHomeworkModal() {
  $("#nukeModal").classList.add("hidden");
  $(".hwset").classList.remove("hidden");
  $("#hwBackdrop").classList.remove("hidden");
  paintHw();
}

function openNuclearModal() {
  $(".hwset").classList.add("hidden");
  $("#nukeModal").classList.remove("hidden");
  $("#hwBackdrop").classList.remove("hidden");
}

function openSettingsModal() {
  openSettings();
}

document.querySelectorAll("#focusPopover [data-focus-action]").forEach((btn) => {
  btn.addEventListener("click", () => {
    setTopPopover(null);
    if (btn.dataset.focusAction === "homework") openHomeworkModal();
    else openNuclearModal();
  });
});
$("#nukeClose").addEventListener("click", closeHw);

// Close any open menu with an outside click or Escape.
document.addEventListener("pointerdown", (e) => {
  if ($("#photoMenu").classList.contains("open") && !e.target.closest("#photoMenu, #photoCredit"))
    setPhotoMenu(false);
  if (
    $("#searchPopover").classList.contains("open") &&
    !e.target.closest("#searchPopover, #searchBtn")
  )
    setSearchOpen(false);
  if (($("#linksPopover").classList.contains("open") || $("#focusPopover").classList.contains("open")) && !e.target.closest(".control-popover, .top-controls")) setTopPopover(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if ($("#photoMenu").classList.contains("open")) {
    setPhotoMenu(false);
    e.stopPropagation();
  }
  if ($("#searchPopover").classList.contains("open")) {
    setSearchOpen(false);
    e.stopPropagation();
  }
  if ($("#linksPopover").classList.contains("open") || $("#focusPopover").classList.contains("open")) { setTopPopover(null); e.stopPropagation(); }
}, true);

chrome.storage.local.get({ [LINKS_KEY]: DEFAULT_LINKS }).then((saved) => {
  links = Array.isArray(saved[LINKS_KEY]) && saved[LINKS_KEY].length ? saved[LINKS_KEY] : DEFAULT_LINKS;
  void saveLinks();
  paintBookmarks();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[LINKS_KEY] && Array.isArray(changes[LINKS_KEY].newValue)) {
    links = changes[LINKS_KEY].newValue;
    paintBookmarks();
  }
});
