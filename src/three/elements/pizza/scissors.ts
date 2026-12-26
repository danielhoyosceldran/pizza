import { CylinderGeometry, EllipseCurve, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, TubeGeometry, Vector3, type BufferGeometry, type Texture, BufferAttribute, CatmullRomCurve3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CUT } from './layout';
import { clamp01, mix, ramp } from './ease';

/** One half: blade along +x with its edge down, shank and ring behind the pivot. Metres. */
function createHalf(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0.122, -0.0006);
  shape.bezierCurveTo(0.105, 0.005, 0.07, 0.0085, 0.02, 0.0098);
  shape.bezierCurveTo(-0.005, 0.0105, -0.03, 0.0125, -0.066, 0.0185);
  shape.lineTo(-0.068, 0.0125);
  shape.bezierCurveTo(-0.04, 0.0045, -0.022, -0.004, -0.004, -0.0062);
  shape.bezierCurveTo(0.03, -0.0066, 0.08, -0.0040, 0.122, -0.0014);
  const blade = new ExtrudeGeometry(shape, { depth: 0.0016, bevelThickness: 0.0005, bevelSize: 0.0007, bevelSegments: 2, curveSegments: 9 });
  // Hollow-ground faces: slightly round, so that the light runs along them.
  const at = blade.getAttribute('position'), normal = blade.getAttribute('normal');
  for (let i = 0; i < at.count; i++) {
    const z = normal.getZ(i);
    if (Math.abs(z) < 0.9) continue;
    const n = new Vector3((at.getX(i) - 0.03) * 3.2, (at.getY(i) - 0.001) * 42, z).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  const oval = new EllipseCurve(-0.094, 0.0225, 0.0285, 0.0185, 0, Math.PI * 2, false, 0.28).getPoints(26).slice(0, -1).map((p) => new Vector3(p.x, p.y, 0.001));
  const ring = new TubeGeometry(new CatmullRomCurve3(oval, true), 34, 0.0041, 8, true).toNonIndexed();
  const screw = new CylinderGeometry(0.0042, 0.0046, 0.0068, 16).rotateX(Math.PI / 2).toNonIndexed();
  const whole = mergeGeometries([blade, ring, screw]);
  // The ground bevel along the edge is duller than the back of the blade.
  const place = whole.getAttribute('position'), tone = new Float32Array(place.count * 3);
  for (let i = 0; i < place.count; i++) tone.fill(place.getX(i) < -0.06 ? 0.95 : mix(0.42, 1, ramp(-0.006, 0.009, place.getY(i))), i * 3, i * 3 + 3);
  whole.setAttribute('color', new BufferAttribute(tone, 3));
  for (const part of [blade, ring, screw]) part.dispose();
  return whole;
}

/** Kitchen scissors: two cuts, two snips each. */
export class Scissors {
  readonly root = new Group();
  readonly #upper: Mesh;
  readonly #lower: Mesh;
  readonly #steel: MeshStandardMaterial;

  constructor(environment: Texture) {
    this.#steel = new MeshStandardMaterial({ color: '#e9ebee', vertexColors: true, metalness: 1, roughness: 0.25, envMap: environment, envMapIntensity: 1 });
    const half = createHalf();
    this.#lower = new Mesh(half, this.#steel);
    this.#upper = new Mesh(half, this.#steel);
    // The other half is the same piece turned over.
    this.#upper.rotation.order = 'ZXY';
    this.#upper.rotation.x = Math.PI;
    this.#lower.position.z = 0.0012;
    this.#upper.position.z = -0.0012;
    for (const mesh of [this.#lower, this.#upper]) mesh.castShadow = true;
    this.root.rotation.order = 'YZX';
    this.root.add(this.#lower, this.#upper);
    this.root.name = 'pizza-scissors';
  }

  set glow(value: number) { this.#steel.envMapIntensity = value; }

  /** t = 0..1 of cut 0 or 1. Returns how far the cut has come: 1 = not begun, 0 = at the centre. */
  pose(cut: 0 | 1, t: number): number {
    const first = ramp(0.22, 0.46, t), again = ramp(0.46, 0.58, t), second = ramp(0.58, 0.82, t);
    const away = 1 - ramp(0, 0.22, t) + ramp(0.84, 1, t);
    const open = mix(mix(0.5, 0.04, first), 0.42, again) * (1 - second) + 0.03 * second;
    const r = mix(0.186, 0.112, again) + 0.30 * away, y = mix(0.047, 0.060, again) + 0.13 * away;
    const a = CUT[cut] + 0.25 * away * (cut ? 1 : -1);
    this.root.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    this.root.rotation.set(0, Math.PI - a, mix(-0.26, -0.40, again) + 0.2 * away);
    this.#lower.rotation.z = -open / 2;
    this.#upper.rotation.z = open / 2;
    return t < 0.22 ? 1 : mix(mix(0.160, 0.078, clamp01((t - 0.22) / 0.24)), 0, clamp01((t - 0.58) / 0.24));
  }

  dispose(): void {
    this.#lower.geometry.dispose();
    this.#steel.dispose();
  }
}
