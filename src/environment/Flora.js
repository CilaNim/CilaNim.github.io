import * as THREE from 'three';
import {
  WATER_SIZE,
  createRng,
  getPondBedHeight,
  getPondBoundaryRadius
} from '../utils/pondMath.js';
import { applyBuoyantFloraShader, applyReedShader } from '../shaders/floraShaders.js';

function mergeTransformedGeometries(items) {
  let totalVerts = 0;
  let totalIndices = 0;

  for (const { geometry } of items) {
    totalVerts += geometry.attributes.position.count;
    totalIndices += geometry.index ? geometry.index.count : geometry.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  const pos = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  let vOffset = 0;
  let iOffset = 0;

  for (const { geometry, matrix } of items) {
    normalMat.getNormalMatrix(matrix);
    const pAttr = geometry.attributes.position;
    const nAttr = geometry.attributes.normal;
    const uAttr = geometry.attributes.uv;

    for (let i = 0; i < pAttr.count; i++) {
      pos.fromBufferAttribute(pAttr, i).applyMatrix4(matrix);
      norm.fromBufferAttribute(nAttr, i).applyMatrix3(normalMat).normalize();

      const pIdx = (vOffset + i) * 3;
      positions[pIdx] = pos.x;
      positions[pIdx + 1] = pos.y;
      positions[pIdx + 2] = pos.z;

      normals[pIdx] = norm.x;
      normals[pIdx + 1] = norm.y;
      normals[pIdx + 2] = norm.z;

      const uIdx = (vOffset + i) * 2;
      uvs[uIdx] = uAttr ? uAttr.getX(i) : 0;
      uvs[uIdx + 1] = uAttr ? uAttr.getY(i) : 0;
    }

    if (geometry.index) {
      const idx = geometry.index;
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pAttr.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pAttr.count;
    }

    vOffset += pAttr.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * Unit-radius lily pad geometry (scaled horizontally via instanceMatrix.scale.x/z while keeping scale.y = 1).
 */
function createUnitLilyPadGeometry() {
  const radialSegs = 12;
  const angularSegs = 40;
  const notchHalfAngle = 0.16;
  const startAngle = notchHalfAngle;
  const spanAngle = Math.PI * 2.0 - notchHalfAngle * 2.0;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const rFrac = ir / radialSegs;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const aFrac = ia / angularSegs;
      const theta = startAngle + aFrac * spanAngle;
      const edgeWave = 1.0 + 0.032 * Math.sin(theta * 5.0) + 0.018 * Math.cos(theta * 9.0);
      const r = rFrac * (0.97 + 0.03 * edgeWave);

      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const cup = Math.pow(rFrac, 4.5) * 0.011;
      const rib = Math.sin(aFrac * Math.PI * 16.0) * 0.004 * rFrac * (1.0 - rFrac * 0.4);
      const y = 0.014 + cup + rib;

      positions.push(x, y, z);
      uvs.push(rFrac, aFrac);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createLotusPetalGeometry(length, width, cupDepth) {
  const segU = 6;
  const segV = 10;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const profileWidth = Math.sin(Math.pow(v, 0.72) * Math.PI) * width * (1.0 - v * 0.18);
    const forwardZ = v * length;
    const archY = Math.sin(v * Math.PI * 0.68) * length * 0.42;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const xNorm = u * 2.0 - 1.0;
      const x = xNorm * profileWidth * 0.5;
      const cupY = xNorm * xNorm * cupDepth * Math.sin(v * Math.PI);
      const y = archY + cupY;
      positions.push(x, y, forwardZ);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMergedLotusGeometries() {
  const sepalParts = [];
  const petalParts = [];
  const tempMat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  const outerGeo = createLotusPetalGeometry(0.155, 0.088, 0.018);
  for (let i = 0; i < 6; i++) {
    euler.set(0.25, (i / 6) * Math.PI * 2, 0, 'YXZ');
    quat.setFromEuler(euler);
    pos.set(0, 0.018, 0);
    tempMat.compose(pos, quat, scale);
    sepalParts.push({ geometry: outerGeo, matrix: tempMat.clone() });
  }

  const tiers = [
    { count: 8, len: 0.15, w: 0.085, tilt: 0.42, y: 0.022, offset: 0.25 },
    { count: 8, len: 0.13, w: 0.075, tilt: 0.72, y: 0.026, offset: 0.65 },
    { count: 6, len: 0.10, w: 0.058, tilt: 1.05, y: 0.03, offset: 0.1 }
  ];

  const tempPetalGeos = [outerGeo];
  for (const tier of tiers) {
    const pGeo = createLotusPetalGeometry(tier.len, tier.w, 0.022);
    tempPetalGeos.push(pGeo);
    for (let i = 0; i < tier.count; i++) {
      euler.set(tier.tilt, (i / tier.count) * Math.PI * 2 + tier.offset, 0, 'YXZ');
      quat.setFromEuler(euler);
      pos.set(0, tier.y, 0);
      tempMat.compose(pos, quat, scale);
      petalParts.push({ geometry: pGeo, matrix: tempMat.clone() });
    }
  }

  const stamenGeo = new THREE.SphereGeometry(0.029, 12, 8);
  stamenGeo.scale(1, 0.65, 1);
  stamenGeo.translate(0, 0.046, 0);

  const sepalMerged = mergeTransformedGeometries(sepalParts);
  const petalMerged = mergeTransformedGeometries(petalParts);
  for (const g of tempPetalGeos) g.dispose();

  return { sepalMerged, petalMerged, stamenGeo };
}

function createReedBladeGeometry(height, width, bend) {
  const segs = 7;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = width * (1.0 - Math.pow(t, 1.4) * 0.92);
    const y = t * height;
    const z = bend * t * t;
    positions.push(-w * 0.5, y, z);
    positions.push(w * 0.5, y, z);
    uvs.push(0, t, 1, t);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Renders lily pads, lotus blossoms, and shoreline reeds strictly via THREE.InstancedMesh.
 */
export class PondFlora {
  constructor(boulderSpecs, sharedWaterUniforms) {
    this.group = new THREE.Group();
    this.floatingObjects = [];
    this.disposables = [];

    const rng = createRng(51309);

    const padPlacements = [
      { x: -2.15, z: 1.55, r: 0.44, hasLotus: true, rot: 0.4 },
      { x: -1.45, z: 2.05, r: 0.36, hasLotus: false, rot: 2.1 },
      { x: -2.55, z: 0.92, r: 0.33, hasLotus: false, rot: 4.3 },
      { x: 2.35, z: -1.35, r: 0.46, hasLotus: true, rot: 1.2 },
      { x: 1.85, z: -1.95, r: 0.35, hasLotus: false, rot: 3.6 },
      { x: 0.72, z: 2.65, r: 0.41, hasLotus: true, rot: 5.1 }
    ];

    const resolvedPads = padPlacements.map((p, i) => {
      let px = p.x;
      let pz = p.z;
      for (const b of boulderSpecs) {
        const dx = px - b.x;
        const dz = pz - b.z;
        const d = Math.hypot(dx, dz);
        const minDist = p.r + b.collisionRadius + 0.25;
        if (d < minDist && d > 0.001) {
          px = b.x + (dx / d) * minDist;
          pz = b.z + (dz / d) * minDist;
        }
      }
      return {
        x: px,
        z: pz,
        r: p.r,
        hasLotus: p.hasLotus,
        rot: p.rot,
        seed: (i + 1) * 1.73 + rng() * 0.5
      };
    });

    const floraUniforms = {
      uWaterSize: { value: WATER_SIZE },
      uHeightScale: { value: 0.9 }
    };

    // 1. InstancedMesh for ALL Lily Pads
    const padCount = resolvedPads.length;
    const padGeo = createUnitLilyPadGeometry();
    const padAttrData = new Float32Array(padCount * 4);
    for (let i = 0; i < padCount; i++) {
      const rp = resolvedPads[i];
      padAttrData[i * 4] = rp.x;
      padAttrData[i * 4 + 1] = rp.z;
      padAttrData[i * 4 + 2] = rp.r;
      padAttrData[i * 4 + 3] = rp.seed;
    }
    padGeo.setAttribute('aPadData', new THREE.InstancedBufferAttribute(padAttrData, 4));

    const padMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    applyBuoyantFloraShader(padMat, sharedWaterUniforms, floraUniforms, false);

    const padsInstanced = new THREE.InstancedMesh(padGeo, padMat, padCount);
    padsInstanced.castShadow = true;
    padsInstanced.receiveShadow = true;
    padsInstanced.renderOrder = 3;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < padCount; i++) {
      const rp = resolvedPads[i];
      dummy.position.set(rp.x, 0.0, rp.z);
      dummy.rotation.set(0, rp.rot, 0);
      dummy.scale.set(rp.r, 1.0, rp.r); // Y scale = 1.0 so local wave displacement is exact world meters
      dummy.updateMatrix();
      padsInstanced.setMatrixAt(i, dummy.matrix);
    }
    padsInstanced.instanceMatrix.needsUpdate = true;
    padsInstanced.computeBoundingSphere();

    this.group.add(padsInstanced);
    this.floatingObjects.push(padsInstanced);
    this.disposables.push(padGeo, padMat);

    // 2. InstancedMeshes for ALL Lotus Blossoms (Sepals, Petals, Stamens)
    const lotusPads = resolvedPads.filter((p) => p.hasLotus);
    const lotusCount = lotusPads.length;
    const lotusTemplate = buildMergedLotusGeometries();

    const lotusAttrData = new Float32Array(lotusCount * 4);
    for (let i = 0; i < lotusCount; i++) {
      const lp = lotusPads[i];
      lotusAttrData[i * 4] = lp.x;
      lotusAttrData[i * 4 + 1] = lp.z;
      lotusAttrData[i * 4 + 2] = lp.r;
      lotusAttrData[i * 4 + 3] = lp.seed;
    }

    lotusTemplate.sepalMerged.setAttribute('aPadData', new THREE.InstancedBufferAttribute(lotusAttrData, 4));
    lotusTemplate.petalMerged.setAttribute('aPadData', new THREE.InstancedBufferAttribute(lotusAttrData.slice(), 4));
    lotusTemplate.stamenGeo.setAttribute('aPadData', new THREE.InstancedBufferAttribute(lotusAttrData.slice(), 4));

    const sepalMat = new THREE.MeshStandardMaterial({
      color: 0x627c48,
      roughness: 0.55,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    applyBuoyantFloraShader(sepalMat, sharedWaterUniforms, floraUniforms, false);

    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    applyBuoyantFloraShader(petalMat, sharedWaterUniforms, floraUniforms, true);

    const stamenMat = new THREE.MeshStandardMaterial({
      color: 0xdca432,
      roughness: 0.62,
      metalness: 0.0
    });
    applyBuoyantFloraShader(stamenMat, sharedWaterUniforms, floraUniforms, true);

    const sepalsMesh = new THREE.InstancedMesh(lotusTemplate.sepalMerged, sepalMat, lotusCount);
    const petalsMesh = new THREE.InstancedMesh(lotusTemplate.petalMerged, petalMat, lotusCount);
    const stamenMesh = new THREE.InstancedMesh(lotusTemplate.stamenGeo, stamenMat, lotusCount);

    sepalsMesh.castShadow = true;
    petalsMesh.castShadow = true;
    sepalsMesh.renderOrder = 4;
    petalsMesh.renderOrder = 4;
    stamenMesh.renderOrder = 4;

    for (let i = 0; i < lotusCount; i++) {
      const lp = lotusPads[i];
      const offsetAngle = lp.rot + Math.PI;
      const lx = lp.x + Math.cos(offsetAngle) * lp.r * 0.14;
      const lz = lp.z + Math.sin(offsetAngle) * lp.r * 0.14;
      const horizScale = 0.92 + lp.r * 0.4;
      dummy.position.set(lx, 0.0, lz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(horizScale, 1.0, horizScale);
      dummy.updateMatrix();
      sepalsMesh.setMatrixAt(i, dummy.matrix);
      petalsMesh.setMatrixAt(i, dummy.matrix);
      stamenMesh.setMatrixAt(i, dummy.matrix);
    }
    sepalsMesh.instanceMatrix.needsUpdate = true;
    petalsMesh.instanceMatrix.needsUpdate = true;
    stamenMesh.instanceMatrix.needsUpdate = true;
    sepalsMesh.computeBoundingSphere();
    petalsMesh.computeBoundingSphere();
    stamenMesh.computeBoundingSphere();

    this.group.add(sepalsMesh, petalsMesh, stamenMesh);
    this.floatingObjects.push(sepalsMesh, petalsMesh, stamenMesh);
    this.disposables.push(
      lotusTemplate.sepalMerged,
      lotusTemplate.petalMerged,
      lotusTemplate.stamenGeo,
      sepalMat,
      petalMat,
      stamenMat
    );

    // 3. InstancedMesh for Shoreline Reeds
    const reedGeo = createReedBladeGeometry(0.62, 0.034, 0.14);
    const reedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    applyReedShader(reedMat, sharedWaterUniforms);

    const tuftAngles = [0.32, 0.88, 1.65, 2.25, 2.95, 3.65, 4.35, 5.15, 5.82];
    const bladeMatrices = [];
    for (let t = 0; t < tuftAngles.length; t++) {
      const a = tuftAngles[t];
      const baseR = getPondBoundaryRadius(a) + 0.55 + rng() * 0.55;
      const cx = Math.cos(a) * baseR;
      const cz = Math.sin(a) * baseR;
      const bladeCount = 8 + Math.floor(rng() * 5);
      for (let b = 0; b < bladeCount; b++) {
        const bx = cx + (rng() - 0.5) * 0.34;
        const bz = cz + (rng() - 0.5) * 0.34;
        const by = getPondBedHeight(bx, bz) - 0.02;
        const sc = 0.72 + rng() * 0.58;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc * (0.85 + rng() * 0.35), sc);
        dummy.updateMatrix();
        bladeMatrices.push(dummy.matrix.clone());
      }
    }

    const reedsInstanced = new THREE.InstancedMesh(reedGeo, reedMat, bladeMatrices.length);
    reedsInstanced.castShadow = true;
    for (let i = 0; i < bladeMatrices.length; i++) {
      reedsInstanced.setMatrixAt(i, bladeMatrices[i]);
    }
    reedsInstanced.instanceMatrix.needsUpdate = true;
    reedsInstanced.computeBoundingSphere();

    this.group.add(reedsInstanced);
    this.disposables.push(reedGeo, reedMat);
  }

  dispose() {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
  }
}