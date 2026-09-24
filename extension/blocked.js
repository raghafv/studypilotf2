const APP_ORIGIN = "https://studypilotf2.lovable.app";
const remaining = document.getElementById("remaining");
const eyebrow = document.querySelector(".eyebrow");
const heading = document.querySelector("h1");
const copy = document.querySelector("main > p:not(.eyebrow)");
const reason = new URLSearchParams(location.search).get("reason");

function clock(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function render() {
  chrome.storage.local.get({ nuclearUntil: 0, limitLocks: {} }, ({ nuclearUntil, limitLocks }) => {
    const now = Date.now();
    const nuclearLeft = Math.max(0, Math.ceil((nuclearUntil - now) / 1000));
    const lockUntil = Math.max(0, ...Object.values(limitLocks).map(Number).filter((t) => t > now));
    if (reason === "extensions") {
      eyebrow.textContent = "Protection locked";
      heading.textContent = "Extension settings are closed.";
      copy.textContent = "While a daily limit or Nuclear Mode is running, StudyPilot keeps its own settings shut. Come back after it ends.";
    } else if (!nuclearLeft) {
      eyebrow.textContent = "Daily limit reached";
      heading.textContent = "You've used today's time here.";
      copy.textContent = "This site unlocks at your daily reset. Nothing can raise or remove the limit before then.";
    }
    const left = nuclearLeft || Math.max(0, Math.ceil((lockUntil - now) / 1000));
    remaining.textContent = left ? clock(left) : "Unlocked — refresh the site";
  });
}

document.getElementById("dashboard").addEventListener("click", () => chrome.tabs.create({ url: `${APP_ORIGIN}/dashboard` }));
render();
setInterval(render, 1000);
