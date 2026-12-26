// Isolated test page. Dev server only: /pizza/dev/lab.html?el=dough&act=folds&p=0.4&theme=dark&quality=high
// Extra: yaw, pitch (degrees around the target), zoom, bare=1 hides the controls.
// idea=0..9 picks one of the ideas, for elements that have setIdea().
// landing=0..3 is the time of the fall in the hero (1 = 900 ms), for elements that have setLanding().
// with=dough,flour mounts other elements too; el keeps the camera and the light.
import '../src/styles/backdrop.css';
import { Vector3 } from 'three';
import { loadElement } from '../src/three/loader';
import { Stage } from '../src/three/stage';
import type { ElementId, Framing, Mood, Quality, Theme } from '../src/three/types';
import createProbe from './probe';

const query = new URLSearchParams(location.search);
const id = query.get('el') ?? 'probe';
const element = id === 'probe' ? createProbe() : await loadElement(id as ElementId);
const companions = await Promise.all((query.get('with') ?? '').split(',').filter(Boolean).map((name) => loadElement(name as ElementId)));
const state = {
  act: query.get('act') ?? element.acts[0]!,
  p: Number(query.get('p') ?? 0),
  theme: (query.get('theme') ?? 'light') as Theme,
  quality: (query.get('quality') ?? 'high') as Quality,
  yaw: Number(query.get('yaw') ?? 0),
  pitch: Number(query.get('pitch') ?? 0),
  zoom: Number(query.get('zoom') ?? 1),
  idea: Number(query.get('idea') ?? 0),
  landing: Number(query.get('landing') ?? 3),
};
document.documentElement.dataset['theme'] = state.theme;
if (query.has('bare')) document.documentElement.dataset['bare'] = '';

const layers = [...document.querySelectorAll<HTMLElement>('.backdrop > i')];
const stage = new Stage({
  canvas: document.querySelector('canvas')!,
  theme: state.theme,
  quality: state.quality,
  reducedMotion: query.has('reduced'),
  onMood: (weights) => layers.forEach((layer) => (layer.style.opacity = String(weights[layer.dataset['mood'] as Mood]))),
});

function orbit(framing: Framing): Framing {
  const target = new Vector3(...framing.target);
  const offset = new Vector3(...framing.position).sub(target);
  const side = new Vector3(offset.z, 0, -offset.x).normalize();
  offset.applyAxisAngle(side, (-state.pitch * Math.PI) / 180).applyAxisAngle(new Vector3(0, 1, 0), (state.yaw * Math.PI) / 180);
  return { ...framing, position: offset.divideScalar(state.zoom).add(target).toArray() };
}

function apply(): void {
  const { viewport } = stage.context;
  element.setProgress(state.p, state.act);
  for (const shown of [element, ...companions] as { setIdea?(from: number, to: number, t: number): void; setLanding?(t: number): void }[]) {
    shown.setIdea?.(state.idea, state.idea, 1);
    shown.setLanding?.(state.landing);
  }
  for (const companion of companions) {
    companion.root.visible = companion.acts.includes(state.act);
    if (companion.root.visible) companion.setProgress(state.p, state.act);
  }
  stage.setFraming(orbit(element.framing(state.p, state.act, viewport)));
  stage.setLighting(element.lighting(state.p, state.act, state.theme));
}

const info = stage.context.renderer.info;
const lab = {
  state,
  element,
  acts: element.acts,
  set(next: Partial<typeof state>): void {
    if (next.theme && next.theme !== state.theme) {
      document.documentElement.dataset['theme'] = next.theme;
      stage.setTheme(next.theme);
    }
    if (next.quality && next.quality !== state.quality) stage.setQuality(next.quality);
    Object.assign(state, next);
    apply();
    stage.render();
  },
  stats: () => ({ calls: info.render.calls, triangles: info.render.triangles, points: info.render.points, geometries: info.memory.geometries, textures: info.memory.textures }),
  /** Sweeps the act back and forth in real time, then times isolated frames with a GPU sync. */
  async bench(seconds = 3): Promise<Record<string, number>> {
    const frames: number[] = [];
    let calls = 0;
    let triangles = 0;
    const start = performance.now();
    let last = start;
    while (last - start < seconds * 1000) {
      state.p = Math.abs((((last - start) / 1000) % 2) - 1);
      apply();
      const now = await new Promise<number>(requestAnimationFrame);
      calls = Math.max(calls, info.render.calls);
      triangles = Math.max(triangles, info.render.triangles);
      frames.push(now - last);
      last = now;
    }
    frames.shift();
    frames.sort((x, y) => x - y);
    const gl = stage.context.renderer.getContext();
    const pixel = new Uint8Array(4);
    const costs: number[] = [];
    // The GPU lowers its clock when idle: warm up first, then keep the median and the 95th percentile.
    for (let i = -40; i < 160; i++) {
      state.p = Math.abs(i % 40) / 39;
      apply();
      const before = performance.now();
      stage.render();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (i >= 0) costs.push(performance.now() - before);
    }
    costs.sort((x, y) => x - y);
    const mean = frames.reduce((sum, frame) => sum + frame, 0) / frames.length;
    return {
      fps: Math.round(1000 / mean), p95ms: +frames[Math.floor(frames.length * 0.95)]!.toFixed(1),
      frameMs: +costs[80]!.toFixed(1), p95FrameMs: +costs[152]!.toFixed(1), calls, triangles,
    };
  },
  async remount(times = 5): Promise<unknown> {
    const before = lab.stats();
    for (let i = 0; i < times; i++) {
      const other = id === 'probe' ? createProbe() : await loadElement(id as ElementId);
      await stage.mount(other);
      stage.render();
      stage.unmount(other);
    }
    stage.render();
    return { before, after: lab.stats() };
  },
};
Object.assign(window, { lab });

for (const companion of companions) await stage.mount(companion);
const mountStart = performance.now();
await stage.mount(element);
const mounted = performance.now();
const programs = (): string[] => (stage.context.renderer.info.programs ?? []).map((program) => `${program.name}#${program.id}`);
const compiled = programs();
apply();
stage.render();
Object.assign(lab, { startup: { ready: Math.round(performance.now()), mount: Math.round(mounted - mountStart), firstFrame: Math.round(performance.now() - mounted), compiledLate: programs().filter((name) => !compiled.includes(name)) } });
document.documentElement.dataset['ready'] = '';

const form = document.querySelector('form')!;
const field = (name: string): HTMLInputElement => form.elements.namedItem(name) as HTMLInputElement;
(field('act') as unknown as HTMLSelectElement).append(...element.acts.map((act) => new Option(act)));
field('act').value = state.act;
field('p').value = String(state.p);
field('theme').value = state.theme;
field('quality').value = state.quality;
form.addEventListener('input', () =>
  lab.set({ act: field('act').value, p: Number(field('p').value), theme: field('theme').value as Theme, quality: field('quality').value as Quality }));
setInterval(() => (form.querySelector('pre')!.textContent = `${state.p.toFixed(3)} ${JSON.stringify(lab.stats())}`), 500);
addEventListener('resize', () => requestAnimationFrame(apply));

declare global {
  interface Window { lab: typeof lab }
}
