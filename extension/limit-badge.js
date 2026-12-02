/**
 * StudyPilot on-page countdown.
 *
 * A small glass card on every site with a daily limit, showing hours, minutes
 * and seconds left. Drag it anywhere; tap the dot to collapse it to a tiny
 * orb and tap again to expand. Its colour drifts from blue (full allowance)
 * to red (last ~7%) so slowly you never quite see it change.
 */
(() => {
  if (window.top !== window || window.__studypilotBadge) return;
  window.__studypilotBadge = true;

  const HOST = location.hostname.replace(/^www\./, "");
  const PREF_KEY = "badgePrefs";
  let remaining = 0;
  let allowed = 1;
  let usageDay = null;
  let syncInFlight = false;
  let host = null;
  let root = null;
  let prefs = { x: null, y: null, collapsed: false };

  const CSS = `
    :host { all: initial; }
    .card {
      position: fixed; z-index: 2147483647; display: flex; align-items: center; gap: 10px;
      padding: 9px 14px 9px 10px; border-radius: 16px; color: #fff; cursor: grab; user-select: none;
      font: 600 13px/1 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
      -webkit-backdrop-filter: blur(24px) saturate(1.7); backdrop-filter: blur(24px) saturate(1.7);
      border: 1px solid rgba(255,255,255,.18);
      transition: background 20s linear, box-shadow 20s linear, border-radius .35s cubic-bezier(.2,.8,.2,1),
        padding .35s cubic-bezier(.2,.8,.2,1), width .35s, height .35s;
      touch-action: none;
    }
    .card.dragging { cursor: grabbing; transition: background 20s linear, box-shadow 20s linear; }
    .dot {
      width: 22px; height: 22px; border-radius: 50%; flex: none; cursor: pointer;
      background: rgba(255,255,255,.22); display: grid; place-items: center;
      transition: transform .2s;
    }
    .dot:hover { transform: scale(1.08); }
    .dot::after { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: pulse 2s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: .45; } }
    .body { display: flex; flex-direction: column; gap: 4px; overflow: hidden; white-space: nowrap; }
    .time { font-variant-numeric: tabular-nums; font-size: 17px; letter-spacing: .02em; display: flex; gap: 3px; align-items: baseline; }
    .time small { font-size: 10px; opacity: .7; font-weight: 500; margin-right: 4px; }
    .tag { font-size: 10.5px; font-weight: 500; opacity: .72; letter-spacing: .02em; }
    .card.collapsed { padding: 5px; border-radius: 999px; gap: 0; }
    .card.collapsed .body { display: none; }
  `;

  function colour() {
    const fraction = Math.max(0, Math.min(1, remaining / Math.max(1, allowed)));
    // Full blue at 100%, fully red once only ~7.5% is left.
    const t = Math.max(0, Math.min(1, (fraction - 0.075) / 0.925));
    const hue = 2 + t * 212;
    return {
      bg: `linear-gradient(135deg, hsla(${hue}, 80%, 50%, .9), hsla(${hue - 8}, 78%, 38%, .92))`,
      shadow: `0 12px 34px hsla(${hue}, 80%, 22%, .38), inset 0 1px 0 rgba(255,255,255,.2)`,
    };
  }

  function paint() {
    if (!root) return;
    const left = Math.max(0, Math.round(remaining));
    const h = Math.floor(left / 3600);
    const m = Math.floor(left / 60) % 60;
    const s = left % 60;
    const pad = (v) => String(v).padStart(2, "0");
    const timeNode = root.querySelector(".time");
    const parts = h ? [[h, "h"], [pad(m), "m"], [pad(s), "s"]] : [[m, "m"], [pad(s), "s"]];
    timeNode.replaceChildren(...parts.flatMap(([v, u]) => {
      const small = document.createElement("small");
      small.textContent = u;
      return [document.createTextNode(String(v)), small];
    }));
    const card = root.querySelector(".card");
    const { bg, shadow } = colour();
    card.style.background = bg;
    card.style.boxShadow = shadow;
    card.title = `${h}h ${m}m ${s}s left on ${HOST} today`;
  }

  function place(card) {
    if (prefs.x == null) {
      Object.assign(card.style, { right: "20px", bottom: "20px", left: "auto", top: "auto" });
      return;
    }
    const x = Math.max(4, Math.min(window.innerWidth - card.offsetWidth - 4, prefs.x));
    const y = Math.max(4, Math.min(window.innerHeight - card.offsetHeight - 4, prefs.y));
    Object.assign(card.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" });
  }

  function savePrefs() {
    try { chrome.storage.local.set({ [PREF_KEY]: prefs }); } catch { /* context gone */ }
  }

    function mount() {
    if (host) return;
    const target = document.body || document.documentElement;
    if (!target) return;
    host = document.createElement("div");
    host.id = "studypilot-limit-host";
    Object.assign(host.style, {
      position: "fixed",
      zIndex: "2147483647",
      top: "0",
      left: "0",
      width: "0",
      height: "0",
      overflow: "visible",
      pointerEvents: "none"
    });
    root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS + `\n.card { pointer-events: auto; }`;
    const cardEl = document.createElement("div");
    cardEl.className = `card${prefs.collapsed ? " collapsed" : ""}`;
    cardEl.setAttribute("role", "timer");
    cardEl.setAttribute("aria-label", "Time left on this site");
    const dotEl = document.createElement("div");
    dotEl.className = "dot";
    dotEl.title = "Collapse / expand";
    const bodyEl = document.createElement("div");
    bodyEl.className = "body";
    const timeEl = document.createElement("div");
    timeEl.className = "time";
    const tagEl = document.createElement("div");
    tagEl.className = "tag";
    tagEl.textContent = `to go on ${HOST}`;
    bodyEl.append(timeEl, tagEl);
    cardEl.append(dotEl, bodyEl);
    root.append(style, cardEl);
    target.appendChild(host);
    const card = root.querySelector(".card");
    const dot = root.querySelector(".dot");
    place(card);
    wire(card, dot);
  }


  function unmount() {
    host?.remove();
    host = null;
    root = null;
  }

  function wire(card, dot) {
    let origin = null;
    let moved = false;
    card.addEventListener("pointerdown", (event) => {
      const rect = card.getBoundingClientRect();
      origin = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, sx: event.clientX, sy: event.clientY };
      moved = false;
      card.setPointerCapture(event.pointerId);
    });
    card.addEventListener("pointermove", (event) => {
      if (!origin) return;
      if (!moved && Math.hypot(event.clientX - origin.sx, event.clientY - origin.sy) < 4) return;
      moved = true;
      card.classList.add("dragging");
      prefs.x = event.clientX - origin.dx;
      prefs.y = event.clientY - origin.dy;
      place(card);
    });
    card.addEventListener("pointerup", (event) => {
      card.classList.remove("dragging");
      origin = null;
      savePrefs();
    });
    // Double-click the dot to shrink to a dot; double-click again to expand.
    dot.addEventListener("dblclick", (event) => {
      event.preventDefault();
      event.stopPropagation();
      prefs.collapsed = !prefs.collapsed;
      card.classList.toggle("collapsed", prefs.collapsed);
      requestAnimationFrame(() => place(card));
      savePrefs();
    });
    window.addEventListener("resize", () => place(card));
  }

  async function sync() {
    if (syncInFlight) return;
    syncInFlight = true;
    try {
      let state;
      try {
        state = await chrome.runtime.sendMessage({ type: "limit.tick", host: HOST });
      } catch {
        return;
      }
      if (state?.blocked) {
        location.replace(chrome.runtime.getURL("blocked.html"));
        return;
      }
      if (!state?.limited) {
        unmount();
        return;
      }
      // Only a new allowance or study day may increase the displayed time.
      const newStudyDay = usageDay !== null && state.day !== usageDay;
      const fresh = !root || state.allowed !== allowed || newStudyDay;
      remaining = fresh ? state.remaining : Math.min(remaining, state.remaining);
      allowed = state.allowed;
      usageDay = state.day ?? usageDay;
      mount();
      paint();
    } finally {
      syncInFlight = false;
    }
  }

  const ticking = setInterval(() => {
    if (!root || document.hidden) return;
    remaining = Math.max(0, remaining - 1);
    paint();
    if (remaining <= 0) void sync();
  }, 1000);
  // Hidden tabs must not poll: each poll marks this site as the active one.
  const polling = setInterval(() => { if (!document.hidden && document.hasFocus()) void sync(); }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void sync(); });
  window.addEventListener("pagehide", () => { clearInterval(ticking); clearInterval(polling); });

  try {
    chrome.storage.local.get({ [PREF_KEY]: prefs }, (stored) => {
      prefs = { ...prefs, ...(stored?.[PREF_KEY] || {}) };
      void sync();
    });
  } catch {
    void sync();
  }
})();
