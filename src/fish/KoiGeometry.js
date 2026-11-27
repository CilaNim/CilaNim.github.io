import * as THREE from 'three';

/**
 * Builds an anatomical 3D Nishikigoi (Koi) BufferGeometry centered along Z:
 * +Z = snout (+0.46), -Z = caudal fin tip (-0.54), +Y = dorsal back.
 * Custom vertex attributes:
 *  - aSpinePos: normalized [0..1] from nose to tail tip for traveling wave skinning
 *  - aFinFactor: 0.0 on solid body, 0.1..1.0 from root to tip of fins
 */
export function createKoiGeometry() {
  const positions = [];
  const uvs = [];
  const spinePositions = [];
  const finFactors = [];
  const indices = [];

  const zStart = 0.46;
  const zPeduncle = -0.28;
  const zTailTip = -0.54;
  const totalLen = zStart - zTailTip; // 1.0

  function addVertex(x, y, z, u, v, finFactor) {
    positions.push(x, y, z);
    uvs.push(u, v);
    const spine = Math.max(0, Math.min(1, (zStart - z) / totalLen));
    spinePositions.push(spine);
    finFactors.push(finFactor);
    return positions.length / 3 - 1;
  }

  // 1. Streamlined anatomical Koi body loft
  const lengthSegs = 42;
  const radialSegs = 26;

  // Cross-section profile parameterized by t in [0..1] from snout to tail stock
  function bodyProfile(t) {
    // Broad rounded Koi shoulders peaking around t = 0.25, tapering smoothly to tail
    let width;
    let height;
    if (t < 0.24) {
      const k = t / 0.24;
      width = 0.118 * Math.pow(Math.sin(k * Math.PI * 0.5), 0.72);
      height = 0.132 * Math.pow(Math.sin(k * Math.PI * 0.5), 0.68);
    } else {
      const k = (t - 0.24) / 0.76;
      width = 0.118 * Math.pow(1.0 - k, 1.38) + 0.014 * (1.0 - k * 0.3);
      height = 0.132 * Math.pow(1.0 - k, 0.92) + 0.022;
    }
    // Slight dorsal arch along back
    const yOffset = Math.sin(t * Math.PI) * 0.016 - (1.0 - Math.min(1.0, t / 0.18)) * 0.012;
    return { width, height, yOffset };
  }

  const ringStart = 0;
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const z = zStart + (zPeduncle - zStart) * t;
    const { width, height, yOffset } = bodyProfile(t);

    // Map body v in [0.0..0.84] in texture (flipped vertically for CanvasTexture default flipY = true)
    // Wait: CanvasTexture has flipY = true, so canvas y=0 (snout) corresponds to UV v=1.0!
    // Let's map snout (t=0) -> v=1.0, tail peduncle (t=1) -> v=0.16, and fin strip -> v in [0.0..0.15]!
    const texV = 1.0 - t * 0.84;

    for (let j = 0; j <= radialSegs; j++) {
      const uFrac = j / radialSegs;
      // theta = 0 at belly bottom (-Y), PI at dorsal spine (+Y), 2*PI back at belly bottom
      const theta = uFrac * Math.PI * 2.0;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Subtle egg-shaped cross section: fuller upper shoulders, gently tapered belly
      const upperFactor = cosT < 0 ? 1.0 - 0.16 * Math.abs(cosT) : 1.0 + 0.08 * cosT;
      const x = sinT * width * upperFactor;
      const y = -cosT * height + yOffset;

      addVertex(x, y, z, uFrac, texV, 0.0);
    }
  }

  const ringStride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = ringStart + i * ringStride + j;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap snout cleanly at tip (outward +Z winding)
  const snoutTipIdx = addVertex(0, -0.012, zStart + 0.008, 0.5, 1.0, 0.0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(snoutTipIdx, ringStart + j, ringStart + j + 1);
  }

  // Helper to append an organic double-sided volumetric fin blade (thin prism sheet)
  function addFinBlade(gridU, gridV, evalPoint) {
    const startIdx = positions.length / 3;
    const rows = gridV + 1;
    const cols = gridU + 1;

    // Front and back faces slightly separated for thickness tapering to 0 at edge
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      for (let iv = 0; iv <= gridV; iv++) {
        const vf = iv / gridV; // 0 = root, 1 = tip
        for (let iu = 0; iu <= gridU; iu++) {
          const uf = iu / gridU;
          const pt = evalPoint(uf, vf);
          const halfThick = pt.thickness * (1.0 - vf * 0.88);
          // Fin UV maps into [0.0..0.14] strip of Koi texture (bottom of canvas when flipY=true)
          const texU = 0.06 + uf * 0.88;
          const texV = 0.14 * (1.0 - vf);
          addVertex(
            pt.x + pt.nx * halfThick * sign,
            pt.y + pt.ny * halfThick * sign,
            pt.z + pt.nz * halfThick * sign,
            texU,
            texV,
            vf
          );
        }
      }
    }

    const faceStride = rows * cols;
    for (let iv = 0; iv < gridV; iv++) {
      for (let iu = 0; iu < gridU; iu++) {
        // Side 0
        const a0 = startIdx + iv * cols + iu;
        const b0 = a0 + 1;
        const c0 = a0 + cols;
        const d0 = c0 + 1;
        indices.push(a0, c0, b0);
        indices.push(b0, c0, d0);

        // Side 1 (reversed winding)
        const a1 = a0 + faceStride;
        const b1 = b0 + faceStride;
        const c1 = c0 + faceStride;
        const d1 = d0 + faceStride;
        indices.push(a1, b1, c1);
        indices.push(b1, d1, c1);
      }
    }
  }

  // 2. Forked Caudal (Tail) Fin
  addFinBlade(12, 8, (uf, vf) => {
    // uf: 0 = bottom lobe, 0.5 = center notch, 1 = top lobe
    const vNorm = uf * 2.0 - 1.0; // -1..+1
    const forkNotch = 1.0 - 0.36 * Math.exp(-vNorm * vNorm * 5.0);
    const flare = 0.042 + vf * 0.145 * (0.45 + 0.55 * Math.abs(vNorm));
    const y = vNorm * flare;
    const z = zPeduncle + 0.02 - vf * 0.275 * forkNotch;
    return { x: 0, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.008 };
  });

  // 3. Swept Dorsal Fin along top ridge
  addFinBlade(12, 6, (uf, vf) => {
    // uf: 0 = front leading edge, 1 = trailing tip
    const baseZ = 0.11 - uf * 0.28;
    const sweepBack = vf * (0.045 + uf * 0.065);
    const z = baseZ - sweepBack;
    const finShape = Math.sin(Math.pow(uf, 0.58) * Math.PI) * 0.095 + 0.018 * (1.0 - uf);
    const baseBodyY = 0.105 * (1.0 - uf * 0.35);
    const y = baseBodyY + vf * finShape;
    return { x: 0, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.006 };
  });

  // 4. Broad Fan-Shaped Pectoral Fins (left and right)
  for (const side of [-1, 1]) {
    addFinBlade(10, 6, (uf, vf) => {
      // uf: 0 = leading edge, 1 = trailing edge
      const angle = -0.15 + uf * 1.15;
      const reach = (0.055 + 0.12 * Math.sin(Math.pow(uf, 0.65) * Math.PI * 0.92)) * vf;
      const x = side * (0.088 + Math.cos(angle * 0.65) * reach);
      const z = 0.215 - uf * 0.11 - Math.sin(angle) * reach * 0.95;
      const y = -0.042 - vf * 0.032 + Math.sin(uf * Math.PI) * 0.012 * vf;
      return { x, y, z, nx: 0, ny: 1, nz: 0, thickness: 0.005 };
    });
  }

  // 5. Paired Pelvic Fins
  for (const side of [-1, 1]) {
    addFinBlade(7, 4, (uf, vf) => {
      const reach = (0.03 + 0.065 * Math.sin(uf * Math.PI)) * vf;
      const x = side * (0.042 + reach * 0.72);
      const z = -0.01 - uf * 0.085 - reach * 0.55;
      const y = -0.088 - vf * 0.025;
      return { x, y, z, nx: 0, ny: 1, nz: 0, thickness: 0.004 };
    });
  }

  // 6. Small Anal Fin
  addFinBlade(6, 4, (uf, vf) => {
    const z = -0.16 - uf * 0.10 - vf * 0.04;
    const h = 0.048 * Math.sin(Math.pow(uf, 0.6) * Math.PI);
    const y = -0.058 - vf * h;
    return { x: 0, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.004 };
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSpinePos', new THREE.Float32BufferAttribute(spinePositions, 1));
  geo.setAttribute('aFinFactor', new THREE.Float32BufferAttribute(finFactors, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}