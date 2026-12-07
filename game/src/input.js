// Stadium Strikers — keyboard and mouse input. Tracks held keys, edge
// presses (a key that went down since the last frame was consumed), and
// clicks translated into canvas coordinates.

export function createInput(canvas) {
  const keys = new Set();
  const justPressed = new Set();
  const justReleased = new Set();
  const clicks = [];

  function onKeyDown(e) {
    const gameKeys = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (gameKeys.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    justPressed.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
    justReleased.add(e.code);
  }
  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    clicks.push({ x, y });
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    isDown(code) {
      return keys.has(code);
    },
    // Movement axes from WASD or the arrow keys, each -1..1.
    axes() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      return { x, y };
    },
    sprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    shootHeld() {
      return keys.has('KeyK') || keys.has('KeyX');
    },
    // Edge presses since the last consume, then clears them.
    consumeEdges() {
      const out = {
        pass: justPressed.has('KeyJ') || justPressed.has('Space'),
        shootReleased: justReleased.has('KeyK') || justReleased.has('KeyX'),
        pause: justPressed.has('KeyP'),
        mute: justPressed.has('KeyM'),
        start: justPressed.has('Space') || justPressed.has('Enter'),
        diff1: justPressed.has('Digit1'),
        diff2: justPressed.has('Digit2'),
        diff3: justPressed.has('Digit3'),
      };
      justPressed.clear();
      justReleased.clear();
      return out;
    },
    // Clicks since the last consume, in canvas coordinates.
    consumeClicks() {
      const out = clicks.slice();
      clicks.length = 0;
      return out;
    },
  };
}
