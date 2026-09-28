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
    a[href="/reels/"], a[href^="/reels/"],
    a[href="/explore/"], a[href^="/explore/"],
    div[role="tablist"] a[href*="/reels"],
    div[role="tablist"] a[href*="/explore"],
    svg[aria-label="Reels"], svg[aria-label="Explore"] { display: none !important; }
    a[href="/reels/"] , a[href="/explore/"] { pointer-events: none !important; }
    /* sidebar rows wrap the icon+label in a link; hide the whole row */
    nav a[href="/reels/"], nav a[href="/explore/"] { display: none !important; }
    html.studypilot-blank main > div > div:not(#${SLATE_ID}),
    html.studypilot-blank main section > div:not(#${SLATE_ID}),
    html.studypilot-blank article { display: none !important; }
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
    node.textContent = IS_IG ? IG_CSS : YT_CSS;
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
    if (anchor) anchor.prepend(slateMarkup());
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

  /* ---------------------------------------------------------------- boot */

  function run() {
    if (guardRoute()) return;
    applyStyle();
    paintSlate();
  }

  let lastPath = location.pathname;
  const observer = new MutationObserver(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      document.getElementById(SLATE_ID)?.remove();
    }
    run();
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
