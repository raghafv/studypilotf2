// js/search.js — Smart Search with debounce + fuzzy matching

import { debounce, toast, copyText, formatNum, switchToTool, generateUUID, escHtml } from './utils.js';

// ─── FUZZY SCORING ───────────────────────────────────────────────────────────
/**
 * Score how well `needle` matches `haystack`.
 * Returns a value 0–100; higher = better match.
 */
function fuzzyScore(needle, haystack) {
  if (!needle || !haystack) return 0;
  const n = needle.toLowerCase();
  const h = haystack.toLowerCase();
  if (h === n) return 100;
  if (h.startsWith(n)) return 85;
  if (h.includes(n)) return 65;

  // Character-overlap ratio
  let matched = 0;
  let lastIdx = -1;
  for (const ch of n) {
    const idx = h.indexOf(ch, lastIdx + 1);
    if (idx > -1) { matched++; lastIdx = idx; }
  }
  const ratio = matched / n.length;
  return ratio >= 0.7 ? Math.round(ratio * 50) : 0;
}

/**
 * Filter + rank suggestions by fuzzy relevance.
 * @param {string} query
 * @param {Array}  items  — suggestion objects with `.text` and `.action`
 * @returns {Array} sorted by score, highest first
 */
function fuzzySuggestions(query, items) {
  return items
    .map(s => ({
      ...s,
      score: Math.max(fuzzyScore(query, s.text), fuzzyScore(query, s.action))
    }))
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);
}

// ─── SUGGESTION BANK ────────────────────────────────────────────────────────
const SUGGESTIONS = [
  { icon: '📏', text: '10 cm to inch',        action: 'unit converter' },
  { icon: '🌐', text: 'hello in japanese',     action: 'translate' },
  { icon: '🔒', text: 'md5 password123',       action: 'hash' },
  { icon: '📝', text: 'note buy milk',         action: 'save note' },
  { icon: '🎂', text: 'age 1995-01-01',        action: 'age calc' },
  { icon: '💰', text: '100 usd to eur',        action: 'currency' },
  { icon: '🌡️', text: '100 f to c',           action: 'temperature' },
  { icon: '📅', text: 'timestamp 1700000000',  action: 'date convert' },
  { icon: '🎲', text: 'random 1 100',          action: 'random number' },
  { icon: '🆔', text: 'uuid',                  action: 'generate UUID' },
  { icon: '🔑', text: 'password 16',           action: 'generate password' },
  { icon: '🔢', text: 'base64 hello',          action: 'encode' },
  { icon: '📊', text: 'base64 decode abc==',   action: 'decode base64' },
  { icon: '🧮', text: '2 + 2',                 action: 'calculator' },
  { icon: '🌍', text: 'hello in spanish',      action: 'translate' },
  { icon: '✅', text: 'todo buy groceries',    action: 'add task' },
];

// ─── UNIT CONVERSION (local, no import needed) ───────────────────────────────
const UNIT_DATA = {
  length:  { units: ['mm','cm','m','km','in','ft','yd','mi','inch','foot','feet','mile','meter','kilometer','centimeter','millimeter'], toBase: [0.001,0.01,1,1000,0.0254,0.3048,0.9144,1609.34,0.0254,0.3048,0.3048,1609.34,1,1000,0.01,0.001] },
  weight:  { units: ['mg','g','kg','t','oz','lb','st','gram','kilogram','pound','ounce','tonne'], toBase: [0.000001,0.001,1,1000,0.0283495,0.453592,6.35029,0.001,1,0.453592,0.0283495,1000] },
  speed:   { units: ['m/s','km/h','mph','knot','ft/s'], toBase: [1,0.277778,0.44704,0.514444,0.3048] },
};

function convertUnitLocal(val, from, to) {
  const f = from.toLowerCase().replace(/s$/, ''); // strip plural
  const t = to.toLowerCase().replace(/s$/, '');
  for (const data of Object.values(UNIT_DATA)) {
    const fi = data.units.indexOf(f);
    const ti = data.units.indexOf(t);
    if (fi >= 0 && ti >= 0) return val * data.toBase[fi] / data.toBase[ti];
  }
  return null;
}

function convertTempLocal(val, from, to) {
  const f = from.toLowerCase().replace(/[°\s]/g, '');
  const t = to.toLowerCase().replace(/[°\s]/g, '');
  let c;
  if (f==='c'||f==='celsius') c = val;
  else if (f==='f'||f==='fahrenheit') c = (val-32)*5/9;
  else if (f==='k'||f==='kelvin') c = val-273.15;
  else return null;
  if (t==='c'||t==='celsius') return c;
  if (t==='f'||t==='fahrenheit') return c*9/5+32;
  if (t==='k'||t==='kelvin') return c+273.15;
  return null;
}

// Action registry — populated by popup.js after all modules are imported
const _actions = {};
export function registerAction(name, fn) { _actions[name] = fn; }

// ─── QUERY PATTERNS ─────────────────────────────────────────────────────────
// Flexible regex helpers
const NUM = '([\\d][\\d,]*\\.?\\d*)';
const UNIT_TOK = '([a-z°²/]+(?:\\s+[a-z]+)?)'; // e.g. "km/h", "degrees celsius"
const SEP = '(?:to|in|into|as|→|=)';
const LANG = '(japanese|spanish|french|german|chinese|korean|portuguese|italian|russian|arabic|hindi|english|dutch|turkish|vietnamese|thai|swedish|polish)';
const HASH_ALGO = '(md5|sha1|sha256|sha-1|sha-256|sha-512|sha512)';
const CURR = '([a-z]{3})';

const PATTERNS = [
  // ── Unit conversion: "10 cm to inch", "convert 5kg to lb", "5 kilometers in miles"
  {
    re: new RegExp(`^(?:convert\\s+)?${NUM}\\s*${UNIT_TOK}\\s+${SEP}\\s*${UNIT_TOK}$`),
    handler(m) {
      const [, raw, from, to] = m;
      const val = parseFloat(raw.replace(/,/g,''));
      const fromN = from.trim().toLowerCase();
      const toN = to.trim().toLowerCase();

      // Try temp first
      const tempRes = convertTempLocal(val, fromN, toN);
      if (tempRes !== null) {
        const fUp = fromN[0].toUpperCase();
        const tUp = toN[0].toUpperCase();
        return { text: `${val}°${fUp} = ${formatNum(tempRes)}°${tUp}`, icon: '🌡️', action: () => switchToTool('unit-conv','convert') };
      }
      const res = convertUnitLocal(val, fromN, toN);
      if (res !== null) {
        return { text: `${raw} ${fromN} = ${formatNum(res)} ${toN}`, icon: '📏', action: () => switchToTool('unit-conv','convert') };
      }
      return null;
    }
  },

  // ── Currency: "100 usd to eur", "convert 50 gbp in jpy"
  {
    re: new RegExp(`^(?:convert\\s+)?${NUM}\\s+${CURR}\\s+${SEP}\\s+${CURR}$`, 'i'),
    async handler(m) {
      const [, raw, from, to] = m;
      const amount = parseFloat(raw.replace(/,/g,''));
      const fUp = from.toUpperCase(), tUp = to.toUpperCase();
      if (_actions.convertCurrency) {
        const res = await _actions.convertCurrency(amount, fUp, tUp);
        if (res !== null) {
          const source = _actions.getCurrencySource?.() || 'approx';
          return { text: `${raw} ${fUp} ≈ ${formatNum(res)} ${tUp} (${source})`, icon: '💰', action: () => switchToTool('currency-conv','convert') };
        }
      }
      return null;
    }
  },

  // ── Translate: "hello in japanese", "translate good morning to french"
  {
    re: new RegExp(`^(?:translate\\s+)?(.+?)\\s+(?:${SEP}|in)\\s+${LANG}$`, 'i'),
    handler(m) {
      const text = m[1].trim(), lang = m[2].toLowerCase();
      const LANG_MAP = {japanese:'ja',spanish:'es',french:'fr',german:'de',chinese:'zh',korean:'ko',portuguese:'pt',italian:'it',russian:'ru',arabic:'ar',hindi:'hi',english:'en',dutch:'nl',turkish:'tr',vietnamese:'vi',thai:'th',swedish:'sv',polish:'pl'};
      return {
        text: `Translate: "${text}" → ${lang}`,
        icon: '🌐',
        action: () => {
          switchToTool('translator','text');
          setTimeout(() => {
            const inp = document.getElementById('translateInput');
            const sel = document.getElementById('translateTo');
            if (inp) inp.value = text;
            if (sel) sel.value = LANG_MAP[lang] || 'en';
            document.getElementById('translateBtn')?.click();
          }, 50);
        }
      };
    }
  },

  // ── Hash: "md5 hello", "sha256 mysecret"
  {
    re: new RegExp(`^${HASH_ALGO}\\s+(.+)$`, 'i'),
    handler(m) {
      const [, algo, input] = m;
      return {
        text: `Hash "${input}" with ${algo.toUpperCase()}`,
        icon: '🔒',
        action: () => {
          switchToTool('hash-tool','dev');
          setTimeout(() => {
            const el = document.getElementById('hashInput');
            if (el) { el.value = input; el.dispatchEvent(new Event('input')); }
            _actions.computeHashes?.(input);
          }, 50);
        }
      };
    }
  },

  // ── Base64 encode: "base64 hello world"
  {
    re: /^base64\s+encode\s+(.+)$|^base64\s+(.+)$/i,
    handler(m) {
      const input = (m[1] || m[2]).trim();
      try {
        const encoded = btoa(unescape(encodeURIComponent(input)));
        return { text: `Base64: ${encoded.substring(0,40)}${encoded.length>40?'…':''}`, icon: '🔢', action: () => switchToTool('base64','dev') };
      } catch { return null; }
    }
  },

  // ── Base64 decode: "base64 decode aGVsbG8="
  {
    re: /^base64\s+decode\s+(.+)$/i,
    handler(m) {
      try {
        const decoded = decodeURIComponent(escape(atob(m[1].trim())));
        return { text: `Decoded: ${decoded.substring(0,40)}`, icon: '🔓', action: () => switchToTool('base64','dev') };
      } catch { return { text: `⚠️ Invalid Base64 string`, icon: '🔓', action: () => switchToTool('base64','dev') }; }
    }
  },

  // ── Save note: "note buy milk", "add note meeting at 3pm"
  {
    re: /^(?:note|add\s+note|save\s+note)\s+(.+)$/i,
    handler(m) {
      const noteText = m[1].trim();
      return {
        text: `Save note: "${noteText}"`,
        icon: '📝',
        action: async () => {
          switchToTool('notepad','notes');
          if (_actions.appendNote) {
            await _actions.appendNote(noteText);
          } else {
            const el = document.getElementById('notepadInput');
            if (el) { el.value += (el.value ? '\n' : '') + noteText; el.dispatchEvent(new Event('input')); }
          }
          toast('📝 Note saved!');
        }
      };
    }
  },

  // ── To-do: "todo buy groceries", "task call dentist"
  {
    re: /^(?:todo|task|add\s+task|remind(?:er)?(?:\s+me)?(?:\s+to)?)\s+(.+)$/i,
    handler(m) {
      const taskText = m[1].trim();
      return {
        text: `Add task: "${taskText}"`,
        icon: '✅',
        action: () => {
          switchToTool('todo','notes');
          setTimeout(() => _actions.addTodoItem?.(taskText), 50);
          toast('✅ Task added!');
        }
      };
    }
  },

  // ── Unix timestamp: "timestamp 1700000000", "ts 1700000000"
  {
    re: /^(?:timestamp|ts|unix)\s+([\d]+)$/i,
    handler(m) {
      const ts = parseInt(m[1]);
      const isMs = ts > 1e12;
      const d = new Date(isMs ? ts : ts * 1000);
      if (isNaN(d)) return null;
      const formatted = d.toLocaleString();
      return { text: formatted, icon: '📅', action: () => switchToTool('timestamp-conv','convert') };
    }
  },

  // ── Random number: "random 100", "random 1 to 100", "rand 50"
  {
    re: /^(?:random|rand(?:om)?|roll)\s+([\d]+)(?:\s+(?:to|–|-)\s*([\d]+))?$/i,
    handler(m) {
      const a = parseInt(m[1]), b = m[2] ? parseInt(m[2]) : null;
      const min = b !== null ? a : 1;
      const max = b !== null ? b : a;
      const res = Math.floor(Math.random() * (max - min + 1)) + min;
      return { text: `🎲 ${res}  (${min}–${max})`, icon: '🎲', action: () => switchToTool('random-gen','gen') };
    }
  },

  // ── UUID generation: "uuid"
  {
    re: /^uuid$/i,
    handler() {
      const id = generateUUID();
      return { text: id, icon: '🆔', action: () => { copyText(id); switchToTool('uuid-gen','dev'); } };
    }
  },

  // ── Password generation: "password 20", "pwd"
  {
    re: /^(?:password|passwd|pwd)(?:\s+([\d]+))?$/i,
    handler(m) {
      const len = parseInt(m[1]) || 16;
      const pwd = _actions.generatePassword?.(len) ?? _fallbackPassword(len);
      return { text: pwd, icon: '🔑', action: () => copyText(pwd) };
    }
  },

  // ── Age calculation: "age 1990-05-15", "born 1985/03/20"
  {
    re: /^(?:age|born|birthday)\s+([\d]{4}[-/][\d]{2}[-/][\d]{2})$/i,
    handler(m) {
      const bday = new Date(m[1].replace(/\//g,'-'));
      if (isNaN(bday)) return null;
      const now = new Date();
      let years = now.getFullYear() - bday.getFullYear();
      const mo = now.getMonth() - bday.getMonth();
      if (mo < 0 || (mo === 0 && now.getDate() < bday.getDate())) years--;
      return { text: `🎂 ${years} years old`, icon: '🎂', action: () => switchToTool('age-calc','convert') };
    }
  },

  // ── Math expression: "2 + 2", "(5 * 3) / 2", "sin(30)"
  {
    re: /^[\d\s+\-*/.^()%,]+$/,
    handler(m) {
      const expr = m[0].replace(/\^/g,'**').replace(/,/g,'');
      try {
        // eslint-disable-next-line no-new-func
        const res = Function('"use strict";return(' + expr + ')')();
        if (typeof res === 'number' && isFinite(res)) {
          return { text: `= ${formatNum(res)}`, icon: '🧮', action: () => switchToTool('calculator','fun') };
        }
      } catch {}
      return null;
    }
  },
];

// Minimal password fallback (used before gen-tools is registered)
function _fallbackPassword(len) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  return Array.from(crypto.getRandomValues(new Uint32Array(len))).map(x => chars[x % chars.length]).join('');
}

// ─── MAIN SEARCH PROCESSOR ───────────────────────────────────────────────────
async function processSearch(query) {
  const q = query.trim();
  const qLow = q.toLowerCase();

  const resultEl = document.getElementById('searchResult');
  const suggestionsEl = document.getElementById('searchSuggestions');

  if (!q) {
    resultEl.classList.remove('visible');
    suggestionsEl.classList.remove('visible');
    return;
  }

  // Try each pattern
  for (const pattern of PATTERNS) {
    const match = pattern.re.exec(qLow);
    if (!match) continue;

    let result;
    try {
      result = await pattern.handler(match);
    } catch (err) {
      console.warn('[search] handler error:', err);
      continue;
    }

    if (result) {
      showResult(result.text, result.icon, result.action);
      suggestionsEl.classList.remove('visible');
      return;
    }
  }

  // No direct match — show fuzzy suggestions
  const matched = fuzzySuggestions(qLow, SUGGESTIONS).slice(0, 4);
  if (matched.length > 0) {
    showSuggestions(matched);
    resultEl.classList.remove('visible');
  } else {
    suggestionsEl.classList.remove('visible');
    resultEl.classList.remove('visible');
  }
}

// ─── UI HELPERS ──────────────────────────────────────────────────────────────
function showResult(text, icon, onClick) {
  const el = document.getElementById('searchResult');
  el.innerHTML = `
    <div class="res-card">
      <span class="res-icon">${escHtml(String(icon))}</span>
      <span class="res-value">${escHtml(String(text))}</span>
      <span class="res-hint">→ click</span>
    </div>`;
  el.classList.add('visible');

  el.querySelector('.res-card').addEventListener('click', () => {
    onClick?.();
    el.classList.remove('visible');
    const inp = document.getElementById('smartSearch');
    if (inp) { inp.value = ''; }
    document.getElementById('searchClear')?.classList.remove('visible');
  }, { once: true });
}

function showSuggestions(items) {
  const el = document.getElementById('searchSuggestions');
  el.innerHTML = items.map(s => `
    <div class="suggestion-item" data-text="${escHtml(s.text)}">
      <span class="sug-icon">${s.icon}</span>
      <span class="sug-text">${escHtml(s.text)}</span>
      <span class="sug-action">→ ${escHtml(s.action)}</span>
    </div>`).join('');
  el.classList.add('visible');

  el.querySelectorAll('.suggestion-item').forEach(item => {
    item.addEventListener('click', () => {
      const inp = document.getElementById('smartSearch');
      if (inp) inp.value = item.dataset.text;
      el.classList.remove('visible');
      processSearch(item.dataset.text);
    });
  });
}

// ─── INIT ────────────────────────────────────────────────────────────────────
const _debouncedProcess = debounce(processSearch, 280);

export function initSearch() {
  const input      = document.getElementById('smartSearch');
  const clearBtn   = document.getElementById('searchClear');
  const suggestEl  = document.getElementById('searchSuggestions');
  const resultEl   = document.getElementById('searchResult');

  if (!input) return;

  // Debounced input handler
  input.addEventListener('input', () => {
    const val = input.value.trim();
    clearBtn.classList.toggle('visible', val.length > 0);
    if (!val) {
      suggestEl.classList.remove('visible');
      resultEl.classList.remove('visible');
      return;
    }
    _debouncedProcess(val);
  });

  // Clear button
  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.remove('visible');
    suggestEl.classList.remove('visible');
    resultEl.classList.remove('visible');
    input.focus();
  });

  // Show sample suggestions on focus when empty
  input.addEventListener('focus', () => {
    if (!input.value) showSuggestions(SUGGESTIONS.slice(0, 5));
  });

  // Dismiss suggestions on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-container')) {
      suggestEl.classList.remove('visible');
    }
  });

  // Track pasted content for clipboard history
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text');
    if (text) _actions.addToClipHistory?.(text);
  });
}
