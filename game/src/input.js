// Keyboard and mouse, read once a frame. Keys are tracked by code so WASD and
// arrows both work; mouse clicks are reported as a fresh press each frame.
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';
export const ACTION_SPRINT = 'sprint';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

const KEY_BINDINGS = {
  KeyJ: ACTION_PASS,
  KeyZ: ACTION_PASS,
  Space: ACTION_PASS,
  KeyK: ACTION_SHOOT,
  KeyX: ACTION_SHOOT,
  ShiftLeft: ACTION_SPRINT,
  ShiftRight: ACTION_SPRINT,
  Enter: ACTION_CONFIRM,
  NumpadEnter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
};

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const move = { x: 0, y: 0 };
  const mouse = { x: 0, y: 0, clicked: false, inside: false };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    const action = KEY_BINDINGS[event.code];
    if (action) pressed.add(action);
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
    mouse.inside = true;
  }
  function onMouseMove(event) {
    updateMouse(event);
  }
  function onMouseDown(event) {
    updateMouse(event);
    mouse.clicked = true;
  }
  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** Movement direction this frame, normalised, from WASD or arrows. */
    moveDirection() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    held(action) {
      for (const code of held) if (KEY_BINDINGS[code] === action) return true;
      return false;
    },
    /** True once, on the frame the key went down. */
    pressed(action) {
      return pressed.has(action);
    },
    mouse() {
      return mouse;
    },
    /** Call at the end of each frame: fresh presses last one frame only. */
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
