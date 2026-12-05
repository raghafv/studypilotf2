// js/utils.js — Shared utility functions

// ─── DEBOUNCE ───────────────────────────────────────────────────────────────
/**
 * Returns a debounced version of fn that waits `delay` ms after the last call.
 * @param {Function} fn
 * @param {number} delay
 */
export function debounce(fn, delay = 250) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// ─── TOAST ──────────────────────────────────────────────────────────────────
let _toastTimer = null;

/**
 * Show a brief toast notification.
 * @param {string} msg
 * @param {number} dur  Duration in ms
 */
export function toast(msg, dur = 1600) {
  const t = document.getElementById('toast');
  if (!t) return;
  clearTimeout(_toastTimer);
  t.textContent = msg;
  t.classList.add('show');
  _toastTimer = setTimeout(() => t.classList.remove('show'), dur);
}

// ─── CLIPBOARD ──────────────────────────────────────────────────────────────
/**
 * Write text to clipboard. Shows a toast on success.
 * @param {string} text
 * @param {string} label  Toast label
 */
export async function copyText(text, label = '📋 Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label);
  } catch {
    // Fallback for restricted environments
    const ta = document.createElement('textarea');
    Object.assign(ta.style, { position: 'fixed', opacity: '0', pointerEvents: 'none' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(label); } catch { toast('⚠️ Copy failed'); }
    document.body.removeChild(ta);
  }
}

// ─── NUMBER FORMATTER ───────────────────────────────────────────────────────
/**
 * Format a number nicely — avoids floating-point noise.
 * @param {number|string} n
 * @returns {string}
 */
export function formatNum(n) {
  if (n === null || n === undefined) return '?';
  if (typeof n === 'string') return n;
  if (isNaN(n)) return '?';
  if (Number.isInteger(n)) return n.toLocaleString();
  // Round to 6 sig figs, strip trailing zeros
  const rounded = parseFloat(n.toFixed(8));
  return parseFloat(rounded.toPrecision(6)).toString();
}

// ─── NAVIGATION ─────────────────────────────────────────────────────────────
/**
 * Programmatically switch to a specific tool panel + sub-panel.
 * Also fires a 'tool:switch' custom event so the lazy-loader (nav.js) can
 * initialise the target panel on demand.
 *
 * @param {string} subtoolId  The data-subtool value (e.g. 'unit-conv')
 * @param {string} catId      The data-cat value (e.g. 'convert')
 */
export function switchToTool(subtoolId, catId) {
  // Activate category tab
  document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));

  const catTab = document.querySelector(`.cat-tab[data-cat="${catId}"]`);
  if (catTab) catTab.classList.add('active');
  const panel = document.getElementById('panel-' + catId);
  if (panel) panel.classList.add('active');

  // Activate sub-tool tab
  if (panel) {
    panel.querySelectorAll('.tool-tab').forEach(t => t.classList.remove('active'));
    panel.querySelectorAll('.subtool').forEach(s => s.classList.remove('active'));
    const toolTab = panel.querySelector(`.tool-tab[data-subtool="${subtoolId}"]`);
    if (toolTab) toolTab.classList.add('active');
    const sub = document.getElementById('subtool-' + subtoolId);
    if (sub) sub.classList.add('active');
  }

  // Signal nav.js to trigger lazy init for this panel
  document.dispatchEvent(new CustomEvent('tool:switch', { detail: { subtoolId, catId } }));
}

// ─── ESCAPE HELPERS ─────────────────────────────────────────────────────────
/**
 * Basic HTML entity escaping to prevent XSS in innerHTML contexts.
 * @param {string} s
 * @returns {string}
 */
export function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Remove unsafe HTML from generated previews before assigning innerHTML.
 * Keeps simple formatting while dropping scripts, event handlers, and JS URLs.
 * @param {string} html
 * @returns {string}
 */
export function sanitizeHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html);

  const allowedTags = new Set([
    'a', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub', 'sup', 'table', 'tbody',
    'td', 'th', 'thead', 'tr', 'ul'
  ]);
  const removeWithContent = new Set([
    'audio', 'base', 'button', 'embed', 'form', 'iframe', 'input', 'link', 'math', 'meta',
    'object', 'script', 'select', 'style', 'svg', 'template', 'textarea', 'video'
  ]);
  const allowedAttributes = {
    a: new Set(['href', 'title']),
    img: new Set(['src', 'alt', 'title'])
  };

  const isSafeUrl = value => {
    const normalized = String(value).replace(/[\u0000-\u0020\u007f-\u009f]/g, '').trim();
    if (!normalized) return false;
    try {
      const protocol = new URL(normalized, document.baseURI).protocol;
      return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:' || protocol === 'tel:';
    } catch {
      return false;
    }
  };

  const sanitizeChildren = parent => {
    [...parent.children].forEach(el => {
      const tag = el.tagName.toLowerCase();
      if (removeWithContent.has(tag)) {
        el.remove();
        return;
      }

      sanitizeChildren(el);
      if (!allowedTags.has(tag)) {
        el.replaceWith(...el.childNodes);
        return;
      }

      [...el.attributes].forEach(attr => {
        const name = attr.name.toLowerCase();
        const allowed = allowedAttributes[tag]?.has(name) ?? false;
        if (!allowed || (['href', 'src'].includes(name) && !isSafeUrl(attr.value))) {
          el.removeAttribute(attr.name);
        }
      });
    });
  };

  sanitizeChildren(tpl.content);
  return tpl.innerHTML;
}

// ─── DOM HELPERS ─────────────────────────────────────────────────────────────
/**
 * Shorthand querySelector.
 * @param {string} sel
 * @param {Element} [ctx=document]
 */
export const $ = (sel, ctx = document) => ctx.querySelector(sel);

/**
 * Shorthand querySelectorAll (returns Array).
 * @param {string} sel
 * @param {Element} [ctx=document]
 */
export const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

/**
 * Generate a UUID v4.
 * @returns {string}
 */
export function generateUUID() {
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
  );
}
