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

const f1 = (n) => n.toFixed(1);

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
  poisson: {
    label: 'Poisson',
    svg: `
      <path d="M8 50 C22 24 58 22 74 50 C58 78 22 76 8 50 Z"/>
      <path d="M70 50 L94 30 L87 50 L94 70 Z"/>
      <path d="M36 30 Q48 12 62 30 Z"/>
      <path d="M42 70 Q50 82 58 70 Z"/>
      <circle class="cut" cx="22" cy="46" r="4"/>
      <path class="cut-s" d="M33 36 Q40 50 33 64" stroke-width="3" stroke-linecap="round"/>
      <path class="cut-s" d="M46 40 Q51 45 46 50 M46 50 Q51 55 46 60 M56 40 Q61 45 56 50 M56 50 Q61 55 56 60" stroke-width="2.2" stroke-linecap="round"/>`,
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
  oeil: {
    label: 'Œil',
    svg: `
      <path d="M5 50 Q50 8 95 50 Q50 92 5 50 Z"/>
      <path class="cut" d="M14 50 Q50 18 86 50 Q50 82 14 50 Z"/>
      <circle cx="50" cy="50" r="19"/>
      <circle class="cut" cx="50" cy="50" r="8"/>
      <circle class="cut" cx="58" cy="42" r="4"/>
      <path d="M50 14 V4 M30 20 L25 11 M70 20 L75 11" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`,
  },
  aimant: {
    label: 'Aimant',
    svg: `
      <path d="M29 22 V54 A21 21 0 0 0 71 54 V22" fill="none" stroke="currentColor" stroke-width="17"/>
      <path class="cut-s" d="M19 36 H39 M61 36 H81" stroke-width="3"/>
      <path d="M29 4 V11 M17 8 L21 13 M41 8 L37 13 M71 4 V11 M59 8 L63 13 M83 8 L79 13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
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
const TILT = 'rotateX(-11deg) rotateY(9deg)'; // affichage simple seulement

/* Dés modélisés dans Blender (dice3d.js), ou affichage simple en secours. */
const solid = () => Dice3D.active() && Dice3D.has(state.logo);

/* ---------------- État ---------------- */

const defaults = {
  count: 5,
  values: [],
  color: 'rouge',
  logo: 'poisson',
  vibrate: true,
  shake: true,
};

const state = Object.assign({}, defaults, load());
delete state.frozen;
delete state.next;
state.count = clamp(Number.isFinite(+state.count) ? state.count | 0 : defaults.count, MIN_DICE, MAX_DICE);
if (!COLORS[state.color]) state.color = defaults.color;
if (!LOGOS[state.logo]) state.logo = defaults.logo;
if (!Array.isArray(state.values)) state.values = [];
while (state.values.length < MAX_DICE) state.values.push(randomFace());

const dice = []; // { el, place, cube, omen, turnsX, turnsY, anim, lastTap }
let phase = 'idle'; // idle | shaking | landing
let layout = null;  // { w, h, size }
let undo = null;    // état d'avant le dernier lancer
let spareUsed = false;
let preds = [];      // valeur prévue pour chaque dé (0 : rien)
const MAGNET = 0.35; // chance qu'un dé reprenne la valeur d'un dé déjà tiré
const CLOVER = 0.345; // chance du symbole
const OMEN_SYMBOL = 0.076; // chance du symbole dans un filigrane

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
  catch { return {}; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
}
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function combo(color, logo) { return state.color === color && state.logo === logo; }
function seer() { return combo('violet', 'oeil'); }

/* Tirage 1..6 via crypto (rejet des valeurs biaisées). */
function randomFace() {
  if (combo('vert', 'trefle')) {
    const u = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    if (u < CLOVER) return 1;
    return 2 + Math.min(4, Math.floor(((u - CLOVER) / (1 - CLOVER)) * 5));
  }
  const buf = new Uint8Array(1);
  do { crypto.getRandomValues(buf); } while (buf[0] >= 252);
  return (buf[0] % 6) + 1;
}

/* Valeurs d'un lancer de n dés. */
function rollValues(n) {
  const v = [];
  for (let i = 0; i < n; i++) {
    if (combo('gris', 'aimant') && i > 0 && Math.random() < MAGNET) {
      v.push(v[Math.floor(Math.random() * i)]);
    } else {
      v.push(randomFace());
    }
  }
  return v;
}

function rand(a, b) { return a + Math.random() * (b - a); }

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
  return `${solid() ? '' : TILT} rotateX(${x + 360 * d.turnsX}deg) rotateY(${y + 360 * d.turnsY}deg)`;
}

/* Met en valeur la face du résultat et assombrit les faces latérales. */
function settle(d, v) {
  d.cube.querySelectorAll('.face.on').forEach((f) => f.classList.remove('on'));
  d.cube.querySelector(`.f${v}`).classList.add('on');
  d.cube.classList.add('settled');
}

/* Affiche une valeur immédiatement, sans rotation. */
function showNow(d, v) {
  d.cube.classList.add('instant');
  d.cube.style.transitionDelay = '0ms';
  d.cube.style.transform = cubeTransform(d, v);
  settle(d, v);
  void d.cube.offsetWidth;
  Dice3D.wake();
  requestAnimationFrame(() => d.cube.classList.remove('instant'));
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
      <div class="omen" aria-hidden="true"></div>
    </div>`;
  const d = {
    el: slot, place: slot.querySelector('.place'), cube: slot.querySelector('.cube'),
    omen: slot.querySelector('.omen'),
    turnsX: 0, turnsY: 0, anim: null, lastTap: 0,
  };
  d.cube.style.transform = cubeTransform(d, state.values[i]);
  settle(d, state.values[i]);
  slot.setAttribute('role', 'img');
  slot.setAttribute('aria-label', labelFor(state.values[i]));
  slot.addEventListener('click', () => onDieTap(i));
  return d;
}

function labelFor(v) {
  return v === 1 ? LOGOS[state.logo].label : String(v);
}

/* Encombrement d'un dé en affichage simple : un carré tourné, un peu plus
   grand que le dé et décalé pour couvrir les faces latérales visibles. */
const FOOT_HALF = 0.64;              // demi-côté, en tailles de dé
const FOOT_SHIFT = [-0.08, -0.1];    // décalage du centre, en tailles de dé
const GAP = 0.05;                    // marge autour d'un dé en 3D
const MAX_TILT = 30;                 // rotation à plat maximale (degrés)

function computeLayout() {
  const w = tray.clientWidth;
  const h = tray.clientHeight;
  const n = Math.max(state.count, 1);
  // Taille telle que les dés n'occupent qu'environ un tiers du tapis.
  const fit = Math.sqrt((0.32 * w * h) / (n * (2 * FOOT_HALF) ** 2));
  layout = { w, h, eye: { x: w * .5, y: h * .8 }, size: Math.max(30, Math.min(92, w / 3.6, h / 3, fit)) };
  tray.style.setProperty('--die-size', `${layout.size.toFixed(1)}px`);
}

/* Contour d'un dé posé, vu de l'œil du joueur : des points et les directions
   de ses côtés. En 3D, c'est l'enveloppe du dessus et de la base du dé ;
   la base, plus loin de l'œil, paraît plus petite et décalée. */
function footprint(x, y, deg, s) {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const sn = Math.sin(t);
  const square = (cx, cy, half) => [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    .map(([a, b]) => ({ x: cx + half * (a * c - b * sn), y: cy + half * (a * sn + b * c) }));
  const axes = [[c, sn], [-sn, c]];
  if (!solid()) {
    const [ox, oy] = FOOT_SHIFT;
    return { axes, pts: square(x + s * (ox * c - oy * sn), y + s * (ox * sn + oy * c), FOOT_HALF * s) };
  }
  const { eye } = layout;
  const k = Dice3D.distance / (Dice3D.distance + s);
  const half = s * (.5 + GAP);
  const bx = eye.x + (x - eye.x) * k;
  const by = eye.y + (y - eye.y) * k;
  const len = Math.hypot(bx - x, by - y) || 1;
  axes.push([-(by - y) / len, (bx - x) / len]);
  return { axes, pts: [...square(x, y, half), ...square(bx, by, half * k)] };
}

/* Deux contours convexes se touchent-ils ? (théorème des axes séparateurs) */
function collide(a, b) {
  for (const [ux, uy] of [...a.axes, ...b.axes]) {
    const pa = a.pts.map((p) => p.x * ux + p.y * uy);
    const pb = b.pts.map((p) => p.x * ux + p.y * uy);
    if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
  }
  return true;
}

/* Cherche une place libre pour chaque dé, sans chevauchement. */
function tryScatter(s) {
  const { w, h } = layout;
  const spots = [];
  for (let i = 0; i < dice.length; i++) {
    let spot = null;
    for (let k = 0; k < 400 && !spot; k++) {
      const x = rand(0, w);
      const y = rand(0, h);
      const deg = rand(-MAX_TILT, MAX_TILT);
      const f = footprint(x, y, deg, s);
      if (f.pts.some((q) => q.x < 0 || q.x > w || q.y < 0 || q.y > h)) continue;
      if (spots.some((o) => collide(o.f, f))) continue;
      spot = { x, y, deg, f };
    }
    if (!spot) return null;
    spots.push(spot);
  }
  return spots;
}

/* Répartit tous les dés au hasard sur le tapis. En dernier recours, les dés
   sont un peu réduits jusqu'à ce que tout le monde trouve sa place. */
function scatter() {
  let spots = null;
  for (let attempt = 0; !spots; attempt++) {
    spots = tryScatter(layout.size);
    if (!spots && attempt % 5 === 4) {
      layout.size *= 0.94;
      tray.style.setProperty('--die-size', `${layout.size.toFixed(1)}px`);
    }
  }
  const s = layout.size;
  dice.forEach((d, i) => {
    const p = spots[i];
    d.el.style.left = `${(p.x - s / 2).toFixed(1)}px`;
    d.el.style.top = `${(p.y - s / 2).toFixed(1)}px`;
    d.place.style.transform = `rotate(${p.deg.toFixed(1)}deg)`;
  });
}

function renderTray() {
  document.body.classList.toggle('solid', solid());
  tray.innerHTML = '';
  dice.length = 0;
  computeLayout();
  for (let i = 0; i < state.count; i++) {
    const d = buildDie(i);
    dice.push(d);
    tray.appendChild(d.el);
  }
  scatter();
  if (!spareUsed) makePreds();
  Dice3D.wake();
  requestAnimationFrame(() => dice.forEach((d) => d.cube.classList.remove('instant')));
  renderCount();
}

function renderCount() {
  if (primed()) Blast.load();
  $('count').textContent = state.count;
  $('count-word').textContent = state.count > 1 ? 'dés' : 'dé';
  $('btn-minus').disabled = state.count <= MIN_DICE;
  $('btn-plus').disabled = state.count >= MAX_DICE;
  $('btn-roll').disabled = phase !== 'idle' || state.count === 0;
  $('btn-undo').disabled = phase !== 'idle' || !undo;
  $('palifico').hidden = state.count !== 1;
  renderOmen();
}

/* Filigrane sur les dés sans symbole : la valeur qu'ils prendraient. */
function makePreds() {
  preds = state.values.slice(0, state.count).map((v) => (v === 1 ? 0 : predFace()));
}

function predFace() {
  const u = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  if (u < OMEN_SYMBOL) return 1;
  return 2 + Math.min(4, Math.floor(((u - OMEN_SYMBOL) / (1 - OMEN_SYMBOL)) * 5));
}

function renderOmen() {
  const show = seer() && !spareUsed && phase === 'idle';
  dice.forEach((d, i) => {
    const v = show ? preds[i] : 0;
    d.omen.textContent = v ? (v === 1 ? '✱' : String(v)) : '';
  });
}

function applyColor() {
  const c = COLORS[state.color];
  const s = document.documentElement.style;
  s.setProperty('--die-base', c.base);
  s.setProperty('--die-light', c.light);
  s.setProperty('--die-dark', c.dark);
  s.setProperty('--die-pip', c.pip);
  Dice3D.wake();
}

/* ---------------- Toucher un dé ---------------- */

/* Double toucher sur un dé sans symbole : il prend la valeur prévue,
   une seule fois entre deux lancers ; les filigranes disparaissent. */
function onDieTap(i) {
  const d = dice[i];
  const now = Date.now();
  const double = now - d.lastTap < 350;
  d.lastTap = double ? 0 : now;
  if (!double || !seer() || spareUsed || phase !== 'idle' || !preds[i]) return;
  spareUsed = true;
  state.values[i] = preds[i];
  save();
  showNow(d, state.values[i]);
  d.el.setAttribute('aria-label', labelFor(state.values[i]));
  renderOmen();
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

function snapshot() {
  return {
    values: state.values.slice(),
    spareUsed,
    preds: preds.slice(),
    dice: dice.map((d) => ({
      left: d.el.style.left, top: d.el.style.top, rot: d.place.style.transform,
    })),
  };
}

function beginShake() {
  if (phase !== 'idle' || state.count === 0) return false;
  phase = 'shaking';
  undo = snapshot();
  renderCount();
  $('btn-roll').classList.add('shaking');
  Dice3D.wake();
  dice.forEach((d, k) => {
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

  rollValues(state.count).forEach((v, i) => { state.values[i] = v; });
  spareUsed = false;
  makePreds();
  save();
  scatter();

  // Rebond de h tailles de dé : en hauteur en 3D, vers le haut de l'écran sinon.
  const hop = (h) => (solid() ? `translate(0, 0) scale(${1 + h / Dice3D.hop})`
    : `translate(0, ${-h * .28 * layout.size}px) scale(1)`);
  Dice3D.wake();
  dice.forEach((d, i) => {
    const delay = i * 60;
    if (d.anim) d.anim.cancel();
    const o = cornerOffset(d);
    d.anim = d.el.animate([
      { transform: `translate(${o.x}px, ${o.y}px) scale(.6)`, opacity: 0, offset: 0 },
      { opacity: 1, offset: .12 },
      { transform: 'translate(0, 0) scale(1)', offset: .6, easing: 'ease-out' },
      { transform: hop(.5), offset: .72, easing: 'ease-in' },
      { transform: 'translate(0, 0) scale(1)', offset: .84, easing: 'ease-out' },
      { transform: hop(.16), offset: .92, easing: 'ease-in' },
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
  setTimeout(endRoll, 1050 + dice.length * 60);
}

/* Fin d'un lancer : les dés sont posés. */
function endRoll(exploded = false) {
  if (!exploded && critical()) {
    explode();
    return;
  }
  phase = 'idle';
  renderCount();
}

/* ---------------- Explosion ---------------- */

const FUSE = 700;       // rapprochement des deux dés avant la détonation (ms)
const FLIGHT = 2300;    // vol des dés après la détonation (ms)
const BOUNCE = 0.86;    // vitesse conservée à chaque choc sur un bord

function primed() {
  return combo('jaune', 'nucleaire');
}

function critical() {
  return primed()
    && state.values.slice(0, state.count).filter((v) => v === 1).length === 2;
}

/* Valeurs après l'explosion : toujours exactement 2 symboles, sur d'autres
   dés que les deux premiers, et une face différente pour chaque dé. À moins
   de 4 dés, faute d'assez d'autres dés, un symbole peut rester en place. */
function blastValues(old) {
  const order = old.map((v, i) => ({ i, key: (v === 1 ? 1 : 0) + Math.random() }))
    .sort((p, q) => p.key - q.key);
  const lucky = order.slice(0, 2).map((o) => o.i);
  return old.map((v, i) => {
    if (lucky.includes(i)) return 1;
    let w;
    do { w = randomFace(); } while (w === 1 || w === v);
    return w;
  });
}

const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * c * (c * (c * 6 - 15) + 10); };

/* Trajectoire d'un dé projeté : rebonds sur les bords de l'écran, puis
   retour progressif vers sa place. Coordonnées du centre, dans la fenêtre. */
function flightPath(from, to, angle, speed, half) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dt = FLIGHT / 1000 / 150;
  let { x, y } = from;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  const points = [];
  const hits = [];
  for (let i = 0; i <= 150; i++) {
    const t = i / 150;
    const back = smooth((t - .56) / .34);
    points.push({ x: x + (to.x - x) * back, y: y + (to.y - y) * back, t });
    x += vx * dt;
    y += vy * dt;
    const hit = (nx, ny) => {
      if (back === 0) {
        hits.push({
          t: (i + 1) / 150 * FLIGHT, nx, ny,
          x: nx ? (nx > 0 ? 0 : W) : x,
          y: ny ? (ny > 0 ? 0 : H) : y,
          power: clamp(Math.hypot(vx, vy) / speed, 0, 1),
        });
      }
    };
    if (x < half || x > W - half) {
      hit(x < half ? 1 : -1, 0);
      x = clamp(x, half, W - half);
      vx *= -BOUNCE;
      vy += rand(-.15, .15) * speed;
    }
    if (y < half || y > H - half) {
      hit(0, y < half ? 1 : -1);
      y = clamp(y, half, H - half);
      vy *= -BOUNCE;
      vx += rand(-.15, .15) * speed;
    }
  }
  return { points, hits };
}

/* Les deux dés au symbole se percutent, puis tout saute : chaque dé est
   relancé et retombe sur une face différente. Une seule fois par lancer. */
function explode() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const group = dice.slice();
  const rect = tray.getBoundingClientRect();
  const size = layout.size;
  const origin = { x: window.innerWidth / 2, y: rect.top + rect.height * .72 };
  const centre = (d) => ({
    x: rect.left + parseFloat(d.el.style.left) + size / 2,
    y: rect.top + parseFloat(d.el.style.top) + size / 2,
  });
  const start = group.map(centre);

  document.body.classList.add('exploding');
  vibrate([20, 90, 25, 70, 30, 50, 40, 30, 60]);
  const pair = group.map((d, i) => i).filter((i) => state.values[i] === 1)
    .sort((a, b) => start[a].x - start[b].x);
  if (!calm) {
    pair.forEach((i, k) => {
      const d = group[i];
      const goal = { x: origin.x + (k ? .56 : -.56) * size, y: origin.y };
      const dx = goal.x - start[i].x;
      const dy = goal.y - start[i].y;
      start[i] = goal;
      d.el.classList.add('hot');
      if (d.anim) d.anim.cancel();
      d.anim = d.el.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: 'translate(0, 0) scale(1.12)', offset: .4, easing: 'cubic-bezier(.7,0,1,.6)' },
        { transform: `translate(${dx}px, ${dy}px) scale(1.12)` },
      ], { duration: FUSE, fill: 'forwards' });
    });
  }
  setTimeout(() => detonate(group, start, origin, calm), FUSE);
}

function detonate(group, start, origin, calm) {
  if (dice[0] !== group[0]) { // dés redessinés entre-temps (réglages)
    document.body.classList.remove('exploding');
    endRoll();
    return;
  }
  const oldRot = group.map((d) => parseFloat(d.place.style.transform.slice(7)) || 0);
  blastValues(state.values.slice(0, group.length)).forEach((v, i) => { state.values[i] = v; });
  makePreds();
  save();
  scatter();

  const rect = tray.getBoundingClientRect();
  const size = layout.size;
  const speed = 2.7 * Math.max(window.innerWidth, window.innerHeight);
  const flight = calm ? 500 : FLIGHT;
  const allHits = [];

  group.forEach((d, i) => {
    const v = state.values[i];
    const to = {
      x: rect.left + parseFloat(d.el.style.left) + size / 2,
      y: rect.top + parseFloat(d.el.style.top) + size / 2,
    };
    d.el.classList.remove('hot');
    d.cube.classList.remove('settled');
    if (d.anim) d.anim.cancel();

    let frames;
    if (calm) {
      frames = [{ x: start[i].x, y: start[i].y, t: 0 }, { x: to.x, y: to.y, t: 1 }];
    } else {
      const angle = Math.atan2(start[i].y - origin.y, start[i].x - origin.x) + rand(-.35, .35);
      const path = flightPath(start[i], to, angle, speed * rand(.85, 1.15), size * .7);
      frames = path.points;
      allHits.push(...path.hits);
    }
    d.anim = d.el.animate(frames.map((p) => {
      const lift = calm ? 0 : Math.min(smooth(p.t / .06), 1 - smooth((p.t - .7) / .24));
      return {
        transform: `translate(${(p.x - to.x).toFixed(1)}px, ${(p.y - to.y).toFixed(1)}px) scale(${(1 + .16 * lift).toFixed(3)})`,
        offset: p.t,
      };
    }), { duration: flight });

    const newRot = parseFloat(d.place.style.transform.slice(7)) || 0;
    const spin = calm ? 0 : 360 * (Math.random() < .5 ? -2 : 2);
    d.place.animate(
      [{ transform: `rotate(${oldRot[i] + spin}deg)` }, { transform: `rotate(${newRot}deg)` }],
      { duration: flight * .94, easing: 'cubic-bezier(.2,.6,.35,1)' });

    if (!calm) {
      d.turnsX += 6 + Math.floor(rand(0, 3));
      d.turnsY += 5 + Math.floor(rand(0, 3));
    }
    d.cube.style.transitionDelay = '0ms';
    d.cube.style.transitionDuration = `${flight * .96}ms`;
    d.cube.style.transitionTimingFunction = 'cubic-bezier(.2,.6,.35,1)';
    d.cube.style.transform = cubeTransform(d, v);
    d.el.setAttribute('aria-label', labelFor(v));
    setTimeout(() => settle(d, v), flight * .96);
  });

  if (!calm) {
    Blast.play(origin.x, origin.y, allHits);
    Dice3D.flash(origin.x, origin.y);
    quake();
    vibrate([260, 40, 90, 50, 70, 60, 60, 80, 45, 110, 30]);
  }
  setTimeout(() => {
    group.forEach((d) => {
      d.cube.style.transitionDuration = '';
      d.cube.style.transitionTimingFunction = '';
    });
    document.body.classList.remove('exploding');
    endRoll(true);
  }, flight + 120);
}

/* Secousse de tout l'écran, qui s'amortit. */
function quake() {
  const n = 26;
  document.body.animate(Array.from({ length: n + 1 }, (_, i) => {
    const a = i === n ? 0 : 16 * (1 - i / n) ** 1.6;
    return { transform: `translate(${rand(-a, a).toFixed(1)}px, ${rand(-a, a).toFixed(1)}px)` };
  }), { duration: 1300 });
}

function rollWithButton() {
  askMotionPermission();
  if (beginShake()) setTimeout(endShake, 600);
}

/* Annuler : remet les dés tels qu'ils étaient avant le dernier lancer. */
function undoRoll() {
  if (phase !== 'idle' || !undo || undo.dice.length !== dice.length) return;
  state.values.splice(0, undo.values.length, ...undo.values);
  spareUsed = undo.spareUsed;
  preds = undo.preds;
  dice.forEach((d, i) => {
    const p = undo.dice[i];
    if (d.anim) d.anim.cancel();
    d.el.style.left = p.left;
    d.el.style.top = p.top;
    d.place.style.transform = p.rot;
    showNow(d, state.values[i]);
    d.el.setAttribute('aria-label', labelFor(state.values[i]));
  });
  undo = null;
  save();
  renderCount();
  vibrate(25);
}

/* ---------------- Détection de secousse ---------------- */

let motionSeen = false;  // le capteur a déjà envoyé des données
let motionAsked = false;
let last = null;
let quietTimer = null;
let jolts = [];          // instants des dernières secousses fortes
const SHAKE_THRESHOLD = 30;
const SHAKE_JOLTS = 3;   // secousses fortes nécessaires…
const SHAKE_WINDOW = 700; // …dans ce délai (ms) pour lancer

function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null) return;
  if (!motionSeen) { motionSeen = true; updateHint(); }
  if (!state.shake) return;
  if (last) {
    const delta = Math.abs(a.x - last.x) + Math.abs(a.y - last.y) + Math.abs(a.z - last.z);
    if (delta > SHAKE_THRESHOLD) {
      const now = e.timeStamp || performance.now();
      jolts = jolts.filter((t) => now - t < SHAKE_WINDOW);
      jolts.push(now);
      if (phase === 'idle' && jolts.length >= SHAKE_JOLTS) beginShake();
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
      renderOmen();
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
      save();
      renderSettings();
      undo = null;
      renderTray();
    });
    logoList.appendChild(b);
  }

  $('opt-vibrate').checked = state.vibrate;
  $('opt-shake').checked = state.shake;
}

/* ---------------- Événements ---------------- */

$('btn-roll').addEventListener('click', rollWithButton);
$('btn-undo').addEventListener('click', undoRoll);

function changeCount(delta) {
  const n = state.count + delta;
  if (phase !== 'idle' || n < MIN_DICE || n > MAX_DICE) return;
  state.count = n;
  undo = null;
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
  resizeTimer = setTimeout(() => {
    if (phase !== 'idle') return;
    undo = null;
    renderTray();
  }, 150);
});

/* ---------------- Démarrage ---------------- */

/* Ce que le rendu 3D doit dessiner, relu à chaque image. */
Dice3D.start(() => {
  const r = tray.getBoundingClientRect();
  const o = document.body.getBoundingClientRect();   // l'écran peut trembler
  const c = COLORS[state.color];
  const left = r.left - o.left;
  const top = r.top - o.top;
  return {
    slots: solid() ? dice.map((d) => d.el) : [],
    size: layout.size, logo: state.logo, base: c.base, pip: c.pip, left, top,
    eye: { x: left + layout.eye.x, y: top + layout.eye.y },
    busy: phase !== 'idle',
  };
}, renderTray);

applyColor();
renderTray();
if (typeof DeviceMotionEvent !== 'undefined') window.addEventListener('devicemotion', onMotion);
updateHint();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
