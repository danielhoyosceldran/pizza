import { Group, HalfFloatType, Mesh, NeutralToneMapping, VSMShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer, WebGLRenderTarget, type BufferGeometry } from 'three';
import { createEnvironment, LightRig } from './lighting';
import { initialQuality, MAX_PIXEL_RATIO, QualityGovernor } from './quality';
import type { ElementModule, Framing, Lighting, Mood, Quality, StageContext, Theme } from './types';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  theme: Theme;
  /** Fixed quality. Without it, the stage picks one and lowers it if frames are slow. */
  quality?: Quality;
  reducedMotion?: boolean;
  onMood?(weights: Readonly<Record<Mood, number>>): void;
  onContextLost?(): void;
}

export function supportsWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** The only renderer and canvas of the site. Transparent: the backdrop is CSS. */
export class Stage {
  readonly context: StageContext;
  readonly rig: LightRig;
  readonly #options: StageOptions;
  readonly #mounted = new Set<ElementModule>();
  readonly #governor: QualityGovernor | null;
  readonly #resizeObserver: ResizeObserver;
  #lighting: Lighting = { mood: 'ambient' };
  #framing: Framing = { position: [0, 0.12, 1.1], target: [0, 0.05, 0], focal: 85 };
  #raf = 0;
  #last = 0;
  #dirty = true;
  #paused = false;

  constructor(options: StageOptions) {
    this.#options = options;
    const { canvas, theme } = options;
    const quality = options.quality ?? initialQuality();
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    // Reading shader logs blocks until the driver finishes compiling.
    renderer.debug.checkShaderErrors = import.meta.env.DEV && !new URLSearchParams(location.search).has('fast');
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = VSMShadowMap;

    const scene = new Scene();
    const environment = createEnvironment(renderer);
    scene.environment = environment;
    this.rig = new LightRig(scene);
    this.rig.setQuality(quality);
    scene.add(this.rig.group);

    this.context = {
      renderer, scene, environment, theme, quality,
      camera: new PerspectiveCamera(30, 1, 0.01, 20),
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uShadowColor: { value: this.rig.shadowColor } },
      viewport: { width: 1, height: 1, pixelRatio: 1, portrait: false },
      reducedMotion: options.reducedMotion ?? false,
      invalidate: () => this.invalidate(),
      asset: (path) => `${import.meta.env.BASE_URL}3d/${path}`,
    };
    this.#governor = options.quality ? null : new QualityGovernor(quality, (next) => this.setQuality(next));
    this.#resizeObserver = new ResizeObserver(() => this.resize());
    this.#resizeObserver.observe(canvas);
    document.addEventListener('visibilitychange', this.#onVisibility);
    canvas.addEventListener('webglcontextlost', this.#onLost);
    this.resize();
    this.setLighting(this.#lighting);
  }

  async mount(element: ElementModule): Promise<void> {
    if (this.#mounted.has(element)) return;
    this.#governor?.pause(performance.now(), 4000);
    await element.init(this.context);
    const { renderer, scene, camera, viewport } = this.context;
    element.resize(viewport);
    // Compile outside the frame loop so the first visible frame does not stutter.
    await renderer.compileAsync(element.root, camera, scene);
    await this.#compileShadows(element);
    scene.add(element.root);
    this.#mounted.add(element);
    this.#governor?.pause(performance.now());
    this.invalidate();
  }

  /** compileAsync skips custom shadow materials, which would then block the first frame. */
  async #compileShadows(element: ElementModule): Promise<void> {
    const { renderer, camera, scene } = this.context;
    const stand = new Group();
    element.root.traverse((object) => {
      if (object instanceof Mesh && object.castShadow && object.customDepthMaterial) {
        stand.add(new Mesh(object.geometry as BufferGeometry, object.customDepthMaterial));
      }
    });
    if (!stand.children.length) return;
    // Shadows are drawn into a render target, which needs its own shader variant.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    renderer.setRenderTarget(target);
    const compiled = renderer.compileAsync(stand, camera, scene);
    renderer.setRenderTarget(null);
    await compiled;
    target.dispose();
  }

  unmount(element: ElementModule): void {
    if (!this.#mounted.delete(element)) return;
    this.context.scene.remove(element.root);
    element.dispose();
    this.invalidate();
  }

  setFraming(framing: Framing): void {
    this.#framing = framing;
    const { camera, viewport } = this.context;
    camera.position.set(...framing.position);
    camera.lookAt(...framing.target);
    camera.aspect = viewport.width / viewport.height;
    // A 36 x 24 frame, turned when the screen is portrait.
    camera.fov = (2 * Math.atan((viewport.portrait ? 18 : 12) / framing.focal) * 180) / Math.PI;
    const [x, y] = framing.anchor ?? [0, 0];
    camera.setViewOffset(viewport.width, viewport.height, (-x * viewport.width) / 2, (y * viewport.height) / 2, viewport.width, viewport.height);
    this.invalidate();
  }

  setLighting(lighting: Lighting): void {
    this.#lighting = lighting;
    this.rig.apply(lighting, this.context.theme);
    this.#options.onMood?.(this.rig.weights);
    this.invalidate();
  }

  setTheme(theme: Theme): void {
    this.context.theme = theme;
    for (const element of this.#mounted) element.setTheme(theme);
    this.setLighting(this.#lighting);
  }

  setQuality(quality: Quality): void {
    this.context.quality = quality;
    this.rig.setQuality(quality);
    for (const element of this.#mounted) element.setQuality(quality);
    this.resize();
  }

  /** Stop drawing, for example while the canvas is covered. */
  set paused(paused: boolean) {
    this.#paused = paused;
    if (!paused) this.invalidate();
  }

  invalidate(): void {
    this.#dirty = true;
    if (!this.#raf && !this.#paused && !document.hidden) this.#raf = requestAnimationFrame(this.#tick);
  }

  resize(): void {
    const { renderer, viewport, quality, uniforms } = this.context;
    const canvas = renderer.domElement;
    viewport.width = canvas.clientWidth || 1;
    viewport.height = canvas.clientHeight || 1;
    viewport.portrait = viewport.height > viewport.width;
    viewport.pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO[quality]);
    uniforms.uPixelRatio.value = viewport.pixelRatio;
    renderer.setPixelRatio(viewport.pixelRatio);
    renderer.setSize(viewport.width, viewport.height, false);
    for (const element of this.#mounted) element.resize(viewport);
    this.setFraming(this.#framing);
    // Resizing clears the canvas: draw now to avoid a blank flash.
    this.render();
  }

  render(): void {
    this.context.renderer.render(this.context.scene, this.context.camera);
  }

  dispose(): void {
    cancelAnimationFrame(this.#raf);
    this.#resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.#onVisibility);
    this.context.renderer.domElement.removeEventListener('webglcontextlost', this.#onLost);
    for (const element of [...this.#mounted]) this.unmount(element);
    this.rig.dispose();
    this.context.environment.dispose();
    this.context.renderer.dispose();
  }

  readonly #tick = (now: number): void => {
    this.#raf = 0;
    const delta = this.#last ? now - this.#last : 16;
    this.#last = now;
    const live = !this.context.reducedMotion && [...this.#mounted].some((element) => element.live);
    if (live) {
      const step = Math.min(delta, 50) / 1000;
      this.context.uniforms.uTime.value += step;
      for (const element of this.#mounted) if (element.live) element.update?.(this.context.uniforms.uTime.value, step);
    }
    if (live || this.#dirty) {
      this.#dirty = false;
      this.render();
      this.#governor?.sample(now, delta);
    }
    if (live) this.invalidate();
  };

  readonly #onVisibility = (): void => {
    if (!document.hidden) this.invalidate();
  };

  readonly #onLost = (event: Event): void => {
    event.preventDefault();
    this.#paused = true;
    this.#options.onContextLost?.();
  };
}
