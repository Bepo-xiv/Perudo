'use strict';

/* =========================================================
   Perudo : le gobelet dans la poche
   Dés à 6 faces : 2 à 6 en points, la face « 1 » porte un symbole.
   ========================================================= */

const MIN_DICE = 0;
const MAX_DICE = 10;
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
  rose:      { label: 'Rose',      base: '#d0457f', light: '#ef7aaa', dark: '#6e1338', pip: '#fbf6ec' },
  turquoise: { label: 'Turquoise', base: '#138f92', light: '#3fc0c2', dark: '#05484a', pip: '#fbf6ec' },
  marron:    { label: 'Marron',    base: '#7a4524', light: '#a8693f', dark: '#3a1d0b', pip: '#f4e6c8' },
  gris:      { label: 'Gris',      base: '#7d838b', light: '#aab0b8', dark: '#3d4248', pip: '#fbf6ec' },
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

/* Outils de dessin : points d'une spirale (angle croissant = sens horaire)
   et ré-échantillonnage régulier d'une ligne brisée. */
function spiralPoints(cx, cy, a0, a1, r0, r1, n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const r = r0 + (r1 - r0) * t;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
function resample(pts, step) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    let d = step - carry;
    while (d <= len) {
      out.push([x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len]);
      d += step;
    }
    carry = len - (d - step);
  }
  return out;
}
const f1 = (n) => n.toFixed(1);

/* Tentacule enroulé : cercles de plus en plus fins le long d'une spirale,
   ventouses tournées vers l'intérieur. */
const TENTACLE = (() => {
  const C = [56, 40];
  const lead = [[24, 100], [25.5, 88], [27.5, 76], [29.8, 66]];
  const pts = resample(lead.concat(spiralPoints(C[0], C[1], 150, 790, 30, 3.5, 160)), 1.1);
  const n = pts.length - 1;
  const rad = (i) => 2 + 10 * Math.pow(1 - i / n, 1.9);
  let body = '';
  let cuts = '';
  pts.forEach(([x, y], i) => { body += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad(i))}"/>`; });
  for (let i = 4; i < n * 0.82; i += Math.max(4, Math.round(9 * (1 - i / n)))) {
    const [x, y] = pts[i];
    const dx = C[0] - x;
    const dy = C[1] - y;
    const l = Math.hypot(dx, dy) || 1;
    const r = rad(i);
    cuts += `<circle class="cut" cx="${f1(x + (dx / l) * r * 0.42)}" cy="${f1(y + (dy / l) * r * 0.42)}" r="${f1(r * 0.3)}"/>`;
  }
  return body + cuts;
})();

/* Serpent lové : corps en spirale, la tête dressée au bout. */
const SNAKE_PATH = (() => {
  const pts = spiralPoints(50, 64, 0, 540, 4, 29, 90);
  return 'M' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L') + ' C14 48 16 34 28 29';
})();

const NUCLEAR = rotated(3, 120, (a) => {
  const p = (r, deg) => {
    const t = ((deg + a) * Math.PI) / 180;
    return `${f1(50 + r * Math.cos(t))} ${f1(50 + r * Math.sin(t))}`;
  };
  return `<path d="M${p(13, 60)} L${p(43, 60)} A43 43 0 0 1 ${p(43, 120)} L${p(13, 120)} A13 13 0 0 0 ${p(13, 60)} Z"/>`;
});

/* Symboles (viewBox 0 0 100 100). « currentColor » = couleur des points,
   .cut / .cut-s = couleur du dé (pour évider). */
const LOGOS = {
  tentacule: {
    label: 'Tentacule',
    svg: `
      ${TENTACLE}`,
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
      <path d="M40 6 H60 Q64 6 64 10 Q64 14 60 14 H58 V36 Q58 39 60 42 L84 81 Q89 92 77 93 H23 Q11 92 16 81 L40 42 Q42 39 42 36 V14 H40 Q36 14 36 10 Q36 6 40 6 Z"/>
      <path class="cut" d="M48 14 V39 Q48 42 46.5 44.5 L24 82 Q22 86 26.5 86 H73.5 Q78 86 76 82 L53.5 44.5 Q52 42 52 39 V14 Z"/>
      <path d="M30 66 H70 L80 84 Q83 90 76 90 H24 Q17 90 20 84 Z"/>
      <circle cx="47" cy="56" r="3.2"/>
      <circle cx="51.5" cy="48" r="2"/>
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
  bateau: {
    label: 'Bateau',
    svg: `
      <rect x="47.5" y="10" width="4.5" height="56"/>
      <path d="M52 10 L63 14 L52 18 Z"/>
      <path d="M55 20 L55 60 L84 60 Z"/>
      <path d="M45 24 L45 60 L20 60 Z"/>
      <path d="M8 66 H92 L79 82 H21 Z"/>
      <path class="cut-s" d="M18 72 H82" stroke-width="2.5"/>
      <path d="M6 91 Q14 86 22 91 T38 91 T54 91 T70 91 T86 91 T96 90" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>`,
  },
  canne: {
    label: 'Canne à sucre',
    svg: `
      <g transform="translate(51 53) rotate(24) scale(.84) translate(-42 -57)">
        <path d="M56 94 V34 A14 14 0 0 0 28 34 V40" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round"/>
        <path class="cut-s" d="M56 94 V34 A14 14 0 0 0 28 34 V40" stroke-width="13.5" stroke-dasharray="5 7.5"/>
      </g>`,
  },
  serpent: {
    label: 'Serpent',
    svg: `
      <path d="${SNAKE_PATH}" fill="none" stroke="currentColor" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="cut-s" d="${SNAKE_PATH}" stroke-width="2.6" stroke-dasharray="2.5 8" stroke-linecap="round"/>
      <ellipse cx="35" cy="25" rx="11.5" ry="7.5" transform="rotate(-12 35 25)"/>
      <circle class="cut" cx="38" cy="21.5" r="2.1"/>
      <path d="M46 23 L54 20 M50 21.5 L55 25" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`,
  },
  nucleaire: {
    label: 'Nucléaire',
    svg: `
      ${NUCLEAR}
      <circle cx="50" cy="50" r="8.5"/>`,
  },
  couronne: {
    label: 'Couronne',
    svg: `
      <path d="M22 73 L22.5 38 L36 61 L50 28 L64 61 L77.5 38 L78 73 Z"/>
      <rect x="22" y="76.5" width="56" height="7" rx="2"/>
      <circle cx="22.5" cy="34.5" r="3.8"/>
      <circle cx="50" cy="24" r="4.5"/>
      <circle cx="77.5" cy="34.5" r="3.8"/>
      <circle class="cut" cx="35" cy="80" r="2"/>
      <circle class="cut" cx="50" cy="80" r="2"/>
      <circle class="cut" cx="65" cy="80" r="2"/>
      <circle class="cut" cx="50" cy="62" r="3.5"/>`,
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
  count: 5,
  values: [],
  frozen: [],
  color: 'rouge',
  logo: 'tentacule',
  vibrate: true,
  shake: true,
};

const state = Object.assign({}, defaults, load());
state.count = clamp(Number.isFinite(+state.count) ? state.count | 0 : defaults.count, MIN_DICE, MAX_DICE);
if (!COLORS[state.color]) state.color = defaults.color;
if (!LOGOS[state.logo]) state.logo = defaults.logo;
if (!Array.isArray(state.values)) state.values = [];
if (!Array.isArray(state.frozen)) state.frozen = [];
while (state.values.length < MAX_DICE) state.values.push(randomFace());

const dice = []; // { el, cube, turnsX, turnsY, cell, anim }
let phase = 'idle'; // idle | shaking | landing
let layout = null;  // { size, cell, cols, rows, ox, oy }

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
  catch { return {}; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
}
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function combo(color, logo) { return state.color === color && state.logo === logo; }
function canHold() { return combo('violet', 'horloge'); }

/* Tirage 1..6 via crypto (rejet des valeurs biaisées). */
function randomFace() {
  const buf = new Uint8Array(1);
  if (combo('vert', 'trefle')) {
    do { crypto.getRandomValues(buf); } while (buf[0] >= 255);
    const r = buf[0] % 15;
    return r < 5 ? 1 : 2 + (r % 5);
  }
  do { crypto.getRandomValues(buf); } while (buf[0] >= 252);
  return (buf[0] % 6) + 1;
}
function rand(a, b) { return a + Math.random() * (b - a); }
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- Rendu ---------------- */

const $ = (id) => document.getElementById(id);
const tray = $('tray');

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
  let faces = '';
  for (let v = 1; v <= 6; v++) faces += `<div class="core c${v}"></div>`;
  for (let v = 1; v <= 6; v++) faces += faceHTML(v, `f${v}`);
  slot.innerHTML = `
    <div class="place">
      <div class="shadow"></div>
      <div class="cube instant">${faces}</div>
    </div>`;
  const d = {
    el: slot, place: slot.querySelector('.place'), cube: slot.querySelector('.cube'),
    turnsX: 0, turnsY: 0, cell: -1, anim: null,
  };
  d.cube.style.transform = cubeTransform(d, state.values[i]);
  settle(d, state.values[i]);
  slot.classList.toggle('held', isHeld(i));
  slot.setAttribute('role', 'img');
  slot.setAttribute('aria-label', labelFor(state.values[i]));
  slot.addEventListener('click', () => toggleHold(i));
  return d;
}

function labelFor(v) {
  return v === 1 ? LOGOS[state.logo].label : String(v);
}

/* Grille invisible : chaque dé occupe une case différente, posé au hasard
   dans sa case, ce qui évite les chevauchements. */
function computeLayout() {
  const w = tray.clientWidth;
  const h = tray.clientHeight;
  const n = Math.max(state.count, 1);
  let size = Math.min(92, w / 3.6, h / 3);
  let cell, cols, rows;
  for (;;) {
    cell = size * 1.42;
    cols = Math.max(1, Math.floor(w / cell));
    rows = Math.max(1, Math.floor(h / cell));
    if (cols * rows >= n * 1.6 || size <= 34) break;
    size -= 2;
  }
  layout = { size, cell, cols, rows, ox: (w - cols * cell) / 2, oy: (h - rows * cell) / 2 };
  tray.style.setProperty('--die-size', `${size.toFixed(1)}px`);
}

function placeDie(d, cell) {
  const { size, cols, ox, oy } = layout;
  const c = layout.cell;
  d.cell = cell;
  const x = ox + (cell % cols) * c + rand(0, c - size);
  const y = oy + Math.floor(cell / cols) * c + rand(0, c - size);
  d.el.style.left = `${x.toFixed(1)}px`;
  d.el.style.top = `${y.toFixed(1)}px`;
  d.place.style.transform = `rotate(${rand(-35, 35).toFixed(1)}deg)`;
}

/* Répartit au hasard les dés (sauf ceux qu'on garde en place). */
function scatter(indexes) {
  const total = layout.cols * layout.rows;
  const taken = new Set(dice.filter((_, i) => !indexes.includes(i)).map((d) => d.cell));
  const free = shuffle([...Array(total).keys()].filter((c) => !taken.has(c)));
  indexes.forEach((i, k) => placeDie(dice[i], free.length ? free[k % free.length] : k % total));
}

function renderTray() {
  tray.innerHTML = '';
  dice.length = 0;
  computeLayout();
  for (let i = 0; i < state.count; i++) {
    const d = buildDie(i);
    dice.push(d);
    tray.appendChild(d.el);
  }
  scatter(dice.map((_, i) => i));
  requestAnimationFrame(() => dice.forEach((d) => d.cube.classList.remove('instant')));
  renderCount();
}

function renderCount() {
  $('count').textContent = state.count;
  $('count-word').textContent = state.count > 1 ? 'dés' : 'dé';
  $('btn-minus').disabled = state.count <= MIN_DICE;
  $('btn-plus').disabled = state.count >= MAX_DICE;
  $('btn-roll').disabled = phase !== 'idle' || state.count === 0;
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

/* ---------------- Dés gardés ---------------- */

function isHeld(i) {
  return canHold() && state.frozen.includes(i);
}

function toggleHold(i) {
  if (!canHold() || phase !== 'idle') return;
  const k = state.frozen.indexOf(i);
  if (k >= 0) state.frozen.splice(k, 1);
  else state.frozen.push(i);
  save();
  dice[i].el.classList.toggle('held', isHeld(i));
  vibrate(12);
}

function clearHolds() {
  state.frozen = [];
  dice.forEach((d) => d.el.classList.remove('held'));
}

/* ---------------- Lancer ---------------- */

let vibrateTimer = null;

function vibrate(pattern) {
  if (state.vibrate && navigator.vibrate) navigator.vibrate(pattern);
}

/* Point de départ du lancer : coin en bas à droite de l'écran,
   exprimé par rapport au coin haut gauche de chaque dé. */
function cornerOffset(d) {
  const r = d.el.getBoundingClientRect();
  return { x: window.innerWidth + 30 - r.left, y: window.innerHeight + 30 - r.top };
}

function rollingIndexes() {
  return dice.map((_, i) => i).filter((i) => !isHeld(i));
}

function beginShake() {
  if (phase !== 'idle' || state.count === 0) return false;
  const moving = rollingIndexes();
  if (!moving.length) return false;
  phase = 'shaking';
  $('btn-roll').disabled = true;
  $('btn-roll').classList.add('shaking');
  moving.forEach((i, k) => {
    const d = dice[i];
    const o = cornerOffset(d);
    d.cube.classList.remove('settled');
    if (d.anim) d.anim.cancel();
    d.anim = d.el.animate(
      [{ transform: 'translate(0, 0)', opacity: 1 },
       { transform: `translate(${o.x}px, ${o.y}px) scale(.5)`, opacity: 0 }],
      { duration: 320, delay: k * 25, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
  });
  vibrate(35);
  clearInterval(vibrateTimer);
  vibrateTimer = setInterval(() => vibrate(35), 140);
  return true;
}

function endShake() {
  if (phase !== 'shaking') return;
  phase = 'landing';
  clearInterval(vibrateTimer);
  $('btn-roll').classList.remove('shaking');

  const moving = rollingIndexes();
  moving.forEach((i) => { state.values[i] = randomFace(); });
  save();
  scatter(moving);

  const lift = layout.size * .14;
  moving.forEach((i, k) => {
    const d = dice[i];
    const delay = k * 60;
    if (d.anim) d.anim.cancel();
    const o = cornerOffset(d);
    d.anim = d.el.animate([
      { transform: `translate(${o.x}px, ${o.y}px) scale(.6)`, opacity: 0, offset: 0 },
      { opacity: 1, offset: .12 },
      { transform: 'translate(0, 0) scale(1)', offset: .6, easing: 'ease-out' },
      { transform: `translate(0, ${-lift}px) scale(1)`, offset: .72, easing: 'ease-in' },
      { transform: 'translate(0, 0) scale(1)', offset: .84, easing: 'ease-out' },
      { transform: `translate(0, ${-lift / 3}px) scale(1)`, offset: .92, easing: 'ease-in' },
      { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 1 },
    ], { duration: 1000, delay, easing: 'cubic-bezier(.2,.7,.35,1)', fill: 'backwards' });
    d.turnsX += Math.random() < .5 ? 2 : 3;
    d.turnsY += Math.random() < .5 ? 1 : 2;
    d.cube.style.transitionDelay = `${delay}ms`;
    d.cube.style.transform = cubeTransform(d, state.values[i]);
    d.el.setAttribute('aria-label', labelFor(state.values[i]));
    const v = state.values[i];
    setTimeout(() => settle(d, v), 860 + delay);
  });

  setTimeout(() => vibrate([18, 60, 14]), 600);
  setTimeout(() => {
    phase = 'idle';
    renderCount();
  }, 1050 + moving.length * 60);
}

function rollWithButton() {
  askMotionPermission();
  if (beginShake()) setTimeout(endShake, 600);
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
      if (!canHold()) clearHolds();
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
    b.setAttribute('aria-label', l.label);
    b.innerHTML = `<div class="face"><svg class="logo" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${l.svg}</svg></div>`;
    b.addEventListener('click', () => {
      state.logo = key;
      if (!canHold()) state.frozen = [];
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

function changeCount(delta) {
  const n = state.count + delta;
  if (phase !== 'idle' || n < MIN_DICE || n > MAX_DICE) return;
  state.count = n;
  state.frozen = state.frozen.filter((i) => i < n);
  save();
  renderTray();
  vibrate(20);
}
$('btn-minus').addEventListener('click', () => changeCount(-1));
$('btn-plus').addEventListener('click', () => changeCount(1));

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

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (phase === 'idle') renderTray(); }, 150);
});

/* ---------------- Démarrage ---------------- */

applyColor();
renderTray();
if (typeof DeviceMotionEvent !== 'undefined') window.addEventListener('devicemotion', onMotion);
updateHint();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
