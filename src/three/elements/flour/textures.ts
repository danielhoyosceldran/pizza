import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { breathe, pause } from '../../shared/breathe';

const FINE = 512, COARSE = 256, WIDTH = 1024;

export interface CloudMaps {
  /** Four shapes in a 2 x 2 grid: 0 and 1 bursts, 2 and 3 jets thrown upwards. */
  shapes: DataTexture;
  /** Tileable dust. */
  veil: DataTexture;
}

/**
 * Unpacks the grey image baked by scripts/3d/flour/bake.mjs.
 * R, G: light from the right and from above (0.5 = even), B: light from behind, A: density.
 */
export async function loadClouds(url: string): Promise<CloudMaps> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Flour clouds: ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  await pause();
  const grey = context.getImageData(0, 0, canvas.width, canvas.height).data;

  const rest = breathe();
  const tile = async (out: Uint8Array, size: number, x0: number, y0: number, from: readonly [number, number], maps: readonly (readonly [number, number])[], wrap: boolean): Promise<void> => {
    for (let j = 0; j < FINE; j++) {
      await rest();
      // Textures start at the bottom row.
      const row = size - 1 - (y0 + j);
      const v = j * 0.5 - 0.25, v0 = Math.floor(v), fv = v - v0;
      const near = (n: number): number => (wrap ? (n + COARSE) % COARSE : Math.min(COARSE - 1, Math.max(0, n)));
      const ja = near(v0) * WIDTH, jb = near(v0 + 1) * WIDTH;
      for (let i = 0; i < FINE; i++) {
        const u = i * 0.5 - 0.25, u0 = Math.floor(u), fu = u - u0, ia = near(u0), ib = near(u0 + 1);
        const to = (row * size + x0 + i) * 4;
        for (let m = 0; m < 3; m++) {
          const [mx, my] = maps[m]!, base = my * WIDTH + mx;
          const top = grey[(base + ja + ia) * 4]! * (1 - fu) + grey[(base + ja + ib) * 4]! * fu;
          const low = grey[(base + jb + ia) * 4]! * (1 - fu) + grey[(base + jb + ib) * 4]! * fu;
          out[to + m] = top * (1 - fv) + low * fv;
        }
        out[to + 3] = grey[((from[1] + j) * WIDTH + from[0] + i) * 4]!;
      }
    }
  };

  const atlas = new Uint8Array(1024 * 1024 * 4), dust = new Uint8Array(FINE * FINE * 4);
  for (let s = 0; s < 4; s++) {
    const x = (s % 2) * FINE, y = Math.floor(s / 2) * FINE;
    await tile(atlas, 1024, x, y, [x, y], [0, 1, 2].map((m) => [s * COARSE, 1984 + m * COARSE] as const), false);
  }
  await tile(dust, FINE, 0, 0, [32, 1056], [[640, 1056], [640, 1376], [640, 1696]], true);

  const make = (data: Uint8Array<ArrayBuffer>, size: number): DataTexture => {
    const texture = new DataTexture(data, size, size, RGBAFormat);
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  };
  const maps = { shapes: make(atlas, 1024), veil: make(dust, FINE) };
  maps.veil.anisotropy = 4;
  maps.veil.wrapS = maps.veil.wrapT = RepeatWrapping;
  return maps;
}
