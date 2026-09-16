// js/modules/text-tools.js — Case, Word Count, Translate, Dictionary, Grammar, Markdown

import { toast, copyText, escHtml, sanitizeHtml } from '../utils.js';

// ─── CASE CHANGER ────────────────────────────────────────────────────────────
function initCase() {
  const input  = document.getElementById('caseInput');
  const result = document.getElementById('caseResult');
  const copyBtn= document.getElementById('caseCopy');

  document.querySelectorAll('.cute-btn[data-case]').forEach(btn => {
    btn.addEventListener('click', () => {
      const text = input?.value;
      if (!text) { toast('Enter text first'); return; }
      let res = '';
      switch (btn.dataset.case) {
        case 'upper':    res = text.toUpperCase(); break;
        case 'lower':    res = text.toLowerCase(); break;
        case 'title':    res = text.replace(/\b\w/g, c => c.toUpperCase()); break;
        case 'sentence': res = text.toLowerCase().replace(/(^\s*\w|[.!?]\s*\w)/g, c => c.toUpperCase()); break;
        case 'camel':    res = text.replace(/[^a-zA-Z0-9]+(.)/g,(_,c)=>c.toUpperCase()).replace(/^[A-Z]/,c=>c.toLowerCase()); break;
        case 'snake':    res = text.trim().replace(/\s+/g,'_').toLowerCase(); break;
        case 'kebab':    res = text.trim().replace(/\s+/g,'-').toLowerCase(); break;
        case 'toggle':   res = text.split('').map((c,i)=>i%2===0?c.toUpperCase():c.toLowerCase()).join(''); break;
      }
      if (result) result.textContent = res;
      if (copyBtn) { copyBtn.style.display='inline-block'; copyBtn.onclick=()=>copyText(res); }
    });
  });
}

// ─── WORD COUNT ───────────────────────────────────────────────────────────────
function initWordCount() {
  const input = document.getElementById('wcInput');
  if (!input) return;

  const WPM = 200;
  input.addEventListener('input', function() {
    const text = this.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const mins  = Math.floor(words / WPM);
    const secs  = Math.round((words % WPM) / WPM * 60);

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('wcWords',         words);
    set('wcChars',         text.length);
    set('wcCharsNoSpace',  text.replace(/\s/g,'').length);
    set('wcSentences',     text.split(/[.!?]+/).filter(s=>s.trim()).length);
    set('wcParagraphs',    text.split(/\n\s*\n/).filter(p=>p.trim()).length);
    set('wcReadTime',      mins > 0 ? `${mins}m ${secs}s` : `${secs}s`);
  });
}

// ─── TRANSLATOR ───────────────────────────────────────────────────────────────
function initTranslator() {
  const btn    = document.getElementById('translateBtn');
  const input  = document.getElementById('translateInput');
  const result = document.getElementById('translateResult');
  const copyB  = document.getElementById('translateCopy');

  if (!btn) return;

  btn.addEventListener('click', async () => {
    const text = input?.value.trim();
    const to   = document.getElementById('translateTo')?.value || 'es';
    if (!text) { toast('Enter text to translate'); return; }

    if (result) result.textContent = '🔄 Translating…';
    btn.disabled = true;

    try {
      const resp = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=auto|${to}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const translated = data.responseData?.translatedText;
      if (!translated) throw new Error('Empty response');
      if (result) result.textContent = translated;
      if (copyB)  { copyB.style.display='inline-block'; copyB.onclick=()=>copyText(translated); }
    } catch (err) {
      if (result) result.textContent = `⚠️ Translation failed: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  input?.addEventListener('keydown', e => { if(e.key==='Enter'&&e.ctrlKey) btn.click(); });
}

// ─── DICTIONARY ───────────────────────────────────────────────────────────────
function initDictionary() {
  const btn    = document.getElementById('dictLookup');
  const input  = document.getElementById('dictWord');
  const result = document.getElementById('dictResult');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const word = input?.value.trim().toLowerCase();
    if (!word) return;
    if (result) result.innerHTML = '<div class="loading-chip">🔄 Looking up…</div>';
    btn.disabled = true;

    try {
      const resp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
        signal: AbortSignal.timeout(6000)
      });
      if (resp.status === 404) throw new Error('Word not found');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const data = await resp.json();
      if (!Array.isArray(data) || !data[0]) throw new Error('No results');

      const entry = data[0];
      const meanings = entry.meanings.slice(0,3).map(m => {
        const defs = m.definitions.slice(0,2).map(d => `<div class="dict-def">• ${escHtml(d.definition)}</div>`).join('');
        const syns = m.synonyms.slice(0,6).map(s =>
          `<button class="syn-chip" data-word="${escHtml(s)}">${escHtml(s)}</button>`
        ).join('');
        return `<div class="dict-pos">${escHtml(m.partOfSpeech)}</div>${defs}${syns?`<div class="dict-synonyms">${syns}</div>`:''}`;
      }).join('<hr style="border:none;border-top:1px solid var(--border);margin:6px 0">');

      if (result) {
        result.innerHTML = `
          <div class="dict-word">${escHtml(entry.word)}</div>
          ${entry.phonetic?`<div style="color:var(--text-muted);font-size:12px">${escHtml(entry.phonetic)}</div>`:''}
          ${meanings}`;

        // Click synonym to look it up
        result.querySelectorAll('.syn-chip').forEach(chip => {
          chip.addEventListener('click', () => {
            if (input) input.value = chip.dataset.word;
            btn.click();
          });
        });
      }
    } catch (err) {
      if (result) result.innerHTML = `<div class="error-chip">⚠️ ${escHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
    }
  });

  input?.addEventListener('keydown', e => { if(e.key==='Enter') btn.click(); });
}

// ─── GRAMMAR FIX ─────────────────────────────────────────────────────────────
const GRAMMAR_RULES = [
  [/\bi\b/g, 'I'],
  [/\bim\b/gi, "I'm"],
  [/\bcant\b/gi, "can't"],
  [/\bdont\b/gi, "don't"],
  [/\bwont\b/gi, "won't"],
  [/\bisnt\b/gi, "isn't"],
  [/\barent\b/gi, "aren't"],
  [/\bwasnt\b/gi, "wasn't"],
  [/\bwerent\b/gi, "weren't"],
  [/\bwouldnt\b/gi, "wouldn't"],
  [/\bcouldnt\b/gi, "couldn't"],
  [/\bshouldnt\b/gi, "shouldn't"],
  [/\bdidnt\b/gi, "didn't"],
  [/\bdoesnt\b/gi, "doesn't"],
  [/\bhavnt\b/gi, "haven't"],
  [/\bhavent\b/gi, "haven't"],
  [/(\.\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase()],
  [/^\s*([a-z])/, (_, c) => c.toUpperCase()],
];

function initGrammar() {
  const btn    = document.getElementById('grammarCheck');
  const input  = document.getElementById('grammarInput');
  const result = document.getElementById('grammarResult');
  if (!btn) return;

  btn.addEventListener('click', () => {
    let text = input?.value || '';
    if (!text.trim()) { toast('Enter text first'); return; }
    GRAMMAR_RULES.forEach(([pat, rep]) => { text = text.replace(pat, rep); });
    if (result) result.textContent = text;
    const cb = document.getElementById('grammarCopy');
    if (cb) { cb.style.display='inline-block'; cb.onclick=()=>copyText(text); }
  });
}

// ─── MARKDOWN PREVIEW ────────────────────────────────────────────────────────
function initMarkdown() {
  const input   = document.getElementById('mdInput');
  const preview = document.getElementById('mdPreview');
  if (!input || !preview) return;

  const render = () => {
    if (typeof marked !== 'undefined') {
      try {
        preview.innerHTML = sanitizeHtml(marked.parse(input.value));
      } catch (err) {
        preview.innerHTML = `<span style="color:red">Parse error: ${escHtml(err.message)}</span>`;
      }
    } else {
      preview.textContent = '⚠️ Markdown library not loaded.';
    }
  };

  input.addEventListener('input', render);
  document.getElementById('mdCopy')?.addEventListener('click', () => copyText(input.value));
  document.getElementById('mdClear')?.addEventListener('click', () => {
    input.value = ''; preview.innerHTML = '';
  });
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export function init() {
  initCase();
  initWordCount();
  initTranslator();
  initDictionary();
  initGrammar();
  initMarkdown();
}
