const APP_ORIGIN = "https://studypilotf2.lovable.app";
const remaining = document.getElementById("remaining");
const eyebrow = document.querySelector(".eyebrow");
const heading = document.querySelector("h1");
const copy = document.querySelector("main > p:not(.eyebrow)");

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
    if (!nuclearLeft) {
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

/* ------------------------------------------------ emergency friction pass */

const passCard = document.getElementById("passCard");
const passHost = document.getElementById("passHost");
const passInput = document.getElementById("passInput");
const passGo = document.getElementById("passGo");
const passNote = document.getElementById("passNote");
const passOath = document.getElementById("passOath");
let oathText = "";

function normalise(value) {
  return String(value || "").trim().toLowerCase().replace(/[.!]$/, "");
}

async function paintPass() {
  const status = await chrome.runtime.sendMessage({ type: "pass.status" }).catch(() => null);
  if (!status) return;
  oathText = status.oath;
  passOath.textContent = `“${status.oath}”`;
  const { limitLocks = {} } = await chrome.storage.local.get({ limitLocks: {} });
  const hosts = Object.keys(limitLocks).filter((host) => Number(limitLocks[host]) > Date.now());
  if (!hosts.length) {
    passCard.classList.add("hidden");
    return;
  }
  passCard.classList.remove("hidden");
  if (passHost.options.length !== hosts.length) {
    passHost.innerHTML = "";
    hosts.forEach((host) => {
      const option = document.createElement("option");
      option.value = host;
      option.textContent = host;
      passHost.append(option);
    });
  }
  passHost.classList.toggle("hidden", hosts.length < 2);
  if (!status.available) {
    passInput.disabled = true;
    passGo.disabled = true;
    passNote.textContent = "You already used today's pass. The next one arrives at your daily reset.";
  }
}

passInput.addEventListener("paste", (e) => {
  e.preventDefault();
  passNote.textContent = "Pasting is disabled. You must type the entire paragraph accurately.";
});

passInput.addEventListener("input", () => {
  const current = passInput.value;
  // If the user makes a single mistake, reset immediately
  if (!oathText.startsWith(current)) {
    passInput.value = "";
    passGo.disabled = true;
    passNote.textContent = "Mistake detected! Reset to start. The time you spend trying to bypass your lock is better spent studying.";
    return;
  }
  passNote.textContent = "";
  passGo.disabled = current !== oathText;
});

passGo.addEventListener("click", async () => {
  passGo.disabled = true;
  const host = passHost.value;
  const result = await chrome.runtime.sendMessage({ type: "pass.use", host, oath: passInput.value }).catch(() => null);
  if (!result?.ok) {
    passNote.textContent =
      result?.reason === "used"
        ? "Today's pass is already spent."
        : result?.reason === "nuclear"
          ? "Nuclear Mode is running — no passes during a session."
          : "That sentence didn't match. Type it exactly.";
    return;
  }
  passNote.textContent = "Three minutes. Make them count.";
  setTimeout(() => { location.href = `https://${host}`; }, 700);
});

void paintPass();
