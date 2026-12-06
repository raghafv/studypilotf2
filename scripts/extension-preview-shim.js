(() => {
  if (globalThis.chrome?.storage?.local) return;

  const storageKey = "studypilot-extension-preview-storage";
  const listeners = new Set();

  const readStorage = () => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    } catch {
      return {};
    }
  };

  const notify = (changes) => {
    if (!Object.keys(changes).length) return;
    for (const listener of listeners) listener(changes, "local");
  };

  const local = {
    async get(keys) {
      const data = readStorage();
      if (keys === undefined) return data;
      if (typeof keys === "string") return keys in data ? { [keys]: data[keys] } : {};
      if (Array.isArray(keys)) {
        return Object.fromEntries(keys.filter((key) => key in data).map((key) => [key, data[key]]));
      }
      if (keys && typeof keys === "object") {
        return Object.fromEntries(Object.entries(keys).map(([key, fallback]) => [
          key,
          key in data ? data[key] : fallback,
        ]));
      }
      return {};
    },
    async set(items) {
      const data = readStorage();
      const changes = {};
      for (const [key, value] of Object.entries(items || {})) {
        const oldValue = data[key];
        if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
          data[key] = value;
          changes[key] = { oldValue, newValue: value };
        }
      }
      localStorage.setItem(storageKey, JSON.stringify(data));
      notify(changes);
    },
    async remove(keys) {
      const data = readStorage();
      const changes = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        if (key in data) {
          changes[key] = { oldValue: data[key] };
          delete data[key];
        }
      }
      localStorage.setItem(storageKey, JSON.stringify(data));
      notify(changes);
    },
    async clear() {
      const data = readStorage();
      const changes = Object.fromEntries(Object.entries(data).map(([key, oldValue]) => [key, { oldValue }]));
      localStorage.removeItem(storageKey);
      notify(changes);
    },
  };

  const chromeApi = globalThis.chrome || {};
  chromeApi.storage = {
    ...(chromeApi.storage || {}),
    local,
    onChanged: {
      addListener(listener) { listeners.add(listener); },
      removeListener(listener) { listeners.delete(listener); },
    },
  };
  chromeApi.runtime = {
    ...(chromeApi.runtime || {}),
    async sendMessage() { return null; },
    getURL(path = "") { return `/extension-preview/${String(path).replace(/^\//, "")}`; },
  };
  globalThis.chrome = chromeApi;
})();