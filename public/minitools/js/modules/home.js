// js/modules/home.js — Pinned tools, Recent tools, Quick-access, Mini-mode

import { store } from '../store.js';
import { toast, switchToTool, escHtml } from '../utils.js';

let _pinnedTools = [];
let _recentTools = [];

// ─── PINNED / FAVORITES ───────────────────────────────────────────────────────
function renderPinnedTools() {
  const el = document.getElementById('pinnedTools');
  if (!el) return;

  if (!_pinnedTools.length) {
    el.innerHTML = '<div class="empty-pins">Click ⭐ on any tool to pin it here!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  _pinnedTools.forEach(({ tool, cat, label }) => {
    const div = document.createElement('div');
    div.className = 'pinned-chip';
    div.textContent = label;
    div.addEventListener('click', () => switchToTool(tool, cat));
    frag.appendChild(div);
  });
  el.innerHTML = '';
  el.appendChild(frag);
}

async function setupPinButtons() {
  document.querySelectorAll('.pin-btn').forEach(btn => {
    const toolId  = btn.dataset.tool;
    const catId   = btn.closest('.panel')?.id?.replace('panel-','') || 'home';

    // Mark already-pinned buttons
    if (_pinnedTools.some(p => p.tool === toolId)) btn.classList.add('pinned');

    btn.addEventListener('click', async () => {
      const existing = _pinnedTools.findIndex(p => p.tool === toolId);

      if (existing >= 0) {
        _pinnedTools.splice(existing, 1);
        btn.classList.remove('pinned');
        toast('📌 Unpinned');
      } else {
        const headerEl = btn.closest('.subtool')?.querySelector('.tool-header');
        const rawLabel = headerEl?.textContent?.trim().replace(/⭐/g,'').replace(/\s+/g,' ').trim() || toolId;
        const label    = rawLabel.substring(0, 22);
        _pinnedTools.push({ tool: toolId, cat: catId, label });
        btn.classList.add('pinned');
        toast('⭐ Pinned!');
      }

      await store.set('pinnedTools', _pinnedTools);
      renderPinnedTools();
    });
  });
}

// ─── RECENT TOOLS ─────────────────────────────────────────────────────────────
function renderRecentTools() {
  const el = document.getElementById('recentTools');
  if (!el) return;

  if (!_recentTools.length) {
    el.innerHTML = '<div class="empty-pins">No recent tools yet</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  _recentTools.forEach(({ tool, cat, label }) => {
    const div = document.createElement('div');
    div.className = 'pinned-chip';
    div.style.cssText = 'background:var(--sky-light);border-color:var(--sky)';
    div.textContent = label;
    div.addEventListener('click', () => switchToTool(tool, cat));
    frag.appendChild(div);
  });
  el.innerHTML = '';
  el.appendChild(frag);
}

export async function trackRecentTool(toolId, catId, label) {
  const idx = _recentTools.findIndex(r => r.tool === toolId);
  if (idx >= 0) _recentTools.splice(idx, 1);
  _recentTools.unshift({ tool: toolId, cat: catId, label });
  if (_recentTools.length > 5) _recentTools.length = 5;
  await store.set('recentTools', _recentTools);
  renderRecentTools();
}

// ─── QUICK-ACCESS GRID ────────────────────────────────────────────────────────
const QUICK_MAP = {
  'calculator':   ['calculator',   'fun'],
  'translator':   ['translator',   'text'],
  'notepad':      ['notepad',      'notes'],
  'pomodoro':     ['pomodoro',     'fun'],
  'password-gen': ['password-gen', 'gen'],
  'json-fmt':     ['json-fmt',     'dev'],
  'unit-conv':    ['unit-conv',    'convert'],
  'color-picker': ['color-picker', 'dev'],
};

function setupQuickAccess() {
  document.querySelectorAll('.quick-tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const [tool, cat] = QUICK_MAP[btn.dataset.tool] || [];
      if (tool) switchToTool(tool, cat);
    });
  });
}

// ─── MINI MODE ────────────────────────────────────────────────────────────────
function setupMiniMode() {
  const miniBtn = document.getElementById('miniModeBtn');
  const app     = document.getElementById('app');
  if (!miniBtn || !app) return;

  miniBtn.addEventListener('click', () => {
    const isMini = app.classList.toggle('mini-mode');
    miniBtn.title = isMini ? 'Exit Mini Mode' : 'Mini Mode';
    toast(isMini ? '🪟 Mini mode on' : '🪟 Mini mode off');
    store.set('miniMode', isMini);
  });

  // Restore mini-mode state
  store.get('miniMode', false).then(val => {
    if (val) app.classList.add('mini-mode');
  });
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export async function init() {
  [_pinnedTools, _recentTools] = await Promise.all([
    store.get('pinnedTools', []),
    store.get('recentTools', []),
  ]);

  renderPinnedTools();
  renderRecentTools();
  await setupPinButtons();
  setupQuickAccess();
  setupMiniMode();
}
