// Input: keyboard (arrows/WASD, Space, P, M, R, Enter, 1-3) and mouse clicks.
// The game reads a held-keys set every frame; clicks are queued as {x, y} points in
// canvas coordinates for menu buttons.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'confirm',
  Enter: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Digit1: 'one',
  Digit2: 'two',
  Digit3: 'three',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const clicks = [];
  let clickHandlers = [];

  function onKeyDown(e) {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!held.has(name)) pressed.add(name);
    held.add(name);
  }
  function onKeyUp(e) {
    const name = KEYMAP[e.code];
    if (name) held.delete(name);
  }
  function onMouse(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 1280;
    const y = ((e.clientY - rect.top) / rect.height) * 720;
    clicks.push({ x, y });
    pressed.add('confirm');
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouse);

  return {
    /** Driving controls for this frame: throttle 0..1, brake 0..1, steer -1..1. */
    driving() {
      return {
        throttle: held.has('up') ? 1 : 0,
        brake: held.has('down') ? 1 : 0,
        steer: (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0),
      };
    },
    /** One-shot actions since the last call (confirm/pause/restart/mute/1/2/3). */
    takeActions() {
      let actions = 0;
      if (pressed.has('confirm')) actions |= ACTION_CONFIRM;
      if (pressed.has('pause')) actions |= ACTION_PAUSE;
      if (pressed.has('restart')) actions |= ACTION_RESTART;
      if (pressed.has('mute')) actions |= ACTION_MUTE;
      pressed.clear();
      return actions;
    },
    /** Number-key pick (1/2/3) since the last call, or 0. */
    takePick() {
      for (const key of ['one', 'two', 'three']) {
        if (pressed.has(key)) {
          pressed.delete(key);
          return key === 'one' ? 1 : key === 'two' ? 2 : 3;
        }
      }
      return 0;
    },
    /** Click points since the last call, in canvas coordinates. */
    takeClicks() {
      const out = clicks.splice(0, clicks.length);
      return out;
    },
    onClick(handler) {
      clickHandlers.push(handler);
      return () => {
        clickHandlers = clickHandlers.filter((h) => h !== handler);
      };
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousedown', onMouse);
    },
  };
}
