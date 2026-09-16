// js/modules/notes.js — Notepad, To-do, Clipboard, Templates

import { store } from '../store.js';
import { toast, copyText, escHtml } from '../utils.js';

// ─── NOTEPAD ─────────────────────────────────────────────────────────────────
async function initNotepad() {
  const notepad = document.getElementById('notepadInput');
  if (!notepad) return;

  notepad.value = await store.get('notepad', '');
  const countEl = document.getElementById('notepadCount');
  if (countEl) countEl.textContent = `${notepad.value.length} chars`;

  const save = debounceLocal(async (val) => {
    await store.set('notepad', val);
  }, 400);

  notepad.addEventListener('input', () => {
    if (countEl) countEl.textContent = `${notepad.value.length} chars`;
    save(notepad.value);
  });

  document.getElementById('notepadClear')?.addEventListener('click', async () => {
    notepad.value = '';
    if (countEl) countEl.textContent = '0 chars';
    await store.remove('notepad');
    toast('🗑️ Cleared');
  });

  document.getElementById('notepadCopy')?.addEventListener('click', () => {
    if (notepad.value) copyText(notepad.value);
    else toast('Nothing to copy');
  });
}

/** Exported: used by search.js */
export async function appendNote(text) {
  const el = document.getElementById('notepadInput');
  const prev = await store.get('notepad', '');
  const newVal = prev ? `${prev}\n${text}` : text;
  if (el) { el.value = newVal; el.dispatchEvent(new Event('input')); }
  await store.set('notepad', newVal);
}

// ─── TO-DO LIST ──────────────────────────────────────────────────────────────
let _todos = [];

async function loadTodos() {
  _todos = await store.get('todos', []);
}

function renderTodos() {
  const list = document.getElementById('todoList');
  if (!list) return;

  if (!_todos.length) {
    list.innerHTML = '<div class="empty-pins">No tasks yet — add one above!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  _todos.forEach((t, i) => {
    const div = document.createElement('div');
    div.className = `todo-item${t.done ? ' done' : ''}`;
    div.innerHTML = `
      <input type="checkbox" data-idx="${i}" ${t.done ? 'checked' : ''}>
      <span>${escHtml(t.text)}</span>
      <button class="del-btn" data-idx="${i}" aria-label="Delete task">✕</button>`;
    frag.appendChild(div);
  });
  list.innerHTML = '';
  list.appendChild(frag);

  const done  = _todos.filter(t => t.done).length;
  const count = document.getElementById('todoCount');
  if (count) count.textContent = `${done}/${_todos.length} done`;
}

async function saveTodos() {
  await store.set('todos', _todos);
}

/** Exported: used by search.js */
export function addTodoItem(text) {
  _todos.push({ text, done: false });
  saveTodos();
  renderTodos();
}

function initTodo() {
  const input  = document.getElementById('todoInput');
  const addBtn = document.getElementById('todoAdd');
  const list   = document.getElementById('todoList');

  addBtn?.addEventListener('click', () => {
    const v = input?.value.trim();
    if (!v) return;
    addTodoItem(v);
    if (input) input.value = '';
  });

  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') addBtn?.click();
  });

  document.getElementById('todoClearDone')?.addEventListener('click', async () => {
    _todos = _todos.filter(t => !t.done);
    await saveTodos();
    renderTodos();
  });

  // Event delegation for checkbox + delete
  list?.addEventListener('change', async (e) => {
    const cb = e.target.closest('input[type="checkbox"]');
    if (!cb) return;
    const i = parseInt(cb.dataset.idx);
    if (_todos[i]) { _todos[i].done = !_todos[i].done; await saveTodos(); renderTodos(); }
  });

  list?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.del-btn');
    if (!btn) return;
    const i = parseInt(btn.dataset.idx);
    _todos.splice(i, 1);
    await saveTodos();
    renderTodos();
  });
}

// ─── CLIPBOARD HISTORY ───────────────────────────────────────────────────────
let _clipHistory = [];

/** Exported: used by search.js (paste tracking) */
export async function addToClipHistory(text) {
  if (!text?.trim()) return;
  _clipHistory = _clipHistory.filter(c => c !== text); // dedupe
  _clipHistory.unshift(text);
  if (_clipHistory.length > 20) _clipHistory.length = 20;
  await store.set('clipHistory', _clipHistory);
  renderClipboard();
}

function renderClipboard() {
  const list = document.getElementById('clipboardList');
  if (!list) return;

  if (!_clipHistory.length) {
    list.innerHTML = '<div style="font-size:11px;color:var(--text-light);padding:8px">No clipboard history yet. Paste things into the search bar!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  _clipHistory.slice(0, 20).forEach((c, i) => {
    const div = document.createElement('div');
    div.className = 'clip-item';
    div.innerHTML = `
      <span class="clip-preview">${escHtml(c.substring(0,80))}${c.length>80?'…':''}</span>
      <button class="clip-copy" data-idx="${i}" aria-label="Copy">📋</button>`;
    frag.appendChild(div);
  });
  list.innerHTML = '';
  list.appendChild(frag);
}

function initClipboard() {
  const list = document.getElementById('clipboardList');

  list?.addEventListener('click', (e) => {
    const btn = e.target.closest('.clip-copy');
    if (!btn) return;
    const i = parseInt(btn.dataset.idx);
    if (_clipHistory[i]) copyText(_clipHistory[i]);
  });

  document.getElementById('clipClear')?.addEventListener('click', async () => {
    _clipHistory = [];
    await store.set('clipHistory', []);
    renderClipboard();
    toast('🗑️ Clipboard cleared');
  });
}

// ─── TEMPLATES ───────────────────────────────────────────────────────────────
const TEMPLATES = [
  { name:'📧 Email Reply',    text:'Hi [Name],\n\nThank you for your email. [Your response here]\n\nBest regards,\n[Your name]' },
  { name:'📝 Meeting Notes',  text:'## Meeting: [Title]\nDate: [Date]\nAttendees: [Names]\n\n### Agenda\n1. \n\n### Action Items\n- [ ] ' },
  { name:'🐛 Bug Report',     text:'**Bug:** \n**Steps to reproduce:**\n1. \n2. \n\n**Expected:** \n**Actual:** \n**Environment:** ' },
  { name:'🙏 Thank You Note', text:'Dear [Name],\n\nI wanted to take a moment to express my sincere gratitude for [reason].\n\nThank you so much!\n[Your name]' },
  { name:'📋 Daily Stand-up', text:'✅ Done yesterday:\n- \n\n🔨 Doing today:\n- \n\n⚠️ Blockers:\n- None' },
];

function initTemplates() {
  const grid = document.getElementById('templateGrid');
  if (!grid) return;

  const frag = document.createDocumentFragment();
  TEMPLATES.forEach((t, i) => {
    const div = document.createElement('div');
    div.className = 'template-card';
    div.dataset.idx = i;
    div.innerHTML = `<div class="template-name">${t.name}</div><div class="template-preview">${escHtml(t.text.substring(0,50))}…</div>`;
    frag.appendChild(div);
  });
  grid.appendChild(frag);

  grid.addEventListener('click', async (e) => {
    const card = e.target.closest('.template-card');
    if (!card) return;
    const tpl = TEMPLATES[parseInt(card.dataset.idx)];
    if (!tpl) return;
    const noteEl = document.getElementById('notepadInput');
    if (noteEl) {
      noteEl.value = tpl.text;
      noteEl.dispatchEvent(new Event('input'));
    }
    await store.set('notepad', tpl.text);
    // Switch to notepad (import-free — fire native tab click)
    document.querySelector('.cat-tab[data-cat="notes"]')?.click();
    document.querySelector('[data-subtool="notepad"]')?.click();
    toast('📄 Template loaded!');
  });
}

// ─── LOCAL DEBOUNCE ──────────────────────────────────────────────────────────
function debounceLocal(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export async function init() {
  await Promise.all([loadTodos(), store.get('clipHistory', []).then(h => { _clipHistory = h; })]);
  await initNotepad();
  initTodo();
  renderTodos();
  initClipboard();
  renderClipboard();
  initTemplates();
}
