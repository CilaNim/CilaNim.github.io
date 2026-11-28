import * as THREE from 'three';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the anatomical Nishikigoi cross-section radius, vertical offset,
 * cranial brow/cheek sculpting, orbital socket bevel, and crescent operculum ridge.
 */
function sampleBodyVertex(t, uFrac, zStart, zPeduncle) {
  const z = zStart + (zPeduncle - zStart) * t;
  const theta = uFrac * Math.PI * 2.0;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Broad Nishikigoi shoulders peaking near t = 0.28, tapering to tall muscular peduncle
  let width;
  let height;
  if (t < 0.28) {
    const k = t / 0.28;
    width = 0.032 + 0.090 * Math.pow(Math.sin(k * Math.PI * 0.5), 0.78);
    height = 0.028 + 0.108 * Math.pow(Math.sin(k * Math.PI * 0.5), 0.74);
  } else {
    const k = (t - 0.28) / 0.72;
    width = 0.122 * Math.pow(1.0 - k, 1.32) + 0.015 * (1.0 - k * 0.25);
    height = 0.136 * Math.pow(1.0 - k, 0.86) + 0.025;
  }

  // Natural dorsal arch along torso + gentle cranial slope toward snout
  const dorsalArch = Math.sin(t * Math.PI) * 0.018;
  const headSlope = -(1.0 - smoothstep(0.0, 0.22, t)) * 0.016;
  const yOffset = dorsalArch + headSlope;

  // Cross-section: fuller upper-mid shoulders, gentle dorsal spine, softly flattened carp belly
  const dorsalness = Math.max(0, -cosT);
  const ventralness = Math.max(0, cosT);
  const lateralProfile =
    1.0 +
    0.075 * Math.sin(dorsalness * Math.PI) -
    0.13 * Math.pow(dorsalness, 2.2) -
    0.07 * Math.pow(ventralness, 1.6);
  const ventralFlat = 1.0 - 0.11 * Math.pow(ventralness, 2.4);

  let x = sinT * width * lateralProfile;
  let y = -cosT * height * ventralFlat + yOffset;

  // Head brow crest & cheek taper ahead of gill covers
  if (t < 0.26) {
    const browBand = Math.exp(-Math.pow((t - 0.105) / 0.055, 2.0));
    y += browBand * Math.pow(dorsalness, 1.5) * 0.0045;

    const cheekTaper = (1.0 - smoothstep(0.0, 0.15, t)) * Math.pow(Math.abs(sinT), 1.3);
    x *= 1.0 - cheekTaper * 0.11;

    // Subtle crescent gill plate (operculum) ridge & post-opercular step around t ~ 0.16..0.22
    const flankMask =
      Math.pow(Math.abs(sinT), 1.35) *
      smoothstep(0.86, 0.16, dorsalness) *
      smoothstep(0.92, 0.20, ventralness);
    const gillCurveT = 0.188 + 0.022 * (sinT * sinT);
    const dtGill = (t - gillCurveT) / 0.022;
    const gillRelief =
      Math.exp(-Math.pow(dtGill + 0.65, 2.0)) * 0.0056 -
      Math.exp(-Math.pow(dtGill - 0.78, 2.0)) * 0.0028;

    const radialLen = Math.hypot(x, y - yOffset) || 1.0;
    const rx = x / radialLen;
    const ry = (y - yOffset) / radialLen;
    x += rx * gillRelief * flankMask;
    y += ry * gillRelief * flankMask;

    // Subtle orbital socket cradle + brow bezel around both eye centers (t = 0.105, u = 0.305 / 0.695)
    for (const uEye of [0.305, 0.695]) {
      let du = Math.abs(uFrac - uEye);
      if (du > 0.5) du = 1.0 - du;
      const dtEye = (t - 0.105) / 0.036;
      const duEye = du / 0.058;
      const eyeDistSq = dtEye * dtEye + duEye * duEye;
      if (eyeDistSq < 4.5) {
        const browRim = Math.exp(-Math.pow(Math.sqrt(eyeDistSq) - 1.15, 2.0) * 1.8) * 0.0032;
        const socketCup = -Math.exp(-eyeDistSq * 2.2) * 0.0022;
        const eyeDelta = browRim + socketCup;
        x += rx * eyeDelta;
        y += ry * eyeDelta;
      }
    }
  }

  return { x, y, z, width, height, yOffset, sinT, cosT };
}

/**
 * Builds an anatomical 3D Nishikigoi (Koi) BufferGeometry centered along Z:
 * +Z = snout (+0.46), -Z = caudal fin tip (-0.54), +Y = dorsal back.
 * Custom vertex attributes:
 *  - aSpinePos: normalized [0..1] from nose to tail tip for traveling wave skinning
 *  - aFinFactor: 0.0 on solid body/eyes/barbels, 0.0..1.0 from root to tip of fins
 *  - aFinKind: 0=body/eye, 1=barbel, 2=caudal, 3=dorsal, 4=leftPec, 5=rightPec, 6=pelvic, 7=anal
 */
export function createKoiGeometry() {
  const positions = [];
  const uvs = [];
  const spinePositions = [];
  const finFactors = [];
  const finKinds = [];
  const indices = [];

  const zStart = 0.46;
  const zPeduncle = -0.28;
  const zTailTip = -0.54;
  const totalLen = zStart - zTailTip; // 1.0

  function addVertex(x, y, z, u, v, finFactor, finKind = 0.0) {
    positions.push(x, y, z);
    uvs.push(u, v);
    const spine = clamp01((zStart - z) / totalLen);
    spinePositions.push(spine);
    finFactors.push(finFactor);
    finKinds.push(finKind);
    return positions.length / 3 - 1;
  }

  // 1. High-resolution anatomical Koi body loft with sculpted rounded mouth lips
  const lengthSegs = 54;
  const radialSegs = 32;
  const ringStride = radialSegs + 1;

  // Recessed oral cleft center inside rounded upper/lower lips
  const mouthCenterY = -0.017;
  const mouthCenterZ = 0.4565;
  const mouthCenterIdx = addVertex(0, mouthCenterY, mouthCenterZ, 0.5, 0.998, 0.0, 0.0);

  // Two sculpted lip rings transitioning from oral cleft into t = 0 collar
  const lipRings = [
    { scaleW: 0.54, scaleH: 0.44, zBase: 0.463, upperZ: 0.0042, lowerZ: 0.0012, cornerPull: -0.0035, yShift: -0.0015, texV: 0.996 },
    { scaleW: 0.84, scaleH: 0.80, zBase: 0.4615, upperZ: 0.0036, lowerZ: 0.0015, cornerPull: -0.0020, yShift: -0.0005, texV: 0.992 }
  ];

  const firstBodyRingStart = positions.length / 3;
  for (const lip of lipRings) {
    for (let j = 0; j <= radialSegs; j++) {
      const uFrac = j / radialSegs;
      const base = sampleBodyVertex(0.0, uFrac, zStart, zPeduncle);
      const upper = Math.max(0, -base.cosT);
      const lower = Math.max(0, base.cosT);
      const corner = Math.pow(Math.abs(base.sinT), 1.6);

      const lx = base.x * lip.scaleW;
      const ly = (base.y - base.yOffset) * lip.scaleH + base.yOffset + lip.yShift;
      const lz = lip.zBase + upper * lip.upperZ + lower * lip.lowerZ + corner * lip.cornerPull;
      addVertex(lx, ly, lz, uFrac, lip.texV, 0.0, 0.0);
    }
  }

  // Main body loft rings t in [0..1]
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    // Map snout (t=0) -> v=0.988, tail peduncle (t=1) -> v=0.16; fin strip lives in [0.0..0.145]
    const texV = 0.988 - t * 0.828;

    for (let j = 0; j <= radialSegs; j++) {
      const uFrac = j / radialSegs;
      const pt = sampleBodyVertex(t, uFrac, zStart, zPeduncle);
      addVertex(pt.x, pt.y, pt.z, uFrac, texV, 0.0, 0.0);
    }
  }

  // Connect mouth cleft center to inner lip rim
  for (let j = 0; j < radialSegs; j++) {
    indices.push(mouthCenterIdx, firstBodyRingStart + j, firstBodyRingStart + j + 1);
  }

  // Connect all lip + body rings seamlessly
  const totalRings = lipRings.length + lengthSegs + 1;
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = firstBodyRingStart + i * ringStride + j;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Watertight peduncle cap concealed inside caudal fin root
  const pedRingStart = firstBodyRingStart + (totalRings - 1) * ringStride;
  const pedCenterPt = sampleBodyVertex(1.0, 0.0, zStart, zPeduncle);
  const pedCenterIdx = addVertex(0, pedCenterPt.yOffset, zPeduncle - 0.004, 0.5, 0.16, 0.0, 0.0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(pedCenterIdx, pedRingStart + j + 1, pedRingStart + j);
  }

  // 2. Sculpted glossy eye cornea domes nestled inside orbital sockets
  function addEyeCorneaDome(uEye) {
    const tEye = 0.105;
    const center = sampleBodyVertex(tEye, uEye, zStart, zPeduncle);
    const dt = 0.012;
    const du = 0.016;
    const pT = sampleBodyVertex(tEye + dt, uEye, zStart, zPeduncle);
    const pU = sampleBodyVertex(tEye, uEye + du, zStart, zPeduncle);

    const vT = new THREE.Vector3(pT.x - center.x, pT.y - center.y, pT.z - center.z).normalize();
    const vU = new THREE.Vector3(pU.x - center.x, pU.y - center.y, pU.z - center.z).normalize();
    // Outward normal: vT x vU points outward from body surface (same chirality as (c-a)x(b-a))
    const nOut = new THREE.Vector3().crossVectors(vT, vU).normalize();
    const t1 = vU.clone().normalize();
    const t2 = new THREE.Vector3().crossVectors(nOut, t1).normalize();

    const domeRings = 5;
    const domeSegs = 14;
    const eyeRadius = 0.0148;
    const domeHeight = 0.0054;
    const sinkDepth = 0.0018;
    const eyeTexU = uEye;
    const eyeTexV = 1.0 - 0.088;
    const texRadiusU = 0.025;
    const texRadiusV = 0.021;

    const apexIdx = addVertex(
      center.x + nOut.x * (domeHeight - sinkDepth),
      center.y + nOut.y * (domeHeight - sinkDepth),
      center.z + nOut.z * (domeHeight - sinkDepth),
      eyeTexU,
      eyeTexV,
      0.0,
      0.0
    );

    const startRing = positions.length / 3;
    const stride = domeSegs + 1;
    for (let r = 1; r <= domeRings; r++) {
      const rf = r / domeRings;
      const rad = eyeRadius * rf;
      const lift = domeHeight * Math.cos(rf * Math.PI * 0.5) - sinkDepth;
      for (let s = 0; s <= domeSegs; s++) {
        const ang = (s / domeSegs) * Math.PI * 2.0;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const px = center.x + (t1.x * ca + t2.x * sa) * rad + nOut.x * lift;
        const py = center.y + (t1.y * ca + t2.y * sa) * rad + nOut.y * lift;
        const pz = center.z + (t1.z * ca + t2.z * sa) * rad + nOut.z * lift;

        const tu = eyeTexU + ca * texRadiusU * rf;
        const tv = eyeTexV + sa * texRadiusV * rf;
        addVertex(px, py, pz, tu, tv, 0.0, 0.0);
      }
    }

    for (let s = 0; s < domeSegs; s++) {
      indices.push(apexIdx, startRing + s, startRing + s + 1);
    }
    for (let r = 0; r < domeRings - 1; r++) {
      for (let s = 0; s < domeSegs; s++) {
        const a = startRing + r * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }

  addEyeCorneaDome(0.305);
  addEyeCorneaDome(0.695);

  // 3. Two pairs of delicate tapered sensory barbels (усики) curving downward & outward from snout corners
  function addTaperedBarbel(points, radSegs, texU, texV) {
    const startIdx = positions.length / 3;
    const stride = radSegs + 1;

    const tangents = points.map((_, idx) => {
      const p0 = points[Math.max(0, idx - 1)];
      const p1 = points[Math.min(points.length - 1, idx + 1)];
      return new THREE.Vector3(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z).normalize();
    });

    const refUp = new THREE.Vector3(0, 1, 0);
    let prevN = new THREE.Vector3().crossVectors(tangents[0], refUp);
    if (prevN.lengthSq() < 0.001) {
      prevN.set(1, 0, 0);
    }
    prevN.normalize();

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      const tang = tangents[i];
      const binorm = new THREE.Vector3().crossVectors(tang, prevN).normalize();
      const norm = new THREE.Vector3().crossVectors(binorm, tang).normalize();
      prevN = norm;

      for (let s = 0; s <= radSegs; s++) {
        const ang = (s / radSegs) * Math.PI * 2.0;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const px = pt.x + (norm.x * ca + binorm.x * sa) * pt.r;
        const py = pt.y + (norm.y * ca + binorm.y * sa) * pt.r;
        const pz = pt.z + (norm.z * ca + binorm.z * sa) * pt.r;
        addVertex(px, py, pz, texU, texV, 0.0, 1.0);
      }
    }

    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < radSegs; s++) {
        const a = startIdx + i * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // Smooth rounded tip cap
    const lastPt = points[points.length - 1];
    const lastT = tangents[points.length - 1];
    const tipIdx = addVertex(
      lastPt.x + lastT.x * lastPt.r * 0.9,
      lastPt.y + lastT.y * lastPt.r * 0.9,
      lastPt.z + lastT.z * lastPt.r * 0.9,
      texU,
      texV,
      0.0,
      1.0
    );
    const lastRing = startIdx + (points.length - 1) * stride;
    for (let s = 0; s < radSegs; s++) {
      indices.push(tipIdx, lastRing + s + 1, lastRing + s);
    }
  }

  for (const side of [-1, 1]) {
    const texU = side > 0 ? 0.24 : 0.76;
    // Anterior rostral barbel (shorter upper snout whisker)
    const antPts = [];
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      antPts.push({
        x: side * (0.020 + k * 0.022 + Math.sin(k * Math.PI * 0.7) * 0.005),
        y: -0.011 - Math.pow(k, 1.35) * 0.024,
        z: 0.448 - Math.pow(k, 1.2) * 0.018,
        r: 0.0034 * (1.0 - k * 0.78)
      });
    }
    addTaperedBarbel(antPts, 6, texU, 0.978);

    // Posterior maxillary barbel (longer graceful mouth-corner whisker)
    const postPts = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      postPts.push({
        x: side * (0.028 + k * 0.044 + Math.sin(k * Math.PI * 0.85) * 0.008),
        y: -0.016 - Math.pow(k, 1.25) * 0.036,
        z: 0.436 - Math.pow(k, 1.15) * 0.036,
        r: 0.0042 * (1.0 - k * 0.82)
      });
    }
    addTaperedBarbel(postPts, 6, texU, 0.972);
  }

  // Helper to append an organic double-sided volumetric fin blade with automatic outward winding
  function addFinBlade(gridU, gridV, finKind, evalPoint) {
    const startIdx = positions.length / 3;
    const rows = gridV + 1;
    const cols = gridU + 1;

    // Auto-detect winding orientation relative to thickness normal at mid-blade
    const pC = evalPoint(0.5, 0.5);
    const pU = evalPoint(0.5 + 1 / gridU, 0.5);
    const pV = evalPoint(0.5, 0.5 + 1 / gridV);
    const dV = new THREE.Vector3(pV.x - pC.x, pV.y - pC.y, pV.z - pC.z);
    const dU = new THREE.Vector3(pU.x - pC.x, pU.y - pC.y, pU.z - pC.z);
    const geomN = new THREE.Vector3().crossVectors(dV, dU);
    const targetN = new THREE.Vector3(pC.nx, pC.ny, pC.nz);
    const sameOrientation = geomN.dot(targetN) >= 0;

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      for (let iv = 0; iv <= gridV; iv++) {
        const vf = iv / gridV; // 0 = root, 1 = tip
        for (let iu = 0; iu <= gridU; iu++) {
          const uf = iu / gridU;
          const pt = evalPoint(uf, vf);
          const halfThick = pt.thickness * Math.pow(1.0 - vf, 0.72) + 0.00025 * (1.0 - vf);
          // Fin UV maps cleanly into [0.0..0.14] strip of Koi texture
          const texU = 0.06 + uf * 0.88;
          const texV = 0.14 * (1.0 - vf);
          addVertex(
            pt.x + pt.nx * halfThick * sign,
            pt.y + pt.ny * halfThick * sign,
            pt.z + pt.nz * halfThick * sign,
            texU,
            texV,
            vf,
            finKind
          );
        }
      }
    }

    const faceStride = rows * cols;
    for (let iv = 0; iv < gridV; iv++) {
      for (let iu = 0; iu < gridU; iu++) {
        const a0 = startIdx + iv * cols + iu;
        const b0 = a0 + 1;
        const c0 = a0 + cols;
        const d0 = c0 + 1;

        const a1 = a0 + faceStride;
        const b1 = b0 + faceStride;
        const c1 = c0 + faceStride;
        const d1 = d0 + faceStride;

        if (sameOrientation) {
          indices.push(a0, c0, b0, b0, c0, d0);
          indices.push(a1, b1, c1, b1, d1, c1);
        } else {
          indices.push(a0, b0, c0, b0, d0, c0);
          indices.push(a1, c1, b1, b1, c1, d1);
        }
      }
    }
  }

  // 4. Flowing Forked Caudal (Tail) Fin with gentle undulation & bony ray ridges
  addFinBlade(18, 12, 2.0, (uf, vf) => {
    const vNorm = uf * 2.0 - 1.0; // -1 = bottom lobe, +1 = top lobe
    const forkNotch = 1.0 - 0.34 * Math.exp(-vNorm * vNorm * 4.8);
    const lobeRound = 0.48 + 0.52 * Math.sin(Math.min(1.0, Math.abs(vNorm) * 1.15) * Math.PI * 0.5);
    const flare = 0.036 + vf * 0.155 * lobeRound;
    const y = vNorm * flare;
    const z = zPeduncle + 0.025 - vf * 0.285 * forkNotch;
    const undulation = Math.sin(uf * Math.PI * 2.5 + vf * 1.6) * 0.0055 * vf;
    const rayRidge = 1.0 + 0.22 * Math.sin(uf * Math.PI * 16.0) * (1.0 - vf * 0.4);
    return { x: undulation, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.0082 * rayRidge };
  });

  // 5. Sculpted Swept Dorsal Crest Fin anchored cleanly along top spine
  addFinBlade(18, 9, 3.0, (uf, vf) => {
    const baseZ = 0.12 - uf * 0.30;
    const sweepBack = vf * (0.042 + uf * 0.072);
    const z = baseZ - sweepBack;
    // Tall rounded leading crest sloping into graceful rounded trailing lobe
    const crestArch = Math.sin(Math.pow(uf, 0.50) * Math.PI) * 0.104 + 0.024 * Math.sin(uf * Math.PI) * (1.0 - uf);
    const tAlong = clamp01((zStart - baseZ) / (zStart - zPeduncle));
    const spineSample = sampleBodyVertex(tAlong, 0.5, zStart, zPeduncle);
    const baseBodyY = spineSample.y - 0.010;
    const y = baseBodyY + vf * crestArch;
    const ripple = Math.sin(uf * Math.PI * 2.0) * 0.004 * vf;
    const rayRidge = 1.0 + 0.18 * Math.sin(uf * Math.PI * 18.0);
    return { x: ripple, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.0062 * rayRidge };
  });

  // 6. Broad Fan-Shaped Pectoral Fins (left = finKind 4, right = finKind 5)
  for (const side of [-1, 1]) {
    const finKind = side < 0 ? 4.0 : 5.0;
    addFinBlade(14, 9, finKind, (uf, vf) => {
      const angle = -0.18 + uf * 1.18;
      const fanShape = Math.sin(Math.pow(uf, 0.62) * Math.PI * 0.94);
      const reach = (0.056 + 0.132 * fanShape) * vf;
      const x = side * (0.086 + Math.cos(angle * 0.62) * reach);
      const z = 0.222 - uf * 0.118 - Math.sin(angle) * reach * 0.96;
      const spoonCamber = Math.sin(uf * Math.PI) * 0.014 * vf - vf * vf * 0.008;
      const y = -0.046 - vf * 0.030 + spoonCamber;
      const rayRidge = 1.0 + 0.18 * Math.sin(uf * Math.PI * 14.0);
      return { x, y, z, nx: 0, ny: 1, nz: 0, thickness: 0.0052 * rayRidge };
    });
  }

  // 7. Paired Pelvic Fins
  for (const side of [-1, 1]) {
    addFinBlade(10, 6, 6.0, (uf, vf) => {
      const reach = (0.032 + 0.070 * Math.sin(Math.pow(uf, 0.72) * Math.PI)) * vf;
      const x = side * (0.038 + reach * 0.74);
      const z = 0.01 - uf * 0.094 - reach * 0.58;
      const y = -0.092 - vf * 0.028 + Math.sin(uf * Math.PI) * 0.005 * vf;
      const rayRidge = 1.0 + 0.15 * Math.sin(uf * Math.PI * 10.0);
      return { x, y, z, nx: 0, ny: 1, nz: 0, thickness: 0.0042 * rayRidge };
    });
  }

  // 8. Sculpted Anal Fin
  addFinBlade(9, 6, 7.0, (uf, vf) => {
    const z = -0.155 - uf * 0.105 - vf * 0.045;
    const h = 0.052 * Math.sin(Math.pow(uf, 0.56) * Math.PI);
    const y = -0.052 - vf * h;
    const rayRidge = 1.0 + 0.15 * Math.sin(uf * Math.PI * 9.0);
    return { x: 0, y, z, nx: 1, ny: 0, nz: 0, thickness: 0.0042 * rayRidge };
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSpinePos', new THREE.Float32BufferAttribute(spinePositions, 1));
  geo.setAttribute('aFinFactor', new THREE.Float32BufferAttribute(finFactors, 1));
  geo.setAttribute('aFinKind', new THREE.Float32BufferAttribute(finKinds, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
