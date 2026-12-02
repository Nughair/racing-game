// The rival drivers and the autopilot that steers the player car in staged screenshots.
// A rival reads the road ahead, brakes for corners, and rubber-bands: it speeds up when it
// falls behind the player and eases off when it pulls away, so the field stays close all race.

import { targetSpeedFor } from './physics.js';
import { roadDistance } from './track.js';

/** How far ahead, in samples, a rival looks for its steering target. */
const LOOKAHEAD = 14;

/** Rubber-band window: inside this many road units the field is "close". */
const BAND = 420;

/**
 * Drive one AI car one step. `player` is the player's car (for rubber-banding); rivals
 * band to the player, the shot autopilot bands to nobody (gap 0).
 * Returns controls { throttle, brake, steer }.
 */
export function driveAI(car, track, player, rng, skill = 1) {
  const lookSeg = (car.seg + LOOKAHEAD) % track.count;
  const tx = track.xs[lookSeg];
  const ty = track.ys[lookSeg];
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed from the road ahead, with the rubber band on top.
  let target = targetSpeedFor(car, track, (car.seg + 6) % track.count);
  if (player && player !== car) {
    const gap = roadDistance(track, car.seg, player.seg) - 0;
    const myProgress = car.lap * track.length + (car.seg / track.count) * track.length;
    const playerProgress = player.lap * track.length + (player.seg / track.count) * track.length;
    const behind = playerProgress - myProgress;
    if (behind > 60 && behind < BAND * 2) target *= 1 + Math.min(0.12, behind / (BAND * 2) * 0.12);
    else if (behind < -60 && behind > -BAND * 2) target *= 1 - Math.min(0.09, (-behind / (BAND * 2)) * 0.09);
    void gap;
  }
  // Small per-car wobble so rivals do not drive in perfect lockstep.
  target *= 0.97 + 0.03 * Math.sin(car.wobble + car.seg * 0.01);
  // Skill multiplier: the staged-shot autopilot drives the player a touch quicker.
  target *= skill;

  const brake = car.speed > target + 12 ? 1 : 0;
  const throttle = brake ? 0 : 1;
  return { throttle, brake, steer };
}

/** The shot autopilot: the same driver, with no rubber band, for staging screenshots. */
export function autopilot(car, track) {
  return driveAI(car, track, null, null);
}
