// The race itself: one state object, one fixed step. The live game and the staged
// screenshots share this code, so a screenshot is always a frame of a real race.

import { CARS, LAPS, STEP, TRACKS, VIEW } from './config.js';
import { buildTrack } from './track.js';
import { createCars, positions, totalProgress } from './cars.js';
import { stepCar } from './physics.js';
import { driveAI } from './ai.js';
import { createRandom } from './random.js';
import {
  SCREEN_COUNTDOWN,
  SCREEN_RACE,
  SCREEN_RESULTS,
} from './render.js';

/** Countdown length in seconds (three lights, then GO). */
const COUNTDOWN_SECONDS = 2.9;

/** Create a fresh race on the chosen track with the chosen player car. */
export function createRace(trackIndex, carIndex, seed) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef);
  const rng = createRandom(seed);
  const cars = createCars(carIndex, track, rng);
  const state = {
    screen: SCREEN_COUNTDOWN,
    trackIndex,
    carIndex,
    carsDef: CARS,
    tracksDef: TRACKS,
    trackPreviews: TRACKS.map((t) => buildTrack(t)),
    track,
    cars,
    particles: [],
    shake: 0,
    countdownT: 0,
    raceTime: 0,
    results: null,
    positions: positions(cars, track),
    camera: { x: track.xs[0], y: track.ys[0], zoom: 1 },
    best: 0,
    finishedAt: 0,
  };
  fitCameraToTrack(state);
  return state;
}

/** Camera zoomed out to show the whole circuit (cover shot / race start overview). */
export function fitCameraToTrack(state) {
  const { minX, minY, maxX, maxY } = state.track.bounds;
  const zoom = Math.min((VIEW.width - 60) / (maxX - minX), (VIEW.height - 60) / (maxY - minY));
  state.camera = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    zoom: Math.min(zoom, 0.62),
  };
}

/** Camera following the player, looking ahead along the road. */
export function followCamera(state) {
  const player = state.cars.find((c) => c.isPlayer);
  const lookX = player.x + Math.cos(player.angle) * 150;
  const lookY = player.y + Math.sin(player.angle) * 150;
  const cam = state.camera;
  const targetZoom = 0.92;
  cam.x += (lookX - cam.x) * 0.12;
  cam.y += (lookY - cam.y) * 0.12;
  cam.zoom += (targetZoom - cam.zoom) * 0.05;
}

/** Spawn smoke behind a drifting car and sparks when it scrapes the edge. */
function spawnEffects(state, car) {
  if (car.smoke) {
    state.particles.push({
      kind: 'smoke',
      x: car.x - Math.cos(car.angle) * 20 + (Math.random() - 0.5) * 14,
      y: car.y - Math.sin(car.angle) * 20 + (Math.random() - 0.5) * 14,
      life: 0.7,
      max: 0.7,
      size: 9,
    });
  }
  if (car.scraping) {
    for (let i = 0; i < 2; i += 1) {
      state.particles.push({
        kind: 'spark',
        x: car.x + (Math.random() - 0.5) * 30,
        y: car.y + (Math.random() - 0.5) * 30,
        life: 0.25,
        max: 0.25,
        size: 3,
      });
    }
    if (car.isPlayer) state.shake = Math.min(9, state.shake + 2.5);
  }
}

function updateParticles(state, dt) {
  for (const p of state.particles) p.life -= dt;
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  state.shake = Math.max(0, state.shake - dt * 26);
}

/**
 * One fixed step of a race in progress. `controls` drives the player; rivals drive themselves.
 * `rivalSkill` (shots only) scales the rivals' target speed — 1 in a real race.
 */
export function stepRace(state, controls, dt, rivalSkill = 1) {
  if (state.screen === SCREEN_COUNTDOWN) {
    state.countdownT += dt;
    if (state.countdownT >= COUNTDOWN_SECONDS) {
      state.screen = SCREEN_RACE;
      state.raceTime = 0;
    }
    return;
  }
  if (state.screen !== SCREEN_RACE) return;
  state.raceTime += dt;
  const player = state.cars.find((c) => c.isPlayer);
  for (const car of state.cars) {
    let c;
    if (car.isPlayer) {
      c = controls;
    } else {
      c = driveAI(car, state.track, player, null, rivalSkill);
    }
    stepCar(car, c, state.track, dt);
    if (car.lap > LAPS && !car.finishTime) car.finishTime = state.raceTime;
    spawnEffects(state, car);
  }
  updateParticles(state, dt);
  state.positions = positions(state.cars, state.track);
  followCamera(state);
  const p = state.cars.find((c) => c.isPlayer);
  if (p.lap > LAPS && !state.results) {
    finishRace(state);
  }
}

/** Build the results table once the player crosses the line after the final lap. */
export function finishRace(state) {
  const track = state.track;
  const rows = state.cars.map((car) => {
    let time;
    if (car.finishTime) {
      time = car.finishTime;
    } else if (car.lap > LAPS) {
      time = state.raceTime;
    } else {
      // Projected finish: remaining road at current speed (at least a crawl).
      const done = totalProgress(car, track);
      const remaining = LAPS * track.length - done;
      time = state.raceTime + remaining / Math.max(90, car.speed);
    }
    return { car, time };
  });
  rows.sort((a, b) => a.time - b.time);
  state.results = rows;
  state.screen = SCREEN_RESULTS;
  state.finishedAt = state.raceTime;
  if (!state.best || rows.find((r) => r.car.isPlayer).time < state.best) {
    state.best = rows.find((r) => r.car.isPlayer).time;
  }
}

export { STEP };
