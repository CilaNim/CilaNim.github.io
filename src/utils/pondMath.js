import * as THREE from 'three';

export const WATER_SIZE = 14.0;
export const TERRAIN_SIZE = 20.0;
export const WATER_SIM_RES = 256;

export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic seeded PRNG (Mulberry32)
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic 2D value noise + FBM for matching CPU terrain & Koi collision
function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm2D(x, z, octaves = 4) {
  let value = 0.0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (noise2D(x * freq, z * freq) * 2.0 - 1.0);
    freq *= 2.03;
    amp *= 0.5;
  }
  return value;
}

/**
 * Organic kidney-like garden pond outline radius as a function of polar angle.
 */
export function getPondBoundaryRadius(theta) {
  return (
    4.85 +
    0.52 * Math.cos(2.0 * theta - 0.45) +
    0.34 * Math.sin(3.0 * theta + 0.85) +
    0.16 * Math.cos(4.0 * theta + 1.45) -
    0.11 * Math.sin(5.0 * theta - 0.35)
  );
}

/**
 * Shared terrain / pond basin height function at world (x, z).
 * Water surface rests at y = 0.0.
 */
export function getPondBedHeight(x, z) {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const boundaryR = getPondBoundaryRadius(theta);
  const normDist = r / boundaryR;

  const macroNoise = fbm2D(x * 0.38 + 3.1, z * 0.38 - 1.7, 4);
  const detailNoise = fbm2D(x * 1.4 - 4.5, z * 1.4 + 2.3, 3);

  if (normDist < 1.0) {
    // Inside basin: shallow gravel shelf transitioning to deep central bowl
    const t = 1.0 - normDist;
    const shelf = -0.26 * smoothstep(0.0, 0.16, t);
    const deepBowl = -1.52 * smoothstep(0.14, 0.82, t);
    const reliefScale = smoothstep(0.02, 0.3, t);
    return shelf + deepBowl + macroNoise * 0.14 * reliefScale + detailNoise * 0.035 * reliefScale;
  }

  // Outside pond: gentle mossy garden bank rising above y = 0
  const bankT = normDist - 1.0;
  const rise = 0.56 * smoothstep(0.0, 0.65, bankT) + 0.14 * Math.min(bankT, 1.2);
  const bankNoise = macroNoise * 0.19 * smoothstep(0.02, 0.35, bankT) + detailNoise * 0.04;
  return rise + bankNoise;
}

export function worldToWaterUV(x, z, out = new THREE.Vector2()) {
  out.set(x / WATER_SIZE + 0.5, 0.5 - z / WATER_SIZE);
  return out;
}

export function waterUVToWorld(u, v, out = new THREE.Vector2()) {
  out.set((u - 0.5) * WATER_SIZE, (0.5 - v) * WATER_SIZE);
  return out;
}

/**
 * Curated organic river boulder descriptors shared between Rock geometry,
 * water boundary simulation, and Koi obstacle avoidance.
 */
export function generateBoulderSpecs() {
  const rng = createRng(94217);
  const specs = [];

  // 1. Perimeter natural stone clusters around the pond rim
  const rimCount = 26;
  for (let i = 0; i < rimCount; i++) {
    const baseAngle = (i / rimCount) * Math.PI * 2.0 + (rng() - 0.5) * 0.16;
    const rRim = getPondBoundaryRadius(baseAngle);
    // Alternate between slightly overhanging/half-submerged edge stones and outer bank boulders
    const radialOffset = (i % 3 === 0 ? -0.18 : 0.28) + (rng() - 0.5) * 0.35;
    const dist = rRim + radialOffset;
    const x = Math.cos(baseAngle) * dist;
    const z = Math.sin(baseAngle) * dist;
    const bedY = getPondBedHeight(x, z);

    const scaleX = 0.38 + rng() * 0.58;
    const scaleY = 0.26 + rng() * 0.38;
    const scaleZ = 0.36 + rng() * 0.54;

    specs.push({
      x,
      y: bedY + scaleY * 0.36,
      z,
      scaleX,
      scaleY,
      scaleZ,
      rotY: rng() * Math.PI * 2.0,
      rotX: (rng() - 0.5) * 0.25,
      rotZ: (rng() - 0.5) * 0.25,
      seed: Math.floor(rng() * 100000),
      collisionRadius: Math.max(scaleX, scaleZ) * 0.92,
      submerged: false,
      kind: 'boulder'
    });

    // Add companion smaller cobbles beside larger boulders
    if (i % 2 === 0) {
      const subAngle = baseAngle + (rng() - 0.5) * 0.14;
      const subDist = dist + (rng() > 0.5 ? 0.42 : -0.34);
      const sx = Math.cos(subAngle) * subDist;
      const sz = Math.sin(subAngle) * subDist;
      const sBedY = getPondBedHeight(sx, sz);
      const sScale = 0.18 + rng() * 0.22;
      specs.push({
        x: sx,
        y: sBedY + sScale * 0.32,
        z: sz,
        scaleX: sScale * (0.9 + rng() * 0.4),
        scaleY: sScale * (0.65 + rng() * 0.3),
        scaleZ: sScale * (0.9 + rng() * 0.4),
        rotY: rng() * Math.PI * 2.0,
        rotX: (rng() - 0.5) * 0.3,
        rotZ: (rng() - 0.5) * 0.3,
        seed: Math.floor(rng() * 100000),
        collisionRadius: sScale * 1.1,
        submerged: sBedY < -0.15,
        kind: 'cobble'
      });
    }
  }

  // 2. Submerged stepping/accent rocks inside the pond basin for depth & Koi navigation
  const innerAngles = [0.65, 2.55, 4.35];
  const innerFrac = [0.42, 0.55, 0.48];
  for (let i = 0; i < innerAngles.length; i++) {
    const a = innerAngles[i];
    const r = getPondBoundaryRadius(a) * innerFrac[i];
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const bedY = getPondBedHeight(x, z);
    const rx = 0.48 + rng() * 0.26;
    const ry = 0.28 + rng() * 0.18;
    const rz = 0.42 + rng() * 0.24;
    specs.push({
      x,
      y: bedY + ry * 0.32,
      z,
      scaleX: rx,
      scaleY: ry,
      scaleZ: rz,
      rotY: rng() * Math.PI * 2.0,
      rotX: (rng() - 0.5) * 0.18,
      rotZ: (rng() - 0.5) * 0.18,
      seed: Math.floor(rng() * 100000),
      collisionRadius: Math.max(rx, rz) * 1.15,
      submerged: true,
      kind: 'boulder'
    });
  }

  // 3. Flat waterside stone slabs & extra submerged accent rocks (isolated PRNG preserves base layout)
  const accentRng = createRng(63821);
  const slabAngles = [0.22, 0.98, 1.72, 2.45, 3.18, 3.96, 4.72, 5.52];
  for (let i = 0; i < slabAngles.length; i++) {
    const a = slabAngles[i] + (accentRng() - 0.5) * 0.08;
    const rRim = getPondBoundaryRadius(a);
    const dist = rRim - 0.18 + (accentRng() - 0.5) * 0.20;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const bedY = getPondBedHeight(x, z);
    const sx = 0.46 + accentRng() * 0.26;
    const sy = 0.10 + accentRng() * 0.055;
    const sz = 0.40 + accentRng() * 0.24;
    specs.push({
      x,
      y: bedY + sy * 0.42,
      z,
      scaleX: sx,
      scaleY: sy,
      scaleZ: sz,
      rotY: a + Math.PI * 0.5 + (accentRng() - 0.5) * 0.45,
      rotX: (accentRng() - 0.5) * 0.10,
      rotZ: (accentRng() - 0.5) * 0.10,
      seed: Math.floor(accentRng() * 100000),
      collisionRadius: Math.max(sx, sz) * 0.92,
      submerged: false,
      kind: 'slab'
    });
  }

  const extraInnerAngles = [0.15, 1.88, 3.35, 4.85];
  const extraInnerFracs = [0.62, 0.64, 0.62, 0.60];
  for (let i = 0; i < extraInnerAngles.length; i++) {
    const a = extraInnerAngles[i];
    const r = getPondBoundaryRadius(a) * extraInnerFracs[i];
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const bedY = getPondBedHeight(x, z);
    const rx = 0.34 + accentRng() * 0.18;
    const ry = 0.19 + accentRng() * 0.11;
    const rz = 0.32 + accentRng() * 0.16;
    specs.push({
      x,
      y: bedY + ry * 0.32,
      z,
      scaleX: rx,
      scaleY: ry,
      scaleZ: rz,
      rotY: accentRng() * Math.PI * 2.0,
      rotX: (accentRng() - 0.5) * 0.16,
      rotZ: (accentRng() - 0.5) * 0.16,
      seed: Math.floor(accentRng() * 100000),
      collisionRadius: Math.max(rx, rz) * 1.12,
      submerged: true,
      kind: 'boulder'
    });
  }

  const shelfCobbleAngles = [0.88, 2.15, 2.95, 3.82, 4.62, 5.36];
  const shelfCobbleFracs = [0.80, 0.78, 0.82, 0.79, 0.83, 0.77];
  for (let i = 0; i < shelfCobbleAngles.length; i++) {
    const a = shelfCobbleAngles[i];
    const r = getPondBoundaryRadius(a) * shelfCobbleFracs[i];
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const bedY = getPondBedHeight(x, z);
    const rx = 0.22 + accentRng() * 0.12;
    const ry = 0.11 + accentRng() * 0.06;
    const rz = 0.20 + accentRng() * 0.11;
    specs.push({
      x,
      y: bedY + ry * 0.30,
      z,
      scaleX: rx,
      scaleY: ry,
      scaleZ: rz,
      rotY: accentRng() * Math.PI * 2.0,
      rotX: (accentRng() - 0.5) * 0.22,
      rotZ: (accentRng() - 0.5) * 0.22,
      seed: Math.floor(accentRng() * 100000),
      collisionRadius: Math.max(rx, rz) * 1.05,
      submerged: true,
      kind: 'cobble'
    });
  }

  return specs;
}

/**
 * Bakes a 256x256 HalfFloat RGBA DataTexture used by GPGPU water simulation & surface shader:
 * R = fluid mask (1.0 inside unobstructed water, 0.0 on bank or emergent boulders)
 * G = bed elevation y (meters)
 * B = normalized distance inside pond shore (0 at edge, 1 deep interior)
 * A = 1.0
 */
export function buildPondInfoTexture(boulders, resolution = WATER_SIM_RES) {
  const data = new Uint16Array(resolution * resolution * 4);
  const worldPos = new THREE.Vector2();

  for (let row = 0; row < resolution; row++) {
    const v = (row + 0.5) / resolution;
    for (let col = 0; col < resolution; col++) {
      const u = (col + 0.5) / resolution;
      waterUVToWorld(u, v, worldPos);
      const x = worldPos.x;
      const z = worldPos.y;

      const bedY = getPondBedHeight(x, z);
      const r = Math.hypot(x, z);
      const boundR = getPondBoundaryRadius(Math.atan2(z, x));
      let shoreMargin = boundR - r;

      let effectiveBedY = bedY;
      // Factor in boulders protruding near or above water surface so waves bounce off them
      for (let i = 0; i < boulders.length; i++) {
        const b = boulders[i];
        const dx = x - b.x;
        const dz = z - b.z;
        const cosR = Math.cos(-b.rotY);
        const sinR = Math.sin(-b.rotY);
        const lx = (dx * cosR - dz * sinR) / b.scaleX;
        const lz = (dx * sinR + dz * cosR) / b.scaleZ;
        const d2 = lx * lx + lz * lz;
        if (d2 < 1.0) {
          const shapeExp = b.kind === 'slab' ? 0.30 : 0.50;
          const dome = Math.pow(Math.max(0.0, 1.0 - d2), shapeExp);
          const rockTopY = b.y + dome * b.scaleY * 0.85;
          if (rockTopY > effectiveBedY) {
            effectiveBedY = rockTopY;
          }
          const rockEdgeDist = (Math.sqrt(d2) - 1.0) * Math.min(b.scaleX, b.scaleZ);
          if (rockTopY > -0.02) {
            shoreMargin = Math.min(shoreMargin, Math.max(0.0, -rockEdgeDist));
          }
        }
      }

      // Smooth fluid mask around y = 0 shoreline & boulder contacts
      const fluidMask = 1.0 - smoothstep(-0.025, 0.02, effectiveBedY);
      const shoreNorm = clamp(shoreMargin / 1.5, 0.0, 1.0);

      const idx = (row * resolution + col) * 4;
      data[idx] = THREE.DataUtils.toHalfFloat(fluidMask);
      data[idx + 1] = THREE.DataUtils.toHalfFloat(effectiveBedY);
      data[idx + 2] = THREE.DataUtils.toHalfFloat(shoreNorm);
      data[idx + 3] = THREE.DataUtils.toHalfFloat(1.0);
    }
  }

  const texture = new THREE.DataTexture(data, resolution, resolution, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
