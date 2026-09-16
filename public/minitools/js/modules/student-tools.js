// js/modules/student-tools.js — GPA, Equation Solver, Flashcards, Formulas

import { store } from '../store.js';
import { toast, formatNum, escHtml } from '../utils.js';

// ─── GPA CALCULATOR ───────────────────────────────────────────────────────────
const GRADE_POINTS = {
  'A+':4.0,'A':4.0,'A-':3.7,'B+':3.3,'B':3.0,'B-':2.7,
  'C+':2.3,'C':2.0,'C-':1.7,'D+':1.3,'D':1.0,'F':0.0
};
const GRADES = Object.keys(GRADE_POINTS);

let _gpaRows = [];

function renderGpaRow(i) {
  const r = _gpaRows[i] || { name:'', credits:3, grade:'A' };
  const opts = GRADES.map(g => `<option${r.grade===g?' selected':''}>${g}</option>`).join('');
  return `
    <div class="gpa-course" data-idx="${i}">
      <input class="cute-input gpa-name" placeholder="Course name" value="${escHtml(r.name)}">
      <input class="cute-input sm gpa-credits" type="number" placeholder="Credits" min="1" max="6" value="${r.credits}">
      <select class="cute-select sm gpa-grade">${opts}</select>
      <button class="cute-btn sm gpa-del" aria-label="Remove course">✕</button>
    </div>`;
}

function calcGpa() {
  let totalPoints = 0, totalCredits = 0;
  _gpaRows.forEach(r => {
    const pts = GRADE_POINTS[r.grade || 'A'] ?? 0;
    totalPoints  += pts * (r.credits || 3);
    totalCredits += (r.credits || 3);
  });
  const gpa = totalCredits ? (totalPoints / totalCredits).toFixed(2) : '--';
  const el = document.getElementById('gpaResult');
  if (el) el.textContent = totalCredits
    ? `📊 GPA: ${gpa}  (${totalCredits} total credits)`
    : 'Add courses to calculate';
}

function renderGpa() {
  const container = document.getElementById('gpaCourses');
  if (!container) return;
  container.innerHTML = _gpaRows.map((_, i) => renderGpaRow(i)).join('');
  calcGpa();
}

function initGpa() {
  const container = document.getElementById('gpaCourses');
  if (!container) return;

  // Seed with two example rows
  _gpaRows = [
    { name: 'Math',    credits: 3, grade: 'A' },
    { name: 'English', credits: 3, grade: 'B+' },
  ];
  renderGpa();

  document.getElementById('gpaAddCourse')?.addEventListener('click', () => {
    _gpaRows.push({ name: '', credits: 3, grade: 'A' });
    renderGpa();
  });

  // Event delegation for inputs / selects / delete buttons
  container.addEventListener('input', (e) => {
    const row = e.target.closest('.gpa-course');
    if (!row) return;
    const i = parseInt(row.dataset.idx);
    if (!_gpaRows[i]) return;
    if (e.target.classList.contains('gpa-name'))    _gpaRows[i].name    = e.target.value;
    if (e.target.classList.contains('gpa-credits')) _gpaRows[i].credits = parseFloat(e.target.value) || 3;
    if (e.target.classList.contains('gpa-grade'))   _gpaRows[i].grade   = e.target.value;
    calcGpa();
  });

  container.addEventListener('change', (e) => {
    const row = e.target.closest('.gpa-course');
    if (!row) return;
    const i = parseInt(row.dataset.idx);
    if (!_gpaRows[i]) return;
    if (e.target.classList.contains('gpa-grade')) { _gpaRows[i].grade = e.target.value; calcGpa(); }
  });

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.gpa-del');
    if (!btn) return;
    const row = btn.closest('.gpa-course');
    if (!row) return;
    const i = parseInt(row.dataset.idx);
    _gpaRows.splice(i, 1);
    renderGpa();
  });
}

// ─── EQUATION SOLVER ──────────────────────────────────────────────────────────
function solveEquation(eq) {
  const res = document.getElementById('equationResult');
  if (!res) return;

  // Linear: ax + b = c  (e.g. "2x + 5 = 13" or "x = 7")
  const linMatch = eq.match(/^([-\d.]*)\s*x\s*([+\-]\s*[\d.]+)?\s*=\s*([-\d.]+)$/i);
  if (linMatch) {
    const a = parseFloat(linMatch[1] || '1') || 1;
    const b = parseFloat((linMatch[2] || '0').replace(/\s/g,'')) || 0;
    const c = parseFloat(linMatch[3]);
    const x = (c - b) / a;
    res.textContent = `x = ${formatNum(x)}`;
    return;
  }

  // Quadratic: ax^2 = n  (e.g. "x^2 = 16")
  const quadMatch = eq.match(/^([-\d.]*)x\^2\s*=\s*([-\d.]+)$/i);
  if (quadMatch) {
    const a = parseFloat(quadMatch[1] || '1') || 1;
    const n = parseFloat(quadMatch[2]) / a;
    if (n < 0) { res.textContent = 'No real solution (discriminant < 0)'; return; }
    res.textContent = `x = ±${formatNum(Math.sqrt(n))}`;
    return;
  }

  // Full quadratic: ax^2 + bx + c = 0
  const fullQuad = eq.match(/^([-\d.]*)x\^2\s*([+\-]\s*[\d.]*)x\s*([+\-]\s*[\d.]+)?\s*=\s*0$/i);
  if (fullQuad) {
    const a = parseFloat(fullQuad[1] || '1') || 1;
    const b = parseFloat((fullQuad[2] || '0').replace(/\s/g,'')) || 0;
    const c = parseFloat((fullQuad[3] || '0').replace(/\s/g,'')) || 0;
    const disc = b*b - 4*a*c;
    if (disc < 0)  { res.textContent = 'No real solutions'; return; }
    if (disc === 0){ res.textContent = `x = ${formatNum(-b/(2*a))}`; return; }
    res.textContent = `x₁ = ${formatNum((-b+Math.sqrt(disc))/(2*a))},  x₂ = ${formatNum((-b-Math.sqrt(disc))/(2*a))}`;
    return;
  }

  // Fallback: try simple eval
  try {
    const sanitized = eq.replace(/x/gi,'0');
    // eslint-disable-next-line no-new-func
    res.textContent = '= ' + Function('"use strict";return(' + sanitized + ')')();
  } catch {
    res.textContent = '⚠️ Format: 2x + 5 = 13   or   x^2 = 16';
  }
}

function initEquationSolver() {
  const input = document.getElementById('equationInput');
  document.getElementById('equationSolve')?.addEventListener('click', () => {
    if (input?.value.trim()) solveEquation(input.value.trim());
  });
  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') solveEquation(input.value.trim());
  });
}

// ─── FLASHCARDS ───────────────────────────────────────────────────────────────
let _flashcards = [];
let _fcIndex = 0;

function renderFC() {
  const frontEl   = document.getElementById('fcFrontText');
  const backEl    = document.getElementById('fcBackText');
  const counterEl = document.getElementById('fcCounter');
  const cardEl    = document.getElementById('fcCard');

  if (!_flashcards.length) {
    if (frontEl)   frontEl.textContent   = 'No cards yet!';
    if (backEl)    backEl.textContent    = 'Add some cards above';
    if (counterEl) counterEl.textContent = '0 / 0';
    return;
  }

  const card = _flashcards[_fcIndex];
  if (frontEl)   frontEl.textContent   = card.front;
  if (backEl)    backEl.textContent    = card.back;
  if (counterEl) counterEl.textContent = `${_fcIndex + 1} / ${_flashcards.length}`;
  cardEl?.classList.remove('flipped');
}

async function initFlashcards() {
  _flashcards = await store.get('flashcards', []);
  renderFC();

  document.getElementById('fcAdd')?.addEventListener('click', async () => {
    const front = document.getElementById('fcFront')?.value.trim();
    const back  = document.getElementById('fcBack')?.value.trim();
    if (!front || !back) { toast('Fill both sides!'); return; }

    _flashcards.push({ front, back });
    await store.set('flashcards', _flashcards);
    _fcIndex = _flashcards.length - 1;

    const fEl = document.getElementById('fcFront');
    const bEl = document.getElementById('fcBack');
    if (fEl) fEl.value = '';
    if (bEl) bEl.value = '';
    renderFC();
    toast('🃏 Card added!');
  });

  const cardEl = document.getElementById('fcCard');
  const flip = () => cardEl?.classList.toggle('flipped');
  cardEl?.addEventListener('click', flip);
  document.getElementById('fcFlip')?.addEventListener('click', flip);

  document.getElementById('fcPrev')?.addEventListener('click', () => {
    if (!_flashcards.length) return;
    _fcIndex = (_fcIndex - 1 + _flashcards.length) % _flashcards.length;
    renderFC();
  });

  document.getElementById('fcNext')?.addEventListener('click', () => {
    if (!_flashcards.length) return;
    _fcIndex = (_fcIndex + 1) % _flashcards.length;
    renderFC();
  });

  document.getElementById('fcDelete')?.addEventListener('click', async () => {
    if (!_flashcards.length) return;
    _flashcards.splice(_fcIndex, 1);
    _fcIndex = Math.min(_fcIndex, _flashcards.length - 1);
    await store.set('flashcards', _flashcards);
    renderFC();
    toast('🗑️ Card removed');
  });
}

// ─── FORMULA CHEAT SHEET ─────────────────────────────────────────────────────
const FORMULAS = {
  geometry: [
    { name:'Circle Area',           eq:'A = πr²' },
    { name:'Circle Circumference',  eq:'C = 2πr' },
    { name:'Rectangle Area',        eq:'A = length × width' },
    { name:'Triangle Area',         eq:'A = ½ × base × height' },
    { name:'Pythagorean Theorem',   eq:'a² + b² = c²' },
    { name:'Sphere Volume',         eq:'V = (4/3)πr³' },
    { name:'Cylinder Volume',       eq:'V = πr²h' },
    { name:'Cone Volume',           eq:'V = (1/3)πr²h' },
  ],
  algebra: [
    { name:'Quadratic Formula',     eq:'x = (−b ± √(b²−4ac)) / 2a' },
    { name:'Slope',                 eq:'m = (y₂−y₁) / (x₂−x₁)' },
    { name:'Linear Equation',       eq:'y = mx + b' },
    { name:'Distance Formula',      eq:'d = √((x₂−x₁)² + (y₂−y₁)²)' },
    { name:'Arithmetic Series',     eq:'S = n(a₁+aₙ)/2' },
    { name:'Geometric Series',      eq:'S = a₁(1−rⁿ)/(1−r)' },
    { name:'Exponent Rule',         eq:'aᵐ × aⁿ = aᵐ⁺ⁿ' },
    { name:'Logarithm',             eq:'logₐ(b) = ln(b)/ln(a)' },
  ],
  physics: [
    { name:"Newton's 2nd Law",      eq:'F = ma' },
    { name:'Kinetic Energy',        eq:'KE = ½mv²' },
    { name:'Gravitational PE',      eq:'PE = mgh' },
    { name:"Ohm's Law",             eq:'V = IR' },
    { name:'Speed of Light',        eq:'c = 3×10⁸ m/s' },
    { name:'Wave Speed',            eq:'v = fλ' },
    { name:'Power',                 eq:'P = W/t = IV' },
    { name:'Coulomb\'s Law',        eq:'F = kq₁q₂/r²' },
  ],
};

let _activeFCat = 'geometry';

function renderFormulas() {
  const list = document.getElementById('formulaList');
  if (!list) return;
  list.innerHTML = (FORMULAS[_activeFCat] || []).map(f => `
    <div class="formula-card">
      <div class="formula-name">${escHtml(f.name)}</div>
      <div class="formula-eq">${escHtml(f.eq)}</div>
    </div>`).join('');
}

function initFormulas() {
  document.querySelectorAll('.cat-pill[data-fcat]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cat-pill[data-fcat]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _activeFCat = btn.dataset.fcat;
      renderFormulas();
    });
  });
  renderFormulas();
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export async function init() {
  initGpa();
  initEquationSolver();
  await initFlashcards();
  initFormulas();
}
