// The circuit: a closed Catmull-Rom spline through the track's control points, sampled into
// a dense centreline. Every sample knows its position, tangent and curvature, so physics, AI
// and rendering all share one definition of "the track".

import { HALF_WIDTH } from './config.js';

/** Samples per spline segment: the centreline is dense enough that the nearest sample is a good proxy for the road. */
const SAMPLES_PER_SEGMENT = 24;

/** Catmull-Rom interpolation of four control points at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/** Build the sampled centreline for a track definition. */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      xs.push(x);
      ys.push(y);
    }
  }
  const count = xs.length;
  const tx = new Float64Array(count);
  const ty = new Float64Array(count);
  const curve = new Float64Array(count);
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const dx = xs[j] - xs[i];
    const dy = ys[j] - ys[i];
    const d = Math.hypot(dx, dy) || 1;
    tx[i] = dx / d;
    ty[i] = dy / d;
    length += d;
  }
  // Curvature: how sharply the tangent turns per unit of road, smoothed over a few samples.
  for (let i = 0; i < count; i += 1) {
    const a = Math.atan2(ty[(i + 3) % count], tx[(i + 3) % count]);
    const b = Math.atan2(ty[(i - 3 + count) % count], tx[(i - 3 + count) % count]);
    let turn = a - b;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curve[i] = Math.abs(turn) / 6;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i += 1) {
    if (xs[i] < minX) minX = xs[i];
    if (ys[i] < minY) minY = ys[i];
    if (xs[i] > maxX) maxX = xs[i];
    if (ys[i] > maxY) maxY = ys[i];
  }
  return {
    def,
    xs,
    ys,
    tx,
    ty,
    curve,
    count,
    length,
    bounds: { minX, minY, maxX, maxY },
    startSeg: 0,
  };
}

/** The sample index nearest to (x, y), searched in a window around a hint index. */
export function nearestSeg(track, x, y, hint) {
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % track.count) + track.count) % track.count;
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { seg: best, dist: Math.sqrt(bestD) };
}

/** Signed lateral offset of (x, y) from the centreline at sample i (positive = left of travel). */
export function lateralOffset(track, i, x, y) {
  const dx = x - track.xs[i];
  const dy = y - track.ys[i];
  return dx * -track.ty[i] + dy * track.tx[i];
}

/** Is (x, y) on the asphalt at sample i? */
export function onRoad(track, i, x, y) {
  const dx = x - track.xs[i];
  const dy = y - track.ys[i];
  return Math.hypot(dx, dy) <= HALF_WIDTH + 6;
}

/** The sharpest curvature in the next `ahead` samples after i (for braking zones). */
export function maxCurveAhead(track, i, ahead) {
  let m = 0;
  for (let k = 0; k < ahead; k += 1) {
    const c = track.curve[(i + k) % track.count];
    if (c > m) m = c;
  }
  return m;
}

/** Distance along the road from sample a to sample b (forward). */
export function roadDistance(track, a, b) {
  const d = (((b - a) % track.count) + track.count) % track.count;
  return (d / track.count) * track.length;
}
