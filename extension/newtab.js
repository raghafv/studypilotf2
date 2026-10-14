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
  $("#greeting").textContent = d.name ? `${part}, ${d.name.split(" ")[0]}.` : `${part}.`;
  if (d.exam) {
    $("#examDays").textContent = `${d.exam.days}d`;
    $("#examName").textContent = d.exam.name;
    $("#examDate").textContent = d.exam.dateLabel + (d.exam.tentative ? " · tentative" : "");
  }
  $("#studied").textContent = fmt(d.studied);
  $("#goal").textContent = `of ${fmt(d.goal)}`;
  $("#ringFill").style.strokeDashoffset = String(326.7 * (1 - Math.min(1, d.studied / d.goal)));
  paintHabits(d.habits || []);
  const list = $("#tasks");
  if (d.tasks.length) {
    list.replaceChildren(...d.tasks.map((t) => {
      const li = document.createElement("li");
      const a = document.createElement("span"); a.textContent = t.title;
      const b = document.createElement("small"); b.textContent = t.meta;
      li.append(a, b); return li;
    }));
  }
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
      api(`/rest/v1/assignments?user_id=eq.${uid}&done=eq.false&select=title,subject,due_date&order=due_date.asc.nullslast&limit=3`),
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
      tasks: (tasks || []).map((t) => ({ title: t.title, meta: t.due_date ? new Date(`${t.due_date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : t.subject })),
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
chrome.storage.local.get({ newtabSound: true }).then(({ newtabSound }) => { soundOn = newtabSound; $("#sound").textContent = soundOn ? "🔊" : "🔇"; });
$("#sound").addEventListener("click", () => { soundOn = !soundOn; $("#sound").textContent = soundOn ? "🔊" : "🔇"; chrome.storage.local.set({ newtabSound: soundOn }); click(); });
document.addEventListener("pointerdown", (e) => { if (e.target.closest("button, a, .chip")) click(); });

/* ------------------------------------------------ app links */
document.querySelectorAll("[data-path]").forEach((a) => { a.href = `${CFG.appOrigin}${a.dataset.path}`; });

/* ------------------------------------------------ focus timer (shares the popup's Pomodoro) */
let pomo = null;
const mmss = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")) + `:${String(s).padStart(2, "0")}`; };
function paintTimer() {
  const live = pomo && pomo.endsAt > Date.now();
  $(".dial").classList.toggle("live", Boolean(live));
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
