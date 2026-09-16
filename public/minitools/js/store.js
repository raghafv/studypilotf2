// js/store.js — Async chrome.storage.local wrapper
// Falls back to localStorage when chrome API is unavailable (testing outside extension)

const IS_EXT = typeof chrome !== 'undefined' && !!chrome?.storage?.local;

export const store = {
  /**
   * Get a value. Returns defaultVal if key missing or on error.
   * @param {string} key
   * @param {*} defaultVal
   * @returns {Promise<*>}
   */
  async get(key, defaultVal = null) {
    if (!IS_EXT) {
      try { return JSON.parse(localStorage.getItem(key)) ?? defaultVal; } catch { return defaultVal; }
    }
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime.lastError) {
          console.warn('[store] get error:', chrome.runtime.lastError.message);
          resolve(defaultVal);
          return;
        }
        resolve(result[key] !== undefined ? result[key] : defaultVal);
      });
    });
  },

  /**
   * Store a value.
   * @param {string} key
   * @param {*} value
   * @returns {Promise<void>}
   */
  async set(key, value) {
    if (!IS_EXT) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
      return;
    }
    return new Promise((resolve, reject) => {
      chrome.storage.local.set({ [key]: value }, () => {
        if (chrome.runtime.lastError) {
          console.warn('[store] set error:', chrome.runtime.lastError.message);
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  },

  /**
   * Delete a key.
   * @param {string} key
   * @returns {Promise<void>}
   */
  async remove(key) {
    if (!IS_EXT) { try { localStorage.removeItem(key); } catch {} return; }
    return new Promise((resolve) => {
      chrome.storage.local.remove([key], () => resolve());
    });
  },

  /**
   * Fetch multiple keys at once, returns an object map.
   * @param {string[]} keys
   * @returns {Promise<Object>}
   */
  async getMany(keys) {
    if (!IS_EXT) {
      const result = {};
      keys.forEach(k => {
        try { result[k] = JSON.parse(localStorage.getItem(k)); } catch {}
      });
      return result;
    }
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (result) => {
        if (chrome.runtime.lastError) { resolve({}); return; }
        resolve(result);
      });
    });
  },

  /**
   * Set multiple key-value pairs atomically.
   * @param {Object} items
   * @returns {Promise<void>}
   */
  async setMany(items) {
    if (!IS_EXT) {
      Object.entries(items).forEach(([k, v]) => {
        try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
      });
      return;
    }
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(items, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  }
};
