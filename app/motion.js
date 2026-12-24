'use strict';

/* =========================================================
   Trajets des dés, calculés tous ensemble avant l'animation :
   deux dés ne s'approchent jamais à moins de SPACING, si bien
   qu'ils ne se superposent ni en roulant, ni une fois posés.
   Positions = centres, en pixels ; s = taille d'un dé.
   ========================================================= */

const Motion = (() => {
  const SPACING = 1.66;          // écart minimal des centres, en tailles de dé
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
     de deux. Les dés les plus proches du coin passent en dernier, chacun de son
     côté : les trajets ne se croisent presque pas. */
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

  /* Les dés quittent le tapis vers le coin. */
  function leave(from, s, W, H, seconds) {
    const to = queue(from, s, W, H);
    return follow(from, (i, t) => {
      const e = t ** 2.4;
      return { x: from[i].x + (to[i].x - from[i].x) * e, y: from[i].y + (to[i].y - from[i].y) * e };
    }, seconds, s);
  }

  /* Les dés arrivent du coin et ralentissent jusqu'à leur place. */
  function arrive(spots, s, W, H, box, seconds) {
    const from = queue(spots, s, W, H);
    const rows = Math.max(...from.map((p) => p.row)) + 1;
    return follow(from, (i, t) => {
      const late = .16 * (from[i].row / rows);
      const e = (1 - clamp01((t - late) / (.94 - late))) ** 3;
      return { x: spots[i].x + (from[i].x - spots[i].x) * e, y: spots[i].y + (from[i].y - spots[i].y) * e };
    }, seconds, s, { walls: (b, t) => t > .7 && inside(b, box) });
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
      gap: (t, i, j) => s * (side[i] && side[j] ? SPACING + (1.09 - SPACING) * smooth((t - .6) / .2) : SPACING),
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

  return { SPACING, smooth, leave, arrive, clash, blast };
})();
