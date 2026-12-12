(() => {
  if (window.top !== window) return;

  const HOST = location.hostname.toLowerCase().replace(/^www\./, "");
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
  const IS_REDDIT = HOST === "reddit.com" || HOST.endsWith(".reddit.com");

  const STYLE_ID = "studypilot-focus-style";
  const SLATE_ID = "studypilot-focus-slate";
  const BADGE_ID = "studypilot-live-badge";
  const CLEAN_KEY = "settingsCleanBrowsing";
  const INTENT_KEY = "studypilot-intent";
  const INTENT_UI = "studypilot-intent-ui";

  const CLEAN_DEFAULTS = {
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
            : IS_SNAPCHAT
              ? "snapchatFocus"
              : IS_REDDIT
                ? "redditFocus"
                : null;

  const MASTER_DEFAULT = IS_IG || IS_YT || IS_REDDIT;

  const STOP = new Set(
    "the a an of to in for and on with how what is are class lecture chapter part one shot full video".split(
      " ",
    ),
  );

  let enabled = false;
  let clean = { ...CLEAN_DEFAULTS };
  let nuclearUntil = 0;
  let youtubeStudyMode = true;
  let dailyLimits = {};
  let dailyUsage = {};
  let limitsEnabled = true;
  let resetTime = "23:59";
  let badgeCollapsed = false;
  let badgePos = null;

  function cleanHost(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "");
  }

  function hostMatches(hostname, site) {
    const h = cleanHost(hostname);
    const s = cleanHost(site);
    if (!h || !s) return false;
    return h === s || h.endsWith(`.${s}`);
  }

  function localDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function studyDayKey(rt, at = new Date()) {
    const now = at instanceof Date ? new Date(at.getTime()) : new Date(at);
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(rt || "23:59"));
    const minsReset = match ? Number(match[1]) * 60 + Number(match[2]) : 23 * 60 + 59;
    if (now.getHours() * 60 + now.getMinutes() >= minsReset) {
      now.setDate(now.getDate() + 1);
    }
    return localDateKey(now);
  }

  function formatHms(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor(sec / 60) % 60;
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
  }

  function isNuclearActive() {
    return Number(nuclearUntil || 0) > Date.now();
  }

  function isYouTubeStudyActive() {
    return IS_YT && (isNuclearActive() || youtubeStudyMode !== false);
  }

  /* ------------------------------------------------------------ site CSS */

  function siteCss() {
    if (!MASTER_KEY || !enabled) return "";

    if (IS_IG) {
      const rules = [];
      if (clean.instagramReels || clean.hideTrending) {
        rules.push(`
          main [role="tablist"] a[href^="/reels/"]:not([href*="/stories/highlights/"]),
          main [role="grid"] a[href^="/reel/"]:not([href*="/stories/highlights/"]) {
            display: none !important;
            pointer-events: none !important;
          }
        `);
      }
      // Always keep profile Story Highlights accessible and never block the search bar or its dropdown.
      rules.push(`
        a[href*="/stories/highlights/"] {
          display: revert !important;
          pointer-events: auto !important;
        }
        [role="search"],
        [role="search"] *,
        input[placeholder*="Search"],
        input[aria-label*="Search"] {
          pointer-events: auto !important;
        }
      `);
      if (clean.instagramExplore || clean.hideTrending) {
        rules.push(`
          nav a[href="/explore"], nav a[href="/explore/"],
          div[role="tablist"] a[href="/explore"], div[role="tablist"] a[href="/explore/"],
          svg[aria-label="Explore"] {
            display: none !important;
            pointer-events: none !important;
          }
          main[role="main"] > div > div > div > div > div:has(a[href*="/p/"]),
          main[role="main"] > div > div > div > div > div:has(a[href*="/reel/"]),
          main[role="main"] > div > div > div:has(a[href*="/p/"]),
          main[role="main"] > div > div > div:has(a[href*="/reel/"]) {
            opacity: 0 !important;
            pointer-events: none !important;
          }
        `);
      }
      if (clean.instagramFeed || clean.hideHome) {
        rules.push(`
          html.studypilot-blank main article,
          html.studypilot-blank main svg[aria-label="Loading..."],
          html.studypilot-blank main section > div:has(> article) {
            display: none !important;
          }
        `);
      }
      if (clean.instagramStories) {
        rules.push(`
          main section:has(canvas), div[role="menu"]:has(canvas),
          div:has(> div[role="button"][tabindex="0"] canvas) {
            display: none !important;
          }
        `);
      }
      if (clean.instagramComments || clean.hideComments) {
        rules.push(`
          article ul ul, article section[role="button"] + div, [aria-label^="Comment by"] {
            display: none !important;
          }
        `);
      }
      if (clean.instagramSuggested || clean.hideRecommendations) {
        rules.push(`
          a[href*="/explore/people/"], [aria-label*="Suggested for you"] {
            display: none !important;
          }
        `);
      }
      if (clean.instagramGrayscale) {
        rules.push(`html { filter: grayscale(1) !important; }`);
      }
      return rules.join("\n");
    }

    if (IS_YT) {
      const rules = [];
      if (clean.youtubeShorts || clean.hideTrending) {
        rules.push(`
          ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts],
          ytd-guide-entry-renderer a[title="Shorts"],
          ytd-mini-guide-entry-renderer[aria-label="Shorts"],
          a[title="Shorts"], tp-yt-paper-item[title="Shorts"],
          ytd-video-renderer:has(a[href*="/shorts/"]),
          ytd-grid-video-renderer:has(a[href*="/shorts/"]) {
            display: none !important;
          }
        `);
      }
      if (clean.hideTrending) {
        rules.push(`
          ytd-guide-entry-renderer a[title="Trending"],
          ytd-mini-guide-entry-renderer[aria-label="Trending"],
          a[href*="/feed/trending"] {
            display: none !important;
          }
        `);
      }
      if (clean.hideHome) {
        rules.push(`
          html.studypilot-blank ytd-browse[page-subtype="home"] ytd-rich-grid-renderer {
            display: none !important;
          }
        `);
      }
      if (clean.hideRecommendations || clean.youtubeRecommendations) {
        rules.push(`
          ytd-watch-next-secondary-results-renderer, #related {
            display: none !important;
          }
        `);
      }
      if (clean.hideComments) {
        rules.push(`
          ytd-comments#comments, #comments {
            display: none !important;
          }
        `);
      }
      if (clean.hideEndCredits) {
        rules.push(`
          .ytp-endscreen-content,
          .ytp-ce-element,
          .ytp-ce-video,
          .ytp-ce-playlist,
          ytd-endscreen-renderer {
            display: none !important;
          }
        `);
      }
      if (clean.youtubeBlackAndWhite) {
        rules.push(`
          html {
            filter: grayscale(1) !important;
          }
        `);
      }
      return rules.join("\n");
    }

    if (IS_TIKTOK) {
      const rules = [];
      if (clean.hideHome || clean.hideRecommendations) {
        rules.push(`
          div[data-e2e="recommend-list-item-container"],
          div[data-e2e="video-feed"],
          div[data-e2e="browse-video-list"] {
            display: none !important;
          }
        `);
      }
      if (clean.hideTrending) {
        rules.push(`a[href*="/live"], a[href*="/explore"] { display: none !important; }`);
      }
      if (clean.hideComments) {
        rules.push(`[data-e2e="comment-list"], [class*="CommentList"] { display: none !important; }`);
      }
      return rules.join("\n");
    }

    if (IS_FACEBOOK) {
      const rules = [];
      if (clean.hideHome) {
        rules.push(`div[role="feed"] { display: none !important; }`);
      }
      if (clean.hideTrending || clean.hideRecommendations) {
        rules.push(`a[href*="/reel/"], a[href*="/reels/"], a[href*="/watch"] { display: none !important; }`);
      }
      if (clean.hideComments) {
        rules.push(`[aria-label*="Comment"], [data-visualcompletion="ignore-dynamic"] [role="article"] [role="list"] { display: none !important; }`);
      }
      return rules.join("\n");
    }

    if (IS_X) {
      const rules = [];
      if (clean.hideHome) {
        rules.push(`div[data-testid="primaryColumn"] [data-testid="cellInnerDiv"] { display: none !important; }`);
      }
      if (clean.hideRecommendations || clean.hideTrending) {
        rules.push(`div[data-testid="sidebarColumn"], a[href="/explore"] { display: none !important; }`);
      }
      return rules.join("\n");
    }

    if (IS_SNAPCHAT) {
      const rules = [];
      if (clean.hideTrending || clean.hideRecommendations) {
        rules.push(`
          a[href*="/spotlight"], a[href*="/discover"],
          [data-testid*="spotlight"], [data-testid*="discover"] {
            display: none !important;
          }
        `);
      }
      return rules.join("\n");
    }

    if (IS_REDDIT) {
      const rules = [];
      if (clean.hideHome) {
        rules.push(`
          shreddit-feed,
          [data-testid="frontpage-feed"],
          main .ListingLayout-outercontainer {
            display: none !important;
          }
        `);
      }
      if (clean.hideTrending || clean.hideRecommendations) {
        rules.push(`
          a[href="/r/popular/"],
          a[href^="/r/popular"],
          [data-testid="popular-posts-link"],
          aside[aria-label*="Related"],
          aside[aria-label*="Popular"] {
            display: none !important;
          }
        `);
      }
      if (clean.hideComments) {
        rules.push(`
          shreddit-comment-tree,
          #comment-tree,
          [data-testid="comment"] {
            display: none !important;
          }
        `);
      }
      return rules.join("\n");
    }

    return "";
  }

  function applyStyle() {
    let node = document.getElementById(STYLE_ID);
    const css = siteCss();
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
    if (IS_YT) return path === "/" && !location.search.includes("search_query");
    return path === "/" || path === "";
  }

  function paintSlate() {
    const root = document.documentElement;
    const pauseFeed = IS_IG
      ? clean.instagramFeed || clean.hideHome
      : IS_YT
        ? clean.hideHome || clean.youtubeRecommendations
        : clean.hideHome;
    if (!enabled || !pauseFeed || !isFeedPage()) {
      root.classList.remove("studypilot-blank");
      document.getElementById(SLATE_ID)?.remove();
      return;
    }
    root.classList.add("studypilot-blank");
    if (document.getElementById(SLATE_ID)) return;
    const anchor =
      document.querySelector("ytd-browse[page-subtype='home']") ||
      document.querySelector("main") ||
      document.body;
    if (anchor && !IS_IG) anchor.prepend(slateMarkup());
  }

  /* ------------------------------------------------------------ redirects */

  function guardRoute() {
    if (!enabled) return false;
    const path = location.pathname;
    // Only redirect /reels on Instagram; never redirect /explore so search and past searches keep working.
    if (IS_IG && (clean.instagramReels || clean.hideTrending) && path.startsWith("/reels")) {
      location.replace("https://www.instagram.com/direct/inbox/");
      return true;
    }
    if (IS_YT && (clean.youtubeShorts || clean.hideTrending) && path.startsWith("/shorts")) {
      location.replace("https://www.youtube.com/feed/subscriptions");
      return true;
    }
    return false;
  }

  /* ------------------------------------------- anti-rabbit-hole intent shield */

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
    eyebrow.textContent = isNuclearActive() ? "NUCLEAR MODE · STUDY MODE" : "INTENT SHIELD";
    eyebrow.setAttribute(
      "style",
      "font-size:11px;letter-spacing:.14em;color:#8E8E93;font-weight:700",
    );
    const title = document.createElement("div");
    title.textContent = "What are you here to study?";
    title.setAttribute("style", "font-size:22px;font-weight:650;letter-spacing:-.02em");
    const copy = document.createElement("div");
    copy.textContent = "Only videos matching your study topic will show.";
    copy.setAttribute("style", "font-size:13.5px;color:#8E8E93;line-height:1.5");
    const input = document.createElement("input");
    input.placeholder = "e.g. rotational motion, electrochemistry";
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
      const val = input.value.trim();
      if (!val) return;
      sessionStorage.setItem(INTENT_KEY, val);
      shade.remove();
      if (!location.search.includes("search_query")) {
        location.assign(`/results?search_query=${encodeURIComponent(val)}`);
      } else {
        run();
      }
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
    if (!isYouTubeStudyActive() || !enabled) {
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

  /* ----------------------- floating time-remaining badge & collapsible dot */

  function getBadgeInfo() {
    const now = Date.now();
    if (Number(nuclearUntil || 0) > now) {
      const secLeft = Math.max(0, Math.ceil((Number(nuclearUntil) - now) / 1000));
      return {
        visible: true,
        text: `${formatHms(secLeft)} left in Nuclear Mode`,
        dotTitle: `Nuclear Mode: ${formatHms(secLeft)} remaining (double-click to expand)`,
        isNuclear: true,
      };
    }

    if (!limitsEnabled || !HOST) {
      return { visible: false };
    }

    const entries = Object.entries(dailyLimits || {});
    const matched = entries.find(([site]) => hostMatches(HOST, site));
    if (!matched) {
      return { visible: false };
    }

    const [site, minutes] = matched;
    const allowedSec = Math.max(1, Number(minutes) || 1) * 60;
    const day = studyDayKey(resetTime);
    const usedSec = Object.entries(dailyUsage || {}).reduce((sum, [key, secs]) => {
      if (!key.startsWith(`${day}:`)) return sum;
      const entryHost = key.slice(day.length + 1);
      if (!hostMatches(entryHost, site)) return sum;
      return sum + Number(secs || 0);
    }, 0);

    const remSec = Math.max(0, allowedSec - usedSec);
    return {
      visible: true,
      text: `${formatHms(remSec)} left on ${cleanHost(site)}`,
      dotTitle: `${formatHms(remSec)} left on ${cleanHost(site)} (double-click to expand)`,
      isNuclear: false,
    };
  }

  function applyBadgePosition(el) {
    if (badgePos && typeof badgePos.left === "number" && typeof badgePos.top === "number") {
      el.style.left = `${badgePos.left}px`;
      el.style.top = `${badgePos.top}px`;
      el.style.right = "auto";
      el.style.bottom = "auto";
    } else {
      el.style.right = "18px";
      el.style.bottom = "18px";
      el.style.left = "auto";
      el.style.top = "auto";
    }
  }

  function makeDraggable(el) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    el.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      const rect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      if (!moved) return;
      const maxX = Math.max(8, window.innerWidth - el.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - el.offsetHeight - 8);
      const nextLeft = Math.min(maxX, Math.max(8, origLeft + dx));
      const nextTop = Math.min(maxY, Math.max(8, origTop + dy));
      badgePos = { left: nextLeft, top: nextTop };
      applyBadgePosition(el);
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        void chrome.storage.local.set({ spBadgePos: badgePos });
      }
    });

    el.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      badgeCollapsed = !badgeCollapsed;
      void chrome.storage.local.set({ spBadgeCollapsed: badgeCollapsed });
      paintBadge();
    });
  }

  function paintBadge() {
    const info = getBadgeInfo();
    let el = document.getElementById(BADGE_ID);
    if (!info.visible) {
      el?.remove();
      return;
    }

    if (!el) {
      el = document.createElement("div");
      el.id = BADGE_ID;
      makeDraggable(el);
      (document.body || document.documentElement).appendChild(el);
    }

    applyBadgePosition(el);

    if (badgeCollapsed) {
      el.textContent = "";
      el.title = info.dotTitle;
      el.setAttribute(
        "style",
        [
          "position:fixed",
          badgePos ? `left:${badgePos.left}px;top:${badgePos.top}px;right:auto;bottom:auto` : "right:18px;bottom:18px",
          "z-index:2147483647",
          "width:16px",
          "height:16px",
          "border-radius:999px",
          info.isNuclear ? "background:#FF3B30" : "background:#0A84FF",
          "border:2px solid rgba(255,255,255,0.85)",
          "box-shadow:0 6px 20px rgba(0,0,0,0.45)",
          "cursor:grab",
          "user-select:none",
        ].join(";"),
      );
      return;
    }

    el.textContent = info.text;
    el.title = "Double-click to shrink to a dot · Drag to move";
    el.setAttribute(
      "style",
      [
        "position:fixed",
        badgePos ? `left:${badgePos.left}px;top:${badgePos.top}px;right:auto;bottom:auto` : "right:18px;bottom:18px",
        "z-index:2147483647",
        "padding:8px 13px",
        "border-radius:999px",
        "background:rgba(24,25,28,0.92)",
        "color:#F4F4F5",
        `border:1px solid ${info.isNuclear ? "rgba(255,59,48,0.55)" : "rgba(255,255,255,0.14)"}`,
        "backdrop-filter:blur(14px)",
        "-webkit-backdrop-filter:blur(14px)",
        "box-shadow:0 12px 32px rgba(0,0,0,0.45)",
        "font:600 12px/1 -apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif",
        "font-variant-numeric:tabular-nums",
        "cursor:grab",
        "user-select:none",
        "white-space:nowrap",
      ].join(";"),
    );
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
    paintBadge();
    if (!MASTER_KEY) return;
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
    const defaults = {
      [CLEAN_KEY]: CLEAN_DEFAULTS,
      nuclearUntil: 0,
      youtubeStudyMode: true,
      dailyLimits: {},
      dailyUsage: {},
      limitsEnabled: true,
      resetTime: "23:59",
      spBadgeCollapsed: false,
      spBadgePos: null,
    };
    if (MASTER_KEY) defaults[MASTER_KEY] = MASTER_DEFAULT;

    const state = await chrome.storage.local.get(defaults);
    if (MASTER_KEY) {
      enabled = state[MASTER_KEY] === true || (MASTER_DEFAULT && state[MASTER_KEY] !== false);
    }
    clean = { ...CLEAN_DEFAULTS, ...(state[CLEAN_KEY] || {}) };
    nuclearUntil = Number(state.nuclearUntil || 0);
    youtubeStudyMode = state.youtubeStudyMode !== false;
    dailyLimits = state.dailyLimits || {};
    dailyUsage = state.dailyUsage || {};
    limitsEnabled = state.limitsEnabled !== false;
    resetTime = state.resetTime || "23:59";
    badgeCollapsed = Boolean(state.spBadgeCollapsed);
    badgePos = state.spBadgePos || null;

    run();
    setInterval(paintBadge, 1000);
    observer.observe(document.documentElement, { childList: true, subtree: true });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let shouldRun = false;
      if (MASTER_KEY && changes[MASTER_KEY]) {
        enabled = changes[MASTER_KEY].newValue !== false;
        shouldRun = true;
      }
      if (changes[CLEAN_KEY]) {
        clean = { ...CLEAN_DEFAULTS, ...(changes[CLEAN_KEY].newValue || {}) };
        shouldRun = true;
      }
      if (changes.nuclearUntil) {
        nuclearUntil = Number(changes.nuclearUntil.newValue || 0);
        shouldRun = true;
      }
      if (changes.youtubeStudyMode) {
        youtubeStudyMode = changes.youtubeStudyMode.newValue !== false;
        shouldRun = true;
      }
      if (changes.dailyLimits) {
        dailyLimits = changes.dailyLimits.newValue || {};
        shouldRun = true;
      }
      if (changes.dailyUsage) {
        dailyUsage = changes.dailyUsage.newValue || {};
        shouldRun = true;
      }
      if (changes.limitsEnabled) {
        limitsEnabled = changes.limitsEnabled.newValue !== false;
        shouldRun = true;
      }
      if (changes.resetTime) {
        resetTime = changes.resetTime.newValue || "23:59";
        shouldRun = true;
      }
      if (changes.spBadgeCollapsed) {
        badgeCollapsed = Boolean(changes.spBadgeCollapsed.newValue);
        shouldRun = true;
      }
      if (changes.spBadgePos) {
        badgePos = changes.spBadgePos.newValue || null;
        shouldRun = true;
      }
      if (shouldRun) run();
    });

    window.addEventListener("popstate", run);
  }

  void boot();
})();
