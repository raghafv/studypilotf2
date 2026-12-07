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
  const IS_TIKTOK = HOST === "tiktok.com" || HOST.endsWith(".tiktok.com");
  const IS_FACEBOOK = HOST === "facebook.com" || HOST.endsWith(".facebook.com");
  const IS_X =
    HOST === "x.com" ||
    HOST.endsWith(".x.com") ||
    HOST === "twitter.com" ||
    HOST.endsWith(".twitter.com");
  const IS_SNAPCHAT = HOST === "snapchat.com" || HOST.endsWith(".snapchat.com");
  if (!IS_IG && !IS_YT && !IS_TIKTOK && !IS_FACEBOOK && !IS_X && !IS_SNAPCHAT) return;

  const STYLE_ID = "studypilot-focus-style";
  const SLATE_ID = "studypilot-focus-slate";
  const CLEAN_KEY = "settingsCleanBrowsing";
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
  const MASTER_KEY = IS_IG
    ? "instagramFocus"
    : IS_YT
      ? "youtubeFocus"
      : IS_TIKTOK
        ? "tiktokFocus"
        : IS_FACEBOOK
          ? "facebookFocus"
          : IS_X
            ? "xFocus"
            : "snapchatFocus";
  const MASTER_DEFAULT = IS_IG || IS_YT;
  let enabled = false;
  let clean = { ...CLEAN_DEFAULTS };

  /* ------------------------------------------------------------ the CSS */

  function siteCss() {
    if (IS_IG) {
      const rules = [];
      if (clean.instagramReels)
        rules.push(`
        main [role="tablist"] a[href^="/reels/"]:not([href*="/stories/highlights/"]),
        main [role="grid"] a[href^="/reel/"]:not([href*="/stories/highlights/"]) {
          display: none !important;
          pointer-events: none !important;
        }
      `);
      rules.push(`
        a[href*="/stories/highlights/"] {
          display: revert !important;
          pointer-events: auto !important;
        }
      `);
      if (clean.instagramExplore)
        rules.push(`
        nav a[href="/explore"], nav a[href="/explore/"],
        div[role="tablist"] a[href="/explore"], div[role="tablist"] a[href="/explore/"],
        svg[aria-label="Explore"] { display: none !important; pointer-events: none !important; }
      `);
      if (clean.instagramFeed)
        rules.push(`
        html.studypilot-blank main article,
        html.studypilot-blank main svg[aria-label="Loading..."],
        html.studypilot-blank main section > div:has(> article) { display: none !important; }
      `);
      if (clean.instagramStories)
        rules.push(`
        main section:has(canvas), div[role="menu"]:has(canvas),
        div:has(> div[role="button"][tabindex="0"] canvas) { display: none !important; }
      `);
      if (clean.instagramComments)
        rules.push(`
        article ul ul, article section[role="button"] + div, [aria-label^="Comment by"] { display: none !important; }
      `);
      if (clean.instagramSuggested)
        rules.push(`
        a[href*="/explore/people/"], [aria-label*="Suggested for you"] { display: none !important; }
      `);
      if (clean.instagramGrayscale) rules.push(`html { filter: grayscale(1) !important; }`);
      return rules.join("\n");
    }
    if (IS_TIKTOK)
      return `
      div[data-e2e="recommend-list-item-container"], div[data-e2e="video-feed"],
      div[data-e2e="browse-video-list"], a[href*="/live"] { display: none !important; }
    `;
    if (IS_FACEBOOK)
      return `
      div[role="feed"], a[href*="/reel/"], a[href*="/reels/"],
      div[aria-label*="Stories"] { display: none !important; }
    `;
    if (IS_X)
      return `
      div[data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
      div[data-testid="sidebarColumn"], a[href="/explore"] { display: none !important; }
    `;
    if (IS_SNAPCHAT)
      return `
      a[href*="/spotlight"], a[href*="/discover"],
      [data-testid*="spotlight"], [data-testid*="discover"] { display: none !important; }
    `;
    const rules = [];
    if (clean.youtubeShorts)
      rules.push(`
      ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts],
      ytd-guide-entry-renderer a[title="Shorts"],
      ytd-mini-guide-entry-renderer[aria-label="Shorts"],
      a[title="Shorts"], tp-yt-paper-item[title="Shorts"],
      ytd-video-renderer:has(a[href*="/shorts/"]),
      ytd-grid-video-renderer:has(a[href*="/shorts/"]) { display: none !important; }
    `);
    if (clean.youtubeRecommendations)
      rules.push(`
      ytd-watch-next-secondary-results-renderer, #related,
      ytd-comments#comments, #comments,
      html.studypilot-blank ytd-browse[page-subtype="home"] ytd-rich-grid-renderer { display: none !important; }
    `);
    return rules.join("\n");
  }

  function applyStyle() {
    let node = document.getElementById(STYLE_ID);
    const css = enabled ? siteCss() : "";
    if (!css) {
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
    if (node.textContent !== css) node.textContent = css;
  }

  /* ------------------------------------------------------- the calm slate */

  function slateMarkup() {
    const wrap = document.createElement("div");
    wrap.id = SLATE_ID;
    wrap.setAttribute(
      "style",
      [
        "display:flex;flex-direction:column;align-items:center;justify-content:center",
        "gap:10px;min-height:62vh;padding:48px 24px;text-align:center",
        "font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif",
        "color:#8E8E93",
      ].join(";"),
    );
    const ring = document.createElement("div");
    ring.setAttribute(
      "style",
      "width:54px;height:54px;border-radius:18px;background:#F4F4F5;box-shadow:none;margin-bottom:6px",
    );
    const title = document.createElement("div");
    title.textContent = "Feed paused by StudyPilot";
    title.setAttribute(
      "style",
      "font-size:17px;font-weight:600;color:#F4F4F5;letter-spacing:-.01em",
    );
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
    const pauseFeed = IS_IG ? clean.instagramFeed : clean.youtubeRecommendations;
    if (!enabled || !pauseFeed || !isFeedPage()) {
      root.classList.remove("studypilot-blank");
      document.getElementById(SLATE_ID)?.remove();
      return;
    }
    root.classList.add("studypilot-blank");
    if (document.getElementById(SLATE_ID)) return;
    const anchor =
      document.querySelector("main") ||
      document.querySelector("ytd-browse[page-subtype='home']") ||
      document.body;
    if (anchor && !IS_IG) anchor.prepend(slateMarkup());
  }

  /* ------------------------------------------------------------ redirects */

  function guardRoute() {
    if (!enabled) return;
    const path = location.pathname;
    if (IS_IG && clean.instagramReels && path.startsWith("/reels")) {
      location.replace("https://www.instagram.com/direct/inbox/");
      return true;
    }
    const isExploreSearch = /^\/explore\/search(?:\/|$)/.test(path);
    if (IS_IG && clean.instagramExplore && path.startsWith("/explore") && !isExploreSearch) {
      location.replace("https://www.instagram.com/direct/inbox/");
      return true;
    }
    if (IS_YT && clean.youtubeShorts && path.startsWith("/shorts")) {
      location.replace("https://www.youtube.com/feed/subscriptions");
      return true;
    }
    return false;
  }

  /* ------------------------------------------- anti-rabbit-hole intent shield */

  const INTENT_KEY = "studypilot-intent";
  const INTENT_UI = "studypilot-intent-ui";
  const STOP = new Set(
    "the a an of to in for and on with how what is are class lecture chapter part one shot full video".split(
      " ",
    ),
  );
  const intentWords = () =>
    (sessionStorage.getItem(INTENT_KEY) || "")
      .toLowerCase()
      .split(/[^a-z0-9\u0900-\u097f]+/)
      .filter((w) => w.length > 2 && !STOP.has(w));

  function intentPrompt() {
    if (document.getElementById(INTENT_UI)) return;
    const shade = document.createElement("div");
    shade.id = INTENT_UI;
    shade.setAttribute(
      "style",
      "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(10,10,12,.72);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif",
    );
    const card = document.createElement("form");
    card.setAttribute(
      "style",
      "width:min(440px,90vw);background:#1C1D20;border:1px solid rgba(255,255,255,.08);border-radius:26px;padding:28px;box-shadow:0 40px 120px rgba(0,0,0,.6);color:#F4F4F5;display:flex;flex-direction:column;gap:14px",
    );
    const eyebrow = document.createElement("div");
    eyebrow.textContent = "INTENT SHIELD";
    eyebrow.setAttribute(
      "style",
      "font-size:11px;letter-spacing:.14em;color:#8E8E93;font-weight:700",
    );
    const title = document.createElement("div");
    title.textContent = "What are you here to study?";
    title.setAttribute("style", "font-size:22px;font-weight:650;letter-spacing:-.02em");
    const copy = document.createElement("div");
    copy.textContent = "Only videos matching your topic will show. Everything else fades away.";
    copy.setAttribute("style", "font-size:13.5px;color:#8E8E93;line-height:1.5");
    const input = document.createElement("input");
    input.placeholder = "e.g. rotational motion, organic chemistry";
    input.required = true;
    input.setAttribute(
      "style",
      "background:#111214;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:14px 16px;color:#F4F4F5;font-size:15px;outline:none",
    );
    const go = document.createElement("button");
    go.type = "submit";
    go.textContent = "Focus on this";
    go.setAttribute(
      "style",
      "background:#F4F4F5;color:#111214;border:0;border-radius:14px;padding:13px;font-size:15px;font-weight:600;cursor:pointer",
    );
    card.append(eyebrow, title, copy, input, go);
    card.addEventListener("submit", (event) => {
      event.preventDefault();
      sessionStorage.setItem(INTENT_KEY, input.value.trim());
      shade.remove();
      if (!location.search.includes("search_query"))
        location.assign(`/results?search_query=${encodeURIComponent(input.value.trim())}`);
      else run();
    });
    shade.append(card);
    document.documentElement.append(shade);
    setTimeout(() => input.focus(), 50);
  }

  function intentPill() {
    let pill = document.getElementById(`${INTENT_UI}-pill`);
    const topic = sessionStorage.getItem(INTENT_KEY);
    if (!topic) {
      pill?.remove();
      return;
    }
    if (!pill) {
      pill = document.createElement("button");
      pill.id = `${INTENT_UI}-pill`;
      pill.title = "Change study topic";
      pill.setAttribute(
        "style",
        "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483645;background:rgba(28,29,32,.88);backdrop-filter:blur(16px);color:#F4F4F5;border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:9px 16px;font:600 12.5px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;cursor:pointer;box-shadow:0 12px 40px rgba(0,0,0,.4)",
      );
      pill.addEventListener("click", () => {
        sessionStorage.removeItem(INTENT_KEY);
        pill.remove();
        intentPrompt();
      });
      document.documentElement.append(pill);
    }
    const label = `🎯 Studying: ${topic} · change`;
    if (pill.textContent !== label) pill.textContent = label;
  }

  function intentShield() {
    if (!IS_YT) return;
    if (!enabled || !clean.youtubeRecommendations) {
      document.getElementById(INTENT_UI)?.remove();
      document.getElementById(`${INTENT_UI}-pill`)?.remove();
      document.querySelectorAll("[data-sp-off]").forEach((n) => {
        n.style.display = "";
        n.removeAttribute("data-sp-off");
      });
      return;
    }
    const words = intentWords();
    if (!words.length) {
      if (location.pathname === "/" || location.pathname === "/results") intentPrompt();
      return;
    }
    intentPill();
    document
      .querySelectorAll(
        "ytd-video-renderer, ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-playlist-renderer, ytd-channel-renderer",
      )
      .forEach((card) => {
        const title = (
          card.querySelector("#video-title, #title, h3")?.textContent || ""
        ).toLowerCase();
        if (!title) return;
        const keep = words.some((w) => title.includes(w));
        if (!keep && !card.hasAttribute("data-sp-off")) {
          card.setAttribute("data-sp-off", "");
          card.style.display = "none";
        }
        if (keep && card.hasAttribute("data-sp-off")) {
          card.removeAttribute("data-sp-off");
          card.style.display = "";
        }
      });
  }

  /* ---------------------------------------------------------------- boot */

  let shieldQueued = false;
  let frameQueued = false;
  function schedule() {
    if (frameQueued) return;
    frameQueued = true;
    setTimeout(() => {
      frameQueued = false;
      run();
    }, 120);
  }
  function run() {
    if (guardRoute()) return;
    applyStyle();
    paintSlate();
    if (!shieldQueued) {
      shieldQueued = true;
      setTimeout(() => {
        shieldQueued = false;
        intentShield();
      }, 250);
    }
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
    const state = await chrome.storage.local.get({
      [MASTER_KEY]: MASTER_DEFAULT,
      [CLEAN_KEY]: CLEAN_DEFAULTS,
    });
    enabled = state[MASTER_KEY] === true || (MASTER_DEFAULT && state[MASTER_KEY] !== false);
    clean = { ...CLEAN_DEFAULTS, ...(state[CLEAN_KEY] || {}) };
    run();
    observer.observe(document.documentElement, { childList: true, subtree: true });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes[MASTER_KEY]) enabled = changes[MASTER_KEY].newValue !== false;
      if (changes[CLEAN_KEY]) clean = { ...CLEAN_DEFAULTS, ...(changes[CLEAN_KEY].newValue || {}) };
      if (!changes[MASTER_KEY] && !changes[CLEAN_KEY]) return;
      run();
    });
    window.addEventListener("popstate", run);
  }

  void boot();
})();
