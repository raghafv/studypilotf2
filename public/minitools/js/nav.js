// js/nav.js — Tab navigation + lazy panel initialisation

const _initialised = new Set();
const _loaders = new Map(); // catId → async () => void

/**
 * Register a lazy-init loader for a panel.
 * The loader is called exactly once, the first time the panel is activated.
 *
 * @param {string}   catId    e.g. 'convert'
 * @param {Function} loader   async function that sets up the panel
 */
export function registerModule(catId, loader) {
  _loaders.set(catId, loader);
}

/**
 * Trigger initialisation for a panel if not done yet.
 * @param {string} catId
 */
async function ensureInit(catId) {
  if (_initialised.has(catId)) return;
  _initialised.add(catId);
  const loader = _loaders.get(catId);
  if (loader) {
    try {
      await loader();
    } catch (err) {
      console.error(`[nav] Failed to init panel "${catId}":`, err);
      _initialised.delete(catId); // allow retry
    }
  }
}

/**
 * Wire up all category tabs and sub-tool tabs.
 * Call this once after DOM is ready.
 */
export function setupNavigation() {
  // ── Category tabs ──────────────────────────────────────────────────────────
  document.querySelectorAll('.cat-tab').forEach(tab => {
    tab.addEventListener('click', async () => {
      document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      const catId = tab.dataset.cat;
      const panel = document.getElementById('panel-' + catId);
      if (panel) panel.classList.add('active');

      await ensureInit(catId);
    });
  });

  // ── Sub-tool tabs (event delegation per panel) ─────────────────────────────
  document.querySelectorAll('.panel').forEach(panel => {
    panel.addEventListener('click', (e) => {
      const tab = e.target.closest('.tool-tab');
      if (!tab || tab.closest('.panel') !== panel) return;

      panel.querySelectorAll('.tool-tab').forEach(t => t.classList.remove('active'));
      panel.querySelectorAll('.subtool').forEach(s => s.classList.remove('active'));
      tab.classList.add('active');

      const sub = panel.querySelector('#subtool-' + tab.dataset.subtool);
      if (sub) sub.classList.add('active');
    });
  });

  // ── Listen for programmatic tool switches (from search / quick-access) ──────
  document.addEventListener('tool:switch', (e) => {
    ensureInit(e.detail.catId);
  });
}

/**
 * Force-initialise a panel immediately (for panels visible on load, e.g. 'home').
 * @param {string} catId
 */
export async function initNow(catId) {
  await ensureInit(catId);
}
