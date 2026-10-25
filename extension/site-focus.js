/**
 * StudyPilot surgical focus script.
 *
 * Instagram: hides Reels + Explore from every nav, blanks the endless home
 * feed and redirects direct /reels and /explore visits. Messages, search,
 * notifications and profiles keep working.
 *
 * YouTube: kills Shorts, the home recommendation grid, the watch-page
 * suggestion rail and comments, so lectures play without the rabbit hole.
 */
(() => {
  if (window.top !== window) return;

  const HOST = location.hostname.replace(/^www\./, "");
  const IS_IG = HOST === "instagram.com" || HOST.endsWith(".instagram.com");
  const IS_YT = HOST === "youtube.com" || HOST.endsWith(".youtube.com");
  if (!IS_IG && !IS_YT) return;

  const STYLE_ID = "studypilot-focus-style";
  const SLATE_ID = "studypilot-focus-slate";
  let enabled = false;

  /* ------------------------------------------------------------ the CSS */

    const IG_CSS = `
    /* Block Reels and Explore in sidebar, navigation bar, and tab lists */
    a[href*="/reels/"], a[href*="/explore/"],
    nav a[href*="/reels"], nav a[href*="/explore"],
    div[role="tablist"] a[href*="/reels"],
    div[role="tablist"] a[href*="/explore"],
    svg[aria-label="Reels"], svg[aria-label="Explore"] { display: none !important; pointer-events: none !important; }

    /* Home Feed: keep top Stories tray completely untouched, hide the infinite scroll feed */
    html.studypilot-blank main article { display: none !important; }
    html.studypilot-blank main svg[aria-label="Loading..."] { display: none !important; }
    html.studypilot-blank main section > div:has(> article) { display: none !important; }

    /* Ensure Stories container and its canvases/buttons always render */
    div[role="menu"]:has(canvas),
    header[role="banner"],
    div:has(> div[role="button"][tabindex="0"] canvas) { display: flex !important; visibility: visible !important; }
  `;

  const YT_CSS = `
    ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts],
    ytd-guide-entry-renderer a[title="Shorts"],
    ytd-mini-guide-entry-renderer[aria-label="Shorts"],
    a[title="Shorts"], tp-yt-paper-item[title="Shorts"],
    ytd-video-renderer:has(a[href*="/shorts/"]),
    ytd-grid-video-renderer:has(a[href*="/shorts/"]) { display: none !important; }
    /* watch page: no suggestion rail, no comments */
    ytd-watch-next-secondary-results-renderer,
    #related, ytd-comments#comments, #comments { display: none !important; }
    /* home feed recommendations */
    html.studypilot-blank ytd-browse[page-subtype="home"] ytd-rich-grid-renderer { display: none !important; }
  `;

  function applyStyle() {
    let node = document.getElementById(STYLE_ID);
    if (!enabled) {
      node?.remove();
      document.documentElement.classList.remove("studypilot-blank");
      document.getElementById(SLATE_ID)?.remove();
      return;
    }
    if (!node) {
      node = document.createElement("style");
      node.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(node);
    }
    const css = IS_IG ? IG_CSS : YT_CSS;
    if (node.textContent !== css) node.textContent = css;
  }

  /* ------------------------------------------------------- the calm slate */

  function slateMarkup() {
    const wrap = document.createElement("div");
    wrap.id = SLATE_ID;
    wrap.setAttribute("style", [
      "display:flex;flex-direction:column;align-items:center;justify-content:center",
      "gap:10px;min-height:62vh;padding:48px 24px;text-align:center",
      "font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif",
      "color:#8E8E93",
    ].join(";"));
    const ring = document.createElement("div");
    ring.setAttribute("style", "width:54px;height:54px;border-radius:18px;background:linear-gradient(135deg,#0A84FF,#0a5cff);box-shadow:0 14px 40px rgba(10,132,255,.35);margin-bottom:6px");
    const title = document.createElement("div");
    title.textContent = "Feed paused by StudyPilot";
    title.setAttribute("style", "font-size:17px;font-weight:600;color:#F4F4F5;letter-spacing:-.01em");
    const copy = document.createElement("div");
    copy.textContent = IS_IG
      ? "Messages, search and profiles still work. The scroll doesn't."
      : "Search for the lecture you came for. The rabbit hole stays shut.";
    copy.setAttribute("style", "font-size:13.5px;max-width:340px;line-height:1.5");
    wrap.append(ring, title, copy);
    return wrap;
  }

  function isFeedPage() {
    const path = location.pathname;
    if (IS_IG) return path === "/" || path === "";
    return path === "/" && !location.search.includes("search_query");
  }

  function paintSlate() {
    const root = document.documentElement;
    if (!enabled || !isFeedPage()) {
      root.classList.remove("studypilot-blank");
      document.getElementById(SLATE_ID)?.remove();
      return;
    }
    root.classList.add("studypilot-blank");
    if (document.getElementById(SLATE_ID)) return;
    const anchor = document.querySelector("main") || document.querySelector("ytd-browse[page-subtype='home']") || document.body;
    if (anchor && !IS_IG) anchor.prepend(slateMarkup());
  }

  /* ------------------------------------------------------------ redirects */

  function guardRoute() {
    if (!enabled) return;
    const path = location.pathname;
    if (IS_IG && (path.startsWith("/reels") || path.startsWith("/explore"))) {
      location.replace("https://www.instagram.com/direct/inbox/");
      return true;
    }
    if (IS_YT && path.startsWith("/shorts")) {
      location.replace("https://www.youtube.com/feed/subscriptions");
      return true;
    }
    return false;
  }

  /* ------------------------------------------- anti-rabbit-hole intent shield */

  const INTENT_KEY = "studypilot-intent";
  const INTENT_UI = "studypilot-intent-ui";
  const STOP = new Set("the a an of to in for and on with how what is are class lecture chapter part one shot full video".split(" "));
  const intentWords = () => (sessionStorage.getItem(INTENT_KEY) || "").toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((w) => w.length > 2 && !STOP.has(w));

  function intentPrompt() {
    if (document.getElementById(INTENT_UI)) return;
    const shade = document.createElement("div");
    shade.id = INTENT_UI;
    shade.setAttribute("style", "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(10,10,12,.72);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif");
    const card = document.createElement("form");
    card.setAttribute("style", "width:min(440px,90vw);background:#1C1D20;border:1px solid rgba(255,255,255,.08);border-radius:26px;padding:28px;box-shadow:0 40px 120px rgba(0,0,0,.6);color:#F4F4F5;display:flex;flex-direction:column;gap:14px");
    const eyebrow = document.createElement("div");
    eyebrow.textContent = "INTENT SHIELD";
    eyebrow.setAttribute("style", "font-size:11px;letter-spacing:.14em;color:#0A84FF;font-weight:700");
    const title = document.createElement("div");
    title.textContent = "What are you here to study?";
    title.setAttribute("style", "font-size:22px;font-weight:650;letter-spacing:-.02em");
    const copy = document.createElement("div");
    copy.textContent = "Only videos matching your topic will show. Everything else fades away.";
    copy.setAttribute("style", "font-size:13.5px;color:#8E8E93;line-height:1.5");
    const input = document.createElement("input");
    input.placeholder = "e.g. rotational motion, organic chemistry";
    input.required = true;
    input.setAttribute("style", "background:#111214;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:14px 16px;color:#F4F4F5;font-size:15px;outline:none");
    const go = document.createElement("button");
    go.type = "submit";
    go.textContent = "Focus on this";
    go.setAttribute("style", "background:#0A84FF;color:#fff;border:0;border-radius:14px;padding:13px;font-size:15px;font-weight:600;cursor:pointer");
    card.append(eyebrow, title, copy, input, go);
    card.addEventListener("submit", (event) => {
      event.preventDefault();
      sessionStorage.setItem(INTENT_KEY, input.value.trim());
      shade.remove();
      if (!location.search.includes("search_query")) location.assign(`/results?search_query=${encodeURIComponent(input.value.trim())}`);
      else run();
    });
    shade.append(card);
    document.documentElement.append(shade);
    setTimeout(() => input.focus(), 50);
  }

  function intentPill() {
    let pill = document.getElementById(`${INTENT_UI}-pill`);
    const topic = sessionStorage.getItem(INTENT_KEY);
    if (!topic) { pill?.remove(); return; }
    if (!pill) {
      pill = document.createElement("button");
      pill.id = `${INTENT_UI}-pill`;
      pill.title = "Change study topic";
      pill.setAttribute("style", "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483645;background:rgba(28,29,32,.88);backdrop-filter:blur(16px);color:#F4F4F5;border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:9px 16px;font:600 12.5px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;cursor:pointer;box-shadow:0 12px 40px rgba(0,0,0,.4)");
      pill.addEventListener("click", () => { sessionStorage.removeItem(INTENT_KEY); pill.remove(); intentPrompt(); });
      document.documentElement.append(pill);
    }
    const label = `🎯 Studying: ${topic} · change`;
    if (pill.textContent !== label) pill.textContent = label;
  }

  function intentShield() {
    if (!IS_YT) return;
    if (!enabled) {
      document.getElementById(INTENT_UI)?.remove();
      document.getElementById(`${INTENT_UI}-pill`)?.remove();
      document.querySelectorAll("[data-sp-off]").forEach((n) => { n.style.display = ""; n.removeAttribute("data-sp-off"); });
      return;
    }
    const words = intentWords();
    if (!words.length) { if (location.pathname === "/" || location.pathname === "/results") intentPrompt(); return; }
    intentPill();
    document.querySelectorAll("ytd-video-renderer, ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-playlist-renderer, ytd-channel-renderer").forEach((card) => {
      const title = (card.querySelector("#video-title, #title, h3")?.textContent || "").toLowerCase();
      if (!title) return;
      const keep = words.some((w) => title.includes(w));
      if (!keep && !card.hasAttribute("data-sp-off")) { card.setAttribute("data-sp-off", ""); card.style.display = "none"; }
      if (keep && card.hasAttribute("data-sp-off")) { card.removeAttribute("data-sp-off"); card.style.display = ""; }
    });
  }

  /* ---------------------------------------------------------------- boot */

  let shieldQueued = false;
  let frameQueued = false;
  function schedule() {
    if (frameQueued) return;
    frameQueued = true;
    setTimeout(() => { frameQueued = false; run(); }, 120);
  }
  function run() {
    if (guardRoute()) return;
    applyStyle();
    paintSlate();
    if (!shieldQueued) { shieldQueued = true; setTimeout(() => { shieldQueued = false; intentShield(); }, 250); }
  }

  let lastPath = location.pathname;
  const observer = new MutationObserver(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      document.getElementById(SLATE_ID)?.remove();
    }
    schedule();
  });

  async function boot() {
    const key = IS_IG ? "instagramFocus" : "youtubeFocus";
    const state = await chrome.storage.local.get({ [key]: true });
    enabled = state[key] !== false;
    run();
    observer.observe(document.documentElement, { childList: true, subtree: true });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[key]) return;
      enabled = changes[key].newValue !== false;
      run();
    });
    window.addEventListener("popstate", run);
  }

  void boot();
})();
