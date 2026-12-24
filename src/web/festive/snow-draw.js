// Drawing the snow on a canvas: the layer on the box, balls and snowmen, splats, loose crumbs and falling flakes.
// Drawing only; the physics is in snow-sim.js. Colours arrive from the --snow-* variables (styles/tokens.css), so the
// light and dark looks differ only in values.
import { PACK, SPACING } from './snow-sim.js';

const NAMES = ['fill', 'shade', 'edge', 'light', 'shadow', 'flake', 'flake-alpha', 'edge-alpha', 'carrot', 'carrot-shade', 'coal', 'scarf', 'scarf-shade', 'twig'];

export function readColours(root = document.documentElement) {
  const style = getComputedStyle(root);
  const c = Object.fromEntries(NAMES.map((n) => [n.replace(/-(\w)/g, (_, l) => l.toUpperCase()), style.getPropertyValue(`--snow-${n}`).trim()]));
  // A soft patch must fade to its own colour with no opacity: fading to "transparent" goes by way of grey, which
  // looks like dirt on white snow. The snow colours are six-figure ones, so two noughts make them clear.
  c.shadeClear = `${c.shade}00`; c.lightClear = `${c.light}00`;
  return c;
}

const TAU = Math.PI * 2;
// The same "random" number for the same place every time, so grain and sparkle do not shimmer between frames.
const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Soft uneven noise from 0 to 1: two lengths of lump, so no scallop repeats. */
function wobble(i) {
  const at = (step) => { const n = Math.floor(i / step), t = i / step - n, k = t * t * (3 - 2 * t); return hash(n + step) * (1 - k) + hash(n + 1 + step) * k; };
  return at(6) * 0.75 + at(11) * 0.25;
}

/** A smooth line through the points, continuing the current path. */
function through(ctx, points) {
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], [nx, ny] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.lineTo(...points.at(-1));
}

/** The layer on the box. `at` is the box's place on the canvas; `thin` keeps it to a few pixels. */
export function drawLying(ctx, sim, at, c, thin = false) {
  const runs = [];
  let run = null;
  for (let i = 0; i < sim.h.length; i++) {
    const x = i * SPACING;
    // Drawn a little rounder than it is measured, so a pushed-up heap has no sharp point.
    let h = (sim.h[Math.max(0, i - 2)] + 2 * sim.h[Math.max(0, i - 1)] + 3 * sim.h[i] + 2 * sim.h[Math.min(sim.h.length - 1, i + 1)] + sim.h[Math.min(sim.h.length - 1, i + 2)]) / 9;
    if (thin) h = Math.min(6, h);
    if (h < 0.7) { run = null; continue; }
    if (!run) { run = []; runs.push(run); }
    run.push({ i, x: at.left + x, h, floor: at.top + sim.drop(x) });
  }
  for (const part of runs) {
    if (part.length < 2) continue;
    const first = part[0], last = part.at(-1);
    const top = part.map((p) => [p.x, p.floor - p.h]);
    // Underneath it hangs a little over the box's edge, unevenly, and never more than 4 px.
    const under = part.map((p) => [p.x, p.floor + (1.1 + 2.4 * wobble(p.i)) * clamp((p.h - 0.6) / 4, 0, 1)]).reverse();
    const shape = new Path2D();
    shape.moveTo(first.x - 1.5, first.floor);
    shape.quadraticCurveTo(first.x - 1, first.floor - first.h * 0.8, ...top[0]);
    through(shape, top);
    shape.quadraticCurveTo(last.x + 1.5, last.floor - last.h * 0.6, last.x + 1.5, last.floor);
    shape.lineTo(...under[0]);
    through(shape, under);
    shape.closePath();
    let high = Infinity, low = -Infinity;
    for (const p of part) { high = Math.min(high, p.floor - p.h); low = Math.max(low, p.floor); }

    ctx.save();
    ctx.shadowColor = c.shadow; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.5;
    const body = ctx.createLinearGradient(0, high, 0, low + 4);
    body.addColorStop(0, c.light); body.addColorStop(0.35, c.fill); body.addColorStop(0.68, c.fill); body.addColorStop(1, c.shade);
    ctx.fillStyle = body;
    ctx.fill(shape);
    ctx.restore();

    ctx.save();
    ctx.clip(shape);
    // A cool shade gathered underneath, following the box, and very soft hollows that give the surface some depth.
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(part[0].x, part[0].floor + 3); through(ctx, part.map((p) => [p.x, p.floor + 3]));
    ctx.strokeStyle = c.shade; ctx.globalAlpha = 0.28; ctx.lineWidth = 8; ctx.stroke(); ctx.globalAlpha = 0.35; ctx.lineWidth = 4; ctx.stroke();
    for (const p of part) {
      if (hash(p.i * 7) < 0.93 || p.h < 7) continue;
      const rx = 14 + hash(p.i + 2) * 16, ry = p.h * 0.45, x = p.x + hash(p.i) * 12 - 6, y = p.floor - p.h * 0.18;
      ctx.save(); ctx.translate(x, y); ctx.scale(rx / ry, 1);
      const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      soft.addColorStop(0, c.shade); soft.addColorStop(1, c.shadeClear);
      ctx.globalAlpha = 0.28; ctx.fillStyle = soft; ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
      ctx.restore();
    }
    // Light along the top.
    ctx.globalAlpha = 0.95; ctx.strokeStyle = c.light; ctx.lineWidth = 3;
    // Only where it is deep enough to catch any: a scraped film is not outlined.
    for (let from = 0, k = 0; k <= part.length; k++) {
      if (k < part.length && part[k].h > 3) continue;
      if (k - from > 1) { ctx.beginPath(); ctx.moveTo(top[from][0], top[from][1] + 1); through(ctx, top.slice(from, k).map(([x, y]) => [x, y + 1])); ctx.stroke(); }
      from = k + 1;
    }
    // Grain, and here and there a glint.
    ctx.fillStyle = c.light;
    for (const p of part) {
      for (let k = 0; k < 2; k++) {
        const s = hash(p.i * 3 + k);
        if (p.h < 3) continue;
        ctx.globalAlpha = 0.35 + hash(p.i + k * 7) * 0.5;
        ctx.fillRect(p.x + s * SPACING, p.floor - p.h * (0.1 + hash(p.i * 5 + k) * 0.75), 1, 1);
      }
      if (hash(p.i * 17) > 0.94 && p.h > 5) { ctx.globalAlpha = 1; spark(ctx, p.x, p.floor - p.h * (0.35 + hash(p.i * 13) * 0.4), 2.2); }
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = Number(c.edgeAlpha) || 0;
    ctx.strokeStyle = c.edge; ctx.lineWidth = 1; ctx.stroke(shape);
    ctx.restore();
  }
}

function spark(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/** The lumpy outline of a ball, turning with it. */
function lumpy(ctx, r, angle) {
  ctx.beginPath();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, turned = a - angle;
    const k = 1 + 0.028 * Math.sin(turned * 3 + 1) + 0.022 * Math.sin(turned * 5 + 4) + (r > 9 ? 0.012 * Math.sin(turned * 9) : 0);
    const x = Math.cos(a) * r * k, y = Math.sin(a) * r * k;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

export function drawBall(ctx, b, at, c) {
  const x = at.left + b.x, y = at.top + b.y, r = b.r;
  ctx.save();
  ctx.translate(x, y);
  // A held or flying ball is drawn out a little along its way.
  const speed = Math.hypot(b.vx, b.vy), stretch = b.state === 'ground' ? 0 : Math.min(0.2, speed / 7000);
  if (stretch > 0.01) { const a = Math.atan2(b.vy, b.vx); ctx.rotate(a); ctx.scale(1 + stretch, 1 - stretch * 0.6); ctx.rotate(-a); }
  lumpy(ctx, r, b.angle);
  ctx.save();
  ctx.shadowColor = c.shadow; ctx.shadowBlur = b.state === 'ground' ? 6 : 10; ctx.shadowOffsetY = b.state === 'ground' ? 2 : 5;
  const round = ctx.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.05, -r * 0.05, -r * 0.08, r * 1.12);
  round.addColorStop(0, c.light); round.addColorStop(0.45, c.fill); round.addColorStop(1, c.shade);
  ctx.fillStyle = round;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.clip();
  // Soft dents and a few packed flecks that go round as it rolls.
  for (let i = 0; i < 3 + Math.floor(r / 6); i++) {
    const a = hash(b.id * 31 + i) * TAU + b.angle, d = (0.25 + Math.sqrt(hash(b.id + i * 13)) * 0.65) * r;
    const px = Math.cos(a) * d, py = Math.sin(a) * d, pr = r * (0.16 + hash(i * 7 + b.id) * 0.16);
    const dent = ctx.createRadialGradient(px, py, 0, px, py, pr);
    dent.addColorStop(0, c.shade); dent.addColorStop(1, c.shadeClear);
    ctx.globalAlpha = 0.3; ctx.fillStyle = dent;
    ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = c.light;
  for (let i = 0; i < r; i++) {
    const a = hash(b.id * 7 + i * 3) * TAU + b.angle, d = Math.sqrt(hash(b.id * 3 + i)) * r * 0.9;
    ctx.globalAlpha = 0.35 + hash(i + b.id) * 0.5;
    ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.2, 1.2);
  }
  ctx.restore();
  ctx.globalAlpha = Number(c.edgeAlpha) || 0;
  ctx.strokeStyle = c.edge; ctx.lineWidth = 1; lumpy(ctx, r, b.angle); ctx.stroke();
  ctx.restore();
}

/** Face, arms, scarf and hat for two or three balls standing on one another. `look` is the pointer on the canvas. */
export function drawSnowman(ctx, stack, at, c, look) {
  const head = stack.at(-1), chest = stack.at(-2), x = at.left + head.x, y = at.top + head.y, r = head.r;
  const toward = look ? { x: clamp((look.x - x) / 120, -1, 1), y: clamp((look.y - y) / 120, -1, 1) } : { x: 0, y: 0 };
  const shift = Math.min(2, r * 0.18), ox = x + toward.x * shift, oy = y + toward.y * shift * 0.7;

  // Twig arms from the ball under the head (the middle one of three).
  const arms = chest, ax = at.left + arms.x, ay = at.top + arms.y, ar = arms.r;
  ctx.save();
  ctx.strokeStyle = c.twig; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = clamp(ar * 0.11, 1.3, 2.4);
  for (const side of [-1, 1]) {
    const sx = ax + side * ar * 0.82, sy = ay - ar * 0.1, ex = sx + side * ar * 0.95, ey = sy - ar * 0.55;
    const mx = sx + side * ar * 0.5, my = sy - ar * 0.22;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey);
    ctx.moveTo(mx, my); ctx.lineTo(mx + side * ar * 0.34, my + ar * 0.06);
    ctx.moveTo((mx + ex) / 2, (my + ey) / 2); ctx.lineTo((mx + ex) / 2 + side * ar * 0.02, ey - ar * 0.14);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  // Buttons down the front.
  ctx.fillStyle = c.coal;
  for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(ax, ay - ar * 0.12 + i * ar * 0.42, clamp(ar * 0.09, 1, 2), 0, TAU); ctx.fill(); }

  if (stack.length >= 3) {
    // A scarf round the neck in Ember's orange, one end hanging.
    const ny = y + r * 0.82, w = r * 0.88, t = clamp(r * 0.38, 3, 6.5);
    ctx.fillStyle = c.scarf; ctx.strokeStyle = c.scarf; ctx.lineCap = 'round';
    ctx.lineWidth = t;
    ctx.beginPath(); ctx.moveTo(x - w, ny - t * 0.35); ctx.quadraticCurveTo(x, ny + t * 0.75, x + w, ny - t * 0.35); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + r * 0.32, ny); ctx.quadraticCurveTo(x + r * 0.75, ny + r * 0.45, x + r * 0.6, ny + r * 0.95);
    ctx.lineTo(x + r * 0.6 - t * 0.9, ny + r * 0.9); ctx.quadraticCurveTo(x + r * 0.35 - t * 0.3, ny + r * 0.4, x + r * 0.1, ny + t * 0.25); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.scarfShade; ctx.lineWidth = Math.max(1, t * 0.22);
    ctx.beginPath(); ctx.moveTo(x - w * 0.95, ny - t * 0.1); ctx.quadraticCurveTo(x, ny + t * 1.1, x + w * 0.95, ny - t * 0.1); ctx.stroke();
  }

  // Coal eyes and a little smile.
  ctx.fillStyle = c.coal;
  const eye = clamp(r * 0.13, 1.2, 2.6);
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(ox + side * r * 0.32, oy - r * 0.18, eye, 0, TAU); ctx.fill(); }
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(ox + i * r * 0.16, oy + r * 0.45 - Math.abs(i) * r * 0.055, eye * 0.45, 0, TAU); ctx.fill(); }
  // A carrot nose, pointing the way it looks.
  const dir = toward.x < -0.05 ? -1 : 1, len = r * (0.45 + Math.abs(toward.x) * 0.3), ny2 = oy + r * 0.08, thick = clamp(r * 0.14, 1.4, 3);
  ctx.fillStyle = c.carrot;
  ctx.beginPath(); ctx.moveTo(ox, ny2 - thick); ctx.quadraticCurveTo(ox + dir * len * 0.6, ny2 - thick * 0.6, ox + dir * len, ny2 + thick * 0.6 + toward.y * 2); ctx.quadraticCurveTo(ox + dir * len * 0.4, ny2 + thick, ox, ny2 + thick); ctx.arc(ox, ny2, thick, Math.PI / 2, -Math.PI / 2, dir < 0); ctx.fill();
  ctx.strokeStyle = c.carrotShade; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(ox + dir * len * 0.3, ny2 - thick * 0.6); ctx.lineTo(ox + dir * len * 0.38, ny2 + thick * 0.1); ctx.moveTo(ox + dir * len * 0.58, ny2); ctx.lineTo(ox + dir * len * 0.63, ny2 + thick * 0.7); ctx.stroke();

  if (stack.length >= 3) {
    // A small bobble hat.
    const by = y - r * 0.72, w = r * 0.78;
    ctx.translate(x, by); ctx.rotate(-0.12);
    ctx.fillStyle = c.scarf;
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-w * 0.95, -r * 0.95, w * 0.95, -r * 0.95, w, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.scarfShade; ctx.lineWidth = clamp(r * 0.26, 2.5, 5); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(0, r * 0.1, w, 0); ctx.stroke();
    ctx.fillStyle = c.light; ctx.strokeStyle = c.edge; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, -r * 0.74, clamp(r * 0.25, 2.5, 5), 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.stroke();
  }
  ctx.restore();
}

/** A ball flattened against the window's edge: it hits, squashes out past its size, settles, drips and fades. */
export function drawSplat(ctx, s, bounds, at, c) {
  const flat = s.edge === 'left' || s.edge === 'right';
  const x = at.left + (flat ? bounds[s.edge] : bounds.left + s.along), y = at.top + (flat ? bounds.top + s.along : bounds[s.edge]);
  const t = Math.min(1, s.age / 0.12), k = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // past its size, then back
  const fade = clamp(6 - s.age, 0, 1), r = s.r;
  ctx.save();
  ctx.globalAlpha = fade;

  // Drips first, so they run out from under the blob.
  for (const d of s.drips) {
    if (d.y <= 0.5) continue;
    const inward = s.edge === 'left' ? 1 : s.edge === 'right' ? -1 : 0;
    const dx = flat ? x + inward * (d.r + 1 + Math.abs(d.off) * 0.35) : x + d.off;
    const from = flat ? y + d.off + r * 0.2 : y + r * 0.3;
    ctx.strokeStyle = c.fill; ctx.lineCap = 'round'; ctx.lineWidth = d.r * 1.1;
    ctx.beginPath(); ctx.moveTo(dx, from); ctx.lineTo(dx, from + d.y); ctx.stroke();
    ctx.fillStyle = c.fill; ctx.beginPath(); ctx.arc(dx, from + d.y, d.r, 0, TAU); ctx.fill();
    ctx.globalAlpha = fade * (Number(c.edgeAlpha) || 0); ctx.strokeStyle = c.edge; ctx.lineWidth = 0.8; ctx.stroke(); ctx.globalAlpha = fade;
  }

  ctx.translate(x, y);
  ctx.rotate({ left: 0, right: Math.PI, top: Math.PI / 2, bottom: -Math.PI / 2 }[s.edge]);
  // x now points into the page; the blob is pressed flat that way and spread along the edge.
  ctx.scale(k * (s.star ? 0.66 : 0.55), k);
  const star = new Path2D();
  const n = s.lobes.length;
  const spot = (a, len) => [Math.cos(a) * r * len, Math.sin(a) * r * len];
  const dip = (i) => { const a = s.lobes[i].a, b = s.lobes[(i + 1) % n].a + (i === n - 1 ? TAU : 0); return spot((a + b) / 2, s.star ? 0.68 : 0.88); };
  star.moveTo(...dip(n - 1));
  s.lobes.forEach((lobe, i) => {
    const wide = (TAU / n) * 0.5;
    // Out to a rounded tip and back down into the dip.
    star.bezierCurveTo(...spot(lobe.a - wide * 0.45, 0.72), ...spot(lobe.a - wide * 0.55, lobe.len * 1.08), ...spot(lobe.a, lobe.len * 1.08));
    star.bezierCurveTo(...spot(lobe.a + wide * 0.55, lobe.len * 1.08), ...spot(lobe.a + wide * 0.45, 0.72), ...dip(i));
  });
  star.closePath();
  // Packed snow, not paint: clumps of every size all round the rim break its smooth line, and loose bits lie beyond it.
  const lump = (a, len, pr) => { const [px, py] = spot(a, len); star.moveTo(px + pr, py); star.arc(px, py, pr, 0, TAU); };
  s.lobes.forEach((lobe, i) => {
    const at2 = i * 9 + s.along;
    for (let j = 0; j < 9; j++) lump(lobe.a + (hash(at2 + j) - 0.5) * (TAU / n), (s.star ? 0.66 : 0.72) + hash(at2 + j * 5) * (s.star ? 0.42 : 0.2), r * (0.05 + hash(at2 + j * 3) * 0.1));
    if (lobe.dot) for (let j = 0; j < 3; j++) lump(lobe.a + (hash(at2 + j * 11) - 0.5) * 0.5, lobe.len * 0.9 + (lobe.dot - 0.9) * (0.35 + hash(at2 + j * 2) * 0.65), Math.max(0.8, r * (0.02 + hash(at2 + j * 7) * 0.045)));
  });
  // The edge goes on first and twice as wide, so the fill covers its inner half: only the outside of the whole shape is
  // lined, not each clump.
  ctx.globalAlpha = fade * (Number(c.edgeAlpha) || 0); ctx.strokeStyle = c.edge; ctx.lineWidth = 2.6; ctx.stroke(star);
  ctx.globalAlpha = fade;
  ctx.shadowColor = c.shadow; ctx.shadowBlur = 8;
  const body = ctx.createRadialGradient(r * 0.15, -r * 0.2, 0, 0, 0, r * 1.5);
  body.addColorStop(0, c.light); body.addColorStop(0.4, c.fill); body.addColorStop(1, c.shade);
  ctx.fillStyle = body;
  ctx.fill(star);
  ctx.shadowColor = 'transparent';
  // Soft heaps in the middle, where it struck, and a grain over the whole of it.
  ctx.clip(star);
  for (let i = 0; i < 6; i++) {
    const [px, py] = spot(i * 1.37 + s.along, 0.1 + hash(i + s.along) * 0.4), pr = r * (0.2 + hash(i * 3 + s.along) * 0.18);
    for (const [colour, clear, dx, dy] of [[c.shade, c.shadeClear, 0.18, 0.25], [c.light, c.lightClear, -0.12, -0.15]]) {
      const soft = ctx.createRadialGradient(px + pr * dx, py + pr * dy, 0, px + pr * dx, py + pr * dy, pr);
      soft.addColorStop(0, colour); soft.addColorStop(1, clear);
      ctx.globalAlpha = fade * 0.6; ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(px + pr * dx, py + pr * dy, pr, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = fade * 0.8; ctx.fillStyle = c.shade;
  for (let i = 0; i < r * 1.5; i++) { const [px, py] = spot(hash(i * 2 + s.along) * TAU, Math.sqrt(hash(i + s.along * 3)) * 1.1); ctx.fillRect(px, py, 1.4, 1.4); }
  ctx.restore();
}

export function drawBits(ctx, bits, at, c) {
  ctx.save();
  for (const p of bits) {
    const left = 1 - p.age / p.life;
    ctx.globalAlpha = Math.min(1, left * 2);
    ctx.fillStyle = c.fill;
    ctx.beginPath(); ctx.arc(at.left + p.x, at.top + p.y, p.r * (0.6 + left * 0.4), 0, TAU); ctx.fill();
    if (Number(c.edgeAlpha) > 0 && p.r > 1.4) { ctx.globalAlpha *= Number(c.edgeAlpha); ctx.strokeStyle = c.edge; ctx.lineWidth = 0.8; ctx.stroke(); }
  }
  ctx.restore();
}

/** The snow gathering ahead of the pointer before it is a ball. */
export function drawPlough(ctx, sim, at, c) {
  const p = sim.plough();
  if (!p || p.area < 8) return;
  const r = Math.sqrt(p.area / PACK / Math.PI), x = at.left + p.x, y = at.top + sim.surface(p.x) - r * 0.45;
  drawBall(ctx, { id: 3, x: x - at.left, y: y - at.top, r: r * 1.05, angle: p.x / 12, vx: 0, vy: 0, state: 'ground' }, at, c);
}

/** Everything in front of the page. Returns nothing; the caller clears. */
export function drawFront(ctx, sim, at, c, { look = null, thin = false } = {}) {
  drawLying(ctx, sim, at, c, thin);
  if (thin) return;
  drawPlough(ctx, sim, at, c);
  for (const b of sim.balls) drawBall(ctx, b, at, c);
  for (const b of sim.balls) {
    if (b.state !== 'ground' || b.on || !sim.above(b)) continue;
    drawSnowman(ctx, sim.stackOf(b), at, c, look);
  }
  for (const s of sim.splats) drawSplat(ctx, s, sim.bounds, at, c);
  drawBits(ctx, sim.bits, at, c);
}

/** One soft flake and one crystal, drawn once and stamped for every flake: cheap, and soft at any size. */
export function flakeSprites(c, { rim = false } = {}) {
  // On a desktop the wallpaper may be white: a faint darker rim keeps a white flake in sight there, and hardly shows on dark.
  const RIM = 'rgba(46,70,118,.75)';
  const make = (draw) => { const s = document.createElement('canvas'); s.width = s.height = 32; const g = s.getContext('2d'); g.translate(16, 16); draw(g); return s; };
  const soft = make((g) => {
    g.fillStyle = c.flake;
    if (rim) { g.strokeStyle = RIM; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.stroke(); }
    g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
    g.globalAlpha = 0.28; g.beginPath(); g.arc(0, 0, 12.5, 0, TAU); g.fill();
  });
  const crystal = make((g) => {
    g.lineCap = 'round';
    for (const [colour, width] of [...(rim ? [[RIM, 5.5]] : []), [c.flake, 2.6]]) {
      g.strokeStyle = colour; g.lineWidth = width;
      for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -14); g.moveTo(0, -8); g.lineTo(-4.5, -12.5); g.moveTo(0, -8); g.lineTo(4.5, -12.5); g.stroke(); }
    }
  });
  return { soft, crystal };
}

/** `words` is where a column of reading is: { from, to }. */
export function drawFlakes(ctx, sky, sprites, c, words = null) {
  const base = Number(c.flakeAlpha) || 0.6;
  for (const f of sky.flakes) {
    ctx.globalAlpha = base * [0.55, 0.78, 1][f.depth] * (words ? 1 - 0.62 * clamp(Math.min(f.x - words.from, words.to - f.x) / 40 + 1, 0, 1) : 1);
    const size = f.crystal ? f.r * 3.6 : f.r * 3.1;
    if (f.crystal) {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.turn);
      ctx.drawImage(sprites.crystal, -size / 2, -size / 2, size, size);
      ctx.restore();
    } else ctx.drawImage(sprites.soft, f.x - size / 2, f.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}
