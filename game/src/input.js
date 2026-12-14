// input.js — mouse, touch and keyboard, translated into tile intents.
// The canvas is scaled to fit the window, so every pointer event is first
// mapped back into the game's fixed 1024×640 coordinate space.
import { W, H, pixelToTile } from './render.js';

export function attachInput(canvas, handlers) {
  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    return { px: (e.clientX - r.left) * W / r.width, py: (e.clientY - r.top) * H / r.height };
  };
  canvas.addEventListener('pointermove', (e) => {
    const { px, py } = toGame(e);
    handlers.onHover(pixelToTile(px, py), px, py);
  });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const { px, py } = toGame(e);
    handlers.onTap(pixelToTile(px, py), px, py);
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (moves[k]) { e.preventDefault(); handlers.onCursorMove(moves[k][0], moves[k][1]); }
    else if (k === 'enter' || k === ' ') { e.preventDefault(); handlers.onConfirm(); }
    else if (k === 'escape') handlers.onCancel();
    else if (k === 'e') handlers.onEndTurn();
    else if (k === 'tab') { e.preventDefault(); handlers.onNextUnit(); }
    else if (k === 'm') handlers.onMute();
    else if (k === 'u') handlers.onUndo();
  });
}
