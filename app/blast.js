'use strict';

/* =========================================================
   Effet d'explosion, dessiné sur un canvas plein écran placé
   sous les dés : nuage vu de dessus, simulé et rendu dans
   Blender (blender/explosion_*.py), éclair, onde de choc et étincelles
   aux points d'impact sur les bords.
   ========================================================= */

const Blast = (() => {
  const DURATION = 2380; // se dissipe quand les dés se posent
  /* Planche d'images : colonnes, nombre d'images, taille d'une image. */
  const SHEET = { src: 'dice/blast.webp', cols: 10, frames: 50, size: 384 };
  let sheet = null;
  let canvas = null;
  let frame = 0;

  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;

  /* Charge la planche à l'avance, pour qu'elle soit prête à temps. */
  function load() {
    if (sheet) return;
    sheet = new Image();
    sheet.src = SHEET.src;
    sheet.decode().catch(() => { sheet = null; });
  }

  /* Deux images voisines sont fondues ensemble pour un mouvement continu. */
  function drawCloud(x, t, w, h, ox, oy) {
    if (!sheet || !sheet.complete || !sheet.naturalWidth) return;
    const { size, cols } = SHEET;
    const wide = Math.max(w * 1.45, h * .85);      // le nuage déborde de l'écran
    const pos = t * (SHEET.frames - 1);
    const i = Math.floor(pos);
    const fade = 1 - clamp01((t - .66) / .32);
    [[i, 1 - pos + i], [Math.min(i + 1, SHEET.frames - 1), pos - i]].forEach(([k, a], n) => {
      x.globalAlpha = a * fade;
      x.globalCompositeOperation = n ? 'lighter' : 'source-over';
      x.drawImage(sheet, (k % cols) * size, Math.floor(k / cols) * size, size, size,
        ox - wide / 2, oy - wide / 2, wide, wide);
    });
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }

  function drawFireball(x, t, w, h, ox, oy) {
    const k = (1 - clamp01(t / .2)) * .9;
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

  function flash(ox, oy) {
    const el = document.createElement('div');
    el.className = 'flash';
    el.style.setProperty('--x', `${ox + 40}px`);           // .flash déborde de 40 px
    el.style.setProperty('--y', `${oy + 40}px`);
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
    load();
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
    const start = performance.now();
    flash(ox, oy);
    const tick = (now) => {
      const ms = Math.max(0, now - start);
      const t = ms / DURATION;
      if (t >= 1) { stop(); return; }
      x.clearRect(0, 0, w, h);
      drawCloud(x, t, w, h, ox, oy);
      drawFireball(x, t, w, h, ox, oy);
      drawWaves(x, t, w, h, ox, oy);
      drawHits(x, hits, ms);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  return { load, play };
})();
