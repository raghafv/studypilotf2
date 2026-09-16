const APP_SOURCE = "studypilot-app";
const EXT_SOURCE = "studypilot-focus-extension";

window.addEventListener("message", (event) => {
  if (event.source !== window || event.data?.source !== APP_SOURCE || event.data?.type !== "hello") return;
  window.postMessage(
    { source: EXT_SOURCE, type: "ready", version: chrome.runtime.getManifest().version },
    window.location.origin,
  );
});