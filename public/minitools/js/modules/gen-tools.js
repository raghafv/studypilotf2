// js/modules/gen-tools.js — Password, Random, Name, Emoji

import { toast, copyText, escHtml } from '../utils.js';

// ─── PASSWORD GENERATOR ───────────────────────────────────────────────────────
/** Exported: used by search.js */
export function generatePassword(len = 16, upper = true, lower = true, nums = true, syms = true) {
  let chars = '';
  if (upper) chars += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (lower) chars += 'abcdefghjkmnpqrstuvwxyz';
  if (nums)  chars += '23456789';
  if (syms)  chars += '!@#$%^&*()_+-=[]{}|;:,.<>?';
  if (!chars) chars = 'abcdefghjkmnpqrstuvwxyz';

  // Cryptographically secure via Web Crypto
  return Array.from(crypto.getRandomValues(new Uint32Array(len)))
    .map(x => chars[x % chars.length])
    .join('');
}

function passwordStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8)  score++;
  if (pwd.length >= 12) score++;
  if (pwd.length >= 16) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  return score; // 0-7
}

function initPassword() {
  const lenSlider = document.getElementById('pwdLen');
  const lenLabel  = document.getElementById('pwdLenVal');
  const output    = document.getElementById('pwdResult');

  lenSlider?.addEventListener('input', () => {
    if (lenLabel) lenLabel.textContent = lenSlider.value;
  });

  document.getElementById('pwdGen')?.addEventListener('click', () => {
    const len   = parseInt(lenSlider?.value || 16);
    const upper = document.getElementById('pwdUpper')?.checked ?? true;
    const lower = document.getElementById('pwdLower')?.checked ?? true;
    const nums  = document.getElementById('pwdNums')?.checked  ?? true;
    const syms  = document.getElementById('pwdSyms')?.checked  ?? false;

    const pwd = generatePassword(len, upper, lower, nums, syms);
    if (output) output.textContent = pwd;

    // Strength meter
    const score = passwordStrength(pwd);
    const fill  = document.getElementById('strengthFill');
    const label = document.getElementById('strengthLabel');
    if (fill)  fill.style.width = `${(score/7)*100}%`;
    if (label && fill) {
      const levels = [
        ['#ff4d4d','⚠️ Weak'], ['#ff4d4d','⚠️ Weak'], ['#ff4d4d','⚠️ Weak'],
        ['var(--yellow)','⚡ Fair'], ['var(--yellow)','⚡ Fair'],
        ['var(--peach)','✨ Good'],
        ['var(--mint)','💪 Strong'], ['var(--mint)','💪 Strong']
      ];
      const [color, text] = levels[score] || levels[0];
      fill.style.background = color;
      label.textContent     = text;
      label.style.color     = color;
    }
  });

  document.getElementById('pwdCopy')?.addEventListener('click', () => {
    const txt = output?.textContent;
    if (txt && txt !== 'Click Generate!') copyText(txt);
  });
}

// ─── RANDOM NUMBER ────────────────────────────────────────────────────────────
function initRandom() {
  const output = document.getElementById('randNumResult');

  document.getElementById('randNum')?.addEventListener('click', () => {
    const min = parseInt(document.getElementById('randMin')?.value) || 1;
    const max = parseInt(document.getElementById('randMax')?.value) || 100;
    if (min > max) { toast('Min must be ≤ max'); return; }
    const res = Math.floor(Math.random() * (max - min + 1)) + min;
    if (output) {
      output.textContent = res;
      output.style.animation = 'none';
      void output.offsetWidth; // force reflow
      output.style.animation = '';
    }
  });
}

// ─── NAME GENERATOR ───────────────────────────────────────────────────────────
const NAME_DATA = {
  fantasy:  { first:['Aelindra','Thorvin','Elara','Draven','Lyria','Kazimir','Seraphine','Orin','Vaelith','Zephyra','Aldric','Nyx','Miriel','Celadorn'], last:['Moonwhisper','Darkstone','Silverleaf','Ironveil','Stormweaver','Dawnbringer','Shadowmere','Emberveil'] },
  'sci-fi': { first:['KIRA','Zyx-7','Nexon','Vala','Cryos','Axiom','Nova','Orion','Lyra','Titan','Echo','Zenith','Quasar','Vex'], last:['X-7','Prime','Nexus','Core','Unit-9','Matrix','Sigma','Protocol'] },
  japanese: { first:['Haruki','Yuna','Sora','Aiko','Kenji','Mitsuki','Ren','Sakura','Hiro','Nanami','Daichi','Akemi','Yuki','Kaito'], last:['Tanaka','Yamamoto','Nakamura','Watanabe','Suzuki','Kobayashi','Ito','Saito'] },
  medieval: { first:['Edmund','Rowena','Aldric','Isolde','Gareth','Brunhilde','Cedric','Margery','Lancelot','Agatha','Thaddeus','Elspeth'], last:['of Ashford','the Bold','Ironshield','Blackwood','Silverhand','of Ravenshold','the Steadfast'] },
  cute:     { first:['Mochi','Boba','Coco','Petal','Bubbles','Maple','Sprout','Pippin','Luna','Chai','Mango','Lumi','Pudding','Starla'], last:['Puffington','Sweetberry','Cloudfluff','Sugarplum','Stardust','Moonpetal','Buttercup'] },
};

function initNames() {
  const output = document.getElementById('nameResults');

  document.getElementById('nameGen')?.addEventListener('click', () => {
    const style = document.getElementById('nameStyle')?.value || 'fantasy';
    const data  = NAME_DATA[style] || NAME_DATA.fantasy;
    const names = [];

    for (let i = 0; i < 5; i++) {
      const first = data.first[Math.floor(Math.random() * data.first.length)];
      const last  = data.last[Math.floor(Math.random() * data.last.length)];
      names.push(`${first} ${last}`);
    }

    if (output) {
      const frag = document.createDocumentFragment();
      names.forEach(name => {
        const div = document.createElement('div');
        div.className = 'name-chip';
        div.title     = 'Click to copy';
        div.textContent = name;
        div.addEventListener('click', () => copyText(name));
        frag.appendChild(div);
      });
      output.innerHTML = '';
      output.appendChild(frag);
    }
  });
}

// ─── EMOJI PICKER ─────────────────────────────────────────────────────────────
const EMOJI_DATA = {
  '😊 Faces':   ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','😇','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥸','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','😣','😖','😫','😩','🥺','😢','😭'],
  '❤️ Hearts':  ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💝','💟','☮️','✨','💫','⭐','🌟','✌️','🎉'],
  '🐶 Animals': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈','🙉','🙊','🐔','🐧','🐦','🦆','🦅','🦉','🦋','🐛','🐝','🐞'],
  '🍕 Food':    ['🍎','🍊','🍋','🍇','🍓','🫐','🍑','🥭','🍍','🥥','🍆','🥑','🥦','🥕','🌽','🍞','🧀','🍳','🥞','🧇','🥓','🌮','🍕','🍔','🍟','🌯','🥙','🍜','🍣','🎂','🍰','🧁','🍩','🍪','🍫'],
  '🎨 Objects': ['🎨','🎭','🎬','🎤','🎸','🎹','🎺','🎻','🥁','🎮','🕹️','🎲','🧩','🎯','🏆','🥇','🎁','🎀','🎊','🎉','🎈','🧸','🪆','🖊️','📚','📱','💻','⌚','🔑','🔒','💡','🔮','🪄'],
  '🌸 Nature':  ['🌸','🌺','🌻','🌹','🌷','🌼','🌿','🍀','🍃','🍂','🍁','🌊','🌈','⛅','🌙','☀️','⭐','🌍','🌴','🎋','🎍','🌵','🍄','🌾','💐'],
};

let _activeEmojíCat = '😊 Faces';
let _selectedEmojis = [];

function renderEmojiPicker() {
  const catsEl  = document.getElementById('emojiCats');
  const gridEl  = document.getElementById('emojiGrid');
  const searchQ = document.getElementById('emojiSearch')?.value.toLowerCase().trim() || '';
  if (!catsEl || !gridEl) return;

  // Category tabs
  catsEl.innerHTML = Object.keys(EMOJI_DATA).map(cat =>
    `<button class="emoji-cat-btn${cat===_activeEmojíCat?' active':''}" data-cat="${escHtml(cat)}">${cat.split(' ')[0]}</button>`
  ).join('');
  catsEl.querySelectorAll('.emoji-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => { _activeEmojíCat = btn.dataset.cat; renderEmojiPicker(); });
  });

  // Emojis
  const all = Object.values(EMOJI_DATA).flat();
  let emojis = searchQ
    ? all.filter(e => e.includes(searchQ))
    : (EMOJI_DATA[_activeEmojíCat] || []);

  const frag = document.createDocumentFragment();
  emojis.forEach(e => {
    const btn = document.createElement('button');
    btn.className = 'emoji-btn';
    btn.title = e;
    btn.textContent = e;
    btn.addEventListener('click', () => {
      _selectedEmojis.push(e);
      const sel = document.getElementById('selectedEmojis');
      if (sel) sel.textContent = _selectedEmojis.join('');
    });
    frag.appendChild(btn);
  });
  gridEl.innerHTML = '';
  gridEl.appendChild(frag);
}

function initEmoji() {
  document.getElementById('emojiSearch')?.addEventListener('input', renderEmojiPicker);
  document.getElementById('emojiCopy')?.addEventListener('click',  () => copyText(_selectedEmojis.join('')));
  document.getElementById('emojiClear')?.addEventListener('click', () => {
    _selectedEmojis = [];
    const sel = document.getElementById('selectedEmojis');
    if (sel) sel.textContent = '';
  });
  renderEmojiPicker();
}

// ─── MODULE INIT ─────────────────────────────────────────────────────────────
export function init() {
  initPassword();
  initRandom();
  initNames();
  initEmoji();
}
