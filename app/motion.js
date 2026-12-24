'use strict';

/* =========================================================
   Trajets des dés, calculés tous ensemble avant l'animation :
   deux dés ne s'approchent jamais assez pour se superposer,
   ni en roulant, ni une fois posés. Un lancer est une vraie
   simulation : les dés s'arrêtent là où leur élan les mène.
   Positions = centres, en pixels ; s = taille d'un dé.
   ========================================================= */

const Motion = (() => {
  const SPACING = 1.66;          // écart minimal des centres de deux dés qui roulent, en tailles de dé
  const FLAT = 1.46;             // et de deux dés à plat
  const RATE = 240;              // pas de calcul par seconde
  const KEEP = 4;                // un pas sur KEEP devient une image
  const BOUNCE = 0.86;           // vitesse conservée à chaque choc

  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const smooth = (t) => { const c = clamp01(t); return c * c * c * (c * (c * 6 - 15) + 10); };
  const between = (a, b) => a + Math.random() * (b - a);

  /* Simule des corps { x, y, vx, vy, heavy }. À chaque pas : move() les avance,
     puis les contacts les écartent. Renvoie la suite des positions. */
  function simulate(bodies, seconds, { move, gap, walls, onContact }) {
    const steps = Math.ceil((seconds * RATE) / KEEP) * KEEP;
    const dt = seconds / steps;
    const frames = [bodies.map(({ x, y }) => ({ x, y }))];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      move(t, dt);
      const rounds = k === steps ? 80 : 24;
      for (let r = 0; r < rounds; r++) {
        let touched = false;
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i];
            const b = bodies[j];
            const min = gap(t, i, j);
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let d = Math.hypot(dx, dy);
            if (d >= min - .01) continue;
            if (d < .01) { dx = Math.random() - .5; dy = Math.random() - .5; d = Math.hypot(dx, dy); }
            touched = true;
            dx /= d;
            dy /= d;
            const share = a.heavy === b.heavy ? .5 : (a.heavy ? 0 : 1);
            const push = min - d;
            a.x -= dx * push * share;
            a.y -= dy * push * share;
            b.x += dx * push * (1 - share);
            b.y += dy * push * (1 - share);
            if (r === 0 && onContact) onContact(a, b, dx, dy);
          }
        }
        if (walls) bodies.forEach((b) => { touched = walls(b, t, r) || touched; });
        if (!touched) break;
      }
      if (k % KEEP === 0) frames.push(bodies.map(({ x, y }) => ({ x, y })));
    }
    return frames;
  }

  /* File d'attente hors de l'écran, au-delà du coin en bas à droite, par rangs
     de deux. Les dés qui vont le plus loin passent en premier, chacun de son
     côté : la poignée s'ouvre en éventail. */
  function queue(points, s, W, H) {
    const n = Math.hypot(W, H);
    const u = { x: W / n, y: H / n };
    const along = (p) => p.x * u.x + p.y * u.y;
    const across = (p) => -p.x * u.y + p.y * u.x;
    const order = points.map((p, i) => i).sort((i, j) => along(points[j]) - along(points[i]));
    const out = [];
    for (let k = 0; k < order.length; k += 2) {
      const row = order.slice(k, k + 2).sort((i, j) => across(points[i]) - across(points[j]));
      const depth = (1.05 + (k / 2) * SPACING * 1.03) * s;
      row.forEach((i, side) => {
        const off = row.length === 1 ? 0 : (side ? .87 : -.87) * s;
        out[i] = { x: W + u.x * depth - u.y * off, y: H + u.y * depth + u.x * off, row: k / 2 };
      });
    }
    return out;
  }

  /* Suit des trajets prévus, en contournant les autres dés. */
  function follow(from, path, seconds, s, options = {}) {
    const bodies = from.map((p, i) => ({ x: p.x, y: p.y, heavy: options.heavy ? options.heavy(i) : false }));
    let before = from.map((p, i) => path(i, 0));
    return simulate(bodies, seconds, {
      gap: options.gap || (() => SPACING * s),
      walls: options.walls,
      move: (t, dt) => bodies.forEach((b, i) => {
        const goal = path(i, t);
        const pull = Math.min(1, (options.pull ? options.pull(i) : 9) * dt);
        b.x += goal.x - before[i].x + (goal.x - b.x) * pull;
        b.y += goal.y - before[i].y + (goal.y - b.y) * pull;
        before[i] = goal;
      }),
    });
  }

  const inside = (b, box) => {
    const x = Math.max(box.left, Math.min(box.right, b.x));
    const y = Math.max(box.top, Math.min(box.bottom, b.y));
    const moved = Math.abs(x - b.x) + Math.abs(y - b.y) > .01;
    b.x = x;
    b.y = y;
    return moved;
  };

  /* Le tapis s'incline : les dés glissent ensemble, de plus en plus vite, vers
     le coin en bas à droite, jusqu'à sortir de l'écran. */
  function leave(from, s, W, H, seconds) {
    const n = Math.hypot(W, H);
    const far = Math.max(...from.map((p) => Math.min((W + s - p.x) * n / W, (H + s - p.y) * n / H)));
    return follow(from, (i, t) => ({
      x: from[i].x + (W / n) * far * t * t, y: from[i].y + (H / n) * far * t * t,
    }), seconds, s, { gap: () => FLAT * s, pull: () => 0 });
  }

  const FRICTION = 1.55;         // freinage au sol, en hauteurs d'écran par s²
  const GRAVITY = 26;            // en tailles de dé par s²
  const AIR = .36;               // durée moyenne passée en l'air (s)
  const RADIUS = 2 / Math.PI;    // rayon de roulement : 4 côtés par tour
  const LONGEST = 2.1;           // durée maximale d'un lancer (s)

  /* Un essai de lancer. eye : l'œil du joueur, distance : sa hauteur. */
  function toss(targets, s, W, H, box, eye, distance) {
    const mu = FRICTION * H;
    const dt = 1 / RATE;
    const bodies = queue(targets, s, W, H).map((p, i) => {
      const dx = targets[i].x - p.x;
      const dy = targets[i].y - p.y;
      const d = Math.hypot(dx, dy);
      // Élan qui mène à peu près à la cible : un vol sans frottement, puis le roulement.
      const v = mu * (Math.sqrt(AIR * AIR + 2 * d / mu) - AIR) * between(.94, 1.1);
      const a = Math.atan2(dy, dx) + between(-.05, .05);
      return {
        x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        h: between(.5, 1), vh: between(0, 2.5), twist: between(-1, 1), roll: 1, entered: false, stop: 0,
      };
    });
    const frames = [];
    const landings = [];
    const record = () => frames.push(bodies.map((b) => ({
      x: b.x, y: b.y, h: b.h, vx: b.vx, vy: b.vy, spin: b.spin, twist: b.twist,
    })));
    const speedOf = (b) => Math.hypot(b.vx, b.vy) / s;
    const steps = LONGEST * RATE;
    let k = 0;
    for (; k <= steps; k++) {
      let moving = false;
      for (const b of bodies) {
        // Chute et rebonds sur le tapis.
        if (b.h > 0 || b.vh > 0) {
          b.vh -= GRAVITY * dt;
          b.h += b.vh * dt;
          if (b.h <= 0) {
            b.h = 0;
            if (b.vh < -1.2) {
              landings.push(k * dt * 1000);
              // Le coin qui touche dévie un peu le dé.
              const turn = between(-.13, .13);
              const c = Math.cos(turn) * .95;
              const n = Math.sin(turn) * .95;
              [b.vx, b.vy] = [b.vx * c - b.vy * n, b.vx * n + b.vy * c];
              b.vh *= -.42;
            } else b.vh = 0;
          }
        }
        // Frottement, plus fort quand le dé bascule sur sa dernière face.
        const v = Math.hypot(b.vx, b.vy);
        if (b.h === 0 && v > 0) {
          const slow = Math.max(0, v - mu * (v < 2.6 * s ? 1.5 : 1) * dt);
          b.vx *= slow / v;
          b.vy *= slow / v;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (!b.entered) {
          b.entered = b.x < box.right && b.y < box.bottom;
          if (!b.entered && speedOf(b) < 6) {      // retenu à l'entrée : le tapis penche
            b.vx += (b.x > box.right ? -1 : 0) * 3 * mu * dt;
            b.vy += (b.y > box.bottom ? -1 : 0) * 3 * mu * dt;
          }
        }
        const speed = speedOf(b);
        b.spin = clamp01((speed - 2.2) / .9);
        const want = Math.min(1, b.spin * 3);
        b.roll += Math.max(-dt / .05, Math.min(dt / .05, want - b.roll));
        b.spin *= b.roll ** 2;                     // un dé percuté se met à rouler progressivement
        if (speed > 0 || b.h > 0 || !b.entered) { moving = true; b.stop = k; }
      }
      // Contacts, tels que le joueur les voit : un dé plus haut paraît plus gros.
      for (let round = 0; round < 16; round++) {
        let touched = false;
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i];
            const b = bodies[j];
            const ka = distance / (distance - a.h * s);
            const kb = distance / (distance - b.h * s);
            const ra = ka * (FLAT + (SPACING + .05 - FLAT) * a.roll) / 2;
            const rb = kb * (FLAT + (SPACING + .05 - FLAT) * b.roll) / 2;
            let dx = (b.x - eye.x) * kb - (a.x - eye.x) * ka;
            let dy = (b.y - eye.y) * kb - (a.y - eye.y) * ka;
            const d = Math.hypot(dx, dy) || .01;
            const push = (ra + rb) * s - d;
            if (push <= .01) continue;
            touched = true;
            dx /= d;
            dy /= d;
            a.x -= dx * push / 2;
            a.y -= dy * push / 2;
            b.x += dx * push / 2;
            b.y += dy * push / 2;
            const closing = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
            if (closing <= 0) continue;
            const q = closing * (1 + .5) / 2;
            a.vx -= q * dx;
            a.vy -= q * dy;
            b.vx += q * dx;
            b.vy += q * dy;
          }
        }
        for (const b of bodies) {                  // rebords du tapis
          const { x, y } = b;
          const free = b.entered ? box : { left: box.left, top: box.top, right: Infinity, bottom: Infinity };
          if (!inside(b, free)) continue;
          touched = true;
          if (b.x !== x && b.vx * (b.x - x) < 0) { b.vx *= -.5; b.vy *= .85; }
          if (b.y !== y && b.vy * (b.y - y) < 0) { b.vy *= -.5; b.vx *= .85; }
        }
        if (!touched) break;
      }
      if (k % KEEP === 0) record();
      if (!moving && k % KEEP === 0) break;
    }
    const ok = bodies.every((b) => b.entered && b.x <= box.right + 1 && b.y <= box.bottom + 1) && k <= steps;
    return { frames, landings, ok, stops: bodies.map((b) => b.stop / RATE) };
  }

  /* Lance les dés depuis le coin. On garde le premier essai où tous finissent
     sur le tapis, sans traîner. */
  function toTray(count, s, W, H, box, eye, distance) {
    let best = null;
    for (let essay = 0; essay < 60; essay++) {
      const targets = Array.from({ length: count }, () => ({
        x: between(box.left, box.right), y: between(box.top, box.bottom),
      }));
      const run = toss(targets, s, W, H, box, eye, distance);
      if (run.ok) return run;
      if (!best || run.frames.length < best.frames.length) best = run;
    }
    return best;
  }

  /* Orientation d'un dé à chaque image, calculée à rebours depuis la face
     finale : il roule dans le sens où il avance et s'arrête sur la bonne face.
     Matrices 3 × 3 par colonnes, repère de l'écran. */
  function orientations(frames, i, last, s) {
    const dt = KEEP / RATE;
    const n = frames.length;
    const raw = frames.map((f) => {
      const b = f[i];
      const v = Math.hypot(b.vx, b.vy);
      if (!b.spin || v < 1) return [0, 0, 0];
      const w = Math.min(24, Math.max(8, v / (RADIUS * s))) * b.spin;
      return [-b.vy / v * w, b.vx / v * w, b.twist * w * .35];
    });
    // Un choc change l'axe de rotation en quelques images, pas d'un coup.
    const omega = raw.map((_, k) => [0, 1, 2].map((c) => {
      const at = (q) => raw[Math.max(0, Math.min(n - 1, q))][c];
      return raw[k].some(Boolean) ? (at(k - 1) + 2 * at(k) + at(k + 1)) / 4 : 0;
    }));
    const out = new Array(n);
    out[n - 1] = last;
    for (let k = n - 1; k > 0; k--) out[k - 1] = multiply(rotation(omega[k], -dt), out[k]);
    return out;
  }

  function rotation([x, y, z], dt) {
    const w = Math.hypot(x, y, z);
    if (w < 1e-6) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const [a, b, c] = [x / w, y / w, z / w];
    const co = Math.cos(w * dt);
    const si = Math.sin(w * dt);
    const t = 1 - co;
    return [
      t * a * a + co, t * a * b + si * c, t * a * c - si * b,
      t * a * b - si * c, t * b * b + co, t * b * c + si * a,
      t * a * c + si * b, t * b * c - si * a, t * c * c + co,
    ];
  }

  function multiply(a, b) {
    const out = [];
    for (let c = 0; c < 3; c++) {
      for (let l = 0; l < 3; l++) out.push(a[l] * b[3 * c] + a[3 + l] * b[3 * c + 1] + a[6 + l] * b[3 * c + 2]);
    }
    return out;
  }

  /* Deux dés se percutent au point « at » : ils se placent d'abord face à face,
     puis se jettent l'un sur l'autre. Les autres sont écartés du passage. */
  function clash(from, pair, at, s, W, H, seconds) {
    const box = { left: .72 * s, right: W - .72 * s, top: .72 * s, bottom: H - .72 * s };
    const side = { [pair[0]]: -1, [pair[1]]: 1 };
    return follow(from, (i, t) => {
      if (!side[i]) return from[i];
      const e = smooth(t / .56);
      const x = at.x + side[i] * s * (1.15 - .6 * clamp01((t - .62) / .38) ** 2.2);
      return { x: from[i].x + (x - from[i].x) * e, y: from[i].y + (at.y - from[i].y) * e };
    }, seconds, s, {
      pull: (i) => (side[i] ? 30 : 0),
      heavy: (i) => !!side[i],
      gap: (t, i, j) => {
        const wide = FLAT + (SPACING - FLAT) * clamp01(t / .2);     // les deux dés se soulèvent et tournent
        return s * (side[i] && side[j] ? wide + (1.09 - wide) * smooth((t - .6) / .2) : wide);
      },
      walls: (b) => !b.heavy && inside(b, box),
    });
  }

  /* Répartit les places entre les dés en évitant les croisements. */
  function assign(bodies, spots) {
    const pick = bodies.map((b, i) => i);
    const cost = (i, k) => (bodies[i].x - spots[k].x) ** 2 + (bodies[i].y - spots[k].y) ** 2;
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < pick.length; i++) {
        for (let j = i + 1; j < pick.length; j++) {
          if (cost(i, pick[j]) + cost(j, pick[i]) < cost(i, pick[i]) + cost(j, pick[j]) - 1e-6) {
            [pick[i], pick[j]] = [pick[j], pick[i]];
            again = true;
          }
        }
      }
    }
    return pick;
  }

  /* Tout saute : rebonds sur les bords de l'écran et entre dés, puis retour
     sur le tapis (box). Renvoie aussi les chocs contre les bords. */
  function blast(from, at, spots, s, W, H, box, seconds) {
    const speed = 2.5 * Math.max(W, H);
    const half = .72 * s;
    const bodies = from.map((p) => {
      const a = Math.atan2(p.y - at.y, p.x - at.x) + between(-.3, .3);
      const v = speed * between(.85, 1.15);
      return { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, heavy: false };
    });
    const hits = [];
    let pick = null;
    const near = from.map((p, i) => from.map((q, j) => (i === j ? 0 : Math.hypot(p.x - q.x, p.y - q.y) / s)));
    const frames = simulate(bodies, seconds, {
      // Les deux dés collés au départ s'écartent sous l'éclair.
      gap: (t, i, j) => s * Math.min(SPACING, near[i][j] + (SPACING - near[i][j]) * clamp01(t * seconds / .07)),
      move: (t, dt) => {
        if (t > .5 && !pick) pick = assign(bodies, spots);
        const home = pick ? smooth((t - .5) / .22) : 0;
        bodies.forEach((b, i) => {
          const drag = Math.exp(-.3 * dt);
          b.vx *= drag;
          b.vy *= drag;
          if (home > 0) {
            const g = spots[pick[i]];
            const mix = 1 - (1 - home) ** (dt * 60);
            b.vx += ((g.x - b.x) * 6.5 - b.vx) * mix;
            b.vy += ((g.y - b.y) * 6.5 - b.vy) * mix;
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        });
      },
      onContact: (a, b, nx, ny) => {
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing <= 0) return;
        const p = closing * (1 + BOUNCE) / 2;
        a.vx -= p * nx;
        a.vy -= p * ny;
        b.vx += p * nx;
        b.vy += p * ny;
      },
      walls: (b, t, r) => {
        const k = smooth((t - .56) / .3);
        const edge = {
          left: half + (box.left - half) * k, right: W - half + (box.right - W + half) * k,
          top: half + (box.top - half) * k, bottom: H - half + (box.bottom - H + half) * k,
        };
        for (const [out, nx, ny] of [[b.x < edge.left, 1, 0], [b.x > edge.right, -1, 0], [b.y < edge.top, 0, 1], [b.y > edge.bottom, 0, -1]]) {
          const v = b.vx * nx + b.vy * ny;
          if (!out || v >= 0) continue;
          if (k === 0 && r === 0 && -v > speed * .12) {
            hits.push({
              t: t * seconds * 1000, nx, ny, power: clamp01(-v / speed),
              x: nx ? (nx > 0 ? 0 : W) : b.x, y: ny ? (ny > 0 ? 0 : H) : b.y,
            });
          }
          b.vx -= (1 + BOUNCE) * v * nx;
          b.vy -= (1 + BOUNCE) * v * ny;
        }
        return inside(b, edge);
      },
    });
    return { frames, hits };
  }

  return { SPACING, FRAME: KEEP / RATE * 1000, smooth, leave, toTray, orientations, rotation, multiply, clash, blast };
})();
