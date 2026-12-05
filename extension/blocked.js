const APP_ORIGIN = "https://studypilotf2.lovable.app";
const remaining = document.getElementById("remaining");
const eyebrow = document.querySelector(".eyebrow");
const heading = document.querySelector("h1");
const copy = document.querySelector(".lede");
const usageEl = document.getElementById("usage");
const siteIcon = document.getElementById("siteIcon");
const siteDomain = document.getElementById("siteDomain");
const sitePath = document.getElementById("sitePath");
const passGo = document.getElementById("passGo");
const passCount = document.getElementById("passCount");
const passExhausted = document.getElementById("passExhausted");

function clock(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

/* The block rules redirect the whole main frame, so the target URL is only
   available if a pass is active or the page URL kept it. Read query params
   (?url= or ?site=) and fall back to the referrer. */
function targetFromLocation() {
  try {
    const params = new URLSearchParams(location.search);
    const raw = params.get("url") || params.get("site") || document.referrer || "";
    if (!raw) return null;
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(withProtocol);
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.includes(".")) return null;
    return parsed;
  } catch {
    return null;
  }
}

const target = targetFromLocation();
const domain = target?.hostname.replace(/^www\./, "") || "";

function paintSite() {
  if (!domain) {
    siteDomain.textContent = "This site is blocked";
    return;
  }
  siteDomain.textContent = domain;
  const path = `${target.pathname}${target.search}`.replace(/\/$/, "") || target.origin;
  sitePath.textContent = path === domain || path === target.origin ? target.origin : `${domain}${path}`;
  const img = document.createElement("img");
  img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  img.alt = "";
  img.addEventListener("error", () => {
    const mono = document.createElement("span");
    mono.className = "monogram";
    mono.textContent = domain.charAt(0).toUpperCase();
    img.replaceWith(mono);
  }, { once: true });
  siteIcon.replaceChildren(img);
}

function usageForDomain(dailyUsage, day) {
  return Object.entries(dailyUsage).reduce((total, [key, seconds]) => {
    if (!key.startsWith(`${day}:`)) return total;
    const host = key.slice(day.length + 1);
    if (host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`)) {
      return total + Number(seconds || 0);
    }
    return total;
  }, 0);
}

async function paintUsage() {
  if (!domain) return;
  const { dailyUsage = {}, dailyLimits = {}, resetTime = "23:59" } = await chrome.storage.local.get({ dailyUsage: {}, dailyLimits: {}, resetTime: "23:59" });
  const day = new Date().toLocaleDateString("en-CA");
  const spentMin = Math.round(usageForDomain(dailyUsage, day) / 60);
  const limit = Number(dailyLimits[domain]);
  usageEl.textContent = limit > 0
    ? `Time spent today: ${spentMin}m · Daily limit: ${limit}m`
    : `Time spent today: ${spentMin}m`;
}

function dayKey() {
  return new Date().toLocaleDateString("en-CA");
}

async function paintPass() {
  const { passUsedDay = "", passUsedCount = 0 } = await chrome.storage.local.get({ passUsedDay: "", passUsedCount: 0 });
  const used = passUsedDay === dayKey() ? Number(passUsedCount) : 0;
  const left = Math.max(0, 2 - used);
  if (left > 0) {
    passGo.disabled = false;
    passExhausted.hidden = true;
    passCount.textContent = `${left} remaining today`;
  } else {
    passGo.disabled = true;
    passCount.textContent = "";
    passExhausted.hidden = false;
    passExhausted.textContent = "Daily passes exhausted. Resets at midnight.";
  }
}

passGo.addEventListener("click", async () => {
  if (!domain || passGo.disabled) return;
  passGo.disabled = true;
  const result = await chrome.runtime.sendMessage({ type: "pass.use", domain }).catch(() => null);
  if (!result?.ok) {
    await paintPass();
    if (result?.reason === "nuclear") passCount.textContent = "No passes during a Nuclear Mode session.";
    else if (result?.reason === "used") passCount.textContent = "Today's passes are already spent.";
    else passGo.disabled = false;
    return;
  }
  passCount.textContent = "3 minutes. Make them count.";
  setTimeout(() => { location.href = target.href; }, 700);
});

function render() {
  chrome.storage.local.get({ nuclearUntil: 0, limitLocks: {} }, ({ nuclearUntil, limitLocks }) => {
    const now = Date.now();
    const nuclearLeft = Math.max(0, Math.ceil((nuclearUntil - now) / 1000));
    const lockUntil = Math.max(0, ...Object.values(limitLocks).map(Number).filter((t) => t > now));
    if (!nuclearLeft) {
      eyebrow.textContent = "Daily limit reached";
      heading.textContent = "You've used today's time here.";
      copy.textContent = "This site unlocks at your daily reset. Nothing can raise or remove the limit before then.";
    }
    const left = nuclearLeft || Math.max(0, Math.ceil((lockUntil - now) / 1000));
    remaining.textContent = left ? clock(left) : "Unlocked, refresh the site";
  });
}

paintSite();
paintUsage();
void paintPass();
document.getElementById("dashboard").addEventListener("click", () => chrome.tabs.create({ url: `${APP_ORIGIN}/dashboard` }));
render();
setInterval(render, 1000);
setInterval(() => { void paintPass(); }, 30_000);
