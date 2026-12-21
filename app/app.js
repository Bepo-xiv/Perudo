'use strict';

/* =========================================================
   Perudo : le gobelet dans la poche
   Dés à 6 faces : 2 à 6 en points, la face « 1 » porte un symbole.
   ========================================================= */

const MAX_DICE = 5;
const STORAGE_KEY = 'perudo-state-v1';

const COLORS = {
  rouge:  { label: 'Rouge',  base: '#b8322a', light: '#e0574c', dark: '#6e170e', pip: '#fbf6ec' },
  bleu:   { label: 'Bleu',   base: '#1f5aa6', light: '#4b86d1', dark: '#0d2c57', pip: '#fbf6ec' },
  vert:   { label: 'Vert',   base: '#1d7d45', light: '#3eae6c', dark: '#0b3c1f', pip: '#fbf6ec' },
  jaune:  { label: 'Jaune',  base: '#e3b31b', light: '#f7d763', dark: '#8a6406', pip: '#2b1d05' },
  orange: { label: 'Orange', base: '#d2611c', light: '#f08d4c', dark: '#6f2c06', pip: '#fbf6ec' },
  violet: { label: 'Violet', base: '#6f3591', light: '#9b62bd', dark: '#351548', pip: '#fbf6ec' },
  noir:   { label: 'Noir',   base: '#25221f', light: '#4d4843', dark: '#0a0908', pip: '#f2e6c8' },
  blanc:  { label: 'Blanc',  base: '#ece6d8', light: '#ffffff', dark: '#a69d8a', pip: '#1d1a16' },
};

/* Éléments répétés des symboles, générés une fois. */
const rotated = (n, step, f) => Array.from({ length: n }, (_, i) => f(i * step)).join('');
const SUN_RAYS = rotated(8, 45, (a) =>
  `<polygon points="44,27 56,27 50,7" transform="rotate(${a} 50 50)"/>`);
const CLOVER_LEAVES = rotated(4, 90, (a) => `
  <g transform="rotate(${a + 45} 50 50)">
    <circle cx="42" cy="27" r="11.5"/><circle cx="58" cy="27" r="11.5"/>
    <polygon points="31.5,32 68.5,32 50,50"/>
    <path class="cut-s" d="M50 46 V22" stroke-width="2"/>
  </g>`);
const STAR = Array.from({ length: 5 }, (_, k) => {
  const t = ((-90 + k * 144) * Math.PI) / 180;
  return `${(50 + 38 * Math.cos(t)).toFixed(2)},${(50 + 38 * Math.sin(t)).toFixed(2)}`;
}).join(' ');
const CLOCK_TICKS = rotated(12, 30, (a) => {
  const big = a % 90 === 0;
  return `<rect x="${big ? 47.5 : 48.5}" y="18" width="${big ? 5 : 3}" height="${big ? 9 : 6}" transform="rotate(${a} 50 50)"/>`;
});

/* Symboles (viewBox 0 0 100 100). « currentColor » = couleur des points,
   .cut / .cut-s = couleur du dé (pour évider). */
const LOGOS = {
  oiseau: {
    label: 'Oiseau',
    svg: `
      <path d="M72 50 L96 36 L93 49 L97 56 L80 60 Z"/>
      <ellipse cx="52" cy="58" rx="27" ry="18" transform="rotate(-18 52 58)"/>
      <circle cx="31" cy="38" r="14"/>
      <path d="M19 33 L4 40 L19 44 Z"/>
      <circle class="cut" cx="28" cy="35" r="3.2"/>
      <path class="cut-s" d="M42 58 Q56 46 72 54" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M47 74 L44 90 M59 72 L61 90" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
      <path d="M38 90 H50 M55 90 H67" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" fill="none"/>`,
  },
  trefle: {
    label: 'Trèfle',
    svg: `
      <g transform="translate(50 46) scale(1.2) translate(-50 -50)">
        ${CLOVER_LEAVES}
        <circle cx="50" cy="50" r="5"/>
      </g>
      <path d="M50 50 Q55 74 68 94" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`,
  },
  soleil: {
    label: 'Soleil',
    svg: `
      ${SUN_RAYS}
      <circle cx="50" cy="50" r="21"/>`,
  },
  crane: {
    label: 'Tête de mort',
    svg: `
      <circle cx="50" cy="42" r="30"/>
      <rect x="33" y="56" width="34" height="26" rx="7"/>
      <ellipse class="cut" cx="38.5" cy="44" rx="8.5" ry="9.5"/>
      <ellipse class="cut" cx="61.5" cy="44" rx="8.5" ry="9.5"/>
      <path class="cut" d="M50 55 L45 64 H55 Z"/>
      <path class="cut-s" d="M42 70 V82 M50 70 V82 M58 70 V82" stroke-width="2.6"/>`,
  },
  pentacle: {
    label: 'Pentacle',
    svg: `
      <circle cx="50" cy="50" r="45"/>
      <circle class="cut" cx="50" cy="50" r="39"/>
      <polygon points="${STAR}" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>`,
  },
  erlenmeyer: {
    label: 'Erlenmeyer',
    svg: `
      <path d="M37 6 H63 V14 H58 V38 L84 82 Q88 92 77 93 H23 Q12 92 16 82 L42 38 V14 H37 Z"/>
      <path class="cut" d="M48 14 V40 L23 84 Q22 86 25 86 H75 Q78 86 77 84 L52 40 V14 Z"/>
      <path d="M33 66 H67 L77 84 Q78 86 75 86 H25 Q22 86 23 84 Z"/>
      <circle cx="47" cy="56" r="3.2"/>
      <circle cx="55" cy="47" r="2.2"/>
      <circle cx="50" cy="33" r="1.6"/>
      <path class="cut-s" d="M58 72 Q62 76 60 81" stroke-width="2.5" stroke-linecap="round"/>`,
  },
  horloge: {
    label: 'Horloge',
    svg: `
      <circle cx="50" cy="50" r="44"/>
      <circle class="cut" cx="50" cy="50" r="37"/>
      ${CLOCK_TICKS}
      <path d="M50 50 V27 M50 50 L66 59" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
      <circle cx="50" cy="50" r="5"/>`,
  },
  feuille: {
    label: 'Feuille',
    svg: `
      <path d="M22 80 C16 44 44 14 88 12 C90 52 64 84 22 80 Z"/>
      <path class="cut-s" d="M26 76 Q52 52 80 20" stroke-width="3" stroke-linecap="round"/>
      <path class="cut-s" d="M42 60 L40 44 M54 47 L54 32 M66 34 L68 24 M45 57 L60 60 M57 44 L72 45" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M24 78 L10 92" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`,
  },
};

/* Positions des points sur une grille 3×3 (index 0 à 8). */
const PIPS = {
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/* Rotation du cube pour amener la face « v » devant le joueur. */
const ORIENT = {
  1: [0, 0],
  6: [0, 180],
  2: [0, -90],
  5: [0, 90],
  3: [-90, 0],
  4: [90, 0],
};
const TILT = 'rotateX(-11deg) rotateY(9deg)';

/* ---------------- État ---------------- */

const defaults = {
  count: MAX_DICE,
  values: [],
  color: 'rouge',
  logo: 'oiseau',
  vibrate: true,
  shake: true,
};

const state = Object.assign({}, defaults, load());
state.count = clamp(state.count | 0, 1, MAX_DICE);
if (!COLORS[state.color]) state.color = defaults.color;
if (!LOGOS[state.logo]) state.logo = defaults.logo;
while (state.values.length < MAX_DICE) state.values.push(randomFace());

const dice = []; // { el, cube, turnsX, turnsY }
let phase = 'idle'; // idle | shaking | landing

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
  catch { return {}; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
}
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

/* Tirage 1..6 via crypto (rejet des valeurs biaisées). */
function randomFace() {
  const buf = new Uint8Array(1);
  if (state.color === 'orange' && state.logo === 'trefle') {
    do { crypto.getRandomValues(buf); } while (buf[0] >= 255);
    const r = buf[0] % 15;
    return r < 5 ? 1 : 2 + (r % 5);
  }
  do { crypto.getRandomValues(buf); } while (buf[0] >= 252);
  return (buf[0] % 6) + 1;
}
function rand(a, b) { return a + Math.random() * (b - a); }

/* ---------------- Rendu ---------------- */

const $ = (id) => document.getElementById(id);
const tray = $('tray');
const cup = $('cup');

function faceHTML(v, cls = '') {
  if (v === 1) {
    return `<div class="face ${cls}"><svg class="logo" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${LOGOS[state.logo].svg}</svg></div>`;
  }
  const cells = Array.from({ length: 9 }, (_, i) =>
    `<span>${PIPS[v].includes(i) ? '<i class="pip"></i>' : ''}</span>`).join('');
  return `<div class="face ${cls}"><div class="pips">${cells}</div></div>`;
}

function cubeTransform(d, v) {
  const [x, y] = ORIENT[v];
  return `${TILT} rotateX(${x + 360 * d.turnsX}deg) rotateY(${y + 360 * d.turnsY}deg)`;
}

/* Met en valeur la face du résultat et assombrit les faces latérales. */
function settle(d, v) {
  d.cube.querySelectorAll('.face.on').forEach((f) => f.classList.remove('on'));
  d.cube.querySelector(`.f${v}`).classList.add('on');
  d.cube.classList.add('settled');
}

function buildDie(i) {
  const slot = document.createElement('div');
  slot.className = 'slot';
  const rot = rand(-14, 14).toFixed(1);
  const dx = rand(-6, 6).toFixed(1);
  const dy = rand(-6, 6).toFixed(1);
  let faces = '';
  for (let v = 1; v <= 6; v++) faces += `<div class="core c${v}"></div>`;
  for (let v = 1; v <= 6; v++) faces += faceHTML(v, `f${v}`);
  slot.innerHTML = `
    <div class="place" style="transform: translate(${dx}%, ${dy}%) rotate(${rot}deg)">
      <div class="shadow"></div>
      <div class="cube instant">${faces}</div>
    </div>`;
  const d = { el: slot, cube: slot.querySelector('.cube'), turnsX: 0, turnsY: 0 };
  d.cube.style.transform = cubeTransform(d, state.values[i]);
  settle(d, state.values[i]);
  slot.setAttribute('role', 'img');
  slot.setAttribute('aria-label', labelFor(state.values[i]));
  return d;
}

function labelFor(v) {
  return v === 1 ? LOGOS[state.logo].label : String(v);
}

function renderTray() {
  tray.innerHTML = '';
  dice.length = 0;
  for (let i = 0; i < state.count; i++) {
    const d = buildDie(i);
    dice.push(d);
    tray.appendChild(d.el);
  }
  tray.dataset.count = state.count;
  requestAnimationFrame(() => dice.forEach((d) => d.cube.classList.remove('instant')));
  renderCount();
}

function renderCount() {
  $('count').textContent = state.count;
  $('count-word').textContent = state.count > 1 ? 'dés' : 'dé';
  $('btn-minus').disabled = state.count <= 1;
  $('btn-plus').disabled = state.count >= MAX_DICE;
  $('palifico').hidden = state.count !== 1;
}

function applyColor() {
  const c = COLORS[state.color];
  const s = document.documentElement.style;
  s.setProperty('--die-base', c.base);
  s.setProperty('--die-light', c.light);
  s.setProperty('--die-dark', c.dark);
  s.setProperty('--die-pip', c.pip);
}

/* ---------------- Lancer ---------------- */

let vibrateTimer = null;

function vibrate(pattern) {
  if (state.vibrate && navigator.vibrate) navigator.vibrate(pattern);
}

function beginShake() {
  if (phase !== 'idle') return false;
  phase = 'shaking';
  cup.classList.remove('pour');
  cup.classList.add('shaking');
  tray.classList.add('in-cup');
  dice.forEach((d) => {
    d.el.classList.remove('toss');
    d.cube.classList.remove('settled');
  });
  $('btn-roll').disabled = true;
  vibrate(35);
  clearInterval(vibrateTimer);
  vibrateTimer = setInterval(() => vibrate(35), 140);
  return true;
}

function endShake() {
  if (phase !== 'shaking') return;
  phase = 'landing';
  clearInterval(vibrateTimer);
  cup.classList.remove('shaking');
  void cup.getBoundingClientRect();
  cup.classList.add('pour');

  for (let i = 0; i < state.count; i++) state.values[i] = randomFace();
  save();

  tray.classList.remove('in-cup');
  dice.forEach((d, i) => {
    d.turnsX += Math.random() < .5 ? 2 : 3;
    d.turnsY += Math.random() < .5 ? 1 : 2;
    d.el.style.setProperty('--from-x', `${rand(-30, 30).toFixed(0)}vw`);
    d.el.style.animationDelay = `${i * 55}ms`;
    d.cube.style.transitionDelay = `${i * 55}ms`;
    d.el.classList.add('toss');
    d.cube.style.transform = cubeTransform(d, state.values[i]);
    d.el.setAttribute('aria-label', labelFor(state.values[i]));
    const v = state.values[i];
    setTimeout(() => settle(d, v), 820 + i * 55);
  });

  setTimeout(() => vibrate([18, 60, 14]), 520);
  setTimeout(() => {
    phase = 'idle';
    $('btn-roll').disabled = false;
  }, 1000 + state.count * 55);
}

function rollWithButton() {
  askMotionPermission();
  if (beginShake()) setTimeout(endShake, 650);
}

/* ---------------- Détection de secousse ---------------- */

let motionSeen = false;  // le capteur a déjà envoyé des données
let motionAsked = false;
let last = null;
let quietTimer = null;
const SHAKE_THRESHOLD = 24;

function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null) return;
  if (!motionSeen) { motionSeen = true; updateHint(); }
  if (!state.shake) return;
  if (last) {
    const delta = Math.abs(a.x - last.x) + Math.abs(a.y - last.y) + Math.abs(a.z - last.z);
    if (delta > SHAKE_THRESHOLD) {
      if (phase === 'idle') beginShake();
      if (phase === 'shaking') {
        clearTimeout(quietTimer);
        quietTimer = setTimeout(endShake, 420);
      }
    }
  }
  last = { x: a.x, y: a.y, z: a.z };
}

function needsPermission() {
  return typeof DeviceMotionEvent !== 'undefined'
    && typeof DeviceMotionEvent.requestPermission === 'function';
}

/* iOS exige une autorisation obtenue lors d'un geste de l'utilisateur.
   Ailleurs, l'écoute fonctionne directement. */
function askMotionPermission() {
  if (!state.shake || motionSeen || motionAsked || !needsPermission()) return;
  motionAsked = true;
  DeviceMotionEvent.requestPermission().then(updateHint).catch(() => {});
}

function updateHint() {
  const hint = $('hint');
  if (!state.shake || typeof DeviceMotionEvent === 'undefined') hint.textContent = '';
  else if (needsPermission() && !motionSeen) hint.textContent = 'touchez Lancer pour activer la secousse';
  else hint.textContent = 'ou secouez le téléphone';
}

/* ---------------- Réglages ---------------- */

function renderSettings() {
  const colorList = $('color-list');
  colorList.innerHTML = '';
  for (const [key, c] of Object.entries(COLORS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = `radial-gradient(circle at 30% 25%, ${c.light}, ${c.base} 60%, ${c.dark})`;
    b.setAttribute('aria-label', c.label);
    b.setAttribute('aria-pressed', key === state.color);
    b.addEventListener('click', () => {
      state.color = key;
      save();
      applyColor();
      renderSettings();
    });
    colorList.appendChild(b);
  }

  const logoList = $('logo-list');
  logoList.innerHTML = '';
  for (const [key, l] of Object.entries(LOGOS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'logo-choice';
    b.setAttribute('aria-pressed', key === state.logo);
    b.innerHTML = `<div class="face"><svg class="logo" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${l.svg}</svg></div><span>${l.label}</span>`;
    b.addEventListener('click', () => {
      state.logo = key;
      save();
      renderSettings();
      renderTray();
    });
    logoList.appendChild(b);
  }

  $('opt-vibrate').checked = state.vibrate;
  $('opt-shake').checked = state.shake;
}

/* ---------------- Événements ---------------- */

$('btn-roll').addEventListener('click', rollWithButton);

$('btn-minus').addEventListener('click', () => {
  if (phase !== 'idle' || state.count <= 1) return;
  state.count--;
  save();
  renderTray();
  vibrate(20);
});

$('btn-plus').addEventListener('click', () => {
  if (phase !== 'idle' || state.count >= MAX_DICE) return;
  state.count++;
  save();
  renderTray();
  vibrate(20);
});

$('btn-settings').addEventListener('click', () => {
  renderSettings();
  $('settings').showModal();
});

$('settings').addEventListener('click', (e) => {
  if (e.target === $('settings')) $('settings').close(); // clic sur le fond
});

$('opt-vibrate').addEventListener('change', (e) => {
  state.vibrate = e.target.checked;
  save();
  vibrate(30);
});

$('opt-shake').addEventListener('change', (e) => {
  state.shake = e.target.checked;
  save();
  askMotionPermission();
  updateHint();
});

/* ---------------- Démarrage ---------------- */

applyColor();
renderTray();
if (typeof DeviceMotionEvent !== 'undefined') window.addEventListener('devicemotion', onMotion);
updateHint();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
