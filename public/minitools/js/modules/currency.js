// js/modules/currency.js — Currency converter with live API + cached fallback

import { store } from '../store.js';
import { formatNum, toast } from '../utils.js';

// ─── FALLBACK RATES (USD base) ───────────────────────────────────────────────
// Only used when both the API and cached data are unavailable.
const FALLBACK_RATES = {
  USD:1, EUR:0.92, GBP:0.79, JPY:149.5, INR:83.2,
  CAD:1.36, AUD:1.53, CHF:0.90, CNY:7.24, KRW:1325,
  MXN:17.2, BRL:5.0, SGD:1.34, HKD:7.82, SEK:10.5,
  NOK:10.6, DKK:6.9, NZD:1.63, ZAR:18.6, TRY:32.1,
};

const API_URL    = 'https://open.er-api.com/v6/latest/USD';
const CACHE_KEY  = 'currency_rates_v2';
const TTL_MS     = 6 * 60 * 60 * 1000; // 6 hours

let _rates   = { ...FALLBACK_RATES };
let _source  = 'fallback';
let _fetchPromise = null; // prevent concurrent fetches

// ─── RATE FETCHING ───────────────────────────────────────────────────────────
async function loadRates() {
  // 1. Try cache
  try {
    const cached = await store.get(CACHE_KEY);
    if (cached?.rates && cached?.ts && (Date.now() - cached.ts) < TTL_MS) {
      _rates  = cached.rates;
      _source = 'cached';
      return;
    }
  } catch {}

  // 2. Fetch from API
  if (_fetchPromise) return _fetchPromise;
  _fetchPromise = (async () => {
    try {
      const resp = await fetch(API_URL, { signal: AbortSignal.timeout(5000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (data.result === 'success' && data.rates) {
        _rates  = data.rates;
        _source = 'live';
        await store.set(CACHE_KEY, { rates: data.rates, ts: Date.now() });
      }
    } catch (err) {
      console.warn('[currency] API fetch failed, using fallback:', err.message);
      // Try to use stale cache before pure fallback
      try {
        const cached = await store.get(CACHE_KEY);
        if (cached?.rates) { _rates = cached.rates; _source = 'cached (stale)'; }
      } catch {}
    } finally {
      _fetchPromise = null;
    }
  })();
  return _fetchPromise;
}

// ─── CONVERSION ──────────────────────────────────────────────────────────────
export function convertCurrency(amount, from, to) {
  const rFrom = _rates[from];
  const rTo   = _rates[to];
  if (!rFrom || !rTo) return null;
  return (amount / rFrom) * rTo;
}

export function getCurrencySource() { return _source; }

// ─── UI INIT ─────────────────────────────────────────────────────────────────
function updateRateSourceNote(infoEl) {
  if (!infoEl) return;
  const labels = {
    'live':             '🟢 Live rates',
    'cached':           '🔵 Cached rates',
    'cached (stale)':   '🟡 Stale cache',
    'fallback':         '🔴 Offline rates',
  };
  infoEl.textContent = `📌 ${labels[_source] || _source}`;
}

function doCurrConvert() {
  const from   = document.getElementById('currFromCurr')?.value;
  const to     = document.getElementById('currToCurr')?.value;
  const rawAmt = document.getElementById('currFrom')?.value;
  if (!from || !to || rawAmt === '') return;

  const amt = parseFloat(rawAmt) || 0;
  const res = convertCurrency(amt, from, to);
  const resEl = document.getElementById('currResult');

  if (res === null) {
    if (resEl) resEl.textContent = `⚠️ Unknown currency pair`;
    return;
  }

  const toEl = document.getElementById('currTo');
  if (toEl) toEl.value = formatNum(res);
  if (resEl) resEl.textContent = `${amt} ${from} ≈ ${formatNum(res)} ${to}`;
}

export async function init() {
  // Kick off rate fetch (non-blocking — UI still works with fallback)
  const infoEl = document.getElementById('currRateSource');
  updateRateSourceNote(infoEl);

  loadRates().then(() => {
    updateRateSourceNote(infoEl);
    doCurrConvert(); // refresh with fresh rates
  });

  document.getElementById('currFrom')?.addEventListener('input', doCurrConvert);
  document.getElementById('currFromCurr')?.addEventListener('change', doCurrConvert);
  document.getElementById('currToCurr')?.addEventListener('change', doCurrConvert);

  document.getElementById('currSwap')?.addEventListener('click', () => {
    const fromEl = document.getElementById('currFromCurr');
    const toEl   = document.getElementById('currToCurr');
    if (!fromEl || !toEl) return;
    [fromEl.value, toEl.value] = [toEl.value, fromEl.value];
    doCurrConvert();
  });

  // Refresh button
  document.getElementById('currRefresh')?.addEventListener('click', async () => {
    if (infoEl) infoEl.textContent = '⏳ Fetching live rates…';
    await store.remove(CACHE_KEY); // force fresh fetch
    _fetchPromise = null;
    await loadRates();
    updateRateSourceNote(infoEl);
    doCurrConvert();
    toast('💰 Rates updated!');
  });

  doCurrConvert();
}
