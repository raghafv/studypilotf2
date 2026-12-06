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
        return Object.fromEntries(
          Object.entries(keys).map(([key, fallback]) => [key, key in data ? data[key] : fallback]),
        );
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
      const changes = Object.fromEntries(
        Object.entries(data).map(([key, oldValue]) => [key, { oldValue }]),
      );
      localStorage.removeItem(storageKey);
      notify(changes);
    },
  };

  const chromeApi = globalThis.chrome || {};
  const runtime = {
    ...(chromeApi.runtime || {}),
    async sendMessage(message = {}) {
      switch (message.type) {
        case "settings.pull":
          return { ok: false };
        case "settings.changed":
          return { ok: true };
        case "usage.report": {
          const state = await local.get({
            dailyUsage: {},
            siteUsageHistory: null,
            siteUsageSessions: {},
            resetTime: "23:59",
          });
          const usage = state.siteUsageHistory || state.dailyUsage || {};
          const sessions = state.siteUsageSessions || {};
          const today = new Date().toLocaleDateString("en-CA");
          const history = Array.from({ length: 7 }, (_, index) => {
            const date = new Date();
            date.setDate(date.getDate() - (6 - index));
            const key = date.toLocaleDateString("en-CA");
            const sites = Object.entries(usage)
              .filter(([entry]) => entry.startsWith(`${key}:`))
              .map(([entry, seconds]) => ({
                host: entry.slice(11),
                seconds: Number(seconds) || 0,
                sessions: Number(sessions[entry]) || 0,
              }))
              .sort((a, b) => b.seconds - a.seconds);
            return {
              date: key,
              sites,
              seconds: sites.reduce((sum, item) => sum + item.seconds, 0),
            };
          });
          const sites = history[history.length - 1].sites;
          return {
            sites,
            total: sites.reduce((sum, item) => sum + item.seconds, 0),
            week: history.map(({ date, seconds }) => ({ date, seconds })),
            history,
            limits: [],
            locks: {},
            resetTime: state.resetTime,
          };
        }
        case "usage.clear":
          await local.set({ siteUsageHistory: {}, siteUsageSessions: {} });
          return { ok: true };
        case "limits.snapshot": {
          const state = await local.get({
            dailyLimits: {},
            dailyUsage: {},
            resetTime: "23:59",
            limitLocks: {},
            limitsEnabled: true,
          });
          return {
            resetTime: state.resetTime,
            limits: Object.entries(state.dailyLimits).map(([host, minutes]) => ({ host, minutes })),
            locks: state.limitLocks,
            enabled: state.limitsEnabled !== false,
          };
        }
        case "limits.set": {
          const host = String(message.host || "")
            .trim()
            .toLowerCase();
          const requestedMinutes = Number(message.minutes);
          if (!host || !Number.isFinite(requestedMinutes) || requestedMinutes < 1)
            return { ok: false, reason: "host" };
          const minutes = Math.min(1440, Math.round(requestedMinutes));
          const state = await local.get({ dailyLimits: {}, limitLocks: {} });
          if (Number(state.limitLocks[host]) > Date.now()) return { ok: false, reason: "locked" };
          await local.set({ dailyLimits: { ...state.dailyLimits, [host]: minutes } });
          return { ok: true };
        }
        case "limits.remove": {
          const host = String(message.host || "")
            .trim()
            .toLowerCase();
          const state = await local.get({ dailyLimits: {}, limitLocks: {} });
          if (Number(state.limitLocks[host]) > Date.now()) return { ok: false, reason: "locked" };
          const dailyLimits = { ...state.dailyLimits };
          delete dailyLimits[host];
          await local.set({ dailyLimits });
          return { ok: true };
        }
        case "reset.set": {
          const value = String(message.value || "");
          const state = await local.get({ limitLocks: {} });
          if (Object.values(state.limitLocks).some((until) => Number(until) > Date.now()))
            return { ok: false, reason: "locked" };
          if (!/^\d{1,2}:\d{2}$/.test(value)) return { ok: false, reason: "value" };
          await local.set({ resetTime: value });
          return { ok: true };
        }
        default:
          return null;
      }
    },
    getURL(path = "") {
      return `/extension-preview/${String(path).replace(/^\//, "")}`;
    },
  };
  chromeApi.storage = {
    ...(chromeApi.storage || {}),
    local,
    onChanged: {
      addListener(listener) {
        listeners.add(listener);
      },
      removeListener(listener) {
        listeners.delete(listener);
      },
    },
  };
  chromeApi.runtime = runtime;
  globalThis.chrome = chromeApi;
})();
