// input.js — keyboard and mouse, with edge-triggered "pressed" keys for menus and actions.

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyE: 'interact', Space: 'dash', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyQ: 'block', KeyR: 'skill', KeyP: 'pause', Escape: 'pause', KeyH: 'help',
  KeyM: 'mute', KeyI: 'inventory', KeyB: 'build', KeyC: 'craft', KeyJ: 'journal',
  Tab: 'map', KeyF: 'eat', KeyK: 'gather',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 640, y: 360, wx: 0, wy: 0, down: false, right: false, pressed: false, rightPressed: false };
    this.wheel = 0;
    this.typing = false;

    window.addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      if (k) {
        e.preventDefault();
        if (!this.keys.has(k)) this.pressed.add(k);
        this.keys.add(k);
      }
      if (e.code === 'Digit1') this.pressed.add('slot1');
      if (e.code === 'Digit2') this.pressed.add('slot2');
      if (e.code === 'Digit3') this.pressed.add('slot3');
      if (e.code === 'Digit4') this.pressed.add('slot4');
      if (e.code === 'Digit5') this.pressed.add('slot5');
      if (e.code === 'Digit6') this.pressed.add('slot6');
      if (e.code === 'Enter') this.pressed.add('enter');
    });
    window.addEventListener('keyup', (e) => {
      const k = KEYMAP[e.code];
      if (k) this.keys.delete(k);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      this.mouse.right = false;
    });

    const toLocal = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    };
    canvas.addEventListener('mousemove', (e) => {
      const p = toLocal(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = toLocal(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      if (e.button === 0) { this.mouse.down = true; this.mouse.pressed = true; }
      if (e.button === 2) { this.mouse.right = true; this.mouse.rightPressed = true; }
      e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  down(action) { return this.keys.has(action); }
  hit(action) { return this.pressed.has(action); }
  endFrame() {
    this.pressed.clear();
    this.mouse.pressed = false;
    this.mouse.rightPressed = false;
    this.wheel = 0;
  }
  axis() {
    let x = 0, y = 0;
    if (this.down('left')) x -= 1;
    if (this.down('right')) x += 1;
    if (this.down('up')) y -= 1;
    if (this.down('down')) y += 1;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }
}
