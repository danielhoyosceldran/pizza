import { gsap } from 'gsap';
import { mix, ramp } from '../three/elements/dough/ease';
import type { DoughElement } from '../three/elements/dough';
import type { FlourModule } from '../three/elements/flour';
import type { Framing, Viewport } from '../three/types';

/** Pixels per metre and the point the camera looks at, in ems of the PIZZA line. The stills use the same numbers. */
const SCALE = 11.565, AT_X = 1.8965, AT_Y = -0.2425;

const frame = document.querySelector<HTMLElement>('.hero .frame')!;
const word = document.querySelector<HTMLElement>('.hero .word')!;
const line = word.querySelector<HTMLElement>('.fit')!;
const box = { left: 0, top: 0, em: 1, room: 0 };

/** Where the title is before scrolling. Read only when the layout changes. */
export function measureTitle(screen: number): void {
  const rect = word.getBoundingClientRect(), top = frame.getBoundingClientRect().top;
  box.left = rect.left;
  box.top = rect.top - top;
  box.em = parseFloat(getComputedStyle(line).fontSize);
  // A frame taller than the screen scrolls until its end shows, and the dough goes with it.
  box.room = Math.max(0, frame.offsetHeight - screen);
}

/** The dough rests on both Z at any size: same view as the element suggests, zoomed and moved onto the title. */
export function framingOnTitle(suggested: Framing, start: Framing, progress: number, scroll: number, { width, height, portrait }: Viewport): Framing {
  const away = ramp(0.06, 0.6, progress);
  const distance = Math.hypot(start.position[0] - start.target[0], start.position[1] - start.target[1], start.position[2] - start.target[2]);
  const focal = (SCALE * box.em * distance * (portrait ? 36 : 24)) / height;
  const x = ((box.left + AT_X * box.em) / width) * 2 - 1;
  const y = 1 - ((box.top + AT_Y * box.em - Math.min(scroll, box.room)) / height) * 2;
  const [sx, sy] = suggested.anchor ?? [0, 0], [ax, ay] = start.anchor ?? [0, 0];
  return {
    ...suggested,
    focal: suggested.focal + (focal - start.focal) * (1 - away),
    anchor: [sx + (x - ax) * (1 - away), sy + (y - ay) * (1 - away)],
  };
}

/** Clock of the fall: 1 = 900 ms, 3 = the flour has settled. */
export const landing = { t: 3 };
let fall: gsap.core.Tween | undefined;

export function land(dough: DoughElement, flour: FlourModule, onMove: () => void): void {
  const apply = (): void => {
    dough.setLanding(landing.t);
    flour.setLanding(landing.t);
    onMove();
  };
  landing.t = 0;
  apply();
  fall = gsap.to(landing, { t: 3, duration: 2.7, ease: 'none', onUpdate: apply });
}

/** Out of the hero there is nothing left to fall. */
export function endLanding(): void {
  if (!fall?.isActive()) return;
  fall.progress(1);
}

/** 0..1 how much the letters give way, with the bounce of the impact. */
export function pressure(progress: number): number {
  const { t } = landing;
  const hit = t < 0.55 ? 0 : ramp(0.55, 0.66, t) + (t < 1.1 ? 0.28 * Math.sin(((t - 0.55) / 0.55) * Math.PI) : 0);
  return mix(hit, 0, ramp(0, 0.25, progress));
}
