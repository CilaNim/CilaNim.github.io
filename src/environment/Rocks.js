import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createRng,
  getPondBedHeight,
  getPondBoundaryRadius
} from '../utils/pondMath.js';
import { applyRockShader } from '../shaders/rockShaders.js';

function noise3(x, y, z, seed) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 0.137) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise3(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = noise3(ix, iy, iz, seed);
  const c100 = noise3(ix + 1, iy, iz, seed);
  const c010 = noise3(ix, iy + 1, iz, seed);
  const c110 = noise3(ix + 1, iy + 1, iz, seed);
  const c001 = noise3(ix, iy, iz + 1, seed);
  const c101 = noise3(ix + 1, iy, iz + 1, seed);
  const c011 = noise3(ix, iy + 1, iz + 1, seed);
  const c111 = noise3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function createBaseRiverBoulderGeometry(detail = 4, seed = 19) {
  const rawGeo = new THREE.IcosahedronGeometry(1.0, detail);
  rawGeo.deleteAttribute('normal');
  rawGeo.deleteAttribute('uv');
  const geo = mergeVertices(rawGeo, 1e-4);
  rawGeo.dispose();

  const pos = geo.attributes.position;
  const rng = createRng(seed * 211);

  const planes = Array.from({ length: 4 }, () => {
    const dir = new THREE.Vector3(rng() - 0.5, (rng() - 0.15) * 0.85, rng() - 0.5).normalize();
    const limit = 0.72 + rng() * 0.21;
    return { dir, limit };
  });

  const v = new THREE.Vector3();
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    const n1 = smoothNoise3(v.x * 1.45, v.y * 1.45, v.z * 1.45, seed) * 2.0 - 1.0;
    const n2 = smoothNoise3(v.x * 3.4, v.y * 3.4, v.z * 3.4, seed + 37) * 2.0 - 1.0;
    // Ridged geological strata detail
    const ridge = 1.0 - Math.abs(smoothNoise3(v.x * 5.2, v.y * 6.8, v.z * 5.2, seed + 71) * 2.0 - 1.0);
    v.multiplyScalar(1.0 + n1 * 0.16 + n2 * 0.055 + (ridge - 0.5) * 0.045);

    for (let p = 0; p < planes.length; p++) {
      const d = v.dot(planes[p].dir);
      if (d > planes[p].limit) {
        v.addScaledVector(planes[p].dir, -(d - planes[p].limit) * 0.42);
      }
    }

    if (v.y < -0.35) {
      v.y = -0.35 + (v.y + 0.35) * 0.42;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
    uvs[i * 2] = Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = v.y * 0.5 + 0.5;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a 1024x1024 procedural granite normal map for crisp 1920x1080 rock micro-relief across all platforms.
 */
function createStoneNormalTexture() {
  const size = 1024;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d');

  const img = hCtx.createImageData(size, size);
  const d = img.data;
  const rng = createRng(9931);
  for (let i = 0; i < size * size; i++) {
    const val = Math.floor(110 + (rng() - 0.5) * 72);
    d[i * 4] = val;
    d[i * 4 + 1] = val;
    d[i * 4 + 2] = val;
    d[i * 4 + 3] = 255;
  }
  hCtx.putImageData(img, 0, 0);

  hCtx.strokeStyle = 'rgba(30, 30, 30, 0.48)';
  for (let i = 0; i < 85; i++) {
    hCtx.lineWidth = 1.2 + rng() * 2.4;
    hCtx.beginPath();
    let x = rng() * size;
    let y = rng() * size;
    hCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rng() - 0.5) * 140;
      y += (rng() - 0.5) * 140;
      hCtx.lineTo(x, y);
    }
    hCtx.stroke();
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const out = nImg.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = ((hData[(y * size + xm) * 4] - hData[(y * size + xp) * 4]) / 255) * 1.8;
      const dy = ((hData[(ym * size + x) * 4] - hData[(yp * size + x) * 4]) / 255) * 1.8;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders main boulders and ~130 scattered shoreline river cobbles via THREE.InstancedMesh.
 */
export class PondRocks {
  constructor(boulderSpecs, sharedWaterUniforms) {
    this.group = new THREE.Group();
    this.boulderGeometry = createBaseRiverBoulderGeometry(4, 19);
    this.cobbleGeometry = createBaseRiverBoulderGeometry(2, 53);
    this.stoneNormalTex = createStoneNormalTexture();

    const boulderCount = boulderSpecs.length;
    const rockSeeds = new Float32Array(boulderCount);
    for (let i = 0; i < boulderCount; i++) {
      rockSeeds[i] = (boulderSpecs[i].seed % 1000) / 100;
    }
    this.boulderGeometry.setAttribute('aRockSeed', new THREE.InstancedBufferAttribute(rockSeeds, 1));

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: this.stoneNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.04
    });
    applyRockShader(this.material, sharedWaterUniforms);

    this.bouldersMesh = new THREE.InstancedMesh(this.boulderGeometry, this.material, boulderCount);
    this.bouldersMesh.castShadow = true;
    this.bouldersMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < boulderCount; i++) {
      const spec = boulderSpecs[i];
      dummy.position.set(spec.x, spec.y, spec.z);
      dummy.rotation.set(spec.rotX, spec.rotY, spec.rotZ);
      dummy.scale.set(spec.scaleX, spec.scaleY, spec.scaleZ);
      dummy.updateMatrix();
      this.bouldersMesh.setMatrixAt(i, dummy.matrix);
    }
    this.bouldersMesh.instanceMatrix.needsUpdate = true;
    this.bouldersMesh.computeBoundingSphere();

    // Scattered shoreline river cobbles & gravel clusters grounding boulders into earth & water
    const cobbleCount = 136;
    const cobbleSeeds = new Float32Array(cobbleCount);
    const rng = createRng(44091);
    for (let i = 0; i < cobbleCount; i++) {
      cobbleSeeds[i] = rng() * 10;
    }
    this.cobbleGeometry.setAttribute('aRockSeed', new THREE.InstancedBufferAttribute(cobbleSeeds, 1));

    this.cobblesMesh = new THREE.InstancedMesh(this.cobbleGeometry, this.material, cobbleCount);
    this.cobblesMesh.castShadow = false;
    this.cobblesMesh.receiveShadow = true;

    for (let i = 0; i < cobbleCount; i++) {
      const a = rng() * Math.PI * 2;
      const rim = getPondBoundaryRadius(a);
      const r = rim + (rng() - 0.35) * 1.35;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const bedY = getPondBedHeight(cx, cz);
      const sx = 0.075 + rng() * 0.11;
      const sy = 0.045 + rng() * 0.06;
      const sz = 0.07 + rng() * 0.11;

      dummy.position.set(cx, bedY + sy * 0.28, cz);
      dummy.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      this.cobblesMesh.setMatrixAt(i, dummy.matrix);
    }
    this.cobblesMesh.instanceMatrix.needsUpdate = true;
    this.cobblesMesh.computeBoundingSphere();

    this.group.add(this.bouldersMesh, this.cobblesMesh);
  }

  get mesh() {
    return this.bouldersMesh;
  }

  dispose() {
    this.boulderGeometry.dispose();
    this.cobbleGeometry.dispose();
    this.stoneNormalTex.dispose();
    this.material.dispose();
  }
}