/**
 * The stretched dough. `dough` draws it until the end of `stretch` and `pizza` takes over from `bake1`,
 * so both must build it from here to meet without a jump. Metres, base at y = 0, centred on the origin.
 */
export const DISC = {
  /** Mean outer radius. The outline wanders by up to 3 %. */
  radius: 0.14,
  /** Mean height of the raw rim, and what baking adds to it at inflate = 1 (0.035 in all; bubbles stand a little higher). */
  rim: 0.0165,
  rise: 0.0185,
  /** Width of the rim: it changes all around between these two. */
  rimWidth: [0.018, 0.028],
  /** Thickness of the middle before the fingers sink into it, and how deep they go. */
  centre: 0.0065,
  print: 0.0045,
  /** Finger prints. Pass it to doughDisc() as `prints`. */
  prints: 10,
} as const;

/**
 * The ball kept for later: it stays at the back, in half light, from `divide` to `ideas`.
 * Shape: a dome with these half sizes. `tint` multiplies the dough colour in each theme.
 */
export const SECOND_BALL = { position: [0.17, 0, -0.24], halfWidth: 0.06, height: 0.072, provedHalfWidth: 0.075, provedHeight: 0.065, tint: { light: '#efdfd6', dark: '#b0a29c' } } as const;

const f = (x: number): string => x.toFixed(5);

/** Slow uneven waves along the outline: turns, offset, gain. Same numbers in TypeScript and GLSL. */
const WAVES = [[1, 0.7, 0.3], [3, 2.1, 0.26], [4, 5.2, 0.2], [7, 4.0, 0.16], [11, 0.4, 0.1]] as const;
/** Gas that fled to the rim: angle, half length along the rim in radians, extra height, where across the rim (-1..1). */
const RIM_GAS = [[0.35, 0.095, 0.55, -0.1], [1.32, 0.07, 0.42, -0.35], [2.15, 0.105, 0.5, 0], [3.35, 0.08, 0.45, -0.2], [4.1, 0.1, 0.58, -0.05], [5.05, 0.07, 0.42, -0.3], [5.62, 0.085, 0.48, 0.05]] as const;

/** Finger prints in the order they are pressed: x, z, radius, depth. */
const PRINTS = [[0.01, 0.006, 0.03, 0.8], [-0.03, 0.024, 0.022, 0.7], [0.024, -0.034, 0.025, 0.9], [0.05, 0.022, 0.024, 1.0], [-0.034, -0.032, 0.026, 0.9], [0.014, 0.056, 0.024, 0.8], [-0.07, -0.004, 0.022, 1.0], [-0.016, -0.076, 0.023, 0.9], [0.066, -0.036, 0.022, 0.8], [-0.046, 0.066, 0.021, 0.9]] as const;

const waveSum = WAVES.map(([n, o, g]) => `${f(g)} * sin(a * ${f(n)} + ${f(o)})`).join(' + ');
const vec = (values: readonly number[]): string => `vec${values.length}(${values.map(f).join(', ')})`;

/**
 * vec3 doughDisc(vec2 dir, float phi, float pressed, float inflate, int prints, out float sheet)
 *   dir      unit vector, where around the disc
 *   phi      0 = middle of the top, PI/2 = outermost edge, PI = middle of the underside
 *   pressed  0..6 flat presses done; 6 = finished disc
 *   inflate  0..1 rim rise in the oven; 0 is exactly the shape `dough` leaves behind
 *   prints   always DISC.prints. Pass it as a uniform: Direct3D unrolls constant loops
 *   sheet    out: 0..1 how thin the dough is there, for translucency; below 0, gas under the rim
 */
export const DOUGH_DISC_GLSL = /* glsl */ `
const vec4 DISC_PRINTS[10] = vec4[10](${PRINTS.map(vec).join(', ')});
const vec4 DISC_GAS[7] = vec4[7](${RIM_GAS.map(vec).join(', ')});
float discWave(float a) { return ${waveSum}; }
vec3 doughDisc(vec2 dir, float phi, float pressed, float inflate, int prints, out float sheet) {
  float done = pressed / 6.0, a = atan(dir.y, dir.x), wave = discWave(a), other = discWave(a + 2.4);
  float open = 1.0 - (1.0 - done) * (1.0 - done);
  float swell = 0.0;
  for (int i = 0; i < prints && i < 7; i++) {
    float along = (mod(a - DISC_GAS[i].x + 9.42478, 6.28319) - 3.14159) / (DISC_GAS[i].y * 2.6);
    swell += DISC_GAS[i].z * exp(-along * along);
  }
  float outer = mix(0.078, ${f(DISC.radius)}, open) * (1.0 + 0.03 * wave + 0.012 * swell * done) * (1.0 + 0.02 * inflate);
  // The middle is flattened first and the flat part grows outwards; the rim keeps the air.
  float width = mix(0.066, mix(${f(DISC.rimWidth[0])}, ${f(DISC.rimWidth[1])}, clamp(0.5 + 0.8 * other, 0.0, 1.0)), open);
  float rho = outer * pow(max(sin(phi), 0.0), phi < PI * 0.5 ? 1.0 : 1.35);
  // Place across the rim: -1 inner foot, 0 crown, 1 outermost.
  float u = (rho - outer) / (width * 0.5) + 1.0;
  float gas = 0.0;
  for (int i = 0; i < prints && i < 7; i++) {
    float along = mod(a - DISC_GAS[i].x + 9.42478, 6.28319) - 3.14159;
    vec2 o = vec2(along / DISC_GAS[i].y, (u - DISC_GAS[i].w) * 0.8);
    gas += DISC_GAS[i].z * exp(-dot(o, o));
  }
  float tall = mix(0.052, ${f(DISC.rim)}, open) * (1.0 + 0.16 * other + gas * done * done) + ${f(DISC.rise)} * inflate * (1.0 - 0.6 * gas);
  float thin = mix(0.046, ${f(DISC.centre)}, min(done * 1.5, 1.0));
  // The inner foot wanders on its own, so the rim never reads as a moulded ring.
  float foot = 1.9 + 0.75 * discWave(a + 4.1);
  float s = clamp((u + foot) / foot, 0.0, 1.0), climb = mix(s * s * (3.0 - 2.0 * s), sqrt(1.0 - (1.0 - s) * (1.0 - s)), 0.2 * s);
  vec2 at = dir * rho;
  float print = 0.0;
  for (int i = 0; i < prints; i++) {
    vec2 o = (at - DISC_PRINTS[i].xy) / DISC_PRINTS[i].z;
    float e = dot(o, o);
    // Dough pushed out of the way stands up around each print.
    print += DISC_PRINTS[i].w * clamp(pressed * ${f(DISC.prints / 6)} - float(i), 0.0, 1.0) * (exp(-e * sqrt(e)) - 0.10 * exp(-(e - 2.4) * (e - 2.4)));
  }
  print = clamp(print, -0.5, 1.15);
  sheet = (1.0 - climb) * done * clamp(0.55 + 0.45 * print, 0.0, 1.0) - gas * climb * done;
  float belly = 0.34;
  float y = mix(thin - ${f(DISC.print)} * print, tall, climb);
  if (u > 0.0) y = tall * (belly + (1.0 - belly) * sqrt(max(1.0 - u * u, 0.0)));
  if (phi > PI * 0.5) y = tall * belly * (1.0 - pow(min(-cos(phi) * 1.35, 1.0), 0.8));
  return vec3(at.x, y, at.y);
}
`;

/** Height of the finished disc at a point, to lay things on it. */
export function doughDiscHeight(x: number, z: number, inflate = 0): number {
  const rho = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const wave = (a: number): number => WAVES.reduce((sum, [n, o, g]) => sum + Math.sin(a * n + o) * g, 0);
  const other = wave(angle + 2.4);
  const off = (at: number): number => ((((angle - at + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  const swell = RIM_GAS.reduce((sum, [at, long, high]) => sum + high * Math.exp(-((off(at) / (long * 2.6)) ** 2)), 0);
  const outer = DISC.radius * (1 + 0.03 * wave(angle) + 0.012 * swell) * (1 + 0.02 * inflate);
  if (rho >= outer) return 0;
  const width = DISC.rimWidth[0] + (DISC.rimWidth[1] - DISC.rimWidth[0]) * Math.min(1, Math.max(0, 0.5 + 0.8 * other));
  const u = (rho - outer) / (width * 0.5) + 1;
  const gas = RIM_GAS.reduce((sum, [at, long, high, across]) => {
    return sum + high * Math.exp(-((off(at) / long) ** 2 + ((u - across) * 0.8) ** 2));
  }, 0);
  const tall = DISC.rim * (1 + 0.16 * other + gas) + DISC.rise * inflate * (1 - 0.6 * gas);
  if (u > 0) return tall * (0.34 + 0.66 * Math.sqrt(1 - u * u));
  const foot = 1.9 + 0.75 * wave(angle + 4.1);
  const s = Math.min(1, Math.max(0, (u + foot) / foot));
  const smooth = s * s * (3 - 2 * s);
  const climb = smooth + (Math.sqrt(1 - (1 - s) ** 2) - smooth) * 0.2 * s;
  const pressed = PRINTS.reduce((sum, [px, pz, size, deep]) => {
    const e = ((x - px) ** 2 + (z - pz) ** 2) / size ** 2;
    return sum + deep * (Math.exp(-(e ** 1.5)) - 0.1 * Math.exp(-((e - 2.4) ** 2)));
  }, 0);
  const middle = DISC.centre - DISC.print * Math.min(1.15, Math.max(-0.5, pressed));
  return middle + (tall - middle) * climb;
}
