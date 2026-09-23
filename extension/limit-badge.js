/**
 * StudyPilot on-page countdown.
 *
 * Shows a small draggable card on sites that have a daily limit. It drifts from
 * calm blue to red as the allowance runs out — slowly enough that the change is
 * felt rather than noticed. When the budget hits zero the background service
 * worker blocks the site immediately.
 */
(() => {
  if (window.top !== window || document.getElementById("studypilot-limit-badge")) return;

  const HOST = location.hostname.replace(/^www\./, "");
  let remaining = 0;
  let allowed = 1;
  let node = null;
  let label = null;
  let ticking = null;

  function paint() {
    if (!node) return;
    const left = Math.max(0, Math.round(remaining));
    const hours = Math.floor(left / 3600);
    const minutes = Math.floor(left / 60) % 60;
    const seconds = left % 60;
    label.textContent = hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${minutes}:${String(seconds).padStart(2, "0")}`;

    // 1 = full budget (blue 212°) … 0 = spent (red 2°)
    const fraction = Math.max(0, Math.min(1, remaining / Math.max(1, allowed)));
    const eased = Math.pow(fraction, 0.7);
    const hue = 2 + eased * 210;
    node.style.background = `hsla(${hue}, 82%, 46%, 0.92)`;
    node.style.boxShadow = `0 10px 30px hsla(${hue}, 82%, 26%, 0.35)`;
  }

  function mount() {
    if (node) return;
    node = document.createElement("div");
    node.id = "studypilot-limit-badge";
    node.setAttribute("aria-live", "off");
    Object.assign(node.style, {
      position: "fixed",
      right: "18px",
      bottom: "18px",
      zIndex: "2147483647",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "8px 12px",
      borderRadius: "14px",
      color: "#fff",
      font: "600 13px/1.1 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      letterSpacing: "0.01em",
      cursor: "grab",
      userSelect: "none",
      transition: "background 6s linear, box-shadow 6s linear",
      backdropFilter: "blur(6px)",
    });
    const dot = document.createElement("span");
    Object.assign(dot.style, {
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: "rgba(255,255,255,.85)",
    });
    label = document.createElement("span");
    const tag = document.createElement("small");
    tag.textContent = "left here";
    Object.assign(tag.style, { opacity: ".72", fontWeight: "500", fontSize: "11px" });
    node.append(dot, label, tag);
    document.documentElement.append(node);
    makeDraggable(node);
  }

  function unmount() {
    node?.remove();
    node = null;
  }

  function makeDraggable(element) {
    let origin = null;
    element.addEventListener("pointerdown", (event) => {
      const rect = element.getBoundingClientRect();
      origin = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      element.setPointerCapture(event.pointerId);
      element.style.cursor = "grabbing";
    });
    element.addEventListener("pointermove", (event) => {
      if (!origin) return;
      const x = Math.max(4, Math.min(window.innerWidth - element.offsetWidth - 4, event.clientX - origin.x));
      const y = Math.max(4, Math.min(window.innerHeight - element.offsetHeight - 4, event.clientY - origin.y));
      Object.assign(element.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" });
    });
    element.addEventListener("pointerup", () => {
      origin = null;
      element.style.cursor = "grab";
    });
  }

  async function sync() {
    let state;
    try {
      state = await chrome.runtime.sendMessage({ type: "limit.tick", host: HOST });
    } catch {
      return;
    }
    if (!state?.limited || state.blocked) {
      unmount();
      return;
    }
    remaining = state.remaining;
    allowed = state.allowed;
    mount();
    paint();
  }

  ticking = setInterval(() => {
    if (!node) return;
    remaining = Math.max(0, remaining - 1);
    paint();
  }, 1000);

  setInterval(() => void sync(), 5000);
  void sync();
  window.addEventListener("pagehide", () => clearInterval(ticking));
})();
