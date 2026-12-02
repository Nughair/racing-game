// Rendering: everything the player sees. The world is drawn in world coordinates under a
// camera (following the player, or zoomed out to show the whole track for the cover shot);
// the HUD is drawn in screen coordinates, off the road. All drawing is plain canvas 2D.

import { HALF_WIDTH, KMH, LAPS, PALETTE, VIEW } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_CAR = 'car';
export const SCREEN_TRACK = 'track';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';
export const SCREEN_PAUSED = 'paused';

/** Where the hairpin is: the sample with the sharpest curvature (for braking chevrons). */
function hairpinSeg(track) {
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < track.count; i += 1) {
    if (track.curve[i] > bestC) {
      bestC = track.curve[i];
      best = i;
    }
  }
  return best;
}

/** Harbour props placed away from the road: containers, cranes, dock lights. Built once per track. */
function buildProps(track) {
  const rng = createRandom(7);
  const props = [];
  const { minX, minY, maxX, maxY } = track.bounds;
  const pad = 160;
  for (let tries = 0; tries < 260 && props.length < 46; tries += 1) {
    const x = minX - pad + rng() * (maxX - minX + pad * 2);
    const y = minY - pad + rng() * (maxY - minY + pad * 2);
    let far = Infinity;
    for (let i = 0; i < track.count; i += 6) {
      const dx = track.xs[i] - x;
      const dy = track.ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < far) far = d;
    }
    if (Math.sqrt(far) < HALF_WIDTH + 90) continue;
    const kind = rng();
    if (kind < 0.55) props.push({ kind: 'container', x, y, w: 70 + rng() * 40, h: 26, rot: rng() * Math.PI, c: Math.floor(rng() * 3) });
    else if (kind < 0.8) props.push({ kind: 'crane', x, y, h: 120 + rng() * 80, rot: rng() * Math.PI });
    else props.push({ kind: 'light', x, y, r: 3 + rng() * 2 });
  }
  return props;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.scale(dpr, dpr);
  let props = null;
  let propsTrack = null;
  let hairpin = 0;

  function ensureProps(track) {
    if (propsTrack !== track) {
      propsTrack = track;
      props = buildProps(track);
      hairpin = hairpinSeg(track);
    }
  }

  function pathOf(track) {
    ctx.beginPath();
    ctx.moveTo(track.xs[0], track.ys[0]);
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.xs[i], track.ys[i]);
    ctx.closePath();
  }

  function drawWater(ctx2, track, palette) {
    const { minX, minY, maxX, maxY } = track.bounds;
    ctx2.fillStyle = palette.water;
    ctx2.fillRect(minX - 500, minY - 500, maxX - minX + 1000, maxY - minY + 1000);
    // Moon-glint streaks on the water.
    ctx2.strokeStyle = palette.waterLine;
    ctx2.lineWidth = 2;
    ctx2.globalAlpha = 0.5;
    for (let i = 0; i < 26; i += 1) {
      const y = minY - 320 + i * 90;
      const x0 = minX - 420 + ((i * 173) % 300);
      ctx2.beginPath();
      ctx2.moveTo(x0, y);
      ctx2.lineTo(x0 + 120 + (i % 5) * 40, y);
      ctx2.stroke();
    }
    ctx2.globalAlpha = 1;
    // Landmass: the ground the circuit sits on.
    ctx2.fillStyle = palette.ground;
    roundRect(ctx2, minX - 260, minY - 260, maxX - minX + 520, maxY - minY + 520, 180);
    ctx2.fill();
  }

  function drawProps(ctx2, track, palette) {
    for (const p of props) {
      if (p.kind === 'container') {
        ctx2.save();
        ctx2.translate(p.x, p.y);
        ctx2.rotate(p.rot);
        ctx2.fillStyle = [palette.containerA, palette.containerB, palette.containerC][p.c];
        ctx2.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx2.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx2.lineWidth = 2;
        for (let k = -2; k <= 2; k += 1) {
          ctx2.beginPath();
          ctx2.moveTo((k * p.w) / 5, -p.h / 2);
          ctx2.lineTo((k * p.w) / 5, p.h / 2);
          ctx2.stroke();
        }
        ctx2.restore();
      } else if (p.kind === 'crane') {
        ctx2.save();
        ctx2.translate(p.x, p.y);
        ctx2.rotate(p.rot);
        ctx2.strokeStyle = '#0c1118';
        ctx2.lineWidth = 7;
        ctx2.beginPath();
        ctx2.moveTo(0, 0);
        ctx2.lineTo(0, -p.h);
        ctx2.moveTo(0, -p.h);
        ctx2.lineTo(p.h * 0.7, -p.h + 14);
        ctx2.moveTo(0, -p.h);
        ctx2.lineTo(-p.h * 0.4, -p.h + 10);
        ctx2.stroke();
        ctx2.fillStyle = palette.glow;
        ctx2.beginPath();
        ctx2.arc(p.h * 0.7, -p.h + 14, 4, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.restore();
      } else {
        ctx2.fillStyle = palette.glow;
        ctx2.globalAlpha = 0.85;
        ctx2.beginPath();
        ctx2.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.globalAlpha = 1;
      }
    }
  }

  function drawTrack(ctx2, track, palette) {
    // Edge line first (wider), then asphalt, then centre dashes.
    ctx2.lineJoin = 'round';
    ctx2.lineCap = 'round';
    ctx2.strokeStyle = palette.edge;
    ctx2.lineWidth = HALF_WIDTH * 2 + 10;
    pathOf(track);
    ctx2.stroke();
    ctx2.strokeStyle = palette.asphalt;
    ctx2.lineWidth = HALF_WIDTH * 2;
    pathOf(track);
    ctx2.stroke();
    ctx2.strokeStyle = palette.dash;
    ctx2.lineWidth = 4;
    ctx2.setLineDash([26, 34]);
    pathOf(track);
    ctx2.stroke();
    ctx2.setLineDash([]);
    // Braking-zone chevrons before the hairpin: red/white bars across the road.
    for (let k = 0; k < 5; k += 1) {
      const seg = (hairpin - 34 - k * 12 + track.count * 2) % track.count;
      const x = track.xs[seg];
      const y = track.ys[seg];
      const nx = -track.ty[seg];
      const ny = track.tx[seg];
      ctx2.strokeStyle = k % 2 === 0 ? '#ff3838' : '#f5f6fa';
      ctx2.lineWidth = 7;
      ctx2.beginPath();
      ctx2.moveTo(x - nx * (HALF_WIDTH - 8), y - ny * (HALF_WIDTH - 8));
      ctx2.lineTo(x + nx * (HALF_WIDTH - 8), y + ny * (HALF_WIDTH - 8));
      ctx2.stroke();
    }
    // Start/finish gantry: checkered line across the road at sample 0, plus posts and banner.
    const gx = track.xs[0];
    const gy = track.ys[0];
    const gnx = -track.ty[0];
    const gny = track.tx[0];
    for (let k = -6; k < 6; k += 1) {
      ctx2.fillStyle = (k + 12) % 2 === 0 ? '#111111' : '#f5f6fa';
      const cx = gx + gnx * k * 10;
      const cy = gy + gny * k * 10;
      ctx2.save();
      ctx2.translate(cx, cy);
      ctx2.rotate(Math.atan2(track.ty[0], track.tx[0]));
      ctx2.fillRect(-7, -7, 14, 14);
      ctx2.restore();
    }
    ctx2.fillStyle = palette.gantry;
    ctx2.fillRect(gx - gnx * (HALF_WIDTH + 26) - 6, gy - gny * (HALF_WIDTH + 26) - 6, 12, 12);
    ctx2.fillRect(gx + gnx * (HALF_WIDTH + 26) - 6, gy + gny * (HALF_WIDTH + 26) - 6, 12, 12);
  }

  function drawCar(ctx2, car, isPlayer, time) {
    ctx2.save();
    ctx2.translate(car.x, car.y);
    // Soft shadow.
    ctx2.fillStyle = 'rgba(0,0,0,0.35)';
    ctx2.beginPath();
    ctx2.ellipse(3, 5, CAR_LENGTH * 0.62, CAR_WIDTH * 0.62, car.angle, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.rotate(car.angle);
    if (isPlayer) {
      ctx2.strokeStyle = '#ffffff';
      ctx2.lineWidth = 2;
      ctx2.globalAlpha = 0.9;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, CAR_LENGTH * 0.72, CAR_WIDTH * 0.78, 0, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.globalAlpha = 1;
    }
    // Wheels.
    ctx2.fillStyle = '#0b0b0e';
    ctx2.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 - 3, 10, 5);
    ctx2.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 - 3, 10, 5);
    ctx2.fillRect(-CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 - 2, 10, 5);
    ctx2.fillRect(CAR_LENGTH / 2 - 12, CAR_WIDTH / 2 - 2, 10, 5);
    // Body: nose, cockpit, rear wing — the silhouette that tells cars apart.
    ctx2.fillStyle = car.def.color;
    roundRect(ctx2, -CAR_LENGTH / 2, -CAR_WIDTH / 2 + 2, CAR_LENGTH, CAR_WIDTH - 4, 7);
    ctx2.fill();
    ctx2.fillStyle = car.def.dark;
    ctx2.fillRect(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2 - 1, 8, CAR_WIDTH + 2);
    ctx2.fillStyle = '#101418';
    roundRect(ctx2, -6, -6, 14, 12, 4);
    ctx2.fill();
    ctx2.fillStyle = car.def.accent;
    ctx2.fillRect(CAR_LENGTH / 2 - 10, -3, 5, 6);
    // Number roundel.
    ctx2.fillStyle = '#f5f6fa';
    ctx2.beginPath();
    ctx2.arc(-2, 0, 5.5, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#111111';
    ctx2.font = 'bold 8px system-ui, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    ctx2.fillText(String(car.slot + 1), -2, 0.5);
    ctx2.restore();
    void time;
  }

  function drawParticles(ctx2, state) {
    for (const p of state.particles) {
      if (p.kind === 'smoke') {
        ctx2.fillStyle = `rgba(220,225,235,${0.35 * (p.life / p.max)})`;
        ctx2.beginPath();
        ctx2.arc(p.x, p.y, p.size * (1.6 - p.life / p.max), 0, Math.PI * 2);
        ctx2.fill();
      } else {
        ctx2.fillStyle = `rgba(255,214,64,${p.life / p.max})`;
        ctx2.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
    }
  }

  function panel(ctx2, x, y, w, h) {
    ctx2.fillStyle = 'rgba(13,21,32,0.82)';
    roundRect(ctx2, x, y, w, h, 12);
    ctx2.fill();
    ctx2.strokeStyle = PALETTE.hudEdge;
    ctx2.lineWidth = 2;
    roundRect(ctx2, x, y, w, h, 12);
    ctx2.stroke();
  }

  function drawHUD(ctx2, state) {
    const player = state.cars.find((c) => c.isPlayer);
    const pos = state.positions.get(player) || 4;
    const lap = Math.max(1, Math.min(LAPS, player.lap));
    const kmh = Math.round(Math.abs(player.speed) * KMH);
    // Position + lap, top left.
    panel(ctx2, 18, 16, 190, 96);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = 'bold 13px system-ui, sans-serif';
    ctx2.textAlign = 'left';
    ctx2.textBaseline = 'alphabetic';
    ctx2.fillText('POSITION', 34, 40);
    ctx2.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.text;
    ctx2.font = '900 44px "Arial Black", system-ui, sans-serif';
    ctx2.fillText(`P${pos}`, 34, 84);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = '900 26px "Arial Black", system-ui, sans-serif';
    ctx2.fillText(`LAP ${lap}/${LAPS}`, 108, 82);
    // Race clock, top centre.
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = 'bold 22px system-ui, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillText(formatTime(state.raceTime), VIEW.width / 2, 44);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = 'bold 12px system-ui, sans-serif';
    ctx2.fillText(state.track.def.name, VIEW.width / 2, 64);
    // Speed, bottom right.
    panel(ctx2, VIEW.width - 218, VIEW.height - 106, 200, 90);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = 'bold 13px system-ui, sans-serif';
    ctx2.textAlign = 'left';
    ctx2.fillText('SPEED', VIEW.width - 202, VIEW.height - 78);
    ctx2.fillStyle = kmh > 200 ? PALETTE.gold : PALETTE.text;
    ctx2.font = '900 46px "Arial Black", system-ui, sans-serif';
    ctx2.fillText(String(kmh), VIEW.width - 202, VIEW.height - 34);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = 'bold 15px system-ui, sans-serif';
    ctx2.fillText('km/h', VIEW.width - 88, VIEW.height - 36);
    // Speed bar.
    ctx2.fillStyle = '#1e2a38';
    ctx2.fillRect(VIEW.width - 202, VIEW.height - 26, 168, 7);
    ctx2.fillStyle = kmh > 200 ? PALETTE.gold : '#1e90ff';
    ctx2.fillRect(VIEW.width - 202, VIEW.height - 26, 168 * Math.min(1, kmh / 300), 7);
    drawMinimap(ctx2, state);
    // Speed streaks at high speed: faint lines rushing past the frame edges.
    if (Math.abs(player.speed) > 380) {
      ctx2.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx2.lineWidth = 2;
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const y = ((i * 173 + Math.floor(state.raceTime * 900)) % 720);
        ctx2.beginPath();
        ctx2.moveTo(0, y);
        ctx2.lineTo(90 + (i % 3) * 40, y);
        ctx2.stroke();
        ctx2.beginPath();
        ctx2.moveTo(VIEW.width, 720 - y);
        ctx2.lineTo(VIEW.width - 90 - (i % 3) * 40, 720 - y);
        ctx2.stroke();
      }
    }
  }

  function drawMinimap(ctx2, state) {
    const track = state.track;
    const { minX, minY, maxX, maxY } = track.bounds;
    const bw = 190;
    const bh = 118;
    const bx = 18;
    const by = VIEW.height - 134;
    panel(ctx2, bx, by, bw, bh);
    const scale = Math.min((bw - 24) / (maxX - minX), (bh - 24) / (maxY - minY));
    const ox = bx + 12 + ((bw - 24) - (maxX - minX) * scale) / 2;
    const oy = by + 12 + ((bh - 24) - (maxY - minY) * scale) / 2;
    const px = (x) => ox + (x - minX) * scale;
    const py = (y) => oy + (y - minY) * scale;
    ctx2.strokeStyle = '#8b93a3';
    ctx2.lineWidth = 3;
    ctx2.lineJoin = 'round';
    ctx2.beginPath();
    ctx2.moveTo(px(track.xs[0]), py(track.ys[0]));
    for (let i = 1; i < track.count; i += 1) ctx2.lineTo(px(track.xs[i]), py(track.ys[i]));
    ctx2.closePath();
    ctx2.stroke();
    // Start line tick.
    ctx2.strokeStyle = '#ffffff';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(px(track.xs[0]) - 5, py(track.ys[0]));
    ctx2.lineTo(px(track.xs[0]) + 5, py(track.ys[0]));
    ctx2.stroke();
    for (const car of state.cars) {
      ctx2.fillStyle = car.def.color;
      ctx2.beginPath();
      ctx2.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx2.fill();
      if (car.isPlayer) {
        ctx2.strokeStyle = '#ffffff';
        ctx2.lineWidth = 1.5;
        ctx2.beginPath();
        ctx2.arc(px(car.x), py(car.y), 7.5, 0, Math.PI * 2);
        ctx2.stroke();
      }
    }
  }

  function drawCountdown(ctx2, state) {
    const t = state.countdownT;
    const lit = t >= 2.2 ? 3 : t >= 1.5 ? 2 : t >= 0.7 ? 1 : 0;
    for (let i = 0; i < 3; i += 1) {
      const x = VIEW.width / 2 + (i - 1) * 86;
      const y = 190;
      ctx2.fillStyle = '#10151d';
      ctx2.beginPath();
      ctx2.arc(x, y, 34, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = '#2c3e50';
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.arc(x, y, 34, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.fillStyle = i < lit ? '#ff3838' : '#3a2a2a';
      if (i < lit) {
        ctx2.shadowColor = '#ff3838';
        ctx2.shadowBlur = 24;
      }
      ctx2.beginPath();
      ctx2.arc(x, y, 24, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.shadowBlur = 0;
    }
    if (lit >= 3) {
      ctx2.fillStyle = PALETTE.green;
      ctx2.font = '900 72px "Arial Black", system-ui, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText('GO!', VIEW.width / 2, 330);
    } else {
      ctx2.fillStyle = PALETTE.text;
      ctx2.font = '900 40px "Arial Black", system-ui, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText('SIAP…', VIEW.width / 2, 330);
    }
  }

  function drawTitle(ctx2, state) {
    ctx2.fillStyle = '#0a1420';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    // Dusk gradient sky.
    const g = ctx2.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, '#1a2a4a');
    g.addColorStop(0.55, '#c94b4b');
    g.addColorStop(1, '#2b1a2e');
    ctx2.fillStyle = g;
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height * 0.62);
    ctx2.fillStyle = '#0a1420';
    ctx2.fillRect(0, VIEW.height * 0.62, VIEW.width, VIEW.height * 0.38);
    // Harbour silhouette: cranes and containers along the bottom.
    ctx2.strokeStyle = '#05080d';
    ctx2.lineWidth = 10;
    for (const x of [120, 420, 760, 1060]) {
      ctx2.beginPath();
      ctx2.moveTo(x, VIEW.height * 0.62);
      ctx2.lineTo(x, VIEW.height * 0.34);
      ctx2.lineTo(x + 130, VIEW.height * 0.40);
      ctx2.stroke();
    }
    ctx2.fillStyle = '#05080d';
    ctx2.fillRect(0, VIEW.height * 0.62 - 8, VIEW.width, 8);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = '#ffd32a';
    ctx2.font = '900 92px "Arial Black", system-ui, sans-serif';
    ctx2.fillText('SENJA SPRINT', VIEW.width / 2, 250);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = 'bold 26px system-ui, sans-serif';
    ctx2.fillText('Balapan malam di pelabuhan — 3 mobil · 3 sirkuit · 3 lap', VIEW.width / 2, 300);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = '16px system-ui, sans-serif';
    ctx2.fillText('3 cars × 3 tracks · real braking zones · rubber-band rivals · drift smoke', VIEW.width / 2, 336);
    panel(ctx2, VIEW.width / 2 - 260, 400, 520, 84);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = 'bold 24px system-ui, sans-serif';
    ctx2.fillText('Tekan SPASI atau klik untuk mulai', VIEW.width / 2, 436);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = '15px system-ui, sans-serif';
    ctx2.fillText('↑ / W gas · ↓ / S rem · ← → / A D setir · P jeda · M suara', VIEW.width / 2, 464);
    if (state.best) {
      ctx2.fillStyle = PALETTE.gold;
      ctx2.font = 'bold 18px system-ui, sans-serif';
      ctx2.fillText(`Waktu terbaik: ${formatTime(state.best)}`, VIEW.width / 2, 540);
    }
  }

  function drawSelect(ctx2, state, kind) {
    ctx2.fillStyle = '#0a1420';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = '900 44px "Arial Black", system-ui, sans-serif';
    ctx2.fillText(kind === 'car' ? 'PILIH MOBILMU' : 'PILIH SIRKUIT', VIEW.width / 2, 110);
    const items = kind === 'car' ? state.carsDef : state.tracksDef;
    const cardW = 320;
    const gap = 40;
    const totalW = items.length * cardW + (items.length - 1) * gap;
    const x0 = (VIEW.width - totalW) / 2;
    items.forEach((item, i) => {
      const x = x0 + i * (cardW + gap);
      const y = 170;
      const selected = (kind === 'car' ? state.carIndex : state.trackIndex) === i;
      ctx2.fillStyle = selected ? 'rgba(255,211,42,0.14)' : 'rgba(13,21,32,0.85)';
      roundRect(ctx2, x, y, cardW, 340, 16);
      ctx2.fill();
      ctx2.strokeStyle = selected ? '#ffd32a' : '#2c3e50';
      ctx2.lineWidth = selected ? 4 : 2;
      roundRect(ctx2, x, y, cardW, 340, 16);
      ctx2.stroke();
      if (kind === 'car') {
        // Big car silhouette on the card.
        ctx2.save();
        ctx2.translate(x + cardW / 2, y + 120);
        ctx2.scale(3.2, 3.2);
        ctx2.fillStyle = item.color;
        roundRect(ctx2, -CAR_LENGTH / 2, -CAR_WIDTH / 2 + 2, CAR_LENGTH, CAR_WIDTH - 4, 7);
        ctx2.fill();
        ctx2.fillStyle = '#101418';
        roundRect(ctx2, -6, -6, 14, 12, 4);
        ctx2.fill();
        ctx2.fillStyle = item.dark;
        ctx2.fillRect(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2 - 1, 8, CAR_WIDTH + 2);
        ctx2.restore();
        ctx2.fillStyle = PALETTE.text;
        ctx2.font = '900 30px "Arial Black", system-ui, sans-serif';
        ctx2.fillText(item.name, x + cardW / 2, y + 210);
        ctx2.fillStyle = PALETTE.muted;
        ctx2.font = '15px system-ui, sans-serif';
        ctx2.fillText(item.blurb, x + cardW / 2, y + 240);
        // Stat bars: accel / top speed / grip.
        const stats = [
          ['AKSELERASI', item.accel / 580],
          ['TOP SPEED', item.topSpeed / 560],
          ['GRIP', item.grip / 1.14],
        ];
        stats.forEach(([label, v], s) => {
          const sy = y + 268 + s * 26;
          ctx2.fillStyle = PALETTE.muted;
          ctx2.font = 'bold 11px system-ui, sans-serif';
          ctx2.textAlign = 'left';
          ctx2.fillText(label, x + 24, sy);
          ctx2.fillStyle = '#1e2a38';
          ctx2.fillRect(x + 130, sy - 9, 166, 9);
          ctx2.fillStyle = item.color;
          ctx2.fillRect(x + 130, sy - 9, 166 * v, 9);
        });
      } else {
        // Mini track outline on the card.
        const track = state.trackPreviews[i];
        const { minX, minY, maxX, maxY } = track.bounds;
        const scale = Math.min(260 / (maxX - minX), 150 / (maxY - minY));
        const ox = x + (cardW - (maxX - minX) * scale) / 2;
        const oy = y + 60 + (150 - (maxY - minY) * scale) / 2;
        ctx2.strokeStyle = item.palette.edge;
        ctx2.lineWidth = 10;
        ctx2.lineJoin = 'round';
        ctx2.beginPath();
        ctx2.moveTo(ox + (track.xs[0] - minX) * scale, oy + (track.ys[0] - minY) * scale);
        for (let s = 1; s < track.count; s += 1) {
          ctx2.lineTo(ox + (track.xs[s] - minX) * scale, oy + (track.ys[s] - minY) * scale);
        }
        ctx2.closePath();
        ctx2.stroke();
        ctx2.strokeStyle = item.palette.asphalt;
        ctx2.lineWidth = 7;
        ctx2.stroke();
        ctx2.fillStyle = PALETTE.text;
        ctx2.font = '900 24px "Arial Black", system-ui, sans-serif';
        ctx2.textAlign = 'center';
        ctx2.fillText(item.name, x + cardW / 2, y + 270);
        ctx2.fillStyle = PALETTE.muted;
        ctx2.font = '15px system-ui, sans-serif';
        ctx2.fillText(item.sub, x + cardW / 2, y + 298);
      }
      ctx2.fillStyle = PALETTE.muted;
      ctx2.font = '13px system-ui, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText(`[${i + 1}]`, x + cardW / 2, y + 322);
    });
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = '16px system-ui, sans-serif';
    ctx2.fillText('← → pilih · ENTER / klik konfirmasi', VIEW.width / 2, 580);
  }

  function drawResults(ctx2, state) {
    ctx2.fillStyle = 'rgba(5,10,16,0.88)';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.gold;
    ctx2.font = '900 52px "Arial Black", system-ui, sans-serif';
    const playerPos = state.results.findIndex((r) => r.car.isPlayer) + 1;
    ctx2.fillText(playerPos === 1 ? 'MENANG! 🏆' : `FINISH P${playerPos}`, VIEW.width / 2, 120);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = 'bold 20px system-ui, sans-serif';
    ctx2.fillText(`${state.track.def.name} · ${state.results[0].car.def.name} tercepat`, VIEW.width / 2, 158);
    const x0 = VIEW.width / 2 - 340;
    const y0 = 200;
    ctx2.textAlign = 'left';
    state.results.forEach((r, i) => {
      const y = y0 + i * 64;
      ctx2.fillStyle = r.car.isPlayer ? 'rgba(255,211,42,0.16)' : 'rgba(13,21,32,0.85)';
      roundRect(ctx2, x0, y, 680, 52, 10);
      ctx2.fill();
      ctx2.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
      ctx2.font = '900 26px "Arial Black", system-ui, sans-serif';
      ctx2.fillText(`P${i + 1}`, x0 + 20, y + 35);
      ctx2.fillStyle = r.car.def.color;
      ctx2.beginPath();
      ctx2.arc(x0 + 100, y + 26, 12, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = PALETTE.text;
      ctx2.font = 'bold 22px system-ui, sans-serif';
      ctx2.fillText(r.car.def.name + (r.car.isPlayer ? '  (KAMU)' : ''), x0 + 126, y + 34);
      ctx2.textAlign = 'right';
      ctx2.fillStyle = PALETTE.text;
      ctx2.font = 'bold 22px system-ui, sans-serif';
      ctx2.fillText(formatTime(r.time), x0 + 560, y + 34);
      ctx2.fillStyle = PALETTE.muted;
      ctx2.font = '16px system-ui, sans-serif';
      ctx2.fillText(i === 0 ? '—' : `+${formatGap(r.time - state.results[0].time)}`, x0 + 660, y + 33);
      ctx2.textAlign = 'left';
    });
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = '16px system-ui, sans-serif';
    ctx2.fillText('Tekan R untuk balapan lagi · ENTER ganti mobil/sirkuit', VIEW.width / 2, y0 + 4 * 64 + 40);
  }

  function drawPaused(ctx2) {
    ctx2.fillStyle = 'rgba(5,10,16,0.7)';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = '900 56px "Arial Black", system-ui, sans-serif';
    ctx2.fillText('JEDA', VIEW.width / 2, 340);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = '18px system-ui, sans-serif';
    ctx2.fillText('Tekan P atau klik untuk lanjut', VIEW.width / 2, 380);
  }

  function roundRect(ctx2, x, y, w, h, r) {
    ctx2.beginPath();
    ctx2.moveTo(x + r, y);
    ctx2.arcTo(x + w, y, x + w, y + h, r);
    ctx2.arcTo(x + w, y + h, x, y + h, r);
    ctx2.arcTo(x, y + h, x, y, r);
    ctx2.arcTo(x, y, x + w, y, r);
    ctx2.closePath();
  }

  function formatTime(t) {
    if (!Number.isFinite(t)) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(3).padStart(6, '0')}`;
  }

  function formatGap(t) {
    return t.toFixed(3);
  }

  return {
    draw(state) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      const screen = state.screen;
      if (screen === SCREEN_TITLE) {
        drawTitle(ctx, state);
        return;
      }
      if (screen === SCREEN_CAR) {
        drawSelect(ctx, state, 'car');
        return;
      }
      if (screen === SCREEN_TRACK) {
        drawSelect(ctx, state, 'track');
        return;
      }
      // Race screens: world first, then HUD.
      const track = state.track;
      ensureProps(track);
      const palette = track.def.palette;
      const player = state.cars.find((c) => c.isPlayer);
      const cam = state.camera;
      const shakeX = state.shake > 0 ? Math.sin(state.raceTime * 71) * state.shake : 0;
      const shakeY = state.shake > 0 ? Math.cos(state.raceTime * 89) * state.shake : 0;
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
      drawWater(ctx, track, palette);
      drawProps(ctx, track, palette);
      drawTrack(ctx, track, palette);
      drawParticles(ctx, state);
      for (const car of state.cars) drawCar(ctx, car, car.isPlayer, state.raceTime);
      ctx.restore();
      if (screen === SCREEN_RESULTS) {
        drawResults(ctx, state);
        return;
      }
      drawHUD(ctx, state);
      if (screen === SCREEN_COUNTDOWN) drawCountdown(ctx, state);
      if (screen === SCREEN_PAUSED) drawPaused(ctx);
      void player;
    },
  };
}
