// js/modules/dev-tools.js — JSON, Base64, Hash, URL, Color Picker, QR, UUID

import { store } from '../store.js';
import { toast, copyText, escHtml, generateUUID } from '../utils.js';

// ─── JSON FORMATTER ───────────────────────────────────────────────────────────
function initJson() {
  const input  = document.getElementById('jsonInput');
  const result = document.getElementById('jsonResult');

  function parseOrError() {
    try { return JSON.parse(input?.value || ''); }
    catch(e) { if(result) result.textContent = `❌ ${e.message}`; return null; }
  }

  function showJson(text) {
    if (!result) return;
    result.textContent = text;
    const cb = document.getElementById('jsonCopy');
    if (cb) { cb.style.display='inline-block'; cb.onclick=()=>copyText(text); }
  }

  document.getElementById('jsonFormat')?.addEventListener('click', () => {
    const parsed = parseOrError(); if (!parsed && parsed !== null) return;
    if (parsed !== null) { showJson(JSON.stringify(parsed, null, 2)); toast('✅ Formatted!'); }
  });
  document.getElementById('jsonMinify')?.addEventListener('click', () => {
    const parsed = parseOrError(); if (!parsed && parsed !== null) return;
    if (parsed !== null) showJson(JSON.stringify(parsed));
  });
  document.getElementById('jsonValidate')?.addEventListener('click', () => {
    const parsed = parseOrError();
    if (parsed !== null) toast('✅ Valid JSON!');
  });
}

// ─── BASE64 ──────────────────────────────────────────────────────────────────
function initBase64() {
  const input  = document.getElementById('b64Input');
  const result = document.getElementById('b64Result');

  function showResult(text) {
    if (result) result.textContent = text;
    const cb = document.getElementById('b64Copy');
    if (cb) { cb.style.display='inline-block'; cb.onclick=()=>copyText(text); }
  }

  document.getElementById('b64Encode')?.addEventListener('click', () => {
    try {
      const encoded = btoa(unescape(encodeURIComponent(input?.value || '')));
      showResult(encoded);
    } catch(e) {
      if (result) result.textContent = `❌ Encode error: ${e.message}`;
    }
  });

  document.getElementById('b64Decode')?.addEventListener('click', () => {
    try {
      const decoded = decodeURIComponent(escape(atob(input?.value?.trim() || '')));
      showResult(decoded);
    } catch {
      if (result) result.textContent = '❌ Invalid Base64 string';
    }
  });
}

// ─── HASHING ─────────────────────────────────────────────────────────────────
// Uses Web Crypto API (SHA family) + a pure-JS MD5 implementation
async function sha(algo, text) {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}

function md5(str) {
  function safeAdd(x,y){var lsw=(x&0xffff)+(y&0xffff),msw=(x>>16)+(y>>16)+(lsw>>16);return(msw<<16)|(lsw&0xffff);}
  function rol(n,c){return(n<<c)|(n>>>(32-c));}
  function cmn(q,a,b,x,s,t){return safeAdd(rol(safeAdd(safeAdd(a,q),safeAdd(x,t)),s),b);}
  function ff(a,b,c,d,x,s,t){return cmn((b&c)|((~b)&d),a,b,x,s,t);}
  function gg(a,b,c,d,x,s,t){return cmn((b&d)|(c&(~d)),a,b,x,s,t);}
  function hh(a,b,c,d,x,s,t){return cmn(b^c^d,a,b,x,s,t);}
  function ii(a,b,c,d,x,s,t){return cmn(c^(b|(~d)),a,b,x,s,t);}
  function hex(n){let s='';for(let i=0;i<4;i++){s+=('0'+((n>>>(i*8))&0xFF).toString(16)).slice(-2);}return s;}
  const m=[];for(let i=0,l=str.length;i<l;i+=4)m.push(str.charCodeAt(i)|(str.charCodeAt(i+1)<<8)|(str.charCodeAt(i+2)<<16)|(str.charCodeAt(i+3)<<24));
  m[str.length>>2]|=0x80<<((str.length%4)<<3);m[(((str.length+64)>>9)<<4)+14]=str.length*8;
  let a=1732584193,b=-271733879,c=-1732584194,d=271733878;
  for(let i=0;i<m.length;i+=16){const A=a,B=b,C=c,D=d;
    a=ff(a,b,c,d,m[i+0],7,-680876936);d=ff(d,a,b,c,m[i+1],12,-389564586);c=ff(c,d,a,b,m[i+2],17,606105819);b=ff(b,c,d,a,m[i+3],22,-1044525330);
    a=ff(a,b,c,d,m[i+4],7,-176418897);d=ff(d,a,b,c,m[i+5],12,1200080426);c=ff(c,d,a,b,m[i+6],17,-1473231341);b=ff(b,c,d,a,m[i+7],22,-45705983);
    a=ff(a,b,c,d,m[i+8],7,1770035416);d=ff(d,a,b,c,m[i+9],12,-1958414417);c=ff(c,d,a,b,m[i+10],17,-42063);b=ff(b,c,d,a,m[i+11],22,-1990404162);
    a=ff(a,b,c,d,m[i+12],7,1804603682);d=ff(d,a,b,c,m[i+13],12,-40341101);c=ff(c,d,a,b,m[i+14],17,-1502002290);b=ff(b,c,d,a,m[i+15],22,1236535329);
    a=gg(a,b,c,d,m[i+1],5,-165796510);d=gg(d,a,b,c,m[i+6],9,-1069501632);c=gg(c,d,a,b,m[i+11],14,643717713);b=gg(b,c,d,a,m[i+0],20,-373897302);
    a=gg(a,b,c,d,m[i+5],5,-701558691);d=gg(d,a,b,c,m[i+10],9,38016083);c=gg(c,d,a,b,m[i+15],14,-660478335);b=gg(b,c,d,a,m[i+4],20,-405537848);
    a=gg(a,b,c,d,m[i+9],5,568446438);d=gg(d,a,b,c,m[i+14],9,-1019803690);c=gg(c,d,a,b,m[i+3],14,-187363961);b=gg(b,c,d,a,m[i+8],20,1163531501);
    a=gg(a,b,c,d,m[i+13],5,-1444681467);d=gg(d,a,b,c,m[i+2],9,-51403784);c=gg(c,d,a,b,m[i+7],14,1735328473);b=gg(b,c,d,a,m[i+12],20,-1926607734);
    a=hh(a,b,c,d,m[i+5],4,-378558);d=hh(d,a,b,c,m[i+8],11,-2022574463);c=hh(c,d,a,b,m[i+11],16,1839030562);b=hh(b,c,d,a,m[i+14],23,-35309556);
    a=hh(a,b,c,d,m[i+1],4,-1530992060);d=hh(d,a,b,c,m[i+4],11,1272893353);c=hh(c,d,a,b,m[i+7],16,-155497632);b=hh(b,c,d,a,m[i+10],23,-1094730640);
    a=hh(a,b,c,d,m[i+13],4,681279174);d=hh(d,a,b,c,m[i+0],11,-358537222);c=hh(c,d,a,b,m[i+3],16,-722521979);b=hh(b,c,d,a,m[i+6],23,76029189);
    a=hh(a,b,c,d,m[i+9],4,-640364487);d=hh(d,a,b,c,m[i+12],11,-421815835);c=hh(c,d,a,b,m[i+15],16,530742520);b=hh(b,c,d,a,m[i+2],23,-995338651);
    a=ii(a,b,c,d,m[i+0],6,-198630844);d=ii(d,a,b,c,m[i+7],10,1126891415);c=ii(c,d,a,b,m[i+14],15,-1416354905);b=ii(b,c,d,a,m[i+5],21,-57434055);
    a=ii(a,b,c,d,m[i+12],6,-57434055);d=ii(d,a,b,c,m[i+3],10,-1894986606);c=ii(c,d,a,b,m[i+10],15,-1051523);b=ii(b,c,d,a,m[i+1],21,-2054922799);
    a=ii(a,b,c,d,m[i+8],6,1873313359);d=ii(d,a,b,c,m[i+15],10,-30611744);c=ii(c,d,a,b,m[i+6],15,-1560198380);b=ii(b,c,d,a,m[i+13],21,1309151649);
    a=ii(a,b,c,d,m[i+4],6,-145523070);d=ii(d,a,b,c,m[i+11],10,-1120210379);c=ii(c,d,a,b,m[i+2],15,718787259);b=ii(b,c,d,a,m[i+9],21,-343485551);
    a=safeAdd(a,A);b=safeAdd(b,B);c=safeAdd(c,C);d=safeAdd(d,D);
  }
  return hex(a)+hex(b)+hex(c)+hex(d);
}

/** Exported: called by search.js when user types "md5 foo" */
export async function computeHashes(text) {
  if (!text) return;
  const setVal = (id, val) => { const el = document.getElementById(id); if(el) el.textContent = val; };

  setVal('hashMD5', '⏳');
  setVal('hashSHA1', '⏳');
  setVal('hashSHA256', '⏳');

  const [sha1, sha256] = await Promise.all([
    sha('SHA-1', text),
    sha('SHA-256', text),
  ]);

  setVal('hashMD5',    md5(text));
  setVal('hashSHA1',   sha1);
  setVal('hashSHA256', sha256);
}

function initHash() {
  const input = document.getElementById('hashInput');
  if (!input) return;

  const debouncedHash = debounceLocal(computeHashes, 300);
  input.addEventListener('input', () => debouncedHash(input.value));

  ['MD5','SHA1','SHA256'].forEach(algo => {
    document.querySelector(`.copy-mini[data-target="hash${algo}"]`)?.addEventListener('click', () => {
      const el = document.getElementById(`hash${algo}`);
      if (el?.textContent && el.textContent !== '⏳' && el.textContent !== '—') copyText(el.textContent);
    });
  });
}

// ─── URL ENCODE / DECODE ──────────────────────────────────────────────────────
function initUrlTool() {
  const input  = document.getElementById('urlInput');
  const result = document.getElementById('urlResult');

  function showResult(text) {
    if (result) result.textContent = text;
    const cb = document.getElementById('urlCopy');
    if (cb) { cb.style.display='inline-block'; cb.onclick=()=>copyText(text); }
  }

  document.getElementById('urlEncode')?.addEventListener('click', () => {
    try { showResult(encodeURIComponent(input?.value || '')); }
    catch(e) { if(result) result.textContent = `❌ ${e.message}`; }
  });

  document.getElementById('urlDecode')?.addEventListener('click', () => {
    try { showResult(decodeURIComponent(input?.value || '')); }
    catch { if(result) result.textContent = '⚠️ Invalid URL encoding'; }
  });
}

// ─── COLOR PICKER ─────────────────────────────────────────────────────────────
function initColorPicker() {
  const picker = document.getElementById('colorWheel');
  if (!picker) return;

  let savedPalette = [];

  function hexToRgb(hex) {
    const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    return { r, g, b };
  }
  function rgbToHsl(r,g,b) {
    r/=255;g/=255;b/=255;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
    let h,s,l=(mx+mn)/2;
    if(mx===mn){h=s=0;}else{const d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);switch(mx){case r:h=((g-b)/d+(g<b?6:0))/6;break;case g:h=((b-r)/d+2)/6;break;case b:h=((r-g)/d+4)/6;}}
    return {h:Math.round(h*360),s:Math.round(s*100),l:Math.round(l*100)};
  }

  function updateColorValues(hex) {
    const { r,g,b } = hexToRgb(hex);
    const { h,s,l } = rgbToHsl(r,g,b);
    const setVal = (id,v)=>{ const el=document.getElementById(id); if(el) el.value=v; };
    setVal('colorHex', hex);
    setVal('colorRgb', `rgb(${r}, ${g}, ${b})`);
    setVal('colorHsl', `hsl(${h}, ${s}%, ${l}%)`);

    const preview = document.getElementById('colorPreview');
    if (preview) preview.style.background = hex;
  }

  function renderPalette() {
    const el = document.getElementById('savedPalette');
    if (!el) return;
    el.innerHTML = savedPalette.map(c =>
      `<div class="palette-swatch" style="background:${c}" title="${c}" data-color="${c}"></div>`
    ).join('');
    el.querySelectorAll('.palette-swatch').forEach(chip => {
      chip.addEventListener('click', () => {
        picker.value = chip.dataset.color;
        updateColorValues(chip.dataset.color);
      });
    });
  }

  store.get('colorPalette', []).then(p => { savedPalette = p; renderPalette(); });

  picker.addEventListener('input', () => updateColorValues(picker.value));

  document.getElementById('colorSave')?.addEventListener('click', async () => {
    const hex = picker.value;
    if (!savedPalette.includes(hex)) {
      savedPalette.unshift(hex);
      if (savedPalette.length > 12) savedPalette.length = 12;
      await store.set('colorPalette', savedPalette);
      renderPalette();
      toast('🎨 Color saved!');
    }
  });

  ['colorHex','colorRgb','colorHsl'].forEach(id => {
    document.querySelector(`.copy-mini[data-target="${id}"]`)?.addEventListener('click', () => {
      const el = document.getElementById(id);
      if (el?.value) copyText(el.value);
    });
  });

  updateColorValues('#ff6b9d');
}

// ─── QR CODE ─────────────────────────────────────────────────────────────────
function initQr() {
  document.getElementById('qrGen')?.addEventListener('click', () => {
    const text = document.getElementById('qrInput')?.value.trim();
    if (!text) { toast('Enter URL or text!'); return; }
    const output = document.getElementById('qrOutput');
    if (!output) return;
    output.innerHTML = '';

    if (typeof QRCode !== 'undefined') {
      QRCode.toCanvas(text, { width: 180, margin: 2, color: { dark: '#3d2045', light: '#ffffff' } }, (err, canvas) => {
        if (err) { output.textContent = `⚠️ QR error: ${err.message}`; return; }
        output.appendChild(canvas);
      });
    } else {
      output.textContent = '⚠️ QR library not loaded.';
    }
  });
}

// ─── UUID GENERATOR ───────────────────────────────────────────────────────────
function initUuid() {
  const output = document.getElementById('uuidList');
  const genBtn = document.getElementById('uuidGen');
  if (!genBtn) return;

  const render = (count = 1) => {
    if (!output) return;
    output.innerHTML = '';
    Array.from({ length: count }, () => generateUUID()).forEach(id => {
      const row = document.createElement('div');
      row.className = 'uuid-item';
      row.textContent = id;
      row.title = 'Click to copy';
      row.addEventListener('click', () => copyText(id));
      output.appendChild(row);
    });
  };
  genBtn.addEventListener('click', () => render(1));
  document.getElementById('uuidBulk')?.addEventListener('click', () => render(5));
  render(1);
}

// ─── LOCAL DEBOUNCE ──────────────────────────────────────────────────────────
function debounceLocal(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export function init() {
  initJson();
  initBase64();
  initHash();
  initUrlTool();
  initColorPicker();
  initQr();
  initUuid();
}
