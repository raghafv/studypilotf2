// js/modules/converters.js — Unit, Timezone, Percent, Timestamp, Age

import { formatNum, toast, copyText } from '../utils.js';

// ─── UNIT DATA ───────────────────────────────────────────────────────────────
const UNIT_DATA = {
  length: {
    units:  ['mm','cm','m','km','in','ft','yd','mi'],
    labels: ['Millimeter','Centimeter','Meter','Kilometer','Inch','Foot','Yard','Mile'],
    toBase: [0.001,0.01,1,1000,0.0254,0.3048,0.9144,1609.34]
  },
  weight: {
    units:  ['mg','g','kg','t','oz','lb','st'],
    labels: ['Milligram','Gram','Kilogram','Tonne','Ounce','Pound','Stone'],
    toBase: [0.000001,0.001,1,1000,0.0283495,0.453592,6.35029]
  },
  temp: { units:['c','f','k'], labels:['Celsius','Fahrenheit','Kelvin'], toBase:null },
  speed: {
    units:  ['m/s','km/h','mph','knot','ft/s'],
    labels: ['m/s','km/h','mph','Knot','ft/s'],
    toBase: [1,0.277778,0.44704,0.514444,0.3048]
  },
  volume: {
    units:  ['ml','l','fl oz','cup','pt','qt','gal'],
    labels: ['Milliliter','Liter','Fl. Oz.','Cup','Pint','Quart','Gallon'],
    toBase: [0.001,1,0.0295735,0.236588,0.473176,0.946353,3.78541]
  },
  data: {
    units:  ['b','kb','mb','gb','tb'],
    labels: ['Byte','Kilobyte','Megabyte','Gigabyte','Terabyte'],
    toBase: [1,1024,1048576,1073741824,1099511627776]
  },
};

// ─── CONVERSION FUNCTIONS ────────────────────────────────────────────────────
function convertTemp(val, fromIdx, toIdx) {
  const from = UNIT_DATA.temp.units[fromIdx];
  const to   = UNIT_DATA.temp.units[toIdx];
  let c;
  if (from==='c') c = val;
  else if (from==='f') c = (val-32)*5/9;
  else c = val-273.15;
  if (to==='c') return c;
  if (to==='f') return c*9/5+32;
  return c+273.15;
}

function doUnitConvert() {
  const cat    = document.getElementById('unitCategory')?.value || 'length';
  const data   = UNIT_DATA[cat];
  if (!data) return;

  const fromIdx = parseInt(document.getElementById('unitFromUnit')?.value) || 0;
  const toIdx   = parseInt(document.getElementById('unitToUnit')?.value)   || 0;
  const val     = parseFloat(document.getElementById('unitFrom')?.value)   || 0;

  let result;
  if (cat === 'temp') {
    result = convertTemp(val, fromIdx, toIdx);
  } else {
    result = val * data.toBase[fromIdx] / data.toBase[toIdx];
  }

  const toEl = document.getElementById('unitTo');
  const resEl = document.getElementById('unitResult');
  if (toEl)  toEl.value = formatNum(result);
  if (resEl) resEl.textContent = `${val} ${data.labels[fromIdx]} = ${formatNum(result)} ${data.labels[toIdx]}`;
}

function populateUnitSelects(cat) {
  const data    = UNIT_DATA[cat];
  if (!data) return;
  const fromSel = document.getElementById('unitFromUnit');
  const toSel   = document.getElementById('unitToUnit');
  if (!fromSel || !toSel) return;

  const opts = data.labels.map((l,i) => `<option value="${i}">${l}</option>`).join('');
  fromSel.innerHTML = opts;
  toSel.innerHTML   = opts;
  toSel.selectedIndex = Math.min(1, data.units.length - 1);
  doUnitConvert();
}

// ─── TIMEZONE ────────────────────────────────────────────────────────────────
function doTzConvert() {
  const val    = document.getElementById('tzInput')?.value;
  const fromTz = document.getElementById('tzFrom')?.value;
  const toTz   = document.getElementById('tzTo')?.value;
  const resEl  = document.getElementById('tzResult');
  if (!val || !resEl) return;

  try {
    const dt = new Date(val);
    if (isNaN(dt)) { resEl.textContent = '⚠️ Invalid date/time'; return; }

    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: toTz, weekday:'short', year:'numeric', month:'short',
      day:'numeric', hour:'2-digit', minute:'2-digit', hour12: true
    });
    resEl.textContent = fmt.format(dt);
  } catch(e) {
    resEl.textContent = `⚠️ ${e.message}`;
  }
}

// ─── PERCENTAGE ──────────────────────────────────────────────────────────────
function setupPct(xId, yId, resId, fn) {
  const handler = () => {
    const x = parseFloat(document.getElementById(xId)?.value);
    const y = parseFloat(document.getElementById(yId)?.value);
    const el = document.getElementById(resId);
    if (!isNaN(x) && !isNaN(y) && el) el.textContent = formatNum(fn(x, y));
  };
  document.getElementById(xId)?.addEventListener('input', handler);
  document.getElementById(yId)?.addEventListener('input', handler);
}

// ─── TIMESTAMP ───────────────────────────────────────────────────────────────
let _tsInterval = null;

function startNowTicker() {
  function tick() {
    const el = document.getElementById('nowTs');
    if (el) el.textContent = `🕐 ${Math.floor(Date.now()/1000)}  (click to copy)`;
  }
  tick();
  _tsInterval = setInterval(tick, 1000);
}

// ─── AGE CALCULATOR ──────────────────────────────────────────────────────────
function calcAge() {
  const bday = new Date(document.getElementById('ageInput')?.value);
  if (isNaN(bday)) { toast('Enter a valid date'); return; }

  const today = new Date();
  let years  = today.getFullYear() - bday.getFullYear();
  let months = today.getMonth()    - bday.getMonth();
  let days   = today.getDate()     - bday.getDate();

  if (days   < 0) { months--; days   += new Date(today.getFullYear(), today.getMonth(), 0).getDate(); }
  if (months < 0) { years--;  months += 12; }

  const nextBday = new Date(today.getFullYear(), bday.getMonth(), bday.getDate());
  if (nextBday <= today) nextBday.setFullYear(nextBday.getFullYear() + 1);
  const daysUntil = Math.ceil((nextBday - today) / 86400000);
  const totalDays = Math.floor((today - bday)    / 86400000);

  const res = document.getElementById('ageResult');
  if (res) {
    res.innerHTML = `
      🎂 <strong>${years}</strong> yrs, <strong>${months}</strong> mo, <strong>${days}</strong> d<br>
      📅 Total: <strong>${totalDays.toLocaleString()}</strong> days<br>
      🎁 Next birthday in <strong>${daysUntil}</strong> days`;
    res.classList.add('visible');
  }
}

// ─── INIT ────────────────────────────────────────────────────────────────────
export function init() {
  // ── Unit Converter ──────────────────────────────────────────────────────────
  // Populate category selector (add volume + data if not in HTML)
  const catSel = document.getElementById('unitCategory');
  if (catSel && !catSel.querySelector('[value="volume"]')) {
    catSel.insertAdjacentHTML('beforeend', '<option value="volume">🧪 Volume</option><option value="data">💾 Data</option>');
  }

  document.getElementById('unitCategory')?.addEventListener('change', e => populateUnitSelects(e.target.value));
  document.getElementById('unitFrom')?.addEventListener('input', doUnitConvert);
  document.getElementById('unitFromUnit')?.addEventListener('change', doUnitConvert);
  document.getElementById('unitToUnit')?.addEventListener('change', doUnitConvert);
  document.getElementById('unitSwap')?.addEventListener('click', () => {
    const f = document.getElementById('unitFromUnit');
    const t = document.getElementById('unitToUnit');
    if (f && t) { [f.value, t.value] = [t.value, f.value]; doUnitConvert(); }
  });
  populateUnitSelects('length');

  // ── Timezone Converter ──────────────────────────────────────────────────────
  const now = new Date();
  const pad = n => String(n).padStart(2,'0');
  const tzInput = document.getElementById('tzInput');
  if (tzInput) {
    tzInput.value = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    tzInput.addEventListener('input', doTzConvert);
  }
  document.getElementById('tzFrom')?.addEventListener('change', doTzConvert);
  document.getElementById('tzTo')?.addEventListener('change', doTzConvert);

  // ── Percentage ──────────────────────────────────────────────────────────────
  setupPct('pctX','pctY','pctRes1', (x,y) => x/100*y);
  setupPct('pctA','pctB','pctRes2', (a,b) => +(a/b*100).toFixed(2));
  setupPct('pctC','pctD','pctRes3', (c,d) => +((d-c)/c*100).toFixed(2));

  // ── Timestamp ───────────────────────────────────────────────────────────────
  document.getElementById('tsConvert')?.addEventListener('click', () => {
    const raw = document.getElementById('tsInput')?.value;
    const ts  = parseInt(raw);
    if (isNaN(ts)) { toast('⚠️ Enter a valid timestamp'); return; }
    const isMs = ts > 1e12;
    const d  = new Date(isMs ? ts : ts * 1000);
    const el = document.getElementById('tsResult');
    if (el) el.textContent = d.toString();
  });
  document.getElementById('nowTs')?.addEventListener('click', () => {
    copyText(String(Math.floor(Date.now()/1000)));
  });
  startNowTicker();

  // ── Age Calculator ──────────────────────────────────────────────────────────
  document.getElementById('ageCalc')?.addEventListener('click', calcAge);
  document.getElementById('ageInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') calcAge();
  });
}

// Export convertUnit for use in search.js
export { convertTemp };
