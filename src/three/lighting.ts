import {
  BackSide, BoxGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, type BufferGeometry, type Material, type Texture, type WebGLRenderer,
} from 'three';
import type { Lighting, Mood, Quality, Theme } from './types';

interface MoodLight {
  key: string; keyIntensity: number;
  rim: string; rimIntensity: number;
  sky: string; ground: string; fillIntensity: number;
  environment: number;
  shadow: string; shadowOpacity: number;
}

const MOODS: Record<Theme, Record<Mood, MoodLight>> = {
  light: {
    ambient: { key: '#fff1e2', keyIntensity: 2.6, rim: '#ffe3d2', rimIntensity: 1.2, sky: '#ffe1d8', ground: '#e58f82', fillIntensity: 1.1, environment: 0.45, shadow: '#7a2a26', shadowOpacity: 0.34 },
    cold: { key: '#e6f1ff', keyIntensity: 2.3, rim: '#ffffff', rimIntensity: 1.1, sky: '#d5e8f7', ground: '#7fa6c8', fillIntensity: 1.1, environment: 0.42, shadow: '#1b3a5c', shadowOpacity: 0.38 },
    fire: { key: '#ffc39a', keyIntensity: 2.4, rim: '#ff8a4a', rimIntensity: 2.2, sky: '#ffb08a', ground: '#e8431f', fillIntensity: 1.0, environment: 0.35, shadow: '#6e1404', shadowOpacity: 0.42 },
  },
  dark: {
    ambient: { key: '#ffead8', keyIntensity: 2.1, rim: '#ffe0cf', rimIntensity: 3.0, sky: '#7a3038', ground: '#5a1a1c', fillIntensity: 0.9, environment: 0.16, shadow: '#000000', shadowOpacity: 0.6 },
    cold: { key: '#a9cbf2', keyIntensity: 1.3, rim: '#c4deff', rimIntensity: 2.8, sky: '#24507c', ground: '#123a63', fillIntensity: 0.9, environment: 0.14, shadow: '#000000', shadowOpacity: 0.62 },
    fire: { key: '#ff9a5c', keyIntensity: 1.4, rim: '#ff6a2a', rimIntensity: 3.6, sky: '#8a2208', ground: '#6b1a08', fillIntensity: 0.9, environment: 0.12, shadow: '#000000', shadowOpacity: 0.6 },
  },
};

/** Neutral studio with soft boxes. Colour comes from the lights, not from here. */
export async function createEnvironment(renderer: WebGLRenderer): Promise<Texture> {
  const studio = new Scene();
  const room = new Mesh(new BoxGeometry(10, 6, 10), new MeshBasicMaterial({ color: new Color(0.32, 0.32, 0.32), side: BackSide }));
  room.position.y = 2;
  studio.add(room);
  const box = (w: number, h: number, power: number, x: number, y: number, z: number): void => {
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(power, power, power), side: DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  box(4, 3, 7, -3.4, 3.6, 2.2);
  box(1.2, 4, 5, 4.2, 2.2, -2.6);
  box(5, 1.2, 1.6, 0, 1.2, 4.6);
  const pmrem = new PMREMGenerator(renderer);
  await compileFirst(renderer, () => pmrem.fromScene(studio, 0.03).dispose());
  const target = pmrem.fromScene(studio, 0.03);
  pmrem.dispose();
  studio.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      (object.material as MeshBasicMaterial).dispose();
    }
  });
  return target.texture;
}

/** Runs some drawing once without drawing, to learn what it needs, and compiles that in the background. Otherwise the first draw waits for the driver. */
async function compileFirst(renderer: WebGLRenderer, draw: () => void): Promise<void> {
  const seen = new Map<Material, () => Promise<unknown>>();
  const { render } = renderer;
  renderer.render = (scene, camera) => {
    const target = renderer.getRenderTarget();
    scene.traverse((object) => {
      if (!(object instanceof Mesh) || seen.has(object.material as Material)) return;
      // A stand-in: the same mesh is drawn again with other materials.
      const stand = new Mesh(object.geometry as BufferGeometry, object.material as Material);
      seen.set(stand.material, () => {
        renderer.setRenderTarget(target);
        const compiled = renderer.compileAsync(stand, camera);
        renderer.setRenderTarget(null);
        return compiled;
      });
    });
  };
  const compiling: Promise<unknown>[] = [];
  try {
    draw();
  } finally {
    renderer.render = render;
  }
  for (const compile of seen.values()) compiling.push(compile());
  await Promise.all(compiling);
}

const SHADOW_SIZE: Record<Quality, number> = { high: 1024, medium: 1024, low: 512 };
const a = new Color();
const b = new Color();

export class LightRig {
  readonly group = new Group();
  /** Share of each mood, for the CSS backdrop. */
  readonly weights: Record<Mood, number> = { ambient: 1, cold: 0, fire: 0 };
  readonly #key = new DirectionalLight();
  readonly #rim = new DirectionalLight();
  readonly #fill = new HemisphereLight();
  readonly #catcher: Mesh<PlaneGeometry, ShadowMaterial>;
  readonly #scene: Scene;

  constructor(scene: Scene) {
    this.#scene = scene;
    this.#key.castShadow = true;
    this.#key.shadow.radius = 9;
    this.#key.shadow.blurSamples = 16;
    this.#key.shadow.bias = -0.0002;
    this.#key.shadow.normalBias = 0.002;
    this.#catcher = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial());
    this.#catcher.rotation.x = -Math.PI / 2;
    this.#catcher.receiveShadow = true;
    this.#catcher.name = 'shadow-catcher';
    this.group.add(this.#key, this.#key.target, this.#rim, this.#rim.target, this.#fill, this.#catcher);
    this.setShadowRadius(0.4);
  }

  get shadowColor(): Color {
    return this.#catcher.material.color;
  }

  /** The floor that only shows shadows. Hide it when an element brings its own floor. */
  set floor(visible: boolean) {
    this.#catcher.visible = visible;
  }

  setShadowRadius(radius: number): void {
    const camera = this.#key.shadow.camera;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = 0.1;
    camera.far = 4;
    camera.updateProjectionMatrix();
  }

  setQuality(quality: Quality): void {
    const size = SHADOW_SIZE[quality];
    if (this.#key.shadow.mapSize.x === size) return;
    this.#key.shadow.mapSize.set(size, size);
    // The blur is in texels: scale it with the map, or a small map smears its own edge onto the floor.
    this.#key.shadow.radius = 9 * (SHADOW_SIZE[quality] / 1024);
    this.#key.shadow.map?.dispose();
    this.#key.shadow.map = null;
  }

  apply(lighting: Lighting, theme: Theme): void {
    const from = MOODS[theme][lighting.mood];
    const t = lighting.mix?.amount ?? 0;
    const to = MOODS[theme][lighting.mix?.mood ?? lighting.mood];
    const blend = (x: string, y: string, out: Color): Color => out.copy(a.set(x)).lerp(b.set(y), t);
    const mix = (x: number, y: number): number => x + (y - x) * t;

    this.weights.ambient = this.weights.cold = this.weights.fire = 0;
    this.weights[lighting.mood] += 1 - t;
    this.weights[lighting.mix?.mood ?? lighting.mood] += t;

    blend(from.key, to.key, this.#key.color);
    this.#key.intensity = mix(from.keyIntensity, to.keyIntensity) * (lighting.key ?? 1);
    blend(from.rim, to.rim, this.#rim.color);
    this.#rim.intensity = mix(from.rimIntensity, to.rimIntensity) * (lighting.rim ?? 1);
    blend(from.sky, to.sky, this.#fill.color);
    blend(from.ground, to.ground, this.#fill.groundColor);
    this.#fill.intensity = mix(from.fillIntensity, to.fillIntensity) * (lighting.fill ?? 1);
    this.#scene.environmentIntensity = mix(from.environment, to.environment) * (lighting.fill ?? 1);
    blend(from.shadow, to.shadow, this.#catcher.material.color).lerp(b.set('#0a0402'), lighting.darkShadow ?? 0);
    this.#catcher.material.opacity = mix(from.shadowOpacity, to.shadowOpacity);

    const azimuth = ((lighting.azimuth ?? -48) * Math.PI) / 180;
    const elevation = ((lighting.elevation ?? 48) * Math.PI) / 180;
    this.#key.position.set(
      Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation),
    ).multiplyScalar(2);
    this.#rim.position.set(1.1, 0.75, -1.4);
  }

  dispose(): void {
    this.#key.dispose();
    this.#catcher.geometry.dispose();
    this.#catcher.material.dispose();
  }
}
