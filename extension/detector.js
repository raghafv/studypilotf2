const APP_SOURCE = "studypilot-app";
const EXT_SOURCE = "studypilot-focus-extension";

window.addEventListener("message", (event) => {
  if (event.source !== window || event.data?.source !== APP_SOURCE) return;

  if (event.data.type === "hello") {
    window.postMessage(
      { source: EXT_SOURCE, type: "ready", version: chrome.runtime.getManifest().version },
      window.location.origin,
    );
    return;
  }

  if (event.data.type === "session" && event.data.session?.access_token) {
    chrome.runtime.sendMessage({ type: "session.adopt", session: event.data.session }, (result) => {
      window.postMessage(
        { source: EXT_SOURCE, type: "session-result", ok: Boolean(result?.ok) },
        window.location.origin,
      );
    });
  }
});
