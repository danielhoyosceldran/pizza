import type { Color, Group, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three';

export type Theme = 'light' | 'dark';
export type Quality = 'high' | 'medium' | 'low';
/** The light of each temperature. See docs/historia.md. */
export type Mood = 'ambient' | 'cold' | 'fire';
export type ElementId = 'flour' | 'ingredients' | 'dough' | 'oven' | 'pizza';

/** Metres. y = 0 is the floor. */
export type Vec3 = readonly [x: number, y: number, z: number];

export interface Viewport {
  /** CSS pixels. */
  width: number;
  height: number;
  pixelRatio: number;
  portrait: boolean;
}

export interface Framing {
  position: Vec3;
  target: Vec3;
  /** 35 mm equivalent focal length. */
  focal: number;
  /** Where the target lands on screen, -1..1 from the centre. Leaves room for the text. */
  anchor?: readonly [x: number, y: number];
}

export interface Lighting {
  mood: Mood;
  /** Second mood and how much of it, 0..1, for transitions. */
  mix?: { mood: Mood; amount: number };
  /** Key light direction in degrees. Azimuth 0 = from the camera, negative = from the left. */
  azimuth?: number;
  elevation?: number;
  /** Multipliers over the mood values. */
  key?: number;
  rim?: number;
  fill?: number;
  /** 0..1: turns the tinted floor shadow almost black, for dark surfaces such as the baking tray. */
  darkShadow?: number;
}

/** Shared by reference: use these objects as shader uniforms, never copy them. */
export interface SharedUniforms {
  /** Seconds. Frozen with reduced motion. Only for ambient life, never for the main action. */
  uTime: { value: number };
  /** Drawing buffer pixels per CSS pixel, for point sizes. */
  uPixelRatio: { value: number };
  /** Colour of the shadows in the current light. */
  uShadowColor: { value: Color };
}

export interface StageContext {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  environment: Texture;
  uniforms: SharedUniforms;
  viewport: Viewport;
  theme: Theme;
  quality: Quality;
  reducedMotion: boolean;
  /** Ask for one more frame. The stage does not render when nothing changes. */
  invalidate(): void;
  /** Absolute URL of a file in public/3d/. */
  asset(path: string): string;
}

/**
 * One independent 3D element mounted on the single shared stage.
 * An act is one scene where the element plays a part, such as dough in 'folds'.
 */
export interface ElementModule<Act extends string = string> {
  readonly id: string;
  readonly acts: readonly Act[];
  /** Added to and removed from the scene by the stage. */
  readonly root: Group;
  /** True while something moves without scrolling. The stage then renders every frame. */
  readonly live: boolean;

  /** Load, build and leave everything ready to draw. Called once. */
  init(ctx: StageContext): Promise<void>;
  /** Pure function of (progress, act): same input, same picture, in any order. No allocation. */
  setProgress(progress: number, act: Act): void;
  /** Ambient life only, such as breathing. */
  update?(time: number, delta: number): void;
  resize(viewport: Viewport): void;
  setTheme(theme: Theme): void;
  setQuality(quality: Quality): void;
  /** Free every geometry, material, texture and listener. */
  dispose(): void;

  /** Suggested camera and light. The scroll integration may override them. */
  framing(progress: number, act: Act, viewport: Viewport): Framing;
  lighting(progress: number, act: Act, theme: Theme): Lighting;
}

/** Default export of src/three/elements/<id>/index.ts. */
export type ElementFactory<Act extends string = string> = () => ElementModule<Act>;
