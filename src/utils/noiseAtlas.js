import * as THREE from 'three';

function hash22Periodic(ix, iy, period, seed) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const s1 = Math.sin(px * 127.1 + py * 311.7 + seed * 19.31) * 43758.5453;
  const s2 = Math.sin(px * 269.5 + py * 183.3 + seed * 47.17) * 43758.5453;
  return [s1 - Math.floor(s1), s2 - Math.floor(s2)];
}

function periodicVoronoiRidge(u, v, cells, seed) {
  const px = u * cells;
  const py = v * cells;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;

  let md = 8.0;
  let md2 = 8.0;

  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const [ox, oy] = hash22Periodic(ix + i, iy + j, cells, seed);
      const rx = i + (0.14 + 0.72 * ox) - fx;
      const ry = j + (0.14 + 0.72 * oy) - fy;
      const d = rx * rx + ry * ry;
      if (d < md) {
        md2 = md;
        md = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }

  const edge = Math.sqrt(md2) - Math.sqrt(md);
  const ridge = Math.max(0.0, Math.min(1.0, 1.0 - edge * 2.45));
  return Math.pow(ridge, 3.6);
}

function periodicValueNoise(u, v, period, seed) {
  const px = u * period;
  const py = v * period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);

  const a = hash22Periodic(ix, iy, period, seed)[0];
  const b = hash22Periodic(ix + 1, iy, period, seed)[0];
  const c = hash22Periodic(ix, iy + 1, period, seed)[0];
  const d = hash22Periodic(ix + 1, iy + 1, period, seed)[0];

  const x0 = a + (b - a) * ux;
  const x1 = c + (d - c) * ux;
  return x0 + (x1 - x0) * uy;
}

/**
 * Generates a tileable 256x256 RGBA lookup texture once at startup:
 *  R = periodic Voronoi caustic ridge layer A
 *  G = periodic Voronoi caustic ridge layer B
 *  B = tileable 3-octave FBM noise (canopy gobos, foam, moss)
 *  A = fine tileable grain noise (rock crystals & water shimmer)
 */
export function createSharedNoiseAtlasTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      const c1 = periodicVoronoiRidge(u, v, 8, 13.7);
      const c2 = periodicVoronoiRidge((u + 0.37) % 1.0, (v + 0.61) % 1.0, 11, 59.3);

      const fbm =
        0.54 * periodicValueNoise(u, v, 6, 3.1) +
        0.30 * periodicValueNoise(u, v, 12, 11.7) +
        0.16 * periodicValueNoise(u, v, 24, 29.5);

      const fine =
        0.65 * periodicValueNoise(u, v, 32, 41.2) +
        0.35 * periodicValueNoise(u, v, 64, 73.8);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(Math.max(0, Math.min(1, c1)) * 255);
      data[idx + 1] = Math.round(Math.max(0, Math.min(1, c2)) * 255);
      data[idx + 2] = Math.round(Math.max(0, Math.min(1, fbm)) * 255);
      data[idx + 3] = Math.round(Math.max(0, Math.min(1, fine)) * 255);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}