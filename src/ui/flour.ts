import { EASE_OUT, isStill } from './motion';

const root = document.documentElement;
const layer = document.querySelector<HTMLElement>('#cheer')!;
const canvas = layer.querySelector('canvas')!;
const words = layer.querySelector('p')!;
const LIT = '#fff6e6', SHADE = '#e2c7ab';

/** A pinch of flour where a step has just been marked. */
export function puff(button: HTMLElement): void {
  if (isStill()) return;
  const mark = button.querySelector('.tick')!.getBoundingClientRect();
  // Not inside the button: on a phone its column cuts off whatever goes out of it.
  const pinch = document.createElement('div');
  pinch.className = 'pinch';
  pinch.style.translate = `${mark.left + mark.width / 2}px ${mark.top + mark.height / 2}px`;
  for (let i = 0; i < 10; i++) {
    const grain = document.createElement('i');
    pinch.append(grain);
    const angle = (i / 10 + Math.random() * 0.07) * Math.PI * 2, reach = 24 + Math.random() * 22, size = 0.6 + Math.random() * 0.8;
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8];
    grain.animate([
      { transform: `translate(${x * 0.35}px, ${y * 0.35}px) scale(${size})`, opacity: 1 },
      { transform: `translate(${x}px, ${y}px) scale(${size * 0.6})`, opacity: 0 },
    ], { duration: 420, easing: EASE_OUT });
  }
  (button.closest('dialog') ?? document.body).append(pinch);
  setTimeout(() => pinch.remove(), 420);
}

/** A soft lump of flour, lit from above. Drawn once and stamped many times. */
function lump(): HTMLCanvasElement {
  const size = 256, tile = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = tile.getContext('2d')!;
  const spot = (x: number, y: number, r: number, color: string, alpha: number): void => {
    const paint = pen.createRadialGradient(x, y, 0, x, y, r);
    paint.addColorStop(0, `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
    paint.addColorStop(1, `${color}00`);
    pen.fillStyle = paint;
    pen.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  for (let i = 0; i < 46; i++) {
    const angle = Math.random() * Math.PI * 2, away = Math.sqrt(Math.random()) * 72, r = 20 + Math.random() * 32;
    const x = 128 + Math.cos(angle) * away, y = 128 + Math.sin(angle) * away * 0.85;
    spot(x, y + r * 0.35, r, SHADE, 0.3);
    spot(x, y - r * 0.12, r * 0.9, LIT, 0.55);
  }
  return tile;
}

let clear: (() => void) | undefined;

/** The ten steps are done: the flour of the first one goes up again and leaves the last words. Under three seconds, over whatever is open. */
export function cheer(from: HTMLElement): void {
  clear?.();
  const dialog = from.closest('dialog');
  const news = (dialog ?? document).querySelector<HTMLElement>(dialog ? '[data-news]' : 'body > [data-news]')!;
  news.textContent = news.dataset[root.lang] ?? '';
  // What is outside an open dialog stays under it.
  (dialog ?? document.body).append(layer);
  layer.hidden = false;
  const box = from.getBoundingClientRect(), x0 = box.left + box.width / 2, y0 = box.top + box.height / 2;
  const [w, h] = [layer.clientWidth, layer.clientHeight];
  const still = isStill(), LAST = 2900;
  const listeners = new AbortController();
  let frame = 0, leaving = false;
  const text = words.animate(
    still ? { opacity: [0, 1] } : { opacity: [0, 1], transform: ['translateY(14px) scale(0.96)', 'none'] },
    { duration: still ? 200 : 260, delay: still ? 0 : 260, easing: EASE_OUT, fill: 'both' },
  );
  const end = (): void => {
    cancelAnimationFrame(frame);
    listeners.abort();
    clearTimeout(later);
    layer.getAnimations().forEach((animation) => animation.cancel());
    text.cancel();
    layer.hidden = true;
    clear = undefined;
  };
  const leave = (ms: number): void => {
    if (leaving) return;
    leaving = true;
    layer.animate(still ? { opacity: [1, 0] } : { opacity: [1, 0], transform: ['none', 'translateY(24px)'] }, { duration: ms, easing: EASE_OUT, fill: 'forwards' }).finished.then(() => { if (clear === end) end(); }, () => {});
  };
  const later = setTimeout(() => leave(still ? 200 : 500), LAST - 500);
  clear = end;
  // It never gets in the way: the next touch goes through it and sends it off.
  setTimeout(() => {
    for (const name of ['pointerdown', 'keydown', 'wheel']) addEventListener(name, () => leave(200), { signal: listeners.signal, passive: true, capture: true });
  }, 300);
  if (still) return;

  // The cloud is soft: more pixels would only cost battery.
  const density = Math.min(devicePixelRatio, 1.5);
  canvas.width = w * density;
  canvas.height = h * density;
  const pen = canvas.getContext('2d')!;
  pen.scale(density, density);
  const lumps = [lump(), lump(), lump()];
  const size = Math.min(w, h * 1.1), middle = h * 0.44;
  const cloud = Array.from({ length: 34 }, (_, i) => {
    const angle = (i / 34) * Math.PI * 2 * 5.3, away = Math.sqrt((i + 0.5) / 34);
    return {
      x: w / 2 + Math.cos(angle) * away * Math.min(w * 0.46, size * 0.7), y: middle + Math.sin(angle) * away * size * 0.24,
      r: size * (0.2 + 0.12 * Math.random()), spin: Math.random() * 6.3, turn: (Math.random() - 0.5) * 0.5, tile: lumps[i % 3]!, wait: away * 90 + Math.random() * 60,
    };
  });
  const grains = Array.from({ length: 220 }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, speed = (0.35 + Math.random() ** 1.6 * 1.1) * Math.max(size, h * 0.75);
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 0.7 + Math.random() ** 3 * 2.6, wait: Math.random() * 110 };
  });
  const born = performance.now();
  const out = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;
  const draw = (now: number): void => {
    const t = now - born;
    pen.clearRect(0, 0, w, h);
    for (const { x, y, r, spin, turn, tile, wait } of cloud) {
      const go = out((t - wait) / 900);
      if (!go) continue;
      const wide = r * (0.45 + 0.55 * go + t / 14000) * 2;
      pen.globalAlpha = Math.min(1, go * 1.6);
      pen.translate(x0 + (x - x0) * go, y0 + (y - y0) * go + t * 0.004);
      pen.rotate(spin + turn * go);
      pen.drawImage(tile, -wide / 2, -wide / 2, wide, wide);
      pen.setTransform(density, 0, 0, density, 0, 0);
    }
    pen.fillStyle = LIT;
    for (const { vx, vy, r, wait } of grains) {
      const s = Math.max(0, t - wait) / 1000;
      if (!s) continue;
      // Thrown, slowed down by the air and then falling at a constant speed.
      const thrown = (1 - Math.exp(-3.2 * s)) / 3.2;
      pen.globalAlpha = Math.max(0, 1 - s / 2.6);
      pen.beginPath();
      pen.arc(x0 + vx * thrown, y0 + vy * thrown + 70 * (s - thrown), r, 0, 7);
      pen.fill();
    }
    pen.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
}

