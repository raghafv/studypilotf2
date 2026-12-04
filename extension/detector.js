const APP_SOURCE = "studypilot-app";
const EXT_SOURCE = "studypilot-focus-extension";

const seenCodes = new Set();
window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.source !== window || event.data?.source !== APP_SOURCE) return;

  if (event.data.type === "hello") {
    chrome.runtime.sendMessage({ type: "session.status" }, (status) => {
      const userId = chrome.runtime.lastError ? null : status?.userId ?? null;
      window.postMessage(
        {
          source: EXT_SOURCE,
          type: "ready",
          version: chrome.runtime.getManifest().version,
          browser: typeof browser !== "undefined" && browser.runtime?.getBrowserInfo ? "firefox" : "chromium",
          userId,
        },
        window.location.origin,
      );
    });
    return;
  }

  if (event.data.type === "settings-updated") {
    chrome.runtime.sendMessage({ type: "settings.pull" }, () => void chrome.runtime.lastError);
    return;
  }

  if (event.data.type === "session.signout") {
    chrome.runtime.sendMessage({ type: "session.signout" }, () => void chrome.runtime.lastError);
    return;
  }

  // The page hands over a single-use pairing code only; the extension redeems it
  // over HTTPS so session tokens never travel through page messages.
  if (event.data.type === "pairing-code" && typeof event.data.code === "string") {
    if (seenCodes.has(event.data.code)) return;
    seenCodes.add(event.data.code);
    chrome.runtime.sendMessage({ type: "session.pair", code: event.data.code }, (result) => {
      window.postMessage(
        { source: EXT_SOURCE, type: "session-result", ok: Boolean(result?.ok) },
        window.location.origin,
      );
    });
  }
});
