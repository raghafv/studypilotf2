const DEFAULT_RESET = "23:59";
const PASS_DAILY_LIMIT = 2;

const remaining = document.getElementById("remaining");
const eyebrow = document.querySelector(".eyebrow");
const heading = document.querySelector("h1");
const copy = document.querySelector(".lede");
const usageEl = document.getElementById("usage");
const siteIcon = document.getElementById("siteIcon");
const siteDomain = document.getElementById("siteDomain");
const siteLink = document.getElementById("siteLink");
const siteParent = document.getElementById("siteParent");
const passCard = document.getElementById("passCard");
const passGo = document.getElementById("passGo");
const passCount = document.getElementById("passCount");
const passExhausted = document.getElementById("passExhausted");

function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function resetMinutes(resetTime) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(resetTime || DEFAULT_RESET).trim());
  if (!match) return 23 * 60 + 59;
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + minutes;
}

function studyDayKey(resetTime, at = new Date()) {
  const now = at instanceof Date ? new Date(at.getTime()) : new Date(at);
  if (Number.isNaN(now.getTime())) return localDateKey(new Date());
  if (now.getHours() * 60 + now.getMinutes() >= resetMinutes(resetTime)) {
    now.setDate(now.getDate() + 1);
  }
  return localDateKey(now);
}

function cleanHost(value) {
  let raw = String(value || "").trim().toLowerCase();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return "";
    }
  }
  return raw.replace(/^www\./, "").replace(/\/.*$/, "").replace(/:\d+$/, "");
}

function clock(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function parseUrlSafe(raw) {
  try {
    const str = String(raw || "").trim();
    if (!str) return null;
    const withProto = /^https?:\/\//i.test(str) ? str : `https://${str}`;
    const parsed = new URL(withProto);
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.includes(".")) return null;
    return parsed;
  } catch {
    return null;
  }
}

function resolveTargetContext() {
  const params = new URLSearchParams(location.search);
  const rawUrl = params.get("url") || "";
  const rawSite = params.get("site") || params.get("host") || "";
  const rawRef = params.get("parent") || params.get("referrer") || document.referrer || "";

  const parsedTarget = parseUrlSafe(rawUrl) || parseUrlSafe(rawSite);
  const parsedParent = parseUrlSafe(rawRef);

  const host =
    cleanHost(parsedTarget?.hostname) ||
    cleanHost(rawSite) ||
    cleanHost(parsedParent?.hostname) ||
    "";

  const exactUrl =
    parsedTarget && (rawUrl || parsedTarget.pathname !== "/" || parsedTarget.search)
      ? parsedTarget.toString()
      : host
        ? `https://www.${host}/`
        : "";

  let parentPage = "";
  if (parsedParent && parsedParent.toString() !== exactUrl) {
    parentPage = parsedParent.toString();
  } else if (host) {
    parentPage = `https://www.${host}/`;
  }

  return {
    host,
    exactUrl,
    parentPage,
    reason: params.get("reason") || "",
  };
}

const ctx = resolveTargetContext();
const domain = ctx.host;

function paintSite() {
  siteDomain.textContent = domain || "Blocked site";
  siteLink.textContent = ctx.exactUrl ? `Link: ${ctx.exactUrl}` : "";
  siteParent.textContent = ctx.parentPage ? `Parent page: ${ctx.parentPage}` : "";

  if (!domain) {
    siteIcon.textContent = "!";
    return;
  }

  const img = document.createElement("img");
  img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  img.alt = "";
  img.addEventListener(
    "error",
    () => {
      const mono = document.createElement("span");
      mono.className = "monogram";
      mono.textContent = domain.charAt(0).toUpperCase();
      img.replaceWith(mono);
    },
    { once: true },
  );
  siteIcon.replaceChildren(img);
}

function usageForDomain(dailyUsage, day) {
  return Object.entries(dailyUsage || {}).reduce((total, [key, seconds]) => {
    if (!key.startsWith(`${day}:`)) return total;
    const host = key.slice(day.length + 1);
    if (host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`)) {
      return total + Number(seconds || 0);
    }
    return total;
  }, 0);
}

async function paintUsage() {
  if (!domain) {
    usageEl.textContent = "";
    return;
  }
  const { dailyUsage = {}, dailyLimits = {}, resetTime = DEFAULT_RESET } =
    await chrome.storage.local.get({
      dailyUsage: {},
      dailyLimits: {},
      resetTime: DEFAULT_RESET,
    });
  const day = studyDayKey(resetTime);
  const spentMin = Math.round(usageForDomain(dailyUsage, day) / 60);
  const limit = Number(dailyLimits[domain] || 0);
  usageEl.textContent =
    limit > 0
      ? `Time spent today: ${spentMin}m · Daily limit: ${limit}m`
      : `Time spent today: ${spentMin}m`;
}

async function paintPass() {
  const {
    passUsedDay = "",
    passUsedCount = 0,
    resetTime = DEFAULT_RESET,
    nuclearUntil = 0,
  } = await chrome.storage.local.get({
    passUsedDay: "",
    passUsedCount: 0,
    resetTime: DEFAULT_RESET,
    nuclearUntil: 0,
  });

  if (Number(nuclearUntil) > Date.now()) {
    passCard.hidden = true;
    return;
  }
  passCard.hidden = false;

  const day = studyDayKey(resetTime);
  const used = passUsedDay === day ? Number(passUsedCount) : 0;
  const left = Math.max(0, PASS_DAILY_LIMIT - used);

  if (!domain) {
    passGo.disabled = true;
    passCount.textContent = "Target site unavailable for pass.";
    passExhausted.hidden = true;
    return;
  }

  if (left > 0) {
    passGo.disabled = false;
    passExhausted.hidden = true;
    passCount.textContent = `${left} remaining today`;
  } else {
    passGo.disabled = true;
    passCount.textContent = "";
    passExhausted.hidden = false;
    passExhausted.textContent = `Daily passes exhausted. Resets at ${resetTime}.`;
  }
}

passGo.addEventListener("click", async () => {
  if (!domain || passGo.disabled) return;
  passGo.disabled = true;
  const result = await chrome.runtime
    .sendMessage({ type: "pass.use", host: domain, domain })
    .catch(() => null);

  if (!result?.ok) {
    await paintPass();
    if (result?.reason === "nuclear") {
      passCount.textContent = "No passes during a Nuclear Mode session.";
    } else if (result?.reason === "used") {
      passCount.textContent = "Today's passes are already spent.";
    } else {
      passGo.disabled = false;
      passCount.textContent = "Could not activate pass. Try again.";
    }
    return;
  }

  passCount.textContent = "3 minutes. Make them count.";
  const destination = ctx.exactUrl || `https://www.${domain}/`;
  setTimeout(() => {
    location.href = destination;
  }, 500);
});

function render() {
  chrome.storage.local.get({ nuclearUntil: 0, limitLocks: {} }, ({ nuclearUntil, limitLocks }) => {
    const now = Date.now();
    const nuclearLeft = Math.max(0, Math.ceil((Number(nuclearUntil || 0) - now) / 1000));
    const lockUntil = Math.max(
      0,
      ...Object.values(limitLocks || {})
        .map(Number)
        .filter((t) => t > now),
    );

    if (nuclearLeft > 0) {
      eyebrow.textContent = "Nuclear Mode active";
      heading.textContent = "This site stays closed.";
      copy.textContent =
        "You committed this time to yourself. StudyPilot will unlock distracting sites when the session ends.";
    } else {
      eyebrow.textContent = "Daily limit reached";
      heading.textContent = "You've used today's time here.";
      copy.textContent =
        "This site unlocks at your daily reset. Nothing can raise or remove the limit before then.";
    }

    const left = nuclearLeft || Math.max(0, Math.ceil((lockUntil - now) / 1000));
    remaining.textContent = left ? clock(left) : "Unlocked, refresh the site";
  });
}

paintSite();
void paintUsage();
void paintPass();
render();
setInterval(render, 1000);
setInterval(() => {
  void paintPass();
  void paintUsage();
}, 30_000);
