// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between screens: title, car select, track select, countdown,
// race, results, paused.
//
// ?seed=N fixes the race. ?shot=cover|hairpin|final|results (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, CARS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createRace, stepRace } from './race.js';
import { driveAI } from './ai.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import {
  SCREEN_CAR,
  SCREEN_COUNTDOWN,
  SCREEN_PAUSED,
  SCREEN_RACE,
  SCREEN_RESULTS,
  SCREEN_TITLE,
  SCREEN_TRACK,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';
import { buildTrack } from './track.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const trackParam = Number.parseInt(params.get('track') ?? '', 10);
const carParam = Number.parseInt(params.get('car') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best time then lasts this visit only.
  }
}

function runShot(name) {
  const trackIndex = Number.isInteger(trackParam) && trackParam >= 0 && trackParam < TRACKS.length ? trackParam : 0;
  const carIndex = Number.isInteger(carParam) && carParam >= 0 && carParam < CARS.length ? carParam : 1;
  const { state, screen } = stageShot(name, trackIndex, carIndex);
  state.best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  void screen;
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  // Deep-link a menu screen for testing and sharing: ?screen=car|track.
  const screenParam = params.get('screen');
  if (screenParam === 'car') screen = SCREEN_CAR;
  else if (screenParam === 'track') screen = SCREEN_TRACK;
  let carIndex = 1;
  let trackIndex = 0;
  let race = null;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const rng = createRandom(seed);

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race = createRace(trackIndex, carIndex, seed);
    race.best = best;
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    announce(`Balapan dimulai. ${race.track.def.name}, 3 lap.`);
  }

  function endRace() {
    screen = SCREEN_RESULTS;
    const playerRow = race.results.find((r) => r.car.isPlayer);
    if (playerRow && (!best || playerRow.time < best)) {
      best = playerRow.time;
      saveBest(best);
    }
    audio.idle();
    announce(`Finish. Waktu ${playerRow ? playerRow.time.toFixed(3) : '—'}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const pick = input.takePick();
    const clicks = input.takeClicks();
    if (actions & ACTION_MUTE) {
      audio.toggleMute();
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM || clicks.length > 0) {
        screen = SCREEN_CAR;
        audio.unlock();
        announce('Pilih mobilmu.');
      }
      return;
    }
    if (screen === SCREEN_CAR) {
      if (pick >= 1 && pick <= 3) carIndex = pick - 1;
      if (clicks.length > 0) {
        const c = clicks[0];
        carIndex = cardIndexFromClick(c.x, 3);
      }
      if (actions & ACTION_CONFIRM) {
        screen = SCREEN_TRACK;
        announce('Pilih sirkuit.');
      }
      return;
    }
    if (screen === SCREEN_TRACK) {
      if (pick >= 1 && pick <= 3) trackIndex = pick - 1;
      if (clicks.length > 0) {
        const c = clicks[0];
        trackIndex = cardIndexFromClick(c.x, 3);
      }
      if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        audio.idle();
        announce('Jeda.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || clicks.length > 0) {
        screen = race && race.results ? SCREEN_RESULTS : SCREEN_RACE;
        if (screen === SCREEN_RACE) announce('Lanjut balapan.');
      }
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_RESTART || pick === 1) {
        startRace();
      } else if (actions & ACTION_CONFIRM || clicks.length > 0) {
        screen = SCREEN_CAR;
        announce('Pilih mobilmu.');
      }
    }
  }

  /** Which of the 3 select cards a click at x falls on (cards are centred, 320 wide). */
  function cardIndexFromClick(x, count) {
    const cardW = 320;
    const gap = 40;
    const totalW = count * cardW + (count - 1) * gap;
    const x0 = (1280 - totalW) / 2;
    const i = Math.floor((x - x0) / (cardW + gap));
    if (i < 0) return 0;
    if (i >= count) return count - 1;
    return i;
  }

  function step() {
    if (!race) return;
    if (race.screen === SCREEN_COUNTDOWN) {
      stepRace(race, null, STEP);
      if (race.screen === SCREEN_RACE) {
        announce('GO! 3 lap.');
        audio.countdownBeep(true);
      } else {
        const lit = race.countdownT >= 2.2 ? 3 : race.countdownT >= 1.5 ? 2 : race.countdownT >= 0.7 ? 1 : 0;
        if (lit > (step.lastLit || 0)) audio.countdownBeep(false);
        step.lastLit = lit;
      }
      return;
    }
    if (race.screen !== SCREEN_RACE) return;
    const controls = input.driving();
    const player = race.cars.find((c) => c.isPlayer);
    const wasScraping = player.scraping;
    stepRace(race, controls, STEP);
    audio.engine(player.speed, player.def.topSpeed, controls.throttle, Math.abs(player.slip) > 0.24);
    if (player.scraping && !wasScraping) audio.scrape();
    if (race.screen === SCREEN_RESULTS) endRace();
  }

  let previews = null;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_CAR || screen === SCREEN_TRACK) {
      if (!previews) previews = TRACKS.map((t) => buildTrack(t));
      const view = {
        screen,
        carIndex,
        trackIndex,
        carsDef: CARS,
        tracksDef: TRACKS,
        trackPreviews: previews,
        best,
      };
      renderer.draw(view);
      accumulator = 0;
      return;
    }
    if (race) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
      if (race.screen === SCREEN_RESULTS) screen = SCREEN_RESULTS;
      if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) accumulator = 0;
      renderer.draw(race);
    }
  }

  announce('Senja Sprint. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
  void rng;
}

if (shot) runShot(shot);
else runGame();
