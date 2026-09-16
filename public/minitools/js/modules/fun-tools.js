// js/modules/fun-tools.js — Pomodoro, Habits, Calculator, Quotes, Facts, Coin/Dice

import { store } from '../store.js';
import { toast, formatNum } from '../utils.js';

// ─── POMODORO ─────────────────────────────────────────────────────────────────
const POMO_MODES = {
  focus: { time: 25*60, label: 'Focus 🍅' },
  short: { time:  5*60, label: 'Break ☕' },
  long:  { time: 15*60, label: 'Long Break 🌸' },
};

let _pomoState = null;
let _pomoInterval = null;

async function initPomodoro() {
  const sessions = await store.get('pomoSessions', 0);
  _pomoState = { running: false, mode: 'focus', time: POMO_MODES.focus.time, sessions };

  const startBtn = document.getElementById('pomoStart');
  const resetBtn = document.getElementById('pomoReset');
  const skipBtn  = document.getElementById('pomoSkip');
  if (!startBtn) return;

  updatePomoDisplay();

  startBtn.addEventListener('click', () => {
    if (_pomoState.running) {
      clearInterval(_pomoInterval);
      _pomoState.running = false;
      startBtn.textContent = '▶ Resume';
    } else {
      _pomoState.running = true;
      startBtn.textContent = '⏸ Pause';

      _pomoInterval = setInterval(async () => {
        _pomoState.time--;
        updatePomoDisplay();

        if (_pomoState.time <= 0) {
          clearInterval(_pomoInterval);
          _pomoState.running = false;
          startBtn.textContent = '▶ Start';

          if (_pomoState.mode === 'focus') {
            _pomoState.sessions++;
            await store.set('pomoSessions', _pomoState.sessions);
          }

          const nextMode = _pomoState.mode === 'focus'
            ? (_pomoState.sessions % 4 === 0 ? 'long' : 'short')
            : 'focus';
          _pomoState.mode = nextMode;
          _pomoState.time = POMO_MODES[nextMode].time;
          updatePomoDisplay();
          toast(`${POMO_MODES[nextMode].label} time!`, 2500);

          // Trigger Chrome alarm notification (background.js handles it)
          try {
            chrome?.alarms?.create?.('pomodoro', { delayInMinutes: 0 });
          } catch {}
        }
      }, 1000);
    }
  });

  resetBtn?.addEventListener('click', () => {
    clearInterval(_pomoInterval);
    _pomoState.running = false;
    _pomoState.time = POMO_MODES[_pomoState.mode].time;
    startBtn.textContent = '▶ Start';
    updatePomoDisplay();
  });

  skipBtn?.addEventListener('click', () => {
    clearInterval(_pomoInterval);
    _pomoState.running = false;
    startBtn.textContent = '▶ Start';
    const next = _pomoState.mode === 'focus' ? 'short' : 'focus';
    _pomoState.mode = next;
    _pomoState.time = POMO_MODES[next].time;
    updatePomoDisplay();
  });
}

function updatePomoDisplay() {
  if (!_pomoState) return;
  const m = Math.floor(_pomoState.time / 60);
  const s = _pomoState.time % 60;
  const timeEl = document.getElementById('pomoTime');
  const modeEl = document.getElementById('pomoMode');
  const sessEl = document.getElementById('pomoSessions');
  const circleEl = document.getElementById('pomoCircle');

  if (timeEl) timeEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  if (modeEl) modeEl.textContent = POMO_MODES[_pomoState.mode].label;
  if (sessEl) sessEl.textContent = _pomoState.sessions;

  if (circleEl) {
    const total = POMO_MODES[_pomoState.mode].time;
    const offset = 264 - (264 * _pomoState.time / total);
    circleEl.style.strokeDashoffset = offset;
    circleEl.style.stroke = _pomoState.mode === 'focus' ? 'var(--pink)' : 'var(--mint)';
  }
}

// ─── HABIT TRACKER ────────────────────────────────────────────────────────────
let _habits = [];
const _todayStr = new Date().toDateString();

async function initHabits() {
  _habits = await store.get('habits', []);
  renderHabits();

  document.getElementById('habitAdd')?.addEventListener('click', async () => {
    const input = document.getElementById('habitInput');
    const v = input?.value.trim();
    if (!v) return;
    _habits.push({ name: v, streak: 0, doneDate: null });
    await store.set('habits', _habits);
    if (input) input.value = '';
    renderHabits();
  });

  document.getElementById('habitInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('habitAdd')?.click();
  });

  document.getElementById('habitList')?.addEventListener('click', async (e) => {
    const checkEl = e.target.closest('.habit-check');
    const delEl   = e.target.closest('.habit-del');

    if (checkEl) {
      const i = parseInt(checkEl.dataset.idx);
      const h = _habits[i];
      if (!h) return;
      if (h.doneDate !== _todayStr) { h.doneDate = _todayStr; h.streak = (h.streak||0)+1; }
      else { h.doneDate = null; h.streak = Math.max(0,(h.streak||1)-1); }
      await store.set('habits', _habits);
      renderHabits();
    }
    if (delEl) {
      const i = parseInt(delEl.dataset.idx);
      _habits.splice(i, 1);
      await store.set('habits', _habits);
      renderHabits();
    }
  });
}

function renderHabits() {
  const list = document.getElementById('habitList');
  if (!list) return;

  if (!_habits.length) {
    list.innerHTML = '<div style="font-size:11px;color:var(--text-light);padding:8px">Add a habit above to get started!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  _habits.forEach((h, i) => {
    const doneToday = h.doneDate === _todayStr;
    const div = document.createElement('div');
    div.className = 'habit-item';
    div.innerHTML = `
      <div class="habit-check${doneToday?' done':''}" data-idx="${i}">${doneToday?'✓':''}</div>
      <span class="habit-name">${escHtml(h.name)}</span>
      <span class="habit-streak">🔥 ${h.streak||0}</span>
      <button class="habit-del" data-idx="${i}" aria-label="Delete habit">✕</button>`;
    frag.appendChild(div);
  });
  list.innerHTML = '';
  list.appendChild(frag);
}

// ─── CALCULATOR ───────────────────────────────────────────────────────────────
function initCalculator() {
  let expr = '', val = '0', hasResult = false;

  function updateDisplay() {
    const exprEl = document.getElementById('calcExpr');
    const valEl  = document.getElementById('calcVal');
    if (exprEl) exprEl.textContent = expr;
    if (valEl)  valEl.textContent  = val;
  }

  document.querySelectorAll('.calc-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.val;

      if (v === 'C') { expr=''; val='0'; hasResult=false; }
      else if (v === '⌫') {
        if (hasResult) { expr=''; val='0'; hasResult=false; }
        else { val = val.slice(0,-1) || '0'; }
      }
      else if (v === '=') {
        try {
          const raw = val
            .replace(/÷/g,'/').replace(/×/g,'*').replace(/−/g,'-')
            .replace(/√\(/g,'Math.sqrt(').replace(/²/g,'**2').replace(/π/g,'Math.PI');
          // eslint-disable-next-line no-new-func
          const r = Function('"use strict";return(' + raw + ')')();
          expr = val + ' ='; val = String(formatNum(r)); hasResult = true;
        } catch { val = '⚠️ Error'; hasResult = true; }
      }
      else if (v === '( )') {
        const opens  = (val.match(/\(/g)||[]).length;
        const closes = (val.match(/\)/g)||[]).length;
        val += opens > closes ? ')' : '(';
        if (hasResult) { val = '('; hasResult = false; }
      }
      else if (v === 'Math.PI') {
        val = hasResult ? 'π' : val + 'π'; hasResult = false;
      }
      else if (['+','-','*','/','%','**2'].includes(v)) {
        hasResult = false;
        const display = v==='**2'?'²':v==='*'?'×':v==='/'?'÷':v==='-'?'−':v;
        val += display;
      }
      else if (v === 'sqrt(') {
        val = hasResult ? '√(' : val + '√('; hasResult = false;
      }
      else {
        if (hasResult) { val = v; hasResult = false; }
        else { val = val === '0' ? v : val + v; }
      }

      updateDisplay();
    });
  });

  // Keyboard support
  document.addEventListener('keydown', (e) => {
    if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') return;
    const MAP = {'0':'0','1':'1','2':'2','3':'3','4':'4','5':'5','6':'6','7':'7','8':'8','9':'9','+':'+','-':'-','*':'*','/':'/','.':'.','Enter':'=','Backspace':'⌫','Escape':'C'};
    if (MAP[e.key]) document.querySelector(`.calc-btn[data-val="${MAP[e.key]}"]`)?.click();
  });

  updateDisplay();
}

// ─── QUOTES ──────────────────────────────────────────────────────────────────
const QUOTES = [
  { text: "The best way to predict the future is to create it.", author: "Peter Drucker" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "In the middle of every difficulty lies opportunity.", author: "Albert Einstein" },
  { text: "Believe you can and you're halfway there.", author: "Theodore Roosevelt" },
  { text: "You are never too old to set another goal or to dream a new dream.", author: "C.S. Lewis" },
  { text: "The journey of a thousand miles begins with one step.", author: "Lao Tzu" },
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
  { text: "The way to get started is to quit talking and begin doing.", author: "Walt Disney" },
  { text: "Life is what happens when you're busy making other plans.", author: "John Lennon" },
];

function initQuotes() {
  let idx = Math.floor(Math.random() * QUOTES.length);

  function showQuote() {
    const q = QUOTES[idx];
    const textEl   = document.getElementById('quoteText');
    const authorEl = document.getElementById('quoteAuthor');
    if (textEl)   textEl.textContent   = `"${q.text}"`;
    if (authorEl) authorEl.textContent = `— ${q.author}`;
  }

  document.getElementById('newQuote')?.addEventListener('click', () => {
    idx = (idx + 1) % QUOTES.length;
    showQuote();
  });
  showQuote();
}

// ─── FACTS ────────────────────────────────────────────────────────────────────
const FACTS = [
  "🐙 Octopuses have three hearts and blue blood.",
  "🍯 Honey never spoils. 3,000-year-old honey was found in Egyptian tombs.",
  "🌍 A day on Venus is longer than a year on Venus.",
  "🦋 Butterflies taste with their feet.",
  "🧠 Your brain generates enough electricity to power a small lightbulb.",
  "🐋 Whales can communicate across entire ocean basins.",
  "🌙 The Moon moves ~3.8 cm away from Earth every year.",
  "🎵 Music triggers the same brain reward centres as food.",
  "🌿 Trees can communicate through underground fungal networks.",
  "⚡ Lightning strikes Earth about 100 times every second.",
  "🦈 Sharks predate trees by ~200 million years.",
  "🧬 You share ~50% of your DNA with a banana.",
];

function initFacts() {
  let idx = Math.floor(Math.random() * FACTS.length);
  const factEl = document.getElementById('factText');
  if (factEl) factEl.textContent = FACTS[idx];

  document.getElementById('newFact')?.addEventListener('click', () => {
    idx = (idx + 1) % FACTS.length;
    if (factEl) factEl.textContent = FACTS[idx];
  });
}

// ─── COIN & DICE ─────────────────────────────────────────────────────────────
function initCoinDice() {
  document.getElementById('coinFlip')?.addEventListener('click', () => {
    const el = document.getElementById('coinResult');
    if (!el) return;
    el.textContent = Math.random() > 0.5 ? '🌟 Heads' : '🌙 Tails';
    el.className = 'cd-icon spin';
    setTimeout(() => el.className = 'cd-icon', 400);
  });

  document.getElementById('diceRoll')?.addEventListener('click', () => {
    const sides = parseInt(document.getElementById('diceType')?.value || 6);
    const result = Math.floor(Math.random() * sides) + 1;
    const ICONS = { 4:'🔺', 6:'🎲', 8:'🔷', 10:'🔶', 12:'⬡', 20:'🔮', 100:'💯' };
    const el = document.getElementById('diceResult');
    if (el) {
      el.textContent = `${ICONS[sides]||'🎲'} ${result}`;
      el.className = 'cd-icon spin';
      setTimeout(() => el.className = 'cd-icon', 400);
    }
  });
}

// ─── LOCAL HELPERS ────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export async function init() {
  await Promise.all([
    initPomodoro(),
    initHabits(),
  ]);
  initCalculator();
  initQuotes();
  initFacts();
  initCoinDice();
}
