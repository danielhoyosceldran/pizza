import { BufferGeometry, Float32BufferAttribute } from 'three';
import { CAVITY } from '../../shared/enamel';

export type P3 = [x: number, y: number, z: number];

/** Height of the grill and of the lower element. */
export const GRILL_Y = 0.084;
export const LOWER_Y = -0.2;
export const TUBE = 0.0034;
/** The tray lies upside down: flat side up, sides flaring down to a rolled rim. */
export const TRAY = { halfWidth: 0.2275, halfDepth: 0.186, corner: 0.026 } as const;

const HALF_H = (CAVITY.top - CAVITY.bottom) / 2;
const MID_Y = (CAVITY.top + CAVITY.bottom) / 2;

/** Rounded rectangle walked anticlockwise, u in 0..1. Returns x, y and the outward normal. */
function outline(u: number, w: number, h: number, r: number, out: number[]): void {
  // Same share of the walk for each side whatever the size, so that nested outlines line up.
  const parts = [30 / 128, 8 / 128, 18 / 128, 8 / 128, 30 / 128, 8 / 128, 18 / 128, 8 / 128];
  let at = (((u % 1) + 1) % 1), k = 0;
  while (k < 7 && at >= parts[k]!) at -= parts[k++]!;
  const t = at / parts[k]!;
  const side = k >> 1;
  const a = side * Math.PI * 0.5;
  if (k % 2 === 1) {
    // Corner after each side: top right to top left walk starts at the right.
    const cx = side === 0 ? -1 : side === 1 ? -1 : 1, cy = side === 0 ? 1 : side === 1 ? -1 : side === 2 ? -1 : 1;
    const angle = a + Math.PI / 2 + t * Math.PI / 2;
    const nx = Math.cos(angle), ny = Math.sin(angle);
    out[0] = cx * (w - r) + nx * r; out[1] = cy * (h - r) + ny * r; out[2] = nx; out[3] = ny;
    return;
  }
  const s = 1 - 2 * t;
  if (side === 0) { out[0] = s * (w - r); out[1] = h; out[2] = 0; out[3] = 1; }
  else if (side === 1) { out[0] = -w; out[1] = s * (h - r); out[2] = -1; out[3] = 0; }
  else if (side === 2) { out[0] = -s * (w - r); out[1] = -h; out[2] = 0; out[3] = -1; }
  else { out[0] = w; out[1] = -s * (h - r); out[2] = 1; out[3] = 0; }
}

/** Profile of the enamel: how far in from the walls, depth, and the normal split between wall (1) and axis z (0). */
type Row = readonly [inset: number, z: number, wall: number, axis: number];
const ROWS: Row[] = (() => {
  const { back, front, corner } = CAVITY;
  const rows: Row[] = [];
  // Casing seen from above when the tray is out, then the flange around the mouth.
  rows.push([-0.03, front - 0.2, 1, 0]);
  rows.push([-0.03, front - 0.012, 1, 0], [-0.0295, front - 0.003, 0.8, 0.6], [-0.026, front, 0, 1], [-0.008, front, 0, 1]);
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * Math.PI * 0.5;
    rows.push([-0.008 + 0.008 * Math.sin(a), front - 0.008 * (1 - Math.cos(a)), -Math.sin(a), Math.cos(a)]);
  }
  for (let i = 1; i <= 13; i++) rows.push([0, front - 0.008 + (i / 13) * (back + corner - front + 0.008), -1, 0]);
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 0.5;
    rows.push([corner * (1 - Math.cos(a)), back + corner * (1 - Math.sin(a)), -Math.cos(a), Math.sin(a)]);
  }
  for (let i = 1; i <= 6; i++) rows.push([corner + (i / 6) * (HALF_H - corner), back, 0, 1]);
  return rows;
})();

const ring: number[] = [0, 0, 0, 0];
/** Point and normal of the enamel at u (around) and v (from the flange to the middle of the back), both 0..1. */
export function wallAt(u: number, v: number, position: number[], normal: number[]): void {
  const at = Math.min(v, 0.999999) * (ROWS.length - 1), k = Math.floor(at), t = at - k;
  const a = ROWS[k]!, b = ROWS[k + 1]!;
  const inset = a[0] + (b[0] - a[0]) * t;
  const { halfWidth, corner } = CAVITY;
  outline(u, halfWidth - inset, HALF_H - inset, Math.max(corner - inset, 0), ring);
  const wall = a[2] + (b[2] - a[2]) * t, axis = a[3] + (b[3] - a[3]) * t, long = Math.hypot(wall, axis);
  position[0] = ring[0]!; position[1] = ring[1]! + MID_Y; position[2] = a[1] + (b[1] - a[1]) * t;
  normal[0] = (ring[2]! * wall) / long; normal[1] = (ring[3]! * wall) / long; normal[2] = axis / long;
}

/** Triangles are turned to agree with the normals, so that no part can be inside out. */
function build(attributes: Record<string, [number[], number]>, index: number[]): BufferGeometry {
  const at = attributes['position']![0], normal = attributes['normal']![0];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3;
    const ex = at[b]! - at[a]!, ey = at[b + 1]! - at[a + 1]!, ez = at[b + 2]! - at[a + 2]!;
    const fx = at[c]! - at[a]!, fy = at[c + 1]! - at[a + 1]!, fz = at[c + 2]! - at[a + 2]!;
    const facing = (ey * fz - ez * fy) * (normal[a]! + normal[b]! + normal[c]!) + (ez * fx - ex * fz) * (normal[a + 1]! + normal[b + 1]! + normal[c + 1]!)
      + (ex * fy - ey * fx) * (normal[a + 2]! + normal[b + 2]! + normal[c + 2]!);
    if (facing < 0) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  }
  const geometry = new BufferGeometry();
  for (const [name, [values, size]] of Object.entries(attributes)) geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  geometry.setIndex(index);
  return geometry;
}

function grid(columns: number, rows: number, index: number[], start = 0): void {
  const stride = columns + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = start + j * stride + i, b = a + 1, c = a + stride, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
}

export function createWalls(detail: number): BufferGeometry {
  const columns = Math.round(128 * detail), rows = ROWS.length - 1;
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  const p: number[] = [0, 0, 0], n: number[] = [0, 0, 0];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    wallAt(i / columns, j / rows, p, n);
    position.push(...p); normal.push(...n); uv.push(i / columns, j / rows);
  }
  grid(columns, rows, index);
  return build({ position: [position, 3], normal: [normal, 3], uv: [uv, 2] }, index);
}

export function createTray(detail: number): BufferGeometry {
  // Inset from the rim, height, normal out, normal up.
  const rows: [number, number, number, number][] = [[TRAY.halfDepth, 0, 0, 1], [0.1, 0, 0, 1], [0.04, 0, 0, 1], [0.0185, 0, 0, 1]];
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * 1.25;
    rows.push([0.0185 - 0.005 * Math.sin(a), -0.005 * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
  }
  rows.push([0.0085, -0.0165, 0.95, 0.32]);
  for (let i = 0; i <= 6; i++) {
    const a = 0.5 - (i / 6) * 3.4;
    rows.push([0.0035 - 0.0032 * Math.cos(a), -0.0185 + 0.0026 * Math.sin(a) + 0.0008, Math.cos(a), Math.sin(a)]);
  }
  const columns = Math.round(64 * Math.max(detail, 1));
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  for (const [inset, y, out, up] of rows) for (let i = 0; i <= columns; i++) {
    outline(i / columns, TRAY.halfWidth - inset, TRAY.halfDepth - inset, Math.max(TRAY.corner - inset, 0), ring);
    const long = Math.hypot(out, up);
    position.push(ring[0]!, y - 0.0005, -ring[1]!);
    normal.push((ring[2]! * out) / long, up / long, (-ring[3]! * out) / long);
  }
  grid(columns, rows.length - 1, index);
  return build({ position: [position, 3], normal: [normal, 3] }, index);
}

/** Rounds the corners of a polyline and samples it evenly. */
export function rounded(points: readonly P3[], radii: readonly number[], step: number, even = true): P3[] {
  const dense: P3[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!, a = points[i - 1]!, b = points[i + 1]!, r = radii[i - 1]!;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]), lb = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
    const da = [0, 1, 2].map((k) => (a[k]! - p[k]!) / la), db = [0, 1, 2].map((k) => (b[k]! - p[k]!) / lb);
    // Right angles only: a circle through both tangent points.
    for (let j = 0; j <= 8; j++) {
      const t = (j / 8) * Math.PI * 0.5;
      dense.push([0, 1, 2].map((k) => p[k]! + r * (da[k]! * (1 - Math.sin(t)) + db[k]! * (1 - Math.cos(t)))) as P3);
    }
  }
  dense.push(points[points.length - 1]!);
  if (!even) {
    // For drawing: the bends as they are and long pieces in between.
    const out: P3[] = [dense[0]!];
    for (let i = 1; i < dense.length; i++) {
      const a = dense[i - 1]!, b = dense[i]!, pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step);
      for (let k = 1; k <= pieces; k++) out.push([0, 1, 2].map((j) => a[j]! + ((b[j]! - a[j]!) * k) / pieces) as P3);
    }
    return out;
  }
  const lengths = [0];
  for (let i = 1; i < dense.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(...[0, 1, 2].map((k) => dense[i]![k]! - dense[i - 1]![k]!)));
  const total = lengths[lengths.length - 1]!, count = Math.max(2, Math.round(total / step));
  const out: P3[] = [];
  let k = 1;
  for (let i = 0; i <= count; i++) {
    const at = (i / count) * total;
    while (k < dense.length - 1 && lengths[k]! < at) k++;
    const span = lengths[k]! - lengths[k - 1]!, t = span > 0 ? (at - lengths[k - 1]!) / span : 0;
    out.push([0, 1, 2].map((j) => dense[k - 1]![j]! + (dense[k]![j]! - dense[k - 1]![j]!) * t) as P3);
  }
  return out;
}

/** Centre line of the grill: from the back wall, three runs each side and a crossing near the mouth. */
export function grillPath(step: number, even = true): P3[] {
  const y = GRILL_Y, u = 0.0325;
  const xz: [number, number][] = [
    [-0.035, -0.21], [-0.035, 0.125], [-0.1, 0.125], [-0.1, -0.145], [-0.165, -0.145], [-0.165, 0.158],
    [0.165, 0.158], [0.165, -0.145], [0.1, -0.145], [0.1, 0.125], [0.035, 0.125], [0.035, -0.21],
  ];
  const path = rounded(xz.map(([x, z]) => [x, y, z]), [u, u, u, u, 0.03, 0.03, u, u, u, u], step, even);
  // Hot metal sags a little between its supports.
  for (const p of path) p[1] -= 0.0016 * Math.sin((p[2] + 0.2) * 9) * (0.6 + 0.4 * Math.sin(p[0] * 40));
  return path;
}

export function lowerPath(step: number, even = true): P3[] {
  const xz: [number, number][] = [[-0.04, -0.21], [-0.04, -0.13], [-0.18, -0.13], [-0.18, 0.15], [0.18, 0.15], [0.18, -0.13], [0.04, -0.13], [0.04, -0.21]];
  return rounded(xz.map(([x, z]) => [x, LOWER_Y, z]), [0.03, 0.03, 0.05, 0.05, 0.03, 0.03], step, even);
}

/** Collects tubes and lathes that share one material. */
export class Parts {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  /** Per vertex: x along the tube 0..1, y which tube. Or, for fittings: albedo grey, metalness. */
  readonly data: number[] = [];
  readonly index: number[] = [];

  tube(path: readonly P3[], radius: number, sides: number, data: (along: number) => readonly [number, number, number]): this {
    const start = this.position.length / 3;
    const walked = [0];
    const upright = path.every((p) => Math.abs(p[2] - path[0]![2]) < 1e-6);
    for (let i = 1; i < path.length; i++) walked.push(walked[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1], path[i]![2] - path[i - 1]![2]));
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
      // Both neighbours count the same, or a short piece after a long one would pinch the tube.
      const la = Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) || 1;
      const t = [0, 1, 2].map((k) => (p[k]! - a[k]!) / la + (b[k]! - p[k]!) / lb), l = Math.hypot(...t);
      const [tx, ty, tz] = [t[0]! / l, t[1]! / l, t[2]! / l];
      // Side vector: horizontal, and always +z for tubes in an upright plane, or they would twist in the bends.
      let sx = -tz, sz = tx;
      const ls = Math.hypot(sx, sz);
      if (upright || ls < 0.01) { sx = 0; sz = 1; } else { sx /= ls; sz /= ls; }
      const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty;
      const lu = Math.hypot(ux, uy, uz) || 1;
      const extra = data(walked[i]! / walked[path.length - 1]!);
      for (let j = 0; j <= sides; j++) {
        const c = Math.cos((j / sides) * Math.PI * 2), s = Math.sin((j / sides) * Math.PI * 2);
        const nx = c * sx + (s * ux) / lu, ny = (s * uy) / lu, nz = c * sz + (s * uz) / lu;
        this.position.push(p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius);
        this.normal.push(nx, ny, nz);
        this.data.push(...extra);
      }
    });
    grid(sides, path.length - 1, this.index, start);
    return this;
  }

  /** Surface of revolution around an axis parallel to z. Profile: radius, z, normal out, normal z. */
  lathe(cx: number, cy: number, profile: readonly (readonly [r: number, z: number, out: number, axis: number])[], sides: number, data: (row: number) => readonly [number, number, number]): this {
    const start = this.position.length / 3;
    profile.forEach(([r, z, out, axis], i) => {
      const l = Math.hypot(out, axis);
      for (let j = 0; j <= sides; j++) {
        const c = Math.cos((j / sides) * Math.PI * 2), s = Math.sin((j / sides) * Math.PI * 2);
        this.position.push(cx + c * r, cy + s * r, z);
        this.normal.push((c * out) / l, (s * out) / l, axis / l);
        this.data.push(...data(i));
      }
    });
    grid(sides, profile.length - 1, this.index, start);
    return this;
  }

  build(extra: Record<string, [number[], number]> = {}): BufferGeometry {
    return build({ position: [this.position, 3], normal: [this.normal, 3], aData: [this.data, 3], ...extra }, this.index);
  }
}

/** Wire guides, lamp, tube holders, wall sockets and the door seal: one mesh. aData: albedo, metalness, roughness. */
export function createFittings(detail: number): Parts {
  const parts = new Parts();
  const chrome = (): readonly [number, number, number] => [0.62, 1, 0.2];
  const sides = detail > 0.9 ? 7 : 5;
  const { halfWidth, front, back, top } = CAVITY;
  for (const side of [-1, 1]) {
    const x = side * (halfWidth - 0.011), wall = side * (halfWidth + 0.002);
    for (const z of [-0.145, 0.15]) {
      parts.tube(rounded([[wall, 0.083, z], [x, 0.083, z], [x, -0.196, z], [wall, -0.196, z]], [0.006, 0.006], 0.02), 0.0021, sides, chrome);
    }
    for (const y of [0.052, -0.0225, -0.082, -0.142]) {
      for (const [dy, r] of [[0, 0.0021], [0.0125, 0.0016]] as const) {
        const inner = x - side * (dy === 0 ? 0.0045 : 0.0035);
        parts.tube(rounded([[x, y + dy, -0.143], [inner, y + dy, -0.143], [inner, y + dy, 0.15], [x, y + dy, 0.15]], [0.003, 0.003], 0.025), r, sides, chrome);
      }
    }
  }
  // Sockets where the grill enters the wall.
  for (const [x, y] of [[-0.035, GRILL_Y], [0.035, GRILL_Y], [-0.04, LOWER_Y], [0.04, LOWER_Y]] as const) {
    parts.lathe(x, y, [[0.0034, back + 0.014, 0, 1], [0.0062, back + 0.0135, 0.4, 1], [0.0066, back + 0.012, 1, 0.2], [0.0066, back + 0.003, 1, 0], [0.0115, back + 0.0026, 0.2, 1], [0.012, back, 1, 0]], 28, () => [0.42, 0.7, 0.45]);
  }
  // Holders: a wire across, hung from the ceiling.
  for (const z of [-0.075, 0.075]) {
    const y = GRILL_Y - TUBE - 0.0012;
    parts.tube(rounded([[-0.18, top, z], [-0.18, y, z], [0.18, y, z], [0.18, top, z]], [0.004, 0.004], 0.012), 0.0012, 5, () => [0.3, 1, 0.45]);
  }
  // Lamp behind its glass.
  const glass = (row: number): readonly [number, number, number] => (row < 6 ? [0.05, 0.0, 0.05] : [0.55, 1, 0.3]);
  parts.lathe(0.142, 0.052, [[0.0001, back + 0.013, 0, 1], [0.008, back + 0.0124, 0.3, 1], [0.0145, back + 0.0105, 0.6, 1], [0.0195, back + 0.0072, 1, 0.8], [0.0215, back + 0.004, 1, 0.3], [0.0215, back + 0.0035, 1, 0],
    [0.0216, back + 0.005, -0.4, 1], [0.024, back + 0.0058, 0.2, 1], [0.0262, back + 0.0045, 1, 0.6], [0.0268, back, 1, 0]], 32, glass);
  // Door seal on the flange.
  const seal: P3[] = [];
  const p = [0, 0, 0, 0];
  for (let i = 0; i <= 128; i++) {
    outline(i / 128, halfWidth + 0.017, HALF_H + 0.017, CAVITY.corner + 0.017, p);
    seal.push([p[0]!, p[1]! + MID_Y, front + 0.002]);
  }
  return parts.tube(seal, 0.0042, 5, () => [0.035, 0, 0.75]);
}
