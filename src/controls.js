const handledCodes = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyF', 'KeyR', 'KeyM', 'KeyC', 'Escape'
]);
const alternativeKeys = {
  ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD'
};

export function createControls(canvas, actions) {
  const pressed = new Set();
  const current = Object.create(null);
  let dragging = null;

  function sync(code) {
    const logical = alternativeKeys[code] ?? code;
    current[logical] = pressed.has(logical) || Object.entries(alternativeKeys)
      .some(([alternate, key]) => key === logical && pressed.has(alternate));
    current[code] = pressed.has(code) || current[code];
  }

  function clear() {
    pressed.clear();
    for (const code of Object.keys(current)) current[code] = false;
    dragging = null;
  }

  window.addEventListener('keydown', event => {
    const target = event.target;
    if (event.ctrlKey || event.metaKey || event.altKey || target?.matches?.('input, select, textarea, [contenteditable]')) return;
    if (!handledCodes.has(event.code)) return;
    if (target?.matches?.('button, a') && event.code === 'Space') return;
    event.preventDefault();
    pressed.add(event.code);
    sync(event.code);
    if (!event.repeat) actions.key(event.code);
  });
  window.addEventListener('keyup', event => {
    pressed.delete(event.code);
    delete current[event.code];
    sync(event.code);
  });
  window.addEventListener('blur', clear);

  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (!actions.canLook() || (event.button !== 0 && event.button !== 2)) return;
    canvas.focus({ preventScroll: true });
    dragging = event.pointerId;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', event => {
    if (dragging === event.pointerId && actions.canLook()) actions.look(event.movementX, event.movementY);
  });
  const stopLook = event => {
    if (dragging === event.pointerId) dragging = null;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, stopLook);
  }
  canvas.addEventListener('wheel', event => {
    if (!actions.canLook()) return;
    actions.zoom(event.deltaY);
    event.preventDefault();
  }, { passive: false });

  return { keys: current, clear };
}
