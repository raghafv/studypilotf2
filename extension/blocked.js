const APP_ORIGIN = "https://studypilotf2.lovable.app";
const remaining = document.getElementById("remaining");

function render() {
  chrome.storage.local.get("nuclearUntil", ({ nuclearUntil = 0 }) => {
    const seconds = Math.max(0, Math.ceil((nuclearUntil - Date.now()) / 1000));
    if (!seconds) {
      remaining.textContent = "Session complete";
      setTimeout(() => history.back(), 500);
      return;
    }
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const secs = seconds % 60;
    remaining.textContent = `${String(hours).padStart(2,"0")}:${String(minutes).padStart(2,"0")}:${String(secs).padStart(2,"0")}`;
  });
}

document.getElementById("dashboard").addEventListener("click", () => chrome.tabs.create({ url: `${APP_ORIGIN}/dashboard` }));
render();
setInterval(render, 1000);