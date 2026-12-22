'use strict';

/* =========================================================
   Effet d'explosion, dessiné sur un canvas plein écran placé
   sous les dés : boule de feu, onde de choc, champignon de
   fumée et étincelles aux points d'impact sur les bords.
   ========================================================= */

const Blast = (() => {
  const DURATION = 2380; // se dissipe quand les dés se posent
  /* Du plus chaud au plus froid. */
  const HEAT = [
    [255, 252, 230], [255, 226, 130], [255, 170, 50], [236, 98, 24],
    [168, 52, 22], [104, 58, 46], [84, 74, 70], [66, 62, 62],
  ];
  let sprites = null;
  let canvas = null;
  let frame = 0;

  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;
  const between = (a, b) => a + Math.random() * (b - a);

  /* Une bouffée = un disque flou, préparé une fois par couleur. */
  function makeSprites() {
    return HEAT.map(([r, g, b]) => {
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const x = c.getContext('2d');
      const grad = x.createRadialGradient(40, 36, 4, 48, 48, 47);
      const lit = [r, g, b].map((v) => Math.min(255, Math.round(v * 1.18 + 8)));
      grad.addColorStop(0, `rgba(${lit},.95)`);
      grad.addColorStop(.55, `rgba(${r},${g},${b},.8)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = grad;
      x.fillRect(0, 0, 96, 96);
      return c;
    });
  }

  function makePuffs() {
    const puffs = [];
    for (let i = 0; i < 34; i++) {
      puffs.push({ kind: 'base', u: between(-1, 1), v: between(0, 1), size: between(.7, 1.2), cool: between(.1, .3) });
    }
    for (let i = 0; i < 46; i++) {
      puffs.push({ kind: 'stem', u: between(-1, 1), v: i / 46, size: between(.7, 1.1), cool: between(-.05, .15) });
    }
    for (let i = 0; i < 100; i++) {
      const a = between(0, Math.PI * 2);
      const r = Math.sqrt(between(.05, 1));
      puffs.push({ kind: 'cap', a, r, size: between(.75, 1.25), cool: r * .28 + between(-.08, .08) });
    }
    /* Le cœur, plus chaud, est dessiné en dernier. */
    return puffs.sort((p, q) => q.cool - p.cool);
  }

  function drawCloud(x, puffs, t, w, h, cx, gy) {
    const unit = Math.min(w, h * .62);
    const rise = easeOut(t / .62);
    const capY = gy - rise * Math.min(gy - unit * .3, h * .56);
    const capW = unit * (.1 + .3 * easeOut(t / .7));
    const capH = capW * .56;
    const alpha = clamp01(t / .04) * (1 - clamp01((t - .68) / .32));
    for (const p of puffs) {
      let px;
      let py;
      let size;
      if (p.kind === 'cap') {
        /* Les bords s'enroulent vers le bas, comme un anneau de fumée. */
        const roll = p.a + Math.sign(Math.cos(p.a) || 1) * t * 1.5;
        px = cx + Math.cos(roll) * p.r * capW;
        py = capY + Math.sin(roll) * p.r * capH;
        size = capW * .62 * p.size;
      } else if (p.kind === 'stem') {
        py = gy + (capY - gy) * p.v;
        const waist = .16 + .2 * (2 * p.v - .9) ** 2;
        px = cx + p.u * capW * waist + Math.sin(p.v * 9 + t * 7) * capW * .03;
        size = capW * .42 * p.size;
      } else {
        const spread = easeOut(t / .55);
        px = cx + p.u * spread * unit * .46;
        py = gy + (p.v - .6) * capW * .22;
        size = capW * .46 * p.size * (1.15 - Math.abs(p.u) * .45);
      }
      const heat = clamp01(t * 1.45 + p.cool);
      const img = sprites[Math.min(HEAT.length - 1, Math.floor(heat * HEAT.length))];
      x.globalAlpha = alpha * .8;
      x.drawImage(img, px - size, py - size, size * 2, size * 2);
    }
    x.globalAlpha = 1;
  }

  function drawFireball(x, t, w, h, ox, oy) {
    const k = 1 - clamp01(t / .3);
    if (k <= 0) return;
    const r = Math.max(w, h) * (.12 + .5 * easeOut(t / .22));
    const g = x.createRadialGradient(ox, oy, 0, ox, oy, r);
    g.addColorStop(0, `rgba(255,255,240,${k})`);
    g.addColorStop(.35, `rgba(255,214,110,${k * .85})`);
    g.addColorStop(.7, `rgba(255,120,30,${k * .45})`);
    g.addColorStop(1, 'rgba(255,80,10,0)');
    x.globalCompositeOperation = 'lighter';
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
  }

  function drawWaves(x, t, w, h, ox, oy) {
    for (const lag of [0, .07]) {
      const p = (t - lag) / .3;
      if (p <= 0 || p >= 1) continue;
      x.strokeStyle = `rgba(255,240,205,${(1 - p) * .8})`;
      x.lineWidth = 2 + 16 * (1 - p);
      x.beginPath();
      x.arc(ox, oy, Math.hypot(w, h) * .75 * easeOut(p), 0, Math.PI * 2);
      x.stroke();
    }
  }

  function drawHits(x, hits, ms) {
    for (const hit of hits) {
      const p = (ms - hit.t) / 300;
      if (p < 0 || p >= 1) continue;
      const len = 14 + 46 * hit.power;
      x.strokeStyle = `rgba(255,232,170,${1 - p})`;
      x.lineWidth = 3.5 * (1 - p) + .5;
      x.lineCap = 'round';
      x.beginPath();
      for (let i = -3; i <= 3; i++) {
        const a = Math.atan2(hit.ny, hit.nx) + i * .42;
        const r0 = len * easeOut(p) * .55;
        const r1 = len * easeOut(p) * (1.1 - Math.abs(i) * .08);
        x.moveTo(hit.x + Math.cos(a) * r0, hit.y + Math.sin(a) * r0);
        x.lineTo(hit.x + Math.cos(a) * r1, hit.y + Math.sin(a) * r1);
      }
      x.stroke();
    }
  }

  function flash() {
    const el = document.createElement('div');
    el.className = 'flash';
    document.body.appendChild(el);
    el.animate([{ opacity: 1 }, { opacity: .85, offset: .12 }, { opacity: 0 }],
      { duration: 650, easing: 'ease-out', fill: 'forwards' }).finished
      .catch(() => {}).then(() => el.remove());
  }

  function stop() {
    cancelAnimationFrame(frame);
    if (canvas) canvas.remove();
    canvas = null;
  }

  /* (ox, oy) : point de détonation. hits : [{ t, x, y, nx, ny, power }] */
  function play(ox, oy, hits) {
    stop();
    sprites = sprites || makeSprites();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas = document.createElement('canvas');
    canvas.className = 'blast';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    document.body.appendChild(canvas);
    const x = canvas.getContext('2d');
    x.scale(dpr, dpr);
    const puffs = makePuffs();
    const start = performance.now();
    flash();
    const tick = (now) => {
      const ms = Math.max(0, now - start);
      const t = ms / DURATION;
      if (t >= 1) { stop(); return; }
      x.clearRect(0, 0, w, h);
      drawCloud(x, puffs, t, w, h, ox, oy);
      drawFireball(x, t, w, h, ox, oy);
      drawWaves(x, t, w, h, ox, oy);
      drawHits(x, hits, ms);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  return { play };
})();
