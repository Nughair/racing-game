// Cars: one state object per car on the grid, built from a car definition and a grid slot.
// A car's progress is its lap count plus its sample index on the centreline, which is also
// how positions are decided.

import { CARS, EXTRA_RIVAL } from './config.js';

/** Car body size in world units (top-down silhouette). */
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 18;

/** Build the four cars for a race: three rivals ahead, the player at the back (P4). */
export function createCars(playerCarIndex, track, rng) {
  const rivals = CARS.filter((_, i) => i !== playerCarIndex);
  // Grid order: the two other selectable cars, then the extra rival, then the player.
  const gridDefs = [rivals[0], rivals[1], EXTRA_RIVAL, CARS[playerCarIndex]];
  const cars = [];
  for (let slot = 0; slot < 4; slot += 1) {
    const def = gridDefs[slot];
    const defIndex = CARS.indexOf(def);
    // Stagger the grid: two columns, rows behind the start line.
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const back = 46 + row * 52;
    const seg = (track.count - Math.round(back / (track.length / track.count))) % track.count;
    const lat = col === 0 ? -26 : 26;
    const x = track.xs[seg] + -track.ty[seg] * lat;
    const y = track.ys[seg] + track.tx[seg] * lat;
    const angle = Math.atan2(track.ty[seg], track.tx[seg]);
    cars.push({
      def,
      defIndex,
      isPlayer: defIndex === playerCarIndex,
      slot,
      x,
      y,
      angle,
      speed: 0,
      slip: 0,
      seg,
      lap: 0,
      progress: -back,
      finished: false,
      finishTime: 0,
      offRoad: false,
      scraping: false,
      smoke: 0,
      steerVisual: 0,
      wobble: rng() * Math.PI * 2,
    });
  }
  return cars;
}

/** Total race progress of a car (used for positions): laps completed plus road travelled. */
export function totalProgress(car, track) {
  return (car.lap - 1) * track.length + (car.seg / track.count) * track.length;
}

/** Positions 1..4 for the cars, best progress first. */
export function positions(cars, track) {
  const sorted = [...cars].sort((a, b) => totalProgress(b, track) - totalProgress(a, track));
  const pos = new Map();
  sorted.forEach((car, i) => pos.set(car, i + 1));
  return pos;
}
