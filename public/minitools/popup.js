// popup.js — MiniTools ✨  Main entry point
// Orchestrates lazy module loading, navigation, and search.

import { setupNavigation, registerModule } from './js/nav.js';
import { initSearch, registerAction }                from './js/search.js';
import { init as initHome }                          from './js/modules/home.js';
import { convertCurrency, getCurrencySource }        from './js/modules/currency.js';
import { generatePassword }                          from './js/modules/gen-tools.js';
import { computeHashes }                             from './js/modules/dev-tools.js';
import { appendNote }                                from './js/modules/notes.js';
import { addTodoItem }                               from './js/modules/notes.js';

// ─── PERFORMANCE: mark start ─────────────────────────────────────────────────
const _t0 = performance.now();

// ─── REGISTER SEARCH ACTIONS ─────────────────────────────────────────────────
// These bridge search.js → the correct module function, loaded lazily.
registerAction('convertCurrency', convertCurrency);
registerAction('getCurrencySource', getCurrencySource);
registerAction('generatePassword', generatePassword);
registerAction('computeHashes', computeHashes);
registerAction('appendNote', appendNote);
registerAction('addTodoItem', addTodoItem);

// ─── LAZY MODULE REGISTRY ─────────────────────────────────────────────────────
// Each panel is only initialised once the user first opens it.
registerModule('convert', async () => {
  const [converters, currency] = await Promise.all([
    import('./js/modules/converters.js'),
    import('./js/modules/currency.js'),
  ]);
  converters.init();
  await currency.init();
});

registerModule('text', async () => {
  const mod = await import('./js/modules/text-tools.js');
  mod.init();
});

registerModule('notes', async () => {
  const mod = await import('./js/modules/notes.js');
  await mod.init();
  // Register clipboard action after module is loaded
  registerAction('addToClipHistory', mod.addToClipHistory);
});

registerModule('ai', async () => {
  const mod = await import('./js/modules/ai-tools.js');
  await mod.init();
});

registerModule('dev', async () => {
  const mod = await import('./js/modules/dev-tools.js');
  mod.init();
});

registerModule('gen', async () => {
  const mod = await import('./js/modules/gen-tools.js');
  mod.init();
});

registerModule('student', async () => {
  const mod = await import('./js/modules/student-tools.js');
  await mod.init();
});

registerModule('fun', async () => {
  const mod = await import('./js/modules/fun-tools.js');
  await mod.init();
});

// ─── BOOT SEQUENCE ───────────────────────────────────────────────────────────
async function boot() {
  // 1. Wire up tab navigation (instant — no async work)
  setupNavigation();

  // 2. Init search bar
  initSearch();

  // 3. Init home panel immediately (it's always visible on load)
  await initHome();

  // 4. Log boot time in dev builds
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
    console.log(`[MiniTools] Boot in ${(performance.now() - _t0).toFixed(1)}ms`);
  }
}

// Run after DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    boot().catch(err => console.error('[MiniTools] Boot failed:', err));
  });
} else {
  boot().catch(err => console.error('[MiniTools] Boot failed:', err));
}
