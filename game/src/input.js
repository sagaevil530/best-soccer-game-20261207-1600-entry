// Keyboard and mouse input. Held keys steer the active player; one-shot
// presses (shoot, pass, pause, confirm, restart, mute) are queued as bit
// flags and taken once by the loop, so a press between frames is never lost
// and never counted twice. Holding Space charges a shot; releasing it shoots.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_PASS = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const SHOOT = new Set(['Space', 'KeyJ']);
const PASS = new Set(['KeyK', 'KeyX']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let shooting = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseClicked = false;
  let clickX = 0;
  let clickY = 0;

  function keyDown(event) {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (SHOOT.has(event.code)) {
      // Space / J both shoots and confirms: on the title and full-time
      // screens it kicks off or starts a rematch; in play it charges a shot
      // (the confirm flag is ignored while playing).
      if (!event.repeat) {
        shooting = true;
        actions |= ACTION_CONFIRM;
      }
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  }

  function keyUp(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
    else if (SHOOT.has(event.code)) shooting = false;
  }

  function pointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  }

  function pointerDown(event) {
    pointerMove(event);
    mouseClicked = true;
    clickX = mouseX;
    clickY = mouseY;
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => {
    up = down = left = right = sprint = shooting = false;
  });
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerdown', pointerDown);

  return {
    /** Steering direction, normalised, from the held movement keys. */
    moveDirection() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    get sprint() {
      return sprint;
    },
    get shooting() {
      return shooting;
    },
    get mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** The last click point, if the mouse was clicked since the last read. */
    takeClick() {
      if (!mouseClicked) return null;
      mouseClicked = false;
      return { x: clickX, y: clickY };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
