// Car physics: one arcade step per car. Speed builds with the throttle, steering bites
// harder the slower you go, hard steering at speed makes the car drift (and smoke), and
// leaving the asphalt costs grip and speed. Everything is fixed-step, so a race replays
// exactly the same way every time.

import { HALF_WIDTH, STEP } from './config.js';
import { lateralOffset, maxCurveAhead, nearestSeg, onRoad } from './track.js';

/** How much speed a car keeps when it scrapes the track edge. */
const SCRAPE_KEEP = 0.72;

/**
 * Advance one car one step.
 * controls: { throttle: 0..1, brake: 0..1, steer: -1..1 }.
 * Returns nothing; the car object is mutated.
 */
export function stepCar(car, controls, track, dt) {
  const def = car.def;
  const steerInput = Math.max(-1, Math.min(1, controls.steer));

  // Steering: full lock at low speed, easing off as speed rises.
  const speedFactor = 1 / (1 + car.speed * 0.0016);
  const steerRate = def.steer * speedFactor;
  car.angle += steerInput * steerRate * dt * (car.speed >= 0 ? 1 : -1);
  car.steerVisual += (steerInput - car.steerVisual) * Math.min(1, dt * 10);

  // Drift: hard steering at speed builds lateral slip; slip bleeds off when straight.
  const driftBuild = Math.abs(steerInput) > 0.75 && car.speed > 240 ? 1 : 0;
  const slipTarget = driftBuild * steerInput * 0.5 * def.grip;
  car.slip += (slipTarget - car.slip) * Math.min(1, dt * (driftBuild ? 5 : 2.2));
  car.smoke = Math.abs(car.slip) > 0.24 && car.speed > 200 ? 1 : 0;

  // Longitudinal: throttle, braking, drag, and the off-road grip penalty.
  const roadGrip = car.offRoad ? 0.42 : 1;
  const accel =
    controls.throttle * def.accel * roadGrip * Math.max(0, 1 - car.speed / def.topSpeed) -
    controls.brake * 620 -
    car.speed * 0.055 * (car.offRoad ? 2.4 : 1);
  car.speed += accel * dt;
  if (car.speed < 0) car.speed = Math.max(-70, car.speed);
  if (car.speed > def.topSpeed) car.speed = def.topSpeed;

  // Move: mostly along the heading, with a sideways drift component.
  const headingX = Math.cos(car.angle);
  const headingY = Math.sin(car.angle);
  const slipX = -headingY * car.slip;
  const slipY = headingX * car.slip;
  car.x += (headingX * car.speed + slipX * car.speed * 0.55) * dt;
  car.y += (headingY * car.speed + slipY * car.speed * 0.55) * dt;

  // Track position: nearest centreline sample, lap counting, off-road and scraping.
  const near = nearestSeg(track, car.x, car.y, car.seg);
  const prevSeg = car.seg;
  car.seg = near.seg;
  car.offRoad = !onRoad(track, car.seg, car.x, car.y);
  const lat = lateralOffset(track, car.seg, car.x, car.y);
  car.scraping = car.offRoad && Math.abs(lat) > HALF_WIDTH + 4 && car.speed > 120;
  if (car.scraping) {
    // Bounce off the edge: lose speed and push back onto the road.
    car.speed *= Math.pow(SCRAPE_KEEP, dt * 6);
    const push = (Math.abs(lat) - HALF_WIDTH) * 0.5;
    const nx = -track.ty[car.seg] * Math.sign(lat);
    const ny = track.tx[car.seg] * Math.sign(lat);
    car.x -= nx * push * dt * 8;
    car.y -= ny * push * dt * 8;
  }
  // Lap crossing: the sample index wrapped from the end of the loop back to the start.
  // The first crossing is the race start (lap 1); later crossings complete a lap.
  if (prevSeg > track.count * 0.75 && car.seg < track.count * 0.25) {
    car.lap = car.lap === 0 ? 1 : car.lap + 1;
  }
}

/** The speed a car should aim for at sample i, given the corner ahead (braking zones). */
export function targetSpeedFor(car, track, i) {
  const curve = maxCurveAhead(track, i, 26);
  // v = sqrt(a_lat / curvature): curvature is radians per sample, one sample is about
  // length/count world units, so a_lat ~ 900 units/s^2 gives v = sqrt(32400 * grip / curve).
  const cornerSpeed = curve > 0.004 ? Math.sqrt((32400 * car.def.grip) / curve) : car.def.topSpeed;
  return Math.min(car.def.topSpeed, Math.max(150, cornerSpeed));
}

/** A braking-zone marker: the sample index where a driver should start braking for the corner. */
export function brakingZoneStart(track, i) {
  const curve = maxCurveAhead(track, i, 26);
  if (curve < 0.0012) return -1;
  return i;
}

export { STEP };
