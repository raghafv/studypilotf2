const CFG = globalThis.STUDYPILOT_CONFIG;
const $ = (s) => document.querySelector(s);

let use24h = false;
let displayName = "there";
let includeName = true;
function tick() {
  const now = new Date();
  const time = now
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    .replace(/\s*(AM|PM)/i, "");
  $("#clock").textContent = use24h
    ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
    : time;
  const hour = now.getHours();
  $("#greetingTimeOfDay").textContent =
    `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}${includeName ? "," : ""}`;
  const greetingName = $("#greetingName") || $(".greeting-name-input");
  greetingName?.classList.toggle("hidden", !includeName);
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (
    changes.activeStudyContract ||
    changes.nuclearUntil ||
    changes.nuclearSession ||
    changes.youtubeStudyMode
  )
    void refreshNuke();
});
tick();
setInterval(tick, 10_000);

async function api(path, retry = true, init = {}) {
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.access_token) return null;
  const r = await fetch(`${CFG.url}${path}`, {
    ...init,
    headers: {
      apikey: CFG.publishableKey,
      Authorization: `Bearer ${s.access_token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  if (r.status === 401 && retry && s.refresh_token) {
    const f = await fetch(`${CFG.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: CFG.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!f.ok) return null;
    await chrome.storage.local.set({ authSession: await f.json() });
    return api(path, false, init);
  }
  if (!r.ok) return null;
  const txt = await r.text();
  return txt ? JSON.parse(txt) : true;
}

const fmt = (sec) => {
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};
const mmss = (ms) => {
  const t = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    s = t % 60;
  return (
    (h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")) +
    `:${String(s).padStart(2, "0")}`
  );
};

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

async function uidOf() {
  const { authSession: s } = await chrome.storage.local.get("authSession");
  return s?.user?.id || null;
}

let taskList = [];
function paintTasks(tasks) {
  taskList = tasks;
  const list = $("#tasks");
  const rows = tasks.map((t, i) => {
    const li = document.createElement("li");
    li.className = "task";
    const box = document.createElement("button");
    box.className = "check";
    box.type = "button";
    box.title = "Mark done";
    box.textContent = "";
    box.addEventListener("click", () => taskAction(i, "done"));
    const title = document.createElement("span");
    title.className = "editable";
    title.textContent = t.title;
    title.title = "Click to edit";
    title.addEventListener("click", () => editTask(i, title));
    const meta = document.createElement("small");
    meta.textContent = t.meta || "";
    const del = document.createElement("button");
    del.className = "del";
    del.type = "button";
    del.title = "Delete";
    del.textContent = "×";
    del.addEventListener("click", () => taskAction(i, "delete"));
    li.append(box, title, meta, del);
    return li;
  });
  const add = document.createElement("li");
  add.className = "task add";
  const form = document.createElement("form");
  const input = document.createElement("input");
  input.className = "inline-edit";
  input.placeholder = "+ Add a task";
  input.maxLength = 120;
  form.append(input);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (v) await addTask(v);
  });
  add.append(form);
  list.replaceChildren(...rows, add);
}

async function saveTasksCache() {
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache)
    await chrome.storage.local.set({ newtabCache: { ...newtabCache, tasks: taskList } });
}
async function addTask(title) {
  const uid = await uidOf();
  if (!uid) {
    $("#note").textContent = "Sign in to the extension to add tasks.";
    return;
  }
  const rows = await api(`/rest/v1/assignments`, true, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ user_id: uid, title, subject: "General", done: false }),
  });
  if (!rows) {
    $("#note").textContent = "Couldn't add that task.";
    return;
  }
  const r = Array.isArray(rows) ? rows[0] : rows;
  taskList = [...taskList, { id: r.id, title: r.title, meta: r.subject }];
  paintTasks(taskList);
  await saveTasksCache();
}
async function taskAction(i, kind) {
  const t = taskList[i];
  if (!t?.id) return;
  const q = `/rest/v1/assignments?id=eq.${encodeURIComponent(t.id)}`;
  const ok =
    kind === "delete"
      ? await api(q, true, { method: "DELETE" })
      : await api(q, true, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ done: true }),
        });
  if (!ok) {
    $("#note").textContent = "Couldn't update that task.";
    return;
  }
  taskList = taskList.filter((_, j) => j !== i);
  paintTasks(taskList);
  await saveTasksCache();
}
function editTask(i, span) {
  const t = taskList[i];
  if (!t) return;
  const input = document.createElement("input");
  input.className = "inline-edit";
  input.value = t.title;
  input.maxLength = 120;
  span.replaceWith(input);
  input.focus();
  let done = false;
  const commit = async (save) => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (save && v && v !== t.title && t.id) {
      const ok = await api(`/rest/v1/assignments?id=eq.${encodeURIComponent(t.id)}`, true, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ title: v }),
      });
      if (ok) {
        t.title = v;
        await saveTasksCache();
      }
    }
    paintTasks(taskList);
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(true);
    if (e.key === "Escape") commit(false);
  });
  input.addEventListener("blur", () => commit(true));
}

async function load() {
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  paint(newtabCache);
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.user?.id) {
    $("#note").textContent = "Sign in to the StudyPilot extension to see your plan here.";
    return;
  }
  const uid = encodeURIComponent(s.user.id);
  const day = new Date().toLocaleDateString("en-CA");
  try {
    const since = new Date(Date.now() - 60 * 86_400_000).toLocaleDateString("en-CA");
    const [profiles, sessions, tasks, exams, habits, logs] = await Promise.all([
      api(`/rest/v1/profiles?id=eq.${uid}&select=name,tracked_exams,planner_prefs`),
      api(`/rest/v1/study_sessions?user_id=eq.${uid}&day=eq.${day}&select=seconds`),
      api(
        `/rest/v1/assignments?user_id=eq.${uid}&done=eq.false&select=id,title,subject,due_date&order=due_date.asc.nullslast&limit=5`,
      ),
      fetch(`${CFG.appOrigin}/api/public/exams`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
      api(
        `/rest/v1/habits?user_id=eq.${uid}&archived=eq.false&select=id,name,icon,target,mode&order=sort_order.asc&limit=8`,
      ),
      api(`/rest/v1/habit_logs?user_id=eq.${uid}&day=gte.${since}&select=habit_id,day,done`),
    ]);
    const p = profiles?.[0] || {};
    const ids = Array.isArray(p.tracked_exams) ? p.tracked_exams : [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const next = exams
      .filter((e) => ids.includes(e.id) && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
      .map((e) => ({ ...e, at: new Date(`${e.date}T00:00:00`) }))
      .filter((e) => e.at >= today)
      .sort((a, b) => a.at - b.at)[0];
    const goalHours = Number(p.planner_prefs?.dailyGoalHours || p.planner_prefs?.hoursPerDay) || 4;
    const data = {
      name: p.name || "",
      exam: next
        ? {
            name: next.name,
            days: Math.ceil((next.at - today) / 86_400_000),
            tentative: next.tentative,
            dateLabel: next.at.toLocaleDateString(undefined, {
              day: "numeric",
              month: "long",
              year: "numeric",
            }),
          }
        : null,
      studied: (sessions || []).reduce((t, r) => t + Number(r.seconds || 0), 0),
      goal: goalHours * 3600,
      habits: (habits || []).map((h) => ({ ...h, ...habitStats(h.id, logs || [], day) })),
      tasks: (tasks || []).map((t) => ({
        id: t.id,
        title: t.title,
        meta: t.due_date
          ? new Date(`${t.due_date}T00:00:00`).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
            })
          : t.subject,
      })),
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
  const o = actx.createOscillator(),
    g = actx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
  o.connect(g).connect(actx.destination);
  o.start();
  o.stop(actx.currentTime + dur);
}
const click = () => {
  tone(1800, 0.025, "square", 0.025);
  tone(900, 0.04, "sine", 0.04);
};
const chime = () =>
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.5, "sine", 0.05), i * 120));
chrome.storage.local.get({ newtabSound: true }).then(({ newtabSound }) => {
  soundOn = newtabSound;
});
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, a, .chip")) click();
});

/* ------------------------------------------------ app links */
document.querySelectorAll("[data-path]").forEach((a) => {
  a.href = `${CFG.appOrigin}${a.dataset.path}`;
});

/* ------------------------------------------------ habits */
function habitStats(id, logs, day) {
  const done = new Set(logs.filter((l) => l.habit_id === id && l.done).map((l) => l.day));
  let streak = 0;
  const d = new Date();
  if (!done.has(day)) d.setDate(d.getDate() - 1);
  while (done.has(d.toLocaleDateString("en-CA"))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return { doneToday: done.has(day), streak };
}
let habitList = [];
function paintHabits(list) {
  habitList = list;
  const ul = $("#habits");
  if (!list.length) return;
  $("#habitCount").textContent = `${list.filter((h) => h.doneToday).length}/${list.length}`;
  ul.replaceChildren(
    ...list.map((h) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = `habit${h.doneToday ? " done" : ""}`;
      const check = document.createElement("span");
      check.className = "check";
      check.textContent = h.doneToday ? "✓" : "";
      const name = document.createElement("span");
      name.className = "hname";
      name.textContent = `${h.icon || ""} ${h.name}`.trim();
      const st = document.createElement("small");
      st.textContent = h.streak ? `🔥 ${h.streak}` : "";
      b.append(check, name, st);
      b.addEventListener("click", () => toggleHabit(h));
      li.append(b);
      return li;
    }),
  );
}
async function toggleHabit(h) {
  const day = new Date().toLocaleDateString("en-CA");
  const { authSession: s } = await chrome.storage.local.get("authSession");
  if (!s?.user?.id) return;
  const next = !h.doneToday;
  h.doneToday = next;
  h.streak = Math.max(0, h.streak + (next ? 1 : -1));
  paintHabits(habitList);
  if (next) chime();
  const ok = await api(`/rest/v1/habit_logs?on_conflict=habit_id,day`, true, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      habit_id: h.id,
      user_id: s.user.id,
      day,
      done: next,
      value: next ? Number(h.target) || 1 : 0,
    }),
  });
  if (!ok) {
    $("#note").textContent = "Couldn't save that habit, check your connection.";
    void load();
    return;
  }
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache)
    await chrome.storage.local.set({ newtabCache: { ...newtabCache, habits: habitList } });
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
const LOCAL_WALLPAPERS = [
  {
    file: "1.jpg",
    location: "Cuiping, Yangshuo, China",
    title: "Cuiping Village, Yangshuo, Guangxi, China",
    author: "Chensiyuan",
    wikiUrl: "https://commons.wikimedia.org/wiki/File:1_pano_cuiping_yangshuo_2016.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  {
    file: "2.jpg",
    location: "Cogden Bridge, England, UK",
    title: "Cogden Bridge, Grinton, North Yorkshire, England, UK",
    author: "Kreuzschnabel",
    wikiUrl: "https://commons.wikimedia.org/wiki/File:2013_Cogden_Bridge.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
  },
  {
    file: "3.jpg",
    location: "Washfold, England, UK",
    title: "Washfold, North Yorkshire, England, UK",
    author: "Kreuzschnabel",
    wikiUrl: "https://commons.wikimedia.org/wiki/File:2013_Rainbow_over_Washfold.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
  },
  {
    file: "4.jpg",
    location: "Phraya Nakhon Cave, Thailand",
    title: "Phraya Nakhon Cave, Thailand",
    author: "BerryJ",
    wikiUrl:
      "https://commons.wikimedia.org/wiki/File:01-%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B8%97%E0%B8%B5%E0%B9%88%E0%B8%99%E0%B8%B1%E0%B9%88%E0%B8%87%E0%B8%84%E0%B8%B9%E0%B8%AB%E0%B8%B2%E0%B8%84%E0%B8%A4%E0%B8%AB%E0%B8%B2%E0%B8%AA%E0%B8%99%E0%B9%8C.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
];
let wallpapers = LOCAL_WALLPAPERS;
const wallpaperLayers = [$("#bgA"), $("#bgB")];
const wallpaperObjectUrls = [null, null];
const WALLPAPER_CACHE = "studypilot-wallpapers-v1";
const FAVORITE_PHOTO_KEY = "studypilot_favorite_photo";
let favoritePhoto = null;
let currentWp = 0,
  activeWpLayer = 0,
  wpTimer = 0,
  wpRequest = 0,
  wpAuto = true;
const WALLPAPER_INTERVAL_MS = 25_000;

function paintPhotoCredit() {
  const meta = wallpapers[currentWp];
  if (!meta) return;
  const credit = $("#photoCreditText");
  const photoKey = meta.id ?? meta.file;
  if (credit) credit.textContent = meta.location;
  $("#photoTitle").textContent = meta.title || meta.description || meta.location;
  $("#photoAuthor").href = meta.commonsUrl || meta.wikiUrl;
  $("#photoAuthor").textContent = meta.photographer || meta.author || "View photo";
  $("#photoLicense").href = meta.licenseUrl;
  $("#photoLicense").textContent = meta.license;
  const locationAttribution = $("#locationAttribution");
  if (locationAttribution) {
    locationAttribution.href =
      meta.locationAttributionUrl || "https://www.openstreetmap.org/copyright";
    locationAttribution.textContent = meta.locationAttribution || "Map data";
    locationAttribution.hidden = !meta.locationAttribution;
  }
  const isFav = favoritePhoto === photoKey;
  $("#favoritePhoto").classList.toggle("is-favorite", isFav);
  $("#favoritePhoto").setAttribute("aria-pressed", String(isFav));
  $("#favoritePhoto span").textContent = isFav ? "Favorited" : "Favorite photo";
}

function scheduleWallpaper() {
  clearTimeout(wpTimer);
  if (!wpAuto || document.visibilityState !== "visible") return;
  wpTimer = setTimeout(() => void setWallpaper(currentWp + 1), WALLPAPER_INTERVAL_MS);
}

async function wallpaperSource(meta) {
  if (!meta.imageUrl) return `wallpapers/${meta.file}`;
  const cache = await caches.open(WALLPAPER_CACHE);
  let response = await cache.match(meta.imageUrl);
  if (!response) {
    response = await fetch(meta.imageUrl, { mode: "cors", credentials: "omit" });
    if (!response.ok) throw new Error(`Wallpaper request failed: ${response.status}`);
    await cache.put(meta.imageUrl, response.clone());
  }
  return URL.createObjectURL(await response.blob());
}

async function setWallpaper(idx, instant = false) {
  if (!wallpaperLayers.every(Boolean) || !wallpapers.length) return;
  const nextWp = (idx + wallpapers.length) % wallpapers.length;
  const meta = wallpapers[nextWp];
  const request = ++wpRequest;
  let source;
  try {
    source = await wallpaperSource(meta);
  } catch (error) {
    console.error("Could not load the Wikimedia wallpaper; using the bundled fallback.", error);
    if (meta.imageUrl) {
      wallpapers = LOCAL_WALLPAPERS;
      currentWp = 0;
      void setWallpaper(0, true);
    }
    return;
  }
  const img = new Image();
  img.onload = () => {
    if (request !== wpRequest) {
      if (source.startsWith("blob:")) URL.revokeObjectURL(source);
      return;
    }
    const incomingIndex = instant ? 0 : 1 - activeWpLayer;
    const outgoingIndex = instant ? 1 : activeWpLayer;
    const previousUrl = wallpaperObjectUrls[incomingIndex];
    const outgoingUrl = wallpaperObjectUrls[outgoingIndex];
    const incoming = wallpaperLayers[incomingIndex];
    const outgoing = wallpaperLayers[outgoingIndex];
    incoming.style.backgroundImage = `url(${JSON.stringify(source)})`;
    incoming.classList.add("is-active");
    outgoing.classList.remove("is-active");
    activeWpLayer = incomingIndex;
    wallpaperObjectUrls[incomingIndex] = source.startsWith("blob:") ? source : null;
    wallpaperObjectUrls[outgoingIndex] = null;
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    if (outgoingUrl) setTimeout(() => URL.revokeObjectURL(outgoingUrl), instant ? 0 : 700);
    currentWp = nextWp;
    paintPhotoCredit();
    scheduleWallpaper();
  };
  img.onerror = () => {
    if (source.startsWith("blob:")) URL.revokeObjectURL(source);
    console.error(`Could not decode wallpaper: ${meta.imageUrl || meta.file}`);
    if (meta.imageUrl) {
      wallpapers = LOCAL_WALLPAPERS;
      currentWp = 0;
      void setWallpaper(0, true);
    }
  };
  img.src = source;
}

async function loadWallpaperCatalog() {
  try {
    const response = await fetch("wallpapers.json");
    if (!response.ok) throw new Error(`Wallpaper catalog request failed: ${response.status}`);
    const catalog = await response.json();
    if (
      !Array.isArray(catalog) ||
      catalog.length !== 198 ||
      catalog.some(
        (item) => !item.imageUrl || !item.location || !item.photographer || !item.commonsUrl,
      )
    ) {
      throw new Error("Wallpaper catalog is missing required entries or metadata.");
    }
    wallpapers = catalog;
    await setWallpaper(Math.floor(Math.random() * wallpapers.length), true);
  } catch (error) {
    console.error(
      "Could not load the Wikimedia wallpaper catalog; using bundled wallpapers.",
      error,
    );
    wallpapers = LOCAL_WALLPAPERS;
    await setWallpaper(Math.floor(Math.random() * wallpapers.length), true);
  }
}

document.addEventListener("keydown", (e) => {
  const target = e.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target?.isContentEditable
  )
    return;
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    void setWallpaper(currentWp - 1);
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    void setWallpaper(currentWp + 1);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") scheduleWallpaper();
  else clearTimeout(wpTimer);
});
void loadWallpaperCatalog();

function setPhotoMenu(open) {
  if (open) {
    setFocusStatsOpen(false);
    setSearchOpen(false);
    setTopPopover(null);
  }
  $("#photoMenu").classList.toggle("open", open);
  $("#photoMenu").setAttribute("aria-hidden", String(!open));
  $("#photoCredit").setAttribute("aria-expanded", String(open));
}
$("#photoCredit").addEventListener("click", () =>
  setPhotoMenu(!$("#photoMenu").classList.contains("open")),
);
$("#favoritePhoto").addEventListener("click", async () => {
  const meta = wallpapers[currentWp];
  if (!meta) return;
  const photoKey = meta.id ?? meta.file;
  favoritePhoto = favoritePhoto === photoKey ? null : photoKey;
  if (favoritePhoto) await chrome.storage.local.set({ [FAVORITE_PHOTO_KEY]: favoritePhoto });
  else await chrome.storage.local.remove(FAVORITE_PHOTO_KEY);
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
chrome.storage.local.get(FAVORITE_PHOTO_KEY).then((saved) => {
  favoritePhoto = saved[FAVORITE_PHOTO_KEY] || null;
  paintPhotoCredit();
});

/* ------------------------------------------------ greeting, daily goal, search, and focus summary */
const GOAL_KEY = "studypilot_daily_goal";
const NAME_KEY = "studypilot_display_name";
const INCLUDE_NAME_KEY = "studypilot_include_name";
const MANTRA_KEY = "studypilot_show_mantra";
const CENTER_MODE_KEY = "studypilot_center_mode";
const ENGINE_KEY = "studypilot_search_engine";
const SEARCH_ENGINES = {
  google: { name: "Google", icon: "G", url: "https://www.google.com/search?q=" },
  brave: { name: "Brave", icon: "B", url: "https://search.brave.com/search?q=" },
  browser: { name: "Browser default", icon: "⌕", url: "https://www.google.com/search?q=" },
  firefox: {
    name: "Firefox",
    icon: "F",
    url: "https://www.google.com/search?client=firefox-b-1-d&q=",
  },
  duckduckgo: { name: "DuckDuckGo", icon: "D", url: "https://duckduckgo.com/?q=" },
  bing: { name: "Bing", icon: "b", url: "https://www.bing.com/search?q=" },
  ecosia: { name: "Ecosia", icon: "e", url: "https://www.ecosia.org/search?q=" },
};
const todayKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
let searchEngine = "duckduckgo";
let centerMode = "goal";
let todayGoal = null;
let showMantra = true;

function openInlinePopover(id, buttonId, open) {
  const popover = $(`#${id}`);
  const button = $(`#${buttonId}`);
  popover.classList.toggle("open", open);
  popover.setAttribute("aria-hidden", String(!open));
  button.setAttribute("aria-expanded", String(open));
}

function setDisplayName(value) {
  displayName = value.trim() || "there";
  const greetingName = $("#greetingName");
  if (greetingName) greetingName.textContent = displayName;
  tick();
}

async function saveDisplayName(value) {
  setDisplayName(value);
  await chrome.storage.local.set({ [NAME_KEY]: displayName });
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache)
    await chrome.storage.local.set({ newtabCache: { ...newtabCache, name: displayName } });
  const uid = await uidOf();
  if (uid) {
    const updated = await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}`, true, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ name: displayName }),
    });
    if (!updated)
      $("#note").textContent =
        "Your name is saved on this device but couldn't sync to your account.";
  }
}

function editDisplayName() {
  const button = $("#greetingName");
  const nameStyle = getComputedStyle(button);
  const measureFont = `${nameStyle.fontWeight} ${nameStyle.fontSize} ${nameStyle.fontFamily}`;
  const letterSpacing = Number.parseFloat(nameStyle.letterSpacing) || 0;
  const input = document.createElement("input");
  input.className = "greeting-name-input";
  input.value = displayName === "there" ? "" : displayName;
  input.maxLength = 40;
  input.setAttribute("aria-label", "Your name");
  button.replaceWith(input);
  const measureContext = document.createElement("canvas").getContext("2d");
  const resizeInput = () => {
    if (!measureContext) return;
    measureContext.font = measureFont;
    const width =
      measureContext.measureText(input.value || " ").width +
      Math.max(0, input.value.length - 1) * letterSpacing +
      8;
    input.style.width = `${Math.ceil(Math.max(36, Math.min(width, window.innerWidth * 0.45)))}px`;
  };
  resizeInput();
  input.addEventListener("input", resizeInput);
  input.focus();
  input.select();
  let saved = false;
  const finish = async (save) => {
    if (saved) return;
    saved = true;
    if (save) {
      await saveDisplayName(input.value);
      button.textContent = displayName;
    }
    input.replaceWith(button);
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void finish(true);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      void finish(false);
    }
  });
  input.addEventListener("blur", () => void finish(true));
}

$("#greetingName").addEventListener("click", editDisplayName);
$("#greetingMenuButton").addEventListener("click", () =>
  openInlinePopover(
    "greetingPopover",
    "greetingMenuButton",
    !$("#greetingPopover").classList.contains("open"),
  ),
);
$("#clockMenuButton").addEventListener("click", () =>
  openInlinePopover(
    "clockPopover",
    "clockMenuButton",
    !$("#clockPopover").classList.contains("open"),
  ),
);
$("#goalMenuButton").addEventListener("click", () =>
  openInlinePopover("goalPopover", "goalMenuButton", !$("#goalPopover").classList.contains("open")),
);
$("#editNameButton").addEventListener("click", () => {
  openInlinePopover("greetingPopover", "greetingMenuButton", false);
  editDisplayName();
});
$("#includeNameToggle").addEventListener("change", async (event) => {
  includeName = event.target.checked;
  await chrome.storage.local.set({ [INCLUDE_NAME_KEY]: includeName });
  tick();
});
$("#mantraToggle").addEventListener("change", async (event) => {
  showMantra = event.target.checked;
  $("#quoteButton").classList.toggle("hidden", !showMantra);
  await chrome.storage.local.set({ [MANTRA_KEY]: showMantra });
});
$("#clock24hToggle").addEventListener("change", async (event) => {
  use24h = event.target.checked;
  $("#clock24h").checked = use24h;
  await chrome.storage.local.set({ [CLOCK_24H_KEY]: use24h });
  tick();
});

function setCenterMode(mode) {
  centerMode = mode === "search" ? "search" : "goal";
  const searching = centerMode === "search";
  $("#dailyGoalForm").classList.toggle("search-mode", searching);
  $(".center").classList.toggle("search-mode", searching);
  document.body.classList.toggle("search-mode", searching);
  $("#switchToGoalButton").classList.toggle("hidden", !searching);
  $("#goalPrompt").textContent = searching ? "Search the web" : "What will be your goal for today?";
  $('label[for="dailyGoalInput"]').textContent = searching
    ? "Search the web"
    : "Your main goal for today";
  $("#dailyGoalInput").placeholder = searching ? "Search" : "";
  $("#dailyGoalInput").value = searching
    ? ""
    : todayGoal?.day === todayKey()
      ? todayGoal.text || ""
      : "";
  $("#dailyGoalInput").maxLength = searching ? 300 : 120;
  $("#searchEngineButton").classList.toggle("visible", searching);
  $("#searchEngineButton").setAttribute("aria-hidden", String(!searching));
  $("#toggleSearchMode").textContent = searching ? "Switch to goal" : "Switch to search";
  void chrome.storage.local.set({ [CENTER_MODE_KEY]: centerMode });
  if (searching) $("#dailyGoalInput").focus();
  openInlinePopover("goalPopover", "goalMenuButton", false);
}

$("#toggleSearchMode").addEventListener("click", () =>
  setCenterMode(centerMode === "goal" ? "search" : "goal"),
);
$("#switchToGoalButton").addEventListener("click", () => {
  openInlinePopover("greetingPopover", "greetingMenuButton", false);
  setCenterMode("goal");
});
$("#dailyGoalInput").addEventListener("click", () => {
  if (centerMode === "goal") $("#dailyGoalInput").focus();
});
$("#dailyGoalForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#dailyGoalInput").value.trim();
  if (!text) return;
  if (centerMode === "search") {
    if (searchEngine === "browser" && globalThis.browser?.search?.search) {
      await globalThis.browser.search.search({ query: text });
    } else {
      location.href = `${SEARCH_ENGINES[searchEngine].url}${encodeURIComponent(text)}`;
    }
    return;
  }
  todayGoal = { day: todayKey(), text, done: false };
  await chrome.storage.local.set({ [GOAL_KEY]: todayGoal });
  $("#dailyGoalInput").value = text;
});

function setSearchOpen(open) {
  if (open) {
    setPhotoMenu(false);
    setFocusStatsOpen(false);
    setTopPopover(null);
  }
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
  if (query) location.href = `${SEARCH_ENGINES[searchEngine].url}${encodeURIComponent(query)}`;
});

function paintSearchEngine() {
  const engine = SEARCH_ENGINES[searchEngine];
  const selectedIcon = $("#searchEngineIcon");
  if (searchEngine === "duckduckgo") {
    selectedIcon.innerHTML =
      '<svg class="duck-search-mark" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M22.7 5.2c-2.7 0-5.1 1.3-6.5 3.5C14.8 5.9 12.2 4 9.1 4 4.7 4 2 7.7 2 12.5v7.1C2 24.2 5.4 28 10 28h9.1c5.6 0 9-3.1 9-8.2v-3.4c1.7-1.1 2.8-3 2.8-5.2 0-3.3-2.7-6-6-6h-2.2Z"/><circle cx="11" cy="13" r="1.25" fill="#30312c"/><path fill="currentColor" d="M2.4 16.7.7 18c-.6.5-.3 1.4.4 1.5l2.2.3a8 8 0 0 1-.7-3.1Z"/></svg>';
  } else {
    selectedIcon.textContent = engine.icon;
  }
  $("#searchEngineMenu").replaceChildren(
    ...Object.entries(SEARCH_ENGINES).map(([key, item]) => {
      const option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(key === searchEngine));
      option.dataset.engine = key;
      const icon = document.createElement("span");
      icon.className = "engine-icon";
      icon.textContent = item.icon;
      const label = document.createElement("span");
      label.textContent = item.name;
      option.append(icon, label);
      option.addEventListener("click", async () => {
        searchEngine = key;
        await chrome.storage.local.set({ [ENGINE_KEY]: key });
        paintSearchEngine();
        $("#searchEngineMenu").classList.remove("open");
        $("#searchEngineMenu").setAttribute("aria-hidden", "true");
        $("#searchEngineButton").setAttribute("aria-expanded", "false");
      });
      return option;
    }),
  );
}
$("#searchEngineButton").addEventListener("click", () => {
  const menu = $("#searchEngineMenu");
  const open = !menu.classList.contains("open");
  menu.classList.toggle("open", open);
  menu.setAttribute("aria-hidden", String(!open));
  $("#searchEngineButton").setAttribute("aria-expanded", String(open));
});

const isoDay = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const statsRangeStart = (range, now) => {
  if (range === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    return dayStart(start);
  }
  if (range === "month") return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return dayStart(new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(range) + 1));
};
const formatMinutes = (milliseconds) => {
  const minutes = Math.round(milliseconds / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
};
let focusStatsOpen = false;
async function paintFocusStats() {
  const {
    homeworkHistory = [],
    nuclearHistory = [],
    nuclearSession = null,
    nuclearUntil = 0,
  } = await chrome.storage.local.get([
    "homeworkHistory",
    "nuclearHistory",
    "nuclearSession",
    "nuclearUntil",
  ]);
  const now = new Date();
  const start = statsRangeStart($("#statsRange").value, now);
  const questionSessions = (Array.isArray(homeworkHistory) ? homeworkHistory : [])
    .map((entry) => ({
      type: "questions",
      at: Number(entry.at) || 0,
      ms: Math.max(0, Number(entry.total) || 0),
      subject: entry.subject || "Question set",
      count: Number(entry.count) || 0,
    }))
    .filter((entry) => entry.at >= start && entry.at <= Date.now());
  const nuclearSessions = (Array.isArray(nuclearHistory) ? nuclearHistory : [])
    .map((entry) => ({
      type: "nuclear",
      at: Number(entry.startedAt) || 0,
      ms: Math.max(0, Number(entry.durationSeconds) || 0) * 1000,
      subject: "Nuclear Mode",
      active: false,
    }))
    .filter((entry) => entry.at >= start && entry.at <= Date.now());
  const active =
    nuclearSession?.startedAt && nuclearUntil > Date.now()
      ? {
          type: "nuclear",
          at: Number(nuclearSession.startedAt),
          ms: Math.max(0, Date.now() - Number(nuclearSession.startedAt)),
          subject: "Nuclear Mode",
          active: true,
        }
      : null;
  if (active && active.at >= start) nuclearSessions.unshift(active);
  const today = isoDay(now);
  let todayQuestionMs = questionSessions
    .filter((entry) => entry.type === "questions" && isoDay(new Date(entry.at)) === today)
    .reduce((sum, entry) => sum + entry.ms, 0);
  if (hw?.splits && hw.qStart) {
    const setStart = Number(hw.qStart);
    const currentStart = Math.max(setStart, dayStart(now));
    if (currentStart <= Date.now())
      todayQuestionMs +=
        hw.splits.reduce((sum, ms) => sum + Number(ms || 0), 0) + Date.now() - currentStart;
  }
  const completedTodayNuclearMs = nuclearSessions
    .filter((entry) => !entry.active && isoDay(new Date(entry.at)) === today)
    .reduce((sum, entry) => sum + entry.ms, 0);
  const activeTodayNuclearMs = active
    ? Math.max(0, Date.now() - Math.max(active.at, dayStart(now)))
    : 0;
  const todayNuclearMs = completedTodayNuclearMs + activeTodayNuclearMs;
  $("#focusTime").textContent = formatMinutes(todayQuestionMs + todayNuclearMs);
  const totalQuestionMs = questionSessions.reduce((sum, entry) => sum + entry.ms, 0);
  const totalNuclearMs = nuclearSessions.reduce((sum, entry) => sum + entry.ms, 0);
  $("#statsTotal").textContent = `${formatMinutes(totalQuestionMs + totalNuclearMs)} focused`;
  $("#nuclearTotal").textContent = formatMinutes(totalNuclearMs);
  $("#questionTotal").textContent = formatMinutes(totalQuestionMs);
  $("#sessionCount").textContent = String(questionSessions.length + nuclearSessions.length);
  const allSessions = [...questionSessions, ...nuclearSessions].sort((a, b) => b.at - a.at);
  $("#historyCount").textContent =
    `${allSessions.length} ${allSessions.length === 1 ? "session" : "sessions"}`;
  const historyList = $("#focusHistoryList");
  if (!allSessions.length) {
    const empty = document.createElement("li");
    empty.className = "stats-history-empty";
    empty.textContent = "No focus sessions in this period.";
    historyList.replaceChildren(empty);
  } else {
    historyList.replaceChildren(
      ...allSessions.slice(0, 30).map((entry) => {
        const item = document.createElement("li");
        const title = document.createElement("strong");
        title.textContent =
          entry.type === "questions"
            ? `${entry.subject} · ${entry.count} questions`
            : entry.subject;
        const details = document.createElement("span");
        details.textContent = `${entry.active ? "In progress · " : ""}${formatMinutes(entry.ms)} · ${new Date(entry.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
        item.append(title, details);
        return item;
      }),
    );
  }

  const range = $("#statsRange").value;
  let days =
    range === "week" || range === "month"
      ? Math.max(1, Math.ceil((Date.now() - start) / 86_400_000) + 1)
      : Number(range);
  days = Math.min(days, 31);
  const points = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = isoDay(date);
    const minutes =
      allSessions
        .filter((entry) => isoDay(new Date(entry.at)) === key)
        .reduce((sum, entry) => sum + entry.ms, 0) / 60_000;
    points.push({
      label:
        days <= 7
          ? date.toLocaleDateString(undefined, { weekday: "short" })
          : String(date.getDate()),
      minutes,
    });
  }
  const peak = Math.max(1, ...points.map((point) => point.minutes));
  $("#statsChart").replaceChildren(
    ...points.map((point) => {
      const column = document.createElement("div");
      column.className = "stats-chart-column";
      const bar = document.createElement("span");
      bar.style.height = `${Math.max(point.minutes ? 8 : 2, (point.minutes / peak) * 100)}%`;
      bar.setAttribute("aria-label", `${point.label}: ${Math.round(point.minutes)} minutes`);
      const label = document.createElement("small");
      label.textContent = point.label;
      column.append(bar, label);
      return column;
    }),
  );
}

function setFocusStatsOpen(open) {
  if (open) {
    setPhotoMenu(false);
    setSearchOpen(false);
    setTopPopover(null);
    for (const [popoverId, buttonId] of [
      ["clockPopover", "clockMenuButton"],
      ["greetingPopover", "greetingMenuButton"],
      ["goalPopover", "goalMenuButton"],
    ]) {
      openInlinePopover(popoverId, buttonId, false);
    }
    $("#searchEngineMenu").classList.remove("open");
    $("#searchEngineMenu").setAttribute("aria-hidden", "true");
    $("#searchEngineButton").setAttribute("aria-expanded", "false");
  }
  focusStatsOpen = open;
  $("#focusStats").classList.toggle("open", open);
  $("#focusStats").setAttribute("aria-hidden", String(!open));
  $("#focusSummary").setAttribute("aria-expanded", String(open));
  if (open) void paintFocusStats();
}
$("#focusSummary").addEventListener("click", () => setFocusStatsOpen(!focusStatsOpen));
$("#settingsButton").addEventListener("click", () => {
  setPhotoMenu(false);
  openSettings();
});
$("#closeFocusStats").addEventListener("click", () => setFocusStatsOpen(false));
$("#statsRange").addEventListener("change", () => void paintFocusStats());

chrome.storage.local
  .get([
    GOAL_KEY,
    NAME_KEY,
    INCLUDE_NAME_KEY,
    MANTRA_KEY,
    CENTER_MODE_KEY,
    ENGINE_KEY,
    "newtabCache",
  ])
  .then((saved) => {
    todayGoal = saved[GOAL_KEY];
    if (todayGoal?.day === todayKey()) $("#dailyGoalInput").value = todayGoal.text || "";
    if (saved[NAME_KEY] || saved.newtabCache?.name)
      setDisplayName(saved[NAME_KEY] || saved.newtabCache.name);
    includeName = saved[INCLUDE_NAME_KEY] !== false;
    showMantra = saved[MANTRA_KEY] !== false;
    $("#includeNameToggle").checked = includeName;
    $("#mantraToggle").checked = showMantra;
    $("#quoteButton").classList.toggle("hidden", !showMantra);
    searchEngine = Object.hasOwn(SEARCH_ENGINES, saved[ENGINE_KEY])
      ? saved[ENGINE_KEY]
      : "duckduckgo";
    paintSearchEngine();
    setCenterMode(saved[CENTER_MODE_KEY] === "search" ? "search" : "goal");
    $("#clock24hToggle").checked = use24h;
    tick();
    paintSearchDisplay();
  });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[NAME_KEY] && typeof changes[NAME_KEY].newValue === "string")
    setDisplayName(changes[NAME_KEY].newValue);
  if (
    changes.homeworkHistory ||
    changes.nuclearHistory ||
    changes.nuclearSession ||
    changes.nuclearUntil
  ) {
    void paintFocusStats();
  }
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
async function updateWeather(force = false) {
  const cached = await chrome.storage.local.get(WEATHER_CACHE_KEY);
  const weatherCache = cached[WEATHER_CACHE_KEY];
  if (!force && weatherCache?.savedAt && Date.now() - weatherCache.savedAt < WEATHER_CACHE_MS) {
    paintWeather(weatherCache);
    return;
  }
  if (!navigator.geolocation) {
    $("#weatherCity").textContent = "Location unavailable";
    return;
  }
  $("#weatherCity").textContent = "Finding location…";
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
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
        if (
          !current ||
          !Number.isFinite(current.temperature_2m) ||
          !Number.isFinite(current.weather_code)
        ) {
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
        $("#weatherCity").textContent = "Weather unavailable";
      }
    },
    (error) => {
      console.info("Weather location is unavailable.", error.message);
      $("#weatherCity").textContent = error.code === 1 ? "Allow location" : "Weather unavailable";
    },
    { maximumAge: WEATHER_CACHE_MS, timeout: 8000 },
  );
}
$("#weatherButton").addEventListener("click", () => void updateWeather(true));
void updateWeather();

/* ------------------------------------------------ mode switcher */
$("#modeSeg").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mode]");
  if (!b) return;
  const opening = !b.classList.contains("on");
  $("#modeSeg")
    .querySelectorAll("button")
    .forEach((x) => x.classList.toggle("on", opening && x === b));
  document.querySelectorAll(".opts").forEach((o) => o.classList.add("hidden"));
  const panel = document.querySelector(`.opts[data-for="${b.dataset.mode}"]`);
  if (opening && panel) panel.classList.remove("hidden");
  $("#hwBackdrop").classList.toggle("hidden", !(opening && b.dataset.mode === "count"));
});
// Homework opens as a popup over the home page.
{
  const s = document.querySelector(".hwset");
  if (s) document.body.appendChild(s);
}
const closeHw = () => {
  $("#hwBackdrop").classList.add("hidden");
  $(".hwset").classList.add("hidden");
  $("#nukeModal").classList.add("hidden");
  $("#studyContractModal").classList.add("hidden");
  pendingStudyAction = null;
  $("#modeSeg")
    .querySelectorAll("button")
    .forEach((button) => button.classList.remove("on"));
};
$("#hwClose").addEventListener("click", closeHw);
$("#hwBackdrop").addEventListener("click", closeHw);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#hwBackdrop").classList.contains("hidden")) closeHw();
});

/* ------------------------------------------------ homework set: question-by-question timer */
// state: { subject, qStart (ms|null), splits: [ms] } persisted so new tabs keep the run
let hw = { subject: "Physics", qStart: null, splits: [] };
let studyContractDraft = null;
let pendingStudyAction = null;
let activeStudyContract = null;
const hms = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};
const short = (ms) => {
  const t = Math.round(ms / 1000);
  const m = Math.floor(t / 60),
    s = t % 60;
  return m ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
};
const saveHw = () => chrome.storage.local.set({ homeworkSet: hw });
function paintHw() {
  const n = hw.splits.length,
    running = Boolean(hw.qStart);
  document.querySelectorAll("#hwSubjects button").forEach((b) => {
    b.classList.toggle("on", b.dataset.sub === hw.subject);
    b.disabled = running || n > 0;
  });
  $("#hwQLabel").textContent = running ? "In progress" : `Question ${n + 1}`;
  $("#hwNext").textContent = running
    ? `Next question (Q${n + 2})`
    : n
      ? `Resume question ${n + 1}`
      : "Start question 1";
  $("#hwFinish").classList.toggle("hidden", !running && !n);
  $("#hwDone").textContent = n ? String(n) : running ? "In progress" : "0";
  $("#hwAvg").textContent = n ? short(hw.splits.reduce((a, b) => a + b, 0) / n) : "-";
  const fastIdx = n ? hw.splits.indexOf(Math.min(...hw.splits)) : -1;
  const slowIdx = n ? hw.splits.indexOf(Math.max(...hw.splits)) : -1;
  $("#hwFast").textContent = fastIdx >= 0 ? `Q${fastIdx + 1} · ${short(hw.splits[fastIdx])}` : "-";
  $("#hwSlow").textContent = slowIdx >= 0 ? `Q${slowIdx + 1} · ${short(hw.splits[slowIdx])}` : "-";
  $("#hwClock").textContent = hms(running ? Date.now() - hw.qStart : 0);
}
setInterval(() => {
  if (hw.qStart) $("#hwClock").textContent = hms(Date.now() - hw.qStart);
}, 250);
$("#hwSubjects").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-sub]");
  if (!b || b.disabled) return;
  hw.subject = b.dataset.sub;
  saveHw();
  paintHw();
});
$("#hwNext").addEventListener("click", async () => {
  const starting = !hw.qStart && !hw.splits.length;
  if (hw.qStart) hw.splits.push(Date.now() - hw.qStart);
  hw.qStart = Date.now();
  if (starting && studyContractDraft?.text) {
    activeStudyContract = {
      text: studyContractDraft.text,
      source: "homework",
      startedAt: Date.now(),
      active: true,
    };
    await chrome.storage.local.set({ activeStudyContract });
  }
  saveHw();
  paintHw();
  chime();
});
$("#hwFinish").addEventListener("click", async () => {
  if (hw.qStart) hw.splits.push(Date.now() - hw.qStart);
  const n = hw.splits.length,
    total = hw.splits.reduce((a, b) => a + b, 0);
  $("#note").textContent = n
    ? `${hw.subject} set complete: ${n} question${n === 1 ? "" : "s"} in ${Math.round(total / 60000)}m (avg ${short(total / n)}).`
    : "";
  if (n) {
    const entry = {
      subject: hw.subject,
      count: n,
      questions: n,
      total,
      duration: total,
      avgSpeed: total / n,
      fastest: Math.min(...hw.splits),
      slowest: Math.max(...hw.splits),
      at: Date.now(),
      splits: [...hw.splits],
    };
    const { homeworkHistory = [] } = await chrome.storage.local.get("homeworkHistory");
    homeworkHistory.unshift(entry);
    await chrome.storage.local.set({ homeworkHistory: homeworkHistory.slice(0, 50) });
    paintHistory(homeworkHistory.slice(0, 50));
    if (total >= 1000) {
      const uid = await uidOf();
      if (uid) {
        const end = new Date(),
          start = new Date(end.getTime() - total);
        const ok = await api(`/rest/v1/study_sessions`, true, {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            user_id: uid,
            day: end.toLocaleDateString("en-CA"),
            seconds: Math.round(total / 1000),
            subject: hw.subject,
            mode: "homework",
            started_at: start.toISOString(),
            ended_at: end.toISOString(),
          }),
        }).catch(() => null);
        if (ok) void load();
      }
    }
    showSummary(entry);
  }
  activeStudyContract = null;
  await chrome.storage.local.set({ activeStudyContract: null });
  const subject = hw.subject;
  hw = { subject, qStart: null, splits: [] };
  saveHw();
  paintHw();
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
  const b = e.target.closest("button[data-hw-tab]");
  if (!b) return;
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
  list.replaceChildren(
    ...rows.map((entry) => {
      const li = document.createElement("li");
      li.className = "hw-history-row";
      const head = document.createElement("div");
      head.className = "hw-history-top";
      const subject = document.createElement("strong");
      subject.textContent = entry.subject;
      const when = document.createElement("small");
      when.textContent = new Date(entry.at).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: !use24h,
      });
      head.append(subject, when);
      const meta = document.createElement("div");
      meta.className = "hw-history-meta";
      const count = Number(entry.questions ?? entry.count) || 0;
      const duration = Number(entry.duration ?? entry.total) || 0;
      const avg = Number(entry.avgSpeed) || (count ? duration / count : 0);
      const splits = Array.isArray(entry.splits) ? entry.splits : [];
      const fastest = Number.isFinite(entry.fastest)
        ? entry.fastest
        : splits.length
          ? Math.min(...splits)
          : 0;
      const slowest = Number.isFinite(entry.slowest)
        ? entry.slowest
        : splits.length
          ? Math.max(...splits)
          : 0;
      meta.textContent = `${count} question${count === 1 ? "" : "s"} · ${short(duration)} duration · ${short(avg)} avg · ${short(fastest)} fastest · ${short(slowest)} slowest`;
      li.append(head, meta);
      return li;
    }),
  );
}

$("#hwClearHistory").addEventListener("click", async () => {
  historyList = [];
  await chrome.storage.local.set({ homeworkHistory: [] });
  paintHistory([]);
});

$("#hwNewSet").addEventListener("click", () => {
  activeStudyContract = null;
  void chrome.storage.local.set({ activeStudyContract: null });
  hw = { subject: hw.subject, qStart: null, splits: [] };
  saveHw();
  paintHw();
  showHwTab("current");
  $("#hwNext").focus();
});
$("#hwSummaryClose").addEventListener("click", () => {
  closeHw();
});
chrome.storage.local
  .get({ homeworkSet: null, homeworkHistory: [] })
  .then(({ homeworkSet, homeworkHistory }) => {
    if (homeworkSet?.splits) hw = homeworkSet;
    paintHw();
    paintHistory(Array.isArray(homeworkHistory) ? homeworkHistory : []);
  });

/* ------------------------------------------------ nuclear mode on home */
let nukeUntil = 0;
let nuclearQuoteTimer = 0;
let nuclearSessionActive = false;
function paintNuke() {
  const live = nukeUntil > Date.now();
  $("#nukeHud").classList.toggle("hidden", !live);
  $("#nukeContract").textContent = live ? activeStudyContract?.text || "" : "";
  $("#startNuclear").disabled = live;
  if (live) {
    const remaining = nukeUntil - Date.now();
    $("#nukeLeft").textContent = mmss(remaining);
    $("#nuclearCountdown").textContent = mmss(remaining);
  } else if (nuclearSessionActive) {
    setNuclearExperience(false);
  }
}
function setNuclearExperience(active, showQuote = false) {
  clearTimeout(nuclearQuoteTimer);
  nuclearSessionActive = active;
  document.body.classList.toggle("nuclear-active", active);
  $("#nuclearExperience").classList.toggle("hidden", !active);
  $("#nuclearSitesPanel").classList.add("hidden");
  if (!active) {
    $("#nuclearQuote").classList.remove("hidden");
    $("#nuclearQuote").classList.remove("fading");
    $("#nuclearTimerView").classList.add("hidden");
    return;
  }
  if (showQuote) {
    $("#nuclearQuote").classList.remove("hidden");
    $("#nuclearQuote").classList.remove("fading");
    $("#nuclearTimerView").classList.add("hidden");
    nuclearQuoteTimer = setTimeout(() => {
      $("#nuclearQuote").classList.add("fading");
      nuclearQuoteTimer = setTimeout(() => {
        $("#nuclearQuote").classList.add("hidden");
        $("#nuclearTimerView").classList.remove("hidden");
      }, 2000);
    }, 1200);
  } else {
    $("#nuclearQuote").classList.add("hidden");
    $("#nuclearQuote").classList.remove("fading");
    $("#nuclearTimerView").classList.remove("hidden");
  }
  void paintNuclearSites();
}
async function refreshNuke(showQuote = false) {
  const [status, saved] = await Promise.all([
    chrome.runtime.sendMessage({ type: "nuclear.status" }).catch(() => null),
    chrome.storage.local.get({ activeStudyContract: null }),
  ]);
  activeStudyContract =
    saved.activeStudyContract?.active === true ? saved.activeStudyContract : null;
  nukeUntil = Number(status?.until) || 0;
  paintNuke();
  setNuclearExperience(nukeUntil > Date.now(), showQuote && nukeUntil > Date.now());
}
const nukeMsg = (t) => {
  const el = $("#nukeMsg");
  if (el) el.textContent = t || "";
};
function setNuclearDuration(minutes) {
  $("#nukeHours").value = String(Math.floor(minutes / 60));
  $("#nukeMinutes").value = String(minutes % 60);
}
document.querySelectorAll(".nuke-preset").forEach((button) => {
  button.addEventListener("click", () => setNuclearDuration(Number(button.dataset.min)));
});
$("#startNuclear").addEventListener("click", async () => {
  const hours = Number($("#nukeHours").value);
  const minutes = Number($("#nukeMinutes").value);
  const duration = hours * 60 + minutes;
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes > 59 ||
    duration < 1 ||
    duration > 1440
  ) {
    nukeMsg("Choose a duration between 1 minute and 24 hours.");
    return;
  }
  $("#startNuclear").disabled = true;
  nukeMsg("Starting...");
  const result = await chrome.runtime
    .sendMessage({
      type: "nuclear.start",
      minutes: duration,
      studyContract: studyContractDraft?.text,
    })
    .catch(() => null);
  if (!result || result.ok === false) {
    $("#startNuclear").disabled = false;
    nukeMsg(
      {
        empty: "Add sites to your block list first.",
        active: "Nuclear Mode is already running.",
        contract: "Enter what you will study before starting.",
        rules: "Chrome refused the block rules. Reload the extension.",
      }[result?.reason] || "Couldn't start. Reload the extension and try again.",
    );
    return;
  }
  nukeMsg("");
  chime();
  nukeUntil = Number(result.until) || 0;
  paintNuke();
  setNuclearExperience(true, true);
  studyContractDraft = null;
  void chrome.storage.local.remove("studyContractDraft");
  $("#nukeModal").classList.add("hidden");
  $("#hwBackdrop").classList.add("hidden");
});

async function paintNuclearSites(sites) {
  if (!sites) {
    const saved = await chrome.storage.local.get({ nuclearSites: [], blockedSites: [] });
    sites = nuclearSessionActive ? saved.nuclearSites : saved.blockedSites;
  }
  const list = $("#nuclearSitesList");
  if (!Array.isArray(sites) || sites.length === 0) {
    const empty = document.createElement("li");
    empty.className = "nuclear-site-empty";
    empty.textContent = "No sites added yet.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...sites.map((site) => {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = site;
      const lock = document.createElement("span");
      lock.className = "site-lock";
      lock.textContent = "Locked";
      item.append(label, lock);
      return item;
    }),
  );
}
function setNuclearSitesOpen(open) {
  $("#nuclearSitesPanel").classList.toggle("hidden", !open);
  if (open) {
    $("#nuclearSiteMessage").textContent = "";
    $("#nuclearSiteInput").focus();
    void paintNuclearSites();
  }
}
$("#manageNuclearSites").addEventListener("click", () => setNuclearSitesOpen(true));
$("#closeNuclearSites").addEventListener("click", () => setNuclearSitesOpen(false));
$("#nuclearSiteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const host = normalizeDomain($("#nuclearSiteInput").value);
  if (!host) {
    $("#nuclearSiteMessage").textContent = "Enter a site like example.com.";
    return;
  }
  const button = $("#nuclearSiteForm button");
  button.disabled = true;
  $("#nuclearSiteMessage").textContent = "Adding site...";
  const result = await chrome.runtime
    .sendMessage({ type: "nuclear.addSite", site: host })
    .catch(() => null);
  button.disabled = false;
  if (!result?.ok) {
    $("#nuclearSiteMessage").textContent =
      {
        invalid: "That site address isn't valid.",
        inactive: "Nuclear Mode is no longer active.",
        limit: "The active block list is full.",
      }[result?.reason] || "Couldn't apply that block rule. It will retry with the next sync.";
    return;
  }
  $("#nuclearSiteInput").value = "";
  $("#nuclearSiteMessage").textContent = result.duplicate
    ? "That site is already blocked."
    : `${host} is now locked until the session ends.`;
  await paintNuclearSites(result.sites);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.nuclearUntil) {
    const nextUntil = Number(changes.nuclearUntil.newValue) || 0;
    const started = nextUntil > Date.now() && Number(changes.nuclearUntil.oldValue) <= Date.now();
    nukeUntil = nextUntil;
    paintNuke();
    setNuclearExperience(nukeUntil > Date.now(), started);
    if (focusStatsOpen) void paintFocusStats();
  }
  if (changes.nuclearSites && !$("#nuclearSitesPanel").classList.contains("hidden")) {
    void paintNuclearSites(changes.nuclearSites.newValue);
  }
});
setInterval(() => {
  paintNuke();
  if (focusStatsOpen || nukeUntil > Date.now() || hw.qStart) void paintFocusStats();
}, 1000);
void refreshNuke();

/* ------------------------------------------------ floating frosted dock: habits & tasks */
const HABITS_KEY = "studypilot_habits";
const TASKS_KEY = "studypilot_tasks";
const dayKey = (d = new Date()) => d.toLocaleDateString("en-CA");
const yesterdayKey = () => dayKey(new Date(Date.now() - 86_400_000));

const DEFAULT_HABITS = ["Deep Work", "Revision", "Physical"].map((name) => ({
  id: name.toLowerCase().replace(/\s+/g, "-"),
  name,
  doneToday: false,
  streak: 0,
  lastDay: null,
}));

let dockHabits = [];
let dockTasks = [];

// A streak only survives if the habit was last done yesterday or today.
function rolloverHabits(list) {
  const today = dayKey(),
    yest = yesterdayKey();
  return list.map((h) => {
    if (h.doneToday && h.lastDay === today) return h;
    const keep = h.lastDay === today || h.lastDay === yest;
    return { ...h, doneToday: false, streak: keep ? h.streak : 0 };
  });
}

const saveHabits = () => chrome.storage.local.set({ [HABITS_KEY]: dockHabits });
const saveTasks = () => chrome.storage.local.set({ [TASKS_KEY]: dockTasks });

const CHECK_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const X_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

function paintDockHabits() {
  const done = dockHabits.filter((h) => h.doneToday).length;
  $("#habitDoneCount").textContent = `${done} of ${dockHabits.length} done`;
  $("#dockHabitList").replaceChildren(
    ...dockHabits.map((h) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = `dock-habit${h.doneToday ? " done" : ""}`;
      b.setAttribute("aria-pressed", String(h.doneToday));
      const dot = document.createElement("span");
      dot.className = "hdot";
      dot.innerHTML = CHECK_SVG;
      const name = document.createElement("span");
      name.className = "hname";
      name.textContent = h.name;
      const st = document.createElement("span");
      st.className = "streak";
      st.textContent = `${h.streak} day streak`;
      b.append(dot, name, st);
      b.addEventListener("click", () => {
        h.doneToday = !h.doneToday;
        h.lastDay = dayKey();
        h.streak = h.doneToday ? h.streak + 1 : Math.max(0, h.streak - 1);
        if (h.doneToday) chime();
        saveHabits();
        paintDockHabits();
      });
      li.append(b);
      return li;
    }),
  );
}

function paintDockTasks() {
  const open = dockTasks.filter((t) => !t.done).length;
  $("#taskOpenCount").textContent = open ? `${open} open` : "all clear";
  $("#dockTaskEmpty").classList.toggle("hidden", dockTasks.length > 0);
  $("#dockTaskList").replaceChildren(
    ...dockTasks.map((t) => {
      const li = document.createElement("li");
      li.className = `dock-task${t.done ? " done" : ""}`;
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "tdot";
      dot.innerHTML = CHECK_SVG;
      dot.setAttribute("aria-label", t.done ? "Mark as not done" : "Mark as done");
      dot.addEventListener("click", () => {
        t.done = !t.done;
        saveTasks();
        paintDockTasks();
      });
      const name = document.createElement("span");
      name.className = "tname";
      name.textContent = t.title;
      name.title = t.title;
      const del = document.createElement("button");
      del.type = "button";
      del.className = "tdel";
      del.innerHTML = X_SVG;
      del.setAttribute("aria-label", "Delete task");
      del.addEventListener("click", () => {
        dockTasks = dockTasks.filter((x) => x !== t);
        saveTasks();
        paintDockTasks();
      });
      li.append(dot, name, del);
      return li;
    }),
  );
}

$("#dockTaskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("#dockTaskInput");
  const title = input.value.trim();
  if (!title) return;
  dockTasks.push({
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    done: false,
  });
  input.value = "";
  saveTasks();
  paintDockTasks();
});

const dockPops = {
  habits: { pop: $("#habitsPop"), btn: $("#dockHabits") },
  tasks: { pop: $("#tasksPop"), btn: $("#dockTasks") },
};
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

document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && openDock) {
      setDockOpen(null);
      e.stopPropagation();
    }
  },
  true,
);

chrome.storage.local.get({ [HABITS_KEY]: DEFAULT_HABITS, [TASKS_KEY]: [] }).then((saved) => {
  dockHabits = rolloverHabits(
    Array.isArray(saved[HABITS_KEY]) ? saved[HABITS_KEY] : DEFAULT_HABITS,
  );
  dockTasks = Array.isArray(saved[TASKS_KEY]) ? saved[TASKS_KEY] : [];
  saveHabits();
  paintDockHabits();
  paintDockTasks();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[HABITS_KEY] && Array.isArray(changes[HABITS_KEY].newValue)) {
    dockHabits = changes[HABITS_KEY].newValue;
    paintDockHabits();
  }
  if (changes[TASKS_KEY] && Array.isArray(changes[TASKS_KEY].newValue)) {
    dockTasks = changes[TASKS_KEY].newValue;
    paintDockTasks();
  }
});

/* ------------------------------------------------ settings window */
const SAFEGUARD_PLEDGE =
  "I am intentionally unlocking this distraction, acknowledging that doing so weakens my discipline, delays my exam preparation, and wastes valuable hours that I will never get back.";
const CLEAN_KEY = "settingsCleanBrowsing";
const WALLPAPER_AUTO_KEY = "settingsWallpaperAutoRotate";
const CLOCK_24H_KEY = "settingsClock24h";
const START_WEEK_KEY = "settingsStartWeekOn";
const CLEAN_DEFAULTS = {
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
const HIDDEN_USAGE_SITES_KEY = "hiddenUsageSites";
const USAGE_TRACKING_KEY = "usageTrackingEnabled";
const OTHER_PLATFORM_FOCUS_KEYS = ["tiktokFocus", "facebookFocus", "xFocus", "snapchatFocus"];
const DEFAULT_BLOCKED_SITES = [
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
const settingsLayer = $("#settingsLayer");

let dailyLimits = {};
let distractionLimits = [];
let blockedSites = [];
let protectionSettings = {};
let otherPlatformFocus = {};
let cleanBrowsing = { ...CLEAN_DEFAULTS };
let pendingSettingsPledge = null;
let activeLimitLocks = {};
let settingsNuclearUntil = 0;
let focusMode = "pause";
let resetTime = "23:59";
let hiddenUsageSites = [];
let trackAudibleTabs = true;
let usageTrackingEnabled = true;
let startWeekOn = 0;
let hideTimerControls = false;
let settingsReturnFocus = null;

const isTypingTarget = (el) =>
  el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"));
const sendBackgroundMessage = (message) => chrome.runtime.sendMessage(message).catch(() => null);

function paintSettings() {
  renderLimits();
  renderBlockedSites();
  paintProtection();
  paintInAppBlocking();
  paintCleanBrowsing();
  paintSearchDisplay();
  paintGeneralSettings();
  paintUsageTracking();
  renderHiddenUsageSites();
  void paintUsageDashboard();
  void paintAccount();
}

async function openSettings() {
  if (!settingsLayer.classList.contains("hidden")) return;
  settingsReturnFocus = document.activeElement;
  setPhotoMenu(false);
  setFocusStatsOpen(false);
  setSearchOpen(false);
  setTopPopover(null);
  for (const [popoverId, buttonId] of [
    ["clockPopover", "clockMenuButton"],
    ["greetingPopover", "greetingMenuButton"],
    ["goalPopover", "goalMenuButton"],
  ]) {
    openInlinePopover(popoverId, buttonId, false);
  }
  showSettingsTab("protection");
  $("#settingsSyncMessage").textContent = "";
  settingsLayer.classList.remove("hidden");
  try {
    await sendBackgroundMessage({ type: "settings.pull" });
    await refreshSettingsState();
  } catch {
    $("#settingsSyncMessage").textContent = "Could not load the latest settings.";
  }
  paintSettings();
  $('[data-settings-tab][aria-pressed="true"]').focus();
}

function closeSettings() {
  if (settingsLayer.classList.contains("hidden")) return;
  settingsLayer.classList.add("hidden");
  pendingSettingsPledge = null;
  settingsReturnFocus?.focus?.();
}

function showSettingsTab(name) {
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    const on = tab.dataset.settingsTab === name;
    tab.classList.toggle("on", on);
    tab.setAttribute("aria-pressed", String(on));
  });
  document.querySelectorAll("[data-settings-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.settingsPanel !== name;
  });
}

function normalizeDomain(raw) {
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : "";
}

function formatUsageSeconds(seconds) {
  const minutes = Math.round(Math.max(0, Number(seconds) || 0) / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function isHiddenUsageSite(host) {
  return hiddenUsageSites.some((site) => host === site || host.endsWith(`.${site}`));
}

async function paintUsageDashboard() {
  const report = await sendBackgroundMessage({ type: "usage.report" });
  if (!report) {
    $("#usageDashboardSites").textContent = "Usage data is unavailable right now.";
    return;
  }
  const range = $("#usageDashboardRange").value;
  const sourceDays = Array.isArray(report.history) ? report.history : [];
  let sites = report.sites || [];
  let days = [];
  if (range === "yesterday") {
    const yesterday = sourceDays.length > 1 ? sourceDays[sourceDays.length - 2] : null;
    sites = yesterday?.sites || [];
  } else if (range === "7days") {
    days = sourceDays.map((day) => ({
      ...day,
      visibleSeconds: (day.sites || [])
        .filter((item) => !isHiddenUsageSite(item.host))
        .reduce((sum, item) => sum + item.seconds, 0),
    }));
    days.sort((a, b) => {
      const weekdayA = new Date(`${a.date}T12:00:00`).getDay();
      const weekdayB = new Date(`${b.date}T12:00:00`).getDay();
      return ((weekdayA - startWeekOn + 7) % 7) - ((weekdayB - startWeekOn + 7) % 7);
    });
    const byHost = new Map();
    days.forEach((day) =>
      (day.sites || []).forEach((item) => {
        if (isHiddenUsageSite(item.host)) return;
        byHost.set(item.host, (byHost.get(item.host) || 0) + item.seconds);
      }),
    );
    sites = [...byHost]
      .map(([host, seconds]) => ({ host, seconds }))
      .sort((a, b) => b.seconds - a.seconds);
  }
  sites = sites.filter((item) => !isHiddenUsageSite(item.host));
  const total =
    range === "7days"
      ? days.reduce((sum, day) => sum + day.visibleSeconds, 0)
      : sites.reduce((sum, item) => sum + item.seconds, 0);
  $("#usageDashboardTotal").textContent = formatUsageSeconds(total);
  $("#usageDashboardCount").textContent = String(sites.length);
  $("#usageDashboardFocus").textContent = $("#focusTime").textContent || "0m";
  const week = $("#usageDashboardWeek");
  week.hidden = range !== "7days";
  week.replaceChildren();
  if (range === "7days") {
    const peak = Math.max(1, ...days.map((day) => day.visibleSeconds));
    days.forEach((day) => {
      const column = document.createElement("div");
      column.className = "usage-dashboard-day";
      const bar = document.createElement("i");
      bar.style.height = `${Math.max(3, (day.visibleSeconds / peak) * 80)}px`;
      bar.title = formatUsageSeconds(day.visibleSeconds);
      const label = document.createElement("span");
      label.textContent = new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, {
        weekday: "short",
      });
      column.append(bar, label);
      week.append(column);
    });
  }
  const list = $("#usageDashboardSites");
  list.replaceChildren();
  if (!sites.length) {
    list.textContent =
      range === "today" ? "No browsing tracked yet today." : "No browsing history for this period.";
    return;
  }
  const peak = Math.max(1, ...sites.map((item) => item.seconds));
  sites.forEach((item) => {
    const row = document.createElement("div");
    row.className = "usage-dashboard-row";
    const head = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = item.host;
    const time = document.createElement("time");
    time.textContent = formatUsageSeconds(item.seconds);
    head.append(name);
    const bar = document.createElement("div");
    bar.className = "usage-dashboard-bar";
    const fill = document.createElement("span");
    fill.style.width = `${Math.max(2, (item.seconds / peak) * 100)}%`;
    bar.append(fill);
    const share = document.createElement("small");
    const sessions = Number(item.sessions) || 0;
    share.textContent = `${sessions} session${sessions === 1 ? "" : "s"} · ${Math.round((item.seconds / Math.max(1, total)) * 100)}% of tracked browsing`;
    row.append(head, time, bar, share);
    list.append(row);
  });
}

function paintUsageTracking() {
  $("#trackAudibleTabs").checked = trackAudibleTabs;
  $("#usageTrackingDisabled").checked = !usageTrackingEnabled;
  $("#trackingResetTime").value = resetTime;
}

function paintGeneralSettings() {
  $("#startWeekOn").value = String(startWeekOn);
  $("#hideTimerControls").checked = hideTimerControls;
}

function renderHiddenUsageSites() {
  const list = $("#hiddenSiteList");
  list.replaceChildren();
  if (!hiddenUsageSites.length) {
    const empty = document.createElement("li");
    empty.className = "limit-empty";
    empty.textContent = "No hidden websites.";
    list.append(empty);
    return;
  }
  hiddenUsageSites.forEach((site) => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = site;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Show";
    remove.setAttribute("aria-label", `Show ${site} in usage dashboard`);
    remove.dataset.removeHiddenSite = site;
    item.append(label, remove);
    list.append(item);
  });
}

async function refreshSettingsState() {
  const saved = await chrome.storage.local.get({
    blockedSites: DEFAULT_BLOCKED_SITES,
    dailyLimits: {},
    focusMode: "pause",
    resetTime: "23:59",
    guardEnabled: true,
    notificationsEnabled: true,
    limitsEnabled: true,
    instagramFocus: true,
    youtubeFocus: true,
    youtubeStudyMode: true,
    nuclearUntil: 0,
    hiddenUsageSites: [],
    trackAudibleTabs: true,
    usageTrackingEnabled: true,
    [START_WEEK_KEY]: 0,
    hideTimerControls: false,
    tiktokFocus: false,
    facebookFocus: false,
    xFocus: false,
    snapchatFocus: false,
  });
  const snapshot = await sendBackgroundMessage({ type: "limits.snapshot" });
  activeLimitLocks = Object.fromEntries(
    Object.entries(snapshot?.locks || {}).filter(([, until]) => Number(until) > Date.now()),
  );
  dailyLimits = saved.dailyLimits && typeof saved.dailyLimits === "object" ? saved.dailyLimits : {};
  distractionLimits = Object.entries(dailyLimits).map(([domain, minutes]) => ({
    domain,
    minutes: Number(minutes) || 0,
  }));
  blockedSites = Array.isArray(saved.blockedSites)
    ? [...new Set(saved.blockedSites)]
    : [...DEFAULT_BLOCKED_SITES];
  protectionSettings = {
    guardEnabled: saved.guardEnabled !== false,
    notificationsEnabled: saved.notificationsEnabled !== false,
    limitsEnabled: snapshot?.enabled !== false && saved.limitsEnabled !== false,
    instagramFocus: saved.instagramFocus !== false,
    youtubeFocus: saved.youtubeFocus !== false,
    youtubeStudyMode: saved.youtubeStudyMode !== false,
  };
  otherPlatformFocus = Object.fromEntries(
    OTHER_PLATFORM_FOCUS_KEYS.map((key) => [key, saved[key] === true]),
  );
  focusMode = ["off", "pause", "subtract"].includes(saved.focusMode) ? saved.focusMode : "pause";
  resetTime = snapshot?.resetTime || saved.resetTime || "23:59";
  settingsNuclearUntil = Number(saved.nuclearUntil) || 0;
  $("#limitResetTime").value = resetTime;
  $("#trackingResetTime").value = resetTime;
  hiddenUsageSites = Array.isArray(saved.hiddenUsageSites)
    ? [...new Set(saved.hiddenUsageSites.map(normalizeDomain).filter(Boolean))]
    : [];
  trackAudibleTabs = saved.trackAudibleTabs !== false;
  usageTrackingEnabled = saved.usageTrackingEnabled !== false;
  startWeekOn = Number(saved[START_WEEK_KEY]) === 1 ? 1 : 0;
  hideTimerControls = saved.hideTimerControls === true;
}

function paintProtection() {
  Object.entries(protectionSettings).forEach(([key, enabled]) => {
    $(`#${key}`).checked = enabled;
  });
  const locked = Object.keys(activeLimitLocks).length > 0;
  $("#limitsEnabled").disabled = locked;
  $("#limitResetTime").disabled = locked;
  $("#saveResetTime").disabled = locked;
  $("#distractionMode").value = focusMode;
  $("#youtubeStudyMode").checked = protectionSettings.youtubeStudyMode;
}

function paintInAppBlocking() {
  document.querySelectorAll("[data-platform-focus]").forEach((input) => {
    input.checked = otherPlatformFocus[input.dataset.platformFocus] === true;
  });
}

function renderLimits() {
  const list = $("#limitList");
  if (!distractionLimits.length) {
    const empty = document.createElement("li");
    empty.className = "limit-empty";
    empty.textContent = "No daily limits yet.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...distractionLimits.map((item) => {
      const li = document.createElement("li");
      li.className = "limit-row";
      const head = document.createElement("div");
      head.className = "limit-head";
      const domain = document.createElement("span");
      domain.className = "limit-domain";
      domain.textContent = item.domain;
      const value = document.createElement("span");
      value.className = "limit-value";
      value.textContent = `${item.minutes} min/day`;
      const remove = document.createElement("button");
      const locked = Number(activeLimitLocks[item.domain]) > Date.now();
      remove.type = "button";
      remove.className = "limit-remove";
      remove.textContent = locked ? "Locked" : "Remove";
      remove.disabled = locked;
      remove.dataset.removeLimit = item.domain;
      if (locked) remove.title = "Locked until the daily reset";
      head.append(domain, value, remove);
      li.append(head);
      return li;
    }),
  );
}

function renderBlockedSites() {
  const list = $("#blockedSiteList");
  const nuclearLocked = settingsNuclearUntil > Date.now();
  $("#blockedSiteForm")
    .querySelectorAll("input,button")
    .forEach((control) => {
      control.disabled = nuclearLocked;
    });
  $("#blockedSiteMessage").textContent = nuclearLocked
    ? "Nuclear Mode is active. Add session-only sites from Manage blocked sites."
    : "";
  if (!blockedSites.length) {
    const empty = document.createElement("li");
    empty.className = "limit-empty";
    empty.textContent = "No blocked sites yet.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...blockedSites.map((host) => {
      const li = document.createElement("li");
      li.className = "limit-row";
      const head = document.createElement("div");
      head.className = "limit-head";
      const domain = document.createElement("span");
      domain.className = "limit-domain";
      domain.textContent = host;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "limit-remove";
      remove.textContent = "Remove";
      remove.disabled = nuclearLocked;
      remove.dataset.removeBlockedSite = host;
      head.append(domain, remove);
      li.append(head);
      return li;
    }),
  );
}

function showSettingsPledge(kind, host) {
  pendingSettingsPledge = { kind, host };
  const limit = kind === "limit";
  const box = $(limit ? "#limitPledge" : "#blockPledge");
  const prompt = $(limit ? "#limitPledgePrompt" : "#blockPledgePrompt");
  const input = $(limit ? "#limitPledgeInput" : "#blockPledgeInput");
  const confirm = $(limit ? "#confirmLimitPledge" : "#confirmBlockPledge");
  prompt.textContent = `To remove ${host}, type this statement exactly: ${SAFEGUARD_PLEDGE}`;
  input.value = "";
  confirm.disabled = true;
  box.classList.remove("hidden");
  input.focus();
}

function updatePledge(input, confirm) {
  const value = input.value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/^ /, "");
  if (!SAFEGUARD_PLEDGE.startsWith(value)) {
    input.value = "";
    confirm.disabled = true;
    return;
  }
  input.value = value;
  confirm.disabled = value !== SAFEGUARD_PLEDGE;
}

function hideSettingsPledge(kind) {
  pendingSettingsPledge = null;
  $(`#${kind === "limit" ? "limitPledge" : "blockPledge"}`).classList.add("hidden");
}

let plannerPrefsQueue = Promise.resolve();
function syncPlannerPrefs(patch) {
  const write = async () => {
    const uid = await uidOf();
    if (!uid) {
      $("#settingsSyncMessage").textContent = "Saved on this device. Sign in to sync settings.";
      return false;
    }
    const profilePath = `/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}`;
    const rows = await api(`${profilePath}&select=planner_prefs`).catch(() => null);
    if (!Array.isArray(rows) || !rows[0]) {
      $("#settingsSyncMessage").textContent =
        "Saved on this device, but account settings could not be loaded.";
      return false;
    }
    const current =
      rows[0].planner_prefs && typeof rows[0].planner_prefs === "object"
        ? rows[0].planner_prefs
        : {};
    const prefs = { ...current, ...patch };
    const saved = await api(profilePath, true, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ planner_prefs: prefs }),
    }).catch(() => null);
    if (!saved) {
      $("#settingsSyncMessage").textContent = "Saved on this device, but account sync failed.";
      return false;
    }
    const { newtabCache } = await chrome.storage.local.get("newtabCache");
    if (newtabCache)
      await chrome.storage.local.set({ newtabCache: { ...newtabCache, syncedAt: Date.now() } });
    $("#settingsSyncMessage").textContent = "Settings synced to your StudyPilot account.";
    await sendBackgroundMessage({ type: "settings.pull" });
    return true;
  };
  const operation = plannerPrefsQueue.then(write, write);
  plannerPrefsQueue = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}

async function saveProtectionSettings() {
  const next = {
    guardEnabled: $("#guardEnabled").checked,
    notificationsEnabled: $("#notificationsEnabled").checked,
    limitsEnabled: $("#limitsEnabled").checked,
    instagramFocus: $("#instagramFocus").checked,
    youtubeFocus: $("#youtubeFocus").checked,
    youtubeStudyMode: $("#youtubeStudyMode").checked,
  };
  const snapshot = await sendBackgroundMessage({ type: "limits.snapshot" });
  activeLimitLocks = Object.fromEntries(
    Object.entries(snapshot?.locks || {}).filter(([, until]) => Number(until) > Date.now()),
  );
  if (!next.limitsEnabled && Object.keys(activeLimitLocks).length) {
    $("#limitsEnabled").checked = true;
    $("#settingsSyncMessage").textContent = "Limits are locked until the daily reset.";
    return;
  }
  protectionSettings = next;
  focusMode = $("#distractionMode").value;
  await chrome.storage.local.set({ ...next, focusMode });
  const refreshed = await sendBackgroundMessage({ type: "settings.changed" });
  if (!refreshed?.ok)
    $("#settingsSyncMessage").textContent = "Saved on this device; enforcement could not refresh.";
  await syncPlannerPrefs({
    extensionSettings: { ...next, ...otherPlatformFocus },
    distractionMode: focusMode,
    autoPauseDistractions: focusMode !== "off" && next.guardEnabled,
  });
}

async function saveLimitToAccount() {
  await refreshSettingsState();
  renderLimits();
  await syncPlannerPrefs({ dailySiteLimits: dailyLimits });
}

$("#limitForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#limitDomain");
  const error = $("#limitError");
  const domain = normalizeDomain(input.value);
  const minutes = Math.round(Number($("#limitMinutes").value));
  if (!domain || minutes < 1 || minutes > 1440) {
    error.textContent = "Enter a website and a daily limit between 1 and 1440 minutes.";
    return;
  }
  const result = await sendBackgroundMessage({ type: "limits.set", host: domain, minutes });
  if (!result?.ok) {
    error.textContent =
      result?.reason === "locked"
        ? `${domain} is locked until the daily reset.`
        : "Could not apply that limit.";
    return;
  }
  input.value = "";
  error.textContent = "";
  await saveLimitToAccount();
});

$("#limitList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-limit]");
  if (button && !button.disabled) showSettingsPledge("limit", button.dataset.removeLimit);
});
$("#blockedSiteList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-blocked-site]");
  if (button && !button.disabled) showSettingsPledge("block", button.dataset.removeBlockedSite);
});
$("#blockedSiteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("#blockedSiteDomain");
  const host = normalizeDomain(input.value);
  const session = await chrome.storage.local.get({ nuclearUntil: 0 });
  settingsNuclearUntil = Number(session.nuclearUntil) || 0;
  if (settingsNuclearUntil > Date.now()) {
    $("#blockedSiteMessage").textContent = "Add session-only sites from Manage blocked sites.";
    return;
  }
  if (!host) {
    $("#blockedSiteMessage").textContent = "Enter a website like youtube.com.";
    return;
  }
  if (blockedSites.includes(host)) {
    $("#blockedSiteMessage").textContent = `${host} is already in the list.`;
    return;
  }
  blockedSites = [...blockedSites, host];
  await chrome.storage.local.set({ blockedSites });
  input.value = "";
  renderBlockedSites();
  await sendBackgroundMessage({ type: "settings.changed" });
  await syncPlannerPrefs({ blockedSites });
});

async function confirmSettingsPledge(kind) {
  if (pendingSettingsPledge?.kind !== kind) return;
  const input = $(`#${kind === "limit" ? "limitPledgeInput" : "blockPledgeInput"}`);
  if (input.value !== SAFEGUARD_PLEDGE) return;
  const host = pendingSettingsPledge.host;
  if (kind === "limit") {
    const result = await sendBackgroundMessage({ type: "limits.remove", host });
    if (!result?.ok) {
      $("#limitError").textContent =
        result?.reason === "locked"
          ? `${host} is locked until the daily reset.`
          : "Could not remove that limit.";
      hideSettingsPledge(kind);
      return;
    }
    hideSettingsPledge(kind);
    await saveLimitToAccount();
    return;
  }
  const session = await chrome.storage.local.get({ nuclearUntil: 0 });
  settingsNuclearUntil = Number(session.nuclearUntil) || 0;
  if (settingsNuclearUntil > Date.now()) {
    $("#blockedSiteMessage").textContent = "Sites cannot be removed while Nuclear Mode is active.";
    hideSettingsPledge(kind);
    return;
  }
  blockedSites = blockedSites.filter((site) => site !== host);
  await chrome.storage.local.set({ blockedSites });
  hideSettingsPledge(kind);
  renderBlockedSites();
  await sendBackgroundMessage({ type: "settings.changed" });
  await syncPlannerPrefs({ blockedSites });
}

$("#limitPledgeInput").addEventListener("input", () =>
  updatePledge($("#limitPledgeInput"), $("#confirmLimitPledge")),
);
$("#blockPledgeInput").addEventListener("input", () =>
  updatePledge($("#blockPledgeInput"), $("#confirmBlockPledge")),
);
$("#cancelLimitPledge").addEventListener("click", () => hideSettingsPledge("limit"));
$("#cancelBlockPledge").addEventListener("click", () => hideSettingsPledge("block"));
$("#confirmLimitPledge").addEventListener("click", () => void confirmSettingsPledge("limit"));
$("#confirmBlockPledge").addEventListener("click", () => void confirmSettingsPledge("block"));
$("#saveResetTime").addEventListener("click", async () => {
  const value = $("#limitResetTime").value;
  const result = await sendBackgroundMessage({ type: "reset.set", value });
  if (!result?.ok) {
    $("#limitError").textContent =
      result?.reason === "locked"
        ? "The reset time is locked until the current limit resets."
        : "Enter a valid reset time.";
    return;
  }
  resetTime = value;
  $("#limitError").textContent = "";
  await syncPlannerPrefs({ limitResetTime: value });
});

function paintCleanBrowsing() {
  document.querySelectorAll("[data-clean]").forEach((input) => {
    input.checked = cleanBrowsing[input.dataset.clean] === true;
  });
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
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("#wallpaperAuto").checked = wpAuto;
  $("#clock24h").checked = use24h;
  $("#clock24hToggle").checked = use24h;
  $("#includeNameSetting").checked = includeName;
  $("#mantraSetting").checked = showMantra;
}
$("#settingsEngines").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-settings-engine]");
  if (!b) return;
  searchEngine = b.dataset.settingsEngine;
  void chrome.storage.local.set({ [ENGINE_KEY]: searchEngine });
  paintSearchEngine();
  paintSearchDisplay();
});
$(".settings-panels").addEventListener("change", async (event) => {
  const input = event.target.closest("[data-platform-focus]");
  if (!input) return;
  const key = input.dataset.platformFocus;
  if (!OTHER_PLATFORM_FOCUS_KEYS.includes(key)) return;
  otherPlatformFocus = { ...otherPlatformFocus, [key]: input.checked };
  await chrome.storage.local.set({ [key]: input.checked });
  const result = await sendBackgroundMessage({ type: "settings.changed" });
  if (!result?.ok)
    $("#settingsSyncMessage").textContent = "Saved on this device; site filters could not refresh.";
  await syncPlannerPrefs({ extensionSettings: { ...protectionSettings, ...otherPlatformFocus } });
});
$(".settings-panels").addEventListener("click", (event) => {
  const button = event.target.closest("[data-app-block-toggle]");
  if (!button) return;
  const panel = document.getElementById(button.getAttribute("aria-controls"));
  const opening = button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(opening));
  panel.hidden = !opening;
});
$("#wallpaperAuto").addEventListener("change", (e) => {
  wpAuto = e.target.checked;
  void chrome.storage.local.set({ [WALLPAPER_AUTO_KEY]: wpAuto });
  scheduleWallpaper();
});
$("#clock24h").addEventListener("change", (e) => {
  use24h = e.target.checked;
  $("#clock24hToggle").checked = use24h;
  void chrome.storage.local.set({ [CLOCK_24H_KEY]: use24h });
  tick();
});
[
  "guardEnabled",
  "limitsEnabled",
  "instagramFocus",
  "youtubeFocus",
  "youtubeStudyMode",
  "notificationsEnabled",
].forEach(
  (id) => {
    $(`#${id}`).addEventListener("change", () => void saveProtectionSettings());
  },
);
$("#distractionMode").addEventListener("change", () => void saveProtectionSettings());
$("#includeNameSetting").addEventListener("change", async (event) => {
  includeName = event.target.checked;
  await chrome.storage.local.set({ [INCLUDE_NAME_KEY]: includeName });
  tick();
});
$("#mantraSetting").addEventListener("change", async (event) => {
  showMantra = event.target.checked;
  $("#quoteButton").classList.toggle("hidden", !showMantra);
  await chrome.storage.local.set({ [MANTRA_KEY]: showMantra });
});
$("#usageDashboardRange").addEventListener("change", () => void paintUsageDashboard());
$("#startWeekOn").addEventListener("change", async (event) => {
  startWeekOn = Number(event.target.value) === 1 ? 1 : 0;
  await chrome.storage.local.set({ [START_WEEK_KEY]: startWeekOn });
  void paintUsageDashboard();
});
$("#hideTimerControls").addEventListener("change", async (event) => {
  hideTimerControls = event.target.checked;
  await chrome.storage.local.set({ hideTimerControls });
});
$("#trackAudibleTabs").addEventListener("change", async (event) => {
  trackAudibleTabs = event.target.checked;
  await chrome.storage.local.set({ trackAudibleTabs });
  await sendBackgroundMessage({ type: "settings.changed" });
});
$("#usageTrackingDisabled").addEventListener("change", async (event) => {
  usageTrackingEnabled = !event.target.checked;
  await chrome.storage.local.set({ [USAGE_TRACKING_KEY]: usageTrackingEnabled });
  $("#privacyMessage").textContent = usageTrackingEnabled
    ? "Usage analytics resumed. Limit enforcement was not changed."
    : "Usage analytics paused. Daily limit enforcement is unchanged.";
  await sendBackgroundMessage({ type: "settings.changed" });
});
$("#saveTrackingResetTime").addEventListener("click", async () => {
  const value = $("#trackingResetTime").value;
  const result = await sendBackgroundMessage({ type: "reset.set", value });
  if (!result?.ok) {
    $("#trackingError").textContent =
      result?.reason === "locked"
        ? "The reset time is locked until the current limit resets."
        : "Enter a valid reset time.";
    return;
  }
  resetTime = value;
  $("#limitResetTime").value = value;
  $("#trackingError").textContent = "";
  await syncPlannerPrefs({ limitResetTime: value });
});
$("#hiddenSiteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("#hiddenSiteDomain");
  const site = normalizeDomain(input.value);
  if (!site) {
    $("#trackingError").textContent = "Enter a website like example.com.";
    return;
  }
  if (!hiddenUsageSites.includes(site)) hiddenUsageSites.push(site);
  await chrome.storage.local.set({ [HIDDEN_USAGE_SITES_KEY]: hiddenUsageSites });
  input.value = "";
  $("#trackingError").textContent = "";
  renderHiddenUsageSites();
  void paintUsageDashboard();
});
$("#hiddenSiteList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-hidden-site]");
  if (!button) return;
  hiddenUsageSites = hiddenUsageSites.filter((site) => site !== button.dataset.removeHiddenSite);
  await chrome.storage.local.set({ [HIDDEN_USAGE_SITES_KEY]: hiddenUsageSites });
  renderHiddenUsageSites();
  void paintUsageDashboard();
});

const BACKUP_KEYS = [
  "blockedSites",
  "dailyLimits",
  "focusMode",
  "resetTime",
  "guardEnabled",
  "notificationsEnabled",
  "limitsEnabled",
  "instagramFocus",
  "youtubeFocus",
  ...OTHER_PLATFORM_FOCUS_KEYS,
  CLEAN_KEY,
  WALLPAPER_AUTO_KEY,
  CLOCK_24H_KEY,
  START_WEEK_KEY,
  "hideTimerControls",
  HIDDEN_USAGE_SITES_KEY,
  "trackAudibleTabs",
  USAGE_TRACKING_KEY,
  "siteUsageHistory",
  "siteUsageSessions",
];
$("#exportUsageData").addEventListener("click", async () => {
  try {
    const stored = await chrome.storage.local.get(BACKUP_KEYS);
    const backup = {
      format: "StudyPilotFocusBackup",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: stored,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "studypilot-focus-backup.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $("#privacyMessage").textContent = "Settings and local website-usage history exported.";
  } catch (error) {
    console.error("Could not export extension backup.", error);
    $("#privacyMessage").textContent = "Could not export the backup.";
  }
});
$("#importUsageData").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error("The backup file is too large.");
    const backup = JSON.parse(await file.text());
    if (
      backup?.format !== "StudyPilotFocusBackup" ||
      backup.version !== 1 ||
      !backup.data ||
      typeof backup.data !== "object"
    ) {
      throw new Error("This is not a supported StudyPilot Focus backup.");
    }
    const snapshot = await sendBackgroundMessage({ type: "limits.snapshot" });
    if (Object.keys(snapshot?.locks || {}).length)
      throw new Error("Wait for active site limits to reset before restoring a backup.");
    const data = backup.data;
    const restored = {};
    for (const key of [
      "guardEnabled",
      "notificationsEnabled",
      "limitsEnabled",
      "instagramFocus",
      "youtubeFocus",
      ...OTHER_PLATFORM_FOCUS_KEYS,
      "trackAudibleTabs",
      USAGE_TRACKING_KEY,
      WALLPAPER_AUTO_KEY,
      CLOCK_24H_KEY,
      "hideTimerControls",
    ]) {
      if (typeof data[key] === "boolean") restored[key] = data[key];
    }
    if (Number(data[START_WEEK_KEY]) === 0 || Number(data[START_WEEK_KEY]) === 1)
      restored[START_WEEK_KEY] = Number(data[START_WEEK_KEY]);
    if (Array.isArray(data.blockedSites))
      restored.blockedSites = [
        ...new Set(
          data.blockedSites
            .map((site) => (typeof site === "string" ? normalizeDomain(site) : ""))
            .filter(Boolean),
        ),
      ];
    if (Array.isArray(data[HIDDEN_USAGE_SITES_KEY]))
      restored[HIDDEN_USAGE_SITES_KEY] = [
        ...new Set(
          data[HIDDEN_USAGE_SITES_KEY].map((site) =>
            typeof site === "string" ? normalizeDomain(site) : "",
          ).filter(Boolean),
        ),
      ];
    if (data[CLEAN_KEY] && typeof data[CLEAN_KEY] === "object") {
      restored[CLEAN_KEY] = Object.fromEntries(
        Object.keys(CLEAN_DEFAULTS)
          .filter((key) => typeof data[CLEAN_KEY][key] === "boolean")
          .map((key) => [key, data[CLEAN_KEY][key]]),
      );
    }
    if (
      data.dailyLimits &&
      typeof data.dailyLimits === "object" &&
      !Array.isArray(data.dailyLimits)
    ) {
      restored.dailyLimits = Object.fromEntries(
        Object.entries(data.dailyLimits)
          .map(([host, minutes]) => [
            normalizeDomain(host),
            Math.min(1440, Math.max(1, Math.round(Number(minutes) || 0))),
          ])
          .filter(([host, minutes]) => host && minutes),
      );
    }
    if (typeof data.resetTime === "string" && /^\d{1,2}:\d{2}$/.test(data.resetTime))
      restored.resetTime = data.resetTime;
    if (["off", "pause", "subtract"].includes(data.focusMode)) restored.focusMode = data.focusMode;
    if (
      data.siteUsageHistory &&
      typeof data.siteUsageHistory === "object" &&
      !Array.isArray(data.siteUsageHistory)
    ) {
      const entries = Object.entries(data.siteUsageHistory).filter(
        ([key, seconds]) =>
          /^\d{4}-\d{2}-\d{2}:[a-z0-9.-]+$/.test(key) &&
          Number.isFinite(Number(seconds)) &&
          Number(seconds) >= 0,
      );
      if (entries.length > 10_000) throw new Error("The backup contains too much usage history.");
      restored.siteUsageHistory = Object.fromEntries(entries);
    }
    if (
      data.siteUsageSessions &&
      typeof data.siteUsageSessions === "object" &&
      !Array.isArray(data.siteUsageSessions)
    ) {
      const entries = Object.entries(data.siteUsageSessions).filter(
        ([key, count]) =>
          /^\d{4}-\d{2}-\d{2}:[a-z0-9.-]+$/.test(key) &&
          Number.isInteger(Number(count)) &&
          Number(count) >= 0,
      );
      if (entries.length > 10_000) throw new Error("The backup contains too many session records.");
      restored.siteUsageSessions = Object.fromEntries(entries);
    }
    await chrome.storage.local.set(restored);
    await sendBackgroundMessage({ type: "settings.changed" });
    await refreshSettingsState();
    paintSettings();
    $("#privacyMessage").textContent = "Backup restored. Account credentials were not imported.";
  } catch (error) {
    $("#privacyMessage").textContent =
      error instanceof Error ? error.message : "Could not restore the backup.";
  }
});
$("#clearUsageData").addEventListener("click", async () => {
  if (
    !window.confirm(
      "Clear local website-usage history? Daily limit enforcement data will remain unchanged.",
    )
  )
    return;
  const result = await sendBackgroundMessage({ type: "usage.clear" });
  if (!result?.ok) {
    $("#privacyMessage").textContent = "Could not clear website-usage history.";
    return;
  }
  $("#privacyMessage").textContent =
    "Website-usage history cleared. Daily limit enforcement was unchanged.";
  void paintUsageDashboard();
});

async function paintAccount() {
  const { authSession, newtabCache } = await chrome.storage.local.get([
    "authSession",
    "newtabCache",
  ]);
  const signedIn = Boolean(authSession?.user?.id);
  $("#accountStatus").textContent = signedIn ? "Connected" : "Not connected";
  $("#accountEmail").textContent = authSession?.user?.email || "None";
  $("#accountName").textContent =
    displayName === "there" ? newtabCache?.name || "Not set" : displayName;
  $("#accountSynced").textContent = newtabCache?.syncedAt
    ? new Date(newtabCache.syncedAt).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: !use24h,
      })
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
  const tab = e.target.closest("[data-settings-tab]");
  if (tab) showSettingsTab(tab.dataset.settingsTab);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !settingsLayer.classList.contains("hidden")) {
    closeSettings();
    return;
  }
  if (e.key !== "," || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
  e.preventDefault();
  openSettings();
});

chrome.storage.local
  .get({ [CLEAN_KEY]: CLEAN_DEFAULTS, [WALLPAPER_AUTO_KEY]: true, [CLOCK_24H_KEY]: false })
  .then((saved) => {
    cleanBrowsing = { ...CLEAN_DEFAULTS, ...saved[CLEAN_KEY] };
    wpAuto = saved[WALLPAPER_AUTO_KEY] !== false;
    use24h = saved[CLOCK_24H_KEY] === true;
    paintSearchDisplay();
    tick();
    scheduleWallpaper();
  });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || settingsLayer.classList.contains("hidden")) return;
  if (
    changes.blockedSites ||
    changes.dailyLimits ||
    changes.limitLocks ||
    changes.nuclearUntil ||
    changes.guardEnabled ||
    changes.limitsEnabled ||
    changes.focusMode ||
    OTHER_PLATFORM_FOCUS_KEYS.some((key) => changes[key])
  ) {
    void refreshSettingsState().then(paintSettings);
  }
});

$("#includeNameSetting").checked = includeName;
$("#mantraSetting").checked = showMantra;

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
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("That address doesn't look right.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    throw new Error("Only http and https links are allowed.");
  if (!parsed.hostname.includes(".")) throw new Error("Enter a full website like youtube.com.");
  return parsed.href;
}

function faviconFor(url) {
  try {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=64`;
  } catch {
    return "";
  }
}

function paintBookmarks() {
  const grid = $("#bookmarkGrid");
  grid.replaceChildren(
    ...links.map((link) => {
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
        img.addEventListener(
          "error",
          () => {
            const initial = document.createElement("span");
            initial.className = "bookmark-initial";
            initial.textContent = (link.title || "?").charAt(0).toUpperCase();
            img.replaceWith(initial);
          },
          { once: true },
        );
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
      del.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      del.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        removeLink(link.id);
      });
      del.addEventListener("keydown", (e) => e.stopPropagation());
      tile.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        removeLink(link.id);
      });
      tile.append(icon, title, del);
      return tile;
    }),
  );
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
    $("#linkUrl").value = "";
    $("#linkTitle").value = "";
    error.textContent = "";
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

function openStudyContract(action) {
  pendingStudyAction = action;
  $("#hwBackdrop").classList.remove("hidden");
  $("#studyContractInput").value = "";
  $("#studyContractModal").classList.remove("hidden");
  setTimeout(() => $("#studyContractInput").focus(), 0);
}

function closeStudyContract() {
  pendingStudyAction = null;
  $("#studyContractModal").classList.add("hidden");
  $("#hwBackdrop").classList.add("hidden");
}

$("#studyContractForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("#studyContractInput").value.trim();
  if (!text) {
    $("#studyContractInput").focus();
    return;
  }
  studyContractDraft = { text: text.slice(0, 160), source: pendingStudyAction };
  void chrome.storage.local.set({ studyContractDraft });
  const action = pendingStudyAction;
  pendingStudyAction = null;
  $("#studyContractModal").classList.add("hidden");
  if (action === "homework") openHomeworkModal();
  if (action === "nuclear") openNuclearModal();
});
$("#studyContractClose").addEventListener("click", closeStudyContract);
$("#studyContractCancel").addEventListener("click", closeStudyContract);

function openSettingsModal() {
  openSettings();
}

document.querySelectorAll("#focusPopover [data-focus-action]").forEach((btn) => {
  btn.addEventListener("click", () => {
    setTopPopover(null);
    openStudyContract(btn.dataset.focusAction === "homework" ? "homework" : "nuclear");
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
  if (
    ($("#linksPopover").classList.contains("open") ||
      $("#focusPopover").classList.contains("open")) &&
    !e.target.closest(".control-popover, .top-controls")
  )
    setTopPopover(null);
  if (focusStatsOpen && !e.target.closest("#focusStats, #focusSummary")) setFocusStatsOpen(false);
  if (
    $("#nuclearSitesPanel").classList.contains("hidden") === false &&
    !e.target.closest("#nuclearSitesPanel, #manageNuclearSites")
  )
    setNuclearSitesOpen(false);
  for (const [popoverId, buttonId] of [
    ["clockPopover", "clockMenuButton"],
    ["greetingPopover", "greetingMenuButton"],
    ["goalPopover", "goalMenuButton"],
  ]) {
    if (
      $(`#${popoverId}`).classList.contains("open") &&
      !e.target.closest(`#${popoverId}, #${buttonId}`)
    )
      openInlinePopover(popoverId, buttonId, false);
  }
  if (
    $("#searchEngineMenu").classList.contains("open") &&
    !e.target.closest("#searchEngineMenu, #searchEngineButton")
  ) {
    $("#searchEngineMenu").classList.remove("open");
    $("#searchEngineMenu").setAttribute("aria-hidden", "true");
    $("#searchEngineButton").setAttribute("aria-expanded", "false");
  }
});
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape") return;
    if (!$("#nuclearSitesPanel").classList.contains("hidden")) {
      setNuclearSitesOpen(false);
      e.stopPropagation();
    }
    if (focusStatsOpen) {
      setFocusStatsOpen(false);
      e.stopPropagation();
    }
    if ($("#photoMenu").classList.contains("open")) {
      setPhotoMenu(false);
      e.stopPropagation();
    }
    if ($("#searchPopover").classList.contains("open")) {
      setSearchOpen(false);
      e.stopPropagation();
    }
    for (const [popoverId, buttonId] of [
      ["clockPopover", "clockMenuButton"],
      ["greetingPopover", "greetingMenuButton"],
      ["goalPopover", "goalMenuButton"],
    ]) {
      if ($(`#${popoverId}`).classList.contains("open")) {
        openInlinePopover(popoverId, buttonId, false);
        e.stopPropagation();
      }
    }
    if ($("#searchEngineMenu").classList.contains("open")) {
      $("#searchEngineMenu").classList.remove("open");
      $("#searchEngineMenu").setAttribute("aria-hidden", "true");
      $("#searchEngineButton").setAttribute("aria-expanded", "false");
      e.stopPropagation();
    }
    if (
      $("#linksPopover").classList.contains("open") ||
      $("#focusPopover").classList.contains("open")
    ) {
      setTopPopover(null);
      e.stopPropagation();
    }
  },
  true,
);

chrome.storage.local.get({ [LINKS_KEY]: DEFAULT_LINKS }).then((saved) => {
  links =
    Array.isArray(saved[LINKS_KEY]) && saved[LINKS_KEY].length ? saved[LINKS_KEY] : DEFAULT_LINKS;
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
