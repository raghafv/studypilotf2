const CFG = globalThis.STUDYPILOT_CONFIG;
const $ = (s) => document.querySelector(s);

function tick() {
  const now = new Date();
  $("#clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("#date").textContent = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
tick();
setInterval(tick, 10_000);

$("#search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (q) location.href = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
});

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

function paint(d) {
  if (!d) return;
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const g = $("#greeting");
  g.replaceChildren(`${part}, `);
  const nm = document.createElement("span");
  nm.className = "editable"; nm.title = "Click to change your name";
  nm.textContent = d.name ? d.name.split(" ")[0] : "add your name";
  nm.addEventListener("click", () => editName(nm, d));
  g.append(nm, ".");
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

function editName(nm, d) {
  const input = document.createElement("input");
  input.className = "inline-edit"; input.value = d.name || ""; input.placeholder = "Your name"; input.maxLength = 40;
  nm.replaceWith(input); input.focus(); input.select();
  let done = false;
  const commit = async (save) => {
    if (done) return; done = true;
    const name = input.value.trim();
    if (save && name && name !== d.name) {
      const uid = await uidOf();
      if (uid) await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}`, true, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ name }) });
      d.name = name;
      const { newtabCache } = await chrome.storage.local.get("newtabCache");
      if (newtabCache) await chrome.storage.local.set({ newtabCache: { ...newtabCache, name } });
    }
    paint(d);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") commit(true); if (e.key === "Escape") commit(false); });
  input.addEventListener("blur", () => commit(true));
}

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
    paint(data);
    await chrome.storage.local.set({ newtabCache: data });
  } catch {
    $("#note").textContent = "Offline — showing your last saved plan.";
  }
}
void load();

/* ------------------------------------------------ sounds (Web Audio, no files) */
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
chrome.storage.local.get({ newtabSound: true }).then(({ newtabSound }) => { soundOn = newtabSound; $("#sound").style.opacity = soundOn ? "1" : ".4"; });
$("#sound").addEventListener("click", () => { soundOn = !soundOn; $("#sound").style.opacity = soundOn ? "1" : ".4"; chrome.storage.local.set({ newtabSound: soundOn }); click(); });
document.addEventListener("pointerdown", (e) => { if (e.target.closest("button, a, .chip")) click(); });

/* ------------------------------------------------ app links */
document.querySelectorAll("[data-path]").forEach((a) => { a.href = `${CFG.appOrigin}${a.dataset.path}`; });

/* ------------------------------------------------ focus timer (shares the popup's Pomodoro) */
let pomo = null;
const mmss = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")) + `:${String(s).padStart(2, "0")}`; };
function paintTimer() {
  const live = pomo && pomo.endsAt > Date.now();
  $(".dial").classList.toggle("live", Boolean(live)); $("#timerLive").classList.toggle("hidden", !live);
  $("#stop").classList.toggle("hidden", !live);
  document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("hidden", Boolean(live)));
  if (!live) {
    $("#timeLeft").textContent = "25:00"; $("#phase").textContent = "Ready"; $("#phase").classList.remove("on");
    $("#phaseSub").textContent = "Pick a session"; $("#dialFill").style.strokeDashoffset = "552.9"; return;
  }
  const total = (pomo.phase === "work" ? pomo.work : pomo.brk) * 60000;
  const left = pomo.endsAt - Date.now();
  $("#timeLeft").textContent = mmss(left);
  $("#phase").textContent = pomo.phase === "work" ? "Focusing" : "Break"; $("#phase").classList.add("on");
  $("#phaseSub").textContent = pomo.phase === "work" ? "Distractions are watching you" : "Breathe. Stretch. Water.";
  $("#dialFill").style.strokeDashoffset = String(552.9 * (left / total));
}
async function refreshPomo() { pomo = await chrome.runtime.sendMessage({ type: "pomodoro.status" }).catch(() => null); paintTimer(); }
document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "pomodoro.start", work: Number(b.dataset.work), brk: Number(b.dataset.brk) }).catch(() => null);
  chime(); await refreshPomo();
}));
$("#stop").addEventListener("click", async () => {
  if (!confirm("End this focus session early? Your streak is watching.")) return;
  await chrome.runtime.sendMessage({ type: "pomodoro.stop" }).catch(() => null); await refreshPomo();
});
chrome.storage.onChanged.addListener((c) => { if (c.pomodoro) { const was = pomo?.phase; pomo = c.pomodoro.newValue || null; if (was && pomo && was !== pomo.phase) chime(); paintTimer(); } });
setInterval(paintTimer, 1000);
void refreshPomo();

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
  if (!ok) { $("#note").textContent = "Couldn't save that habit — check your connection."; void load(); return; }
  const { newtabCache } = await chrome.storage.local.get("newtabCache");
  if (newtabCache) await chrome.storage.local.set({ newtabCache: { ...newtabCache, habits: habitList } });
}

/* ------------------------------------------------ drawer & scratchpad */
const drawer = $("#drawer");
const scrim = $("#scrim");
const notes = $("#notes");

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

$("#openNotes")?.addEventListener("click", () => {
  notes?.classList.toggle("hidden");
});

$("#notesText")?.addEventListener("input", (e) => {
  chrome.storage.local.set({ studypilot_notes: e.target.value });
});

chrome.storage.local.get({ studypilot_notes: "" }).then(({ studypilot_notes }) => {
  if ($("#notesText") && studypilot_notes) $("#notesText").value = studypilot_notes;
});

/* Wallpaper rotation */
const wallpapers = ["1.jpg", "2.jpg", "3.jpg", "4.jpg"];
let currentWp = 0, wpTop = false, wpTimer = 0;
// Two stacked layers: the next photo loads, then fades in over the old one.
function setWallpaper(idx, instant = false) {
  const a = $("#bg"), b = $("#bg2");
  if (!a || !b) return;
  currentWp = (idx + wallpapers.length) % wallpapers.length;
  const url = `wallpapers/${wallpapers[currentWp]}`;
  const img = new Image();
  img.onload = () => {
    const layer = instant ? a : (wpTop ? a : b);
    layer.style.backgroundImage = `url('${url}')`;
    if (!instant) { wpTop = !wpTop; b.classList.toggle("show", wpTop); }
  };
  img.src = url;
  clearInterval(wpTimer);
  wpTimer = setInterval(() => { if (!document.hidden) setWallpaper(currentWp + 1); }, 20000);
}
$("#nextBg")?.addEventListener("click", () => setWallpaper(currentWp + 1));
setWallpaper(Math.floor(Math.random() * wallpapers.length), true);

/* ------------------------------------------------ main focus (saved per day) */
const todayKey = () => new Date().toLocaleDateString("en-CA");
async function paintFocus() {
  const { mainFocus } = await chrome.storage.local.get("mainFocus");
  const f = mainFocus && mainFocus.day === todayKey() ? mainFocus : null;
  $("#mfForm").classList.toggle("hidden", Boolean(f));
  $("#mfShow").classList.toggle("hidden", !f);
  $("#mfLabel").textContent = f ? "Today" : "What is your main focus for today?";
  if (f) { $("#mfText").textContent = f.text; $("#mfShow").classList.toggle("done", Boolean(f.done)); $("#mfCheck").textContent = f.done ? "✓" : ""; }
}
$("#mfForm").addEventListener("submit", async (e) => {
  e.preventDefault(); const text = $("#mfInput").value.trim(); if (!text) return;
  await chrome.storage.local.set({ mainFocus: { day: todayKey(), text, done: false } }); $("#mfInput").value = ""; void paintFocus();
});
$("#mfCheck").addEventListener("click", async () => {
  const { mainFocus } = await chrome.storage.local.get("mainFocus"); if (!mainFocus) return;
  mainFocus.done = !mainFocus.done; await chrome.storage.local.set({ mainFocus }); if (mainFocus.done) chime(); void paintFocus();
});
$("#mfClear").addEventListener("click", async () => { await chrome.storage.local.remove("mainFocus"); void paintFocus(); });
void paintFocus();

/* ------------------------------------------------ mode switcher */
$("#modeSeg").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mode]"); if (!b) return;
  $("#modeSeg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll(".opts").forEach((o) => o.classList.toggle("hidden", o.dataset.for !== b.dataset.mode));
  $("#hwBackdrop").classList.toggle("hidden", b.dataset.mode !== "count");
});
// Homework opens as a popup over the home page; closing returns to Focus.
{ const s = document.querySelector(".hwset"); if (s) document.body.appendChild(s); }
const closeHw = () => $("#modeSeg").querySelector('[data-mode="pomo"]').click();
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
  $("#hwQLabel").textContent = `Question ${n + 1}`;
  $("#hwNext").textContent = running ? `Next question (Q${n + 2})` : n ? `Resume question ${n + 1}` : "Start question 1";
  $("#hwFinish").classList.toggle("hidden", !running && !n);
  $("#hwDone").textContent = String(n);
  $("#hwAvg").textContent = n ? short(hw.splits.reduce((a, b) => a + b, 0) / n) : "—";
  $("#hwFast").textContent = n ? short(Math.min(...hw.splits)) : "—";
  $("#hwSlow").textContent = n ? short(Math.max(...hw.splits)) : "—";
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
  const { homeworkHistory = [] } = await chrome.storage.local.get("homeworkHistory");
  if (n) homeworkHistory.unshift({ subject: hw.subject, count: n, total, at: Date.now() });
  await chrome.storage.local.set({ homeworkHistory: homeworkHistory.slice(0, 50) });
  const uid = n && total >= 1000 ? await uidOf() : null;
  if (uid) {
    const end = new Date(), start = new Date(end.getTime() - total);
    const ok = await api(`/rest/v1/study_sessions`, true, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: uid, day: end.toLocaleDateString("en-CA"), seconds: Math.round(total / 1000), subject: hw.subject, mode: "homework", started_at: start.toISOString(), ended_at: end.toISOString() }) }).catch(() => null);
    if (ok) void load();
  }
  const subject = hw.subject; hw = { subject, qStart: null, splits: [] }; saveHw(); paintHw(); chime();
  if (n) { const t = $("#hwQLabel"); t.textContent = `Done · ${n} in ${short(total)}`; }
});
chrome.storage.local.get("homeworkSet").then(({ homeworkSet }) => { if (homeworkSet?.splits) hw = homeworkSet; paintHw(); });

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
  });
});
chrome.storage.onChanged.addListener((c) => { if (c.nuclearUntil) { nukeUntil = Number(c.nuclearUntil.newValue) || 0; paintNuke(); } });
setInterval(paintNuke, 1000);
void refreshNuke();

/* ------------------------------------------------ scratchpad actions */
$("#copyNotes").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("#notesText").value).catch(() => null);
  $("#notesSaved").textContent = "Copied ✓"; setTimeout(() => ($("#notesSaved").textContent = "Saved on this device"), 1500);
});
$("#clearNotes").addEventListener("click", () => {
  if (!$("#notesText").value || !confirm("Clear the scratchpad?")) return;
  $("#notesText").value = ""; chrome.storage.local.set({ studypilot_notes: "" });
});

/* ------------------------------------------------ quote */
const QUOTES = [["The secret of getting ahead is getting started.", "Mark Twain"], ["Discipline is choosing what you want most over what you want now.", "Abraham Lincoln"], ["Small daily improvements are the key to staggering long-term results.", "Unknown"], ["It always seems impossible until it's done.", "Nelson Mandela"], ["Focus on being productive instead of busy.", "Tim Ferriss"]];
{ const q = QUOTES[new Date().getDate() % QUOTES.length]; $("#quote").textContent = `“${q[0]}”`; $("#quoteBy").textContent = q[1]; }
