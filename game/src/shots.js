// Staged screenshots: each one plays the real race forward from a fresh start for a fixed
// number of steps, steered by the same AI that drives the rivals, so the frame is what a
// real game looks like — and the same seed always gives the same frame.

import { LAPS, STEP } from './config.js';
import { createRace, finishRace, fitCameraToTrack, followCamera, stepRace } from './race.js';
import { driveAI } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './render.js';

const SEED = 1;

/** The sample with the sharpest curvature — the hairpin. */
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

/** Run the race forward with the autopilot driving the player too. */
function simulate(state, steps, until, skill = 1, rivalSkill = 1) {
  const player = state.cars.find((c) => c.isPlayer);
  for (let i = 0; i < steps; i += 1) {
    const controls = driveAI(player, state.track, null, null, skill);
    stepRace(state, controls, STEP, rivalSkill);
    if (until && until(state)) break;
    if (state.screen === SCREEN_RESULTS) break;
  }
  return state;
}

/**
 * Set the race to the named scene and return the screen to draw.
 * cover: start gantry, countdown lights, full track, all four cars, HUD.
 * hairpin: mid-race at the hairpin, drifting, speed high.
 * final: last lap, P1, finish gantry ahead.
 * results: the results table after a full race.
 */
export function stageShot(name, trackIndex = 0, carIndex = 1) {
  const state = createRace(trackIndex, carIndex, SEED);
  if (name === 'cover') {
    // Two lights lit, cars on the grid, camera pulled back to show the whole circuit.
    state.screen = SCREEN_COUNTDOWN;
    state.countdownT = 1.6;
    fitCameraToTrack(state);
    return { state, screen: SCREEN_COUNTDOWN };
  }
  if (name === 'hairpin') {
    const hairpin = hairpinSeg(state.track);
    state.screen = SCREEN_COUNTDOWN;
    state.countdownT = 2.9;
    state.screen = SCREEN_RACE;
    simulate(state, 60 * 120, (s) => {
      const p = s.cars.find((c) => c.isPlayer);
      const nearHairpin = Math.abs(((p.seg - hairpin) % s.track.count + s.track.count) % s.track.count) < 26;
      return nearHairpin && p.speed > 300 && s.cars.find((c) => c.isPlayer).lap >= 1;
    });
    followCamera(state);
    return { state, screen: SCREEN_RACE };
  }
  if (name === 'final') {
    state.screen = SCREEN_COUNTDOWN;
    state.countdownT = 2.9;
    state.screen = SCREEN_RACE;
    simulate(
      state,
      60 * 300,
      (s) => {
        const p = s.cars.find((c) => c.isPlayer);
        const pos = s.positions.get(p) || 4;
        return p.lap === LAPS && pos === 1 && p.seg > s.track.count * 0.85;
      },
      1.3,
      0.9,
    );
    followCamera(state);
    return { state, screen: SCREEN_RACE };
  }
  // results: play a whole race to the line.
  state.screen = SCREEN_COUNTDOWN;
  state.countdownT = 2.9;
  state.screen = SCREEN_RACE;
  simulate(state, 60 * 300);
  if (state.screen !== SCREEN_RESULTS) {
    // Force the table if the race ran long (safety net, same code path as a real finish).
    const p = state.cars.find((c) => c.isPlayer);
    p.lap = LAPS + 1;
    state.raceTime = Math.max(state.raceTime, 60);
    finishRace(state);
  }
  return { state, screen: SCREEN_RESULTS };
}
