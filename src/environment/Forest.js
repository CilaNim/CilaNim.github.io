import * as THREE from 'three';
import {
  createRng,
  getPondBedHeight,
  getPondBoundaryRadius
} from '../utils/pondMath.js';
import { applyForestFoliageShader, applyForestSkirtShader } from '../shaders/forestShaders.js';

function getOuterForestGroundY(x, z) {
  const base = getPondBedHeight(x, z);
  const boxDist = Math.max(Math.abs(x), Math.abs(z));
  const ramp = Math.min(1, Math.max(0, (boxDist - 10.0) / 3.5));
  const hill = Math.max(0, (boxDist - 10.0) * 0.08) + Math.sin(x * 0.21) * Math.cos(z * 0.19) * 0.42;
  return base + hill * ramp;
}

function createBarkTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#3b2e24';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  const rng = createRng(8821);
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 2 + rng() * 6;
    const h = 35 + rng() * 110;
    const dark = rng() > 0.42;

    ctx.fillStyle = dark ? 'rgba(26, 20, 15, 0.55)' : 'rgba(92, 74, 58, 0.45)';
    ctx.fillRect(x, y, w, h);

    bCtx.fillStyle = dark ? 'rgba(40, 40, 40, 0.65)' : 'rgba(205, 205, 205, 0.55)';
    bCtx.fillRect(x, y, w, h);
  }

  // Moss patches near trunk bases
  for (let i = 0; i < 55; i++) {
    const x = rng() * size;
    const y = size * (0.65 + rng() * 0.35);
    const r = 8 + rng() * 20;
    ctx.fillStyle = 'rgba(54, 78, 34, 0.38)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const bData = bCtx.getImageData(0, 0, size, size).data;
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const out = nImg.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (bData[(y * size + xm) * 4] - bData[(y * size + xp) * 4]) / 255 * 2.6;
      const dy = (bData[(ym * size + x) * 4] - bData[(yp * size + x) * 4]) / 255 * 2.6;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 4);

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 4);

  return { map, normalMap };
}

function createFoliageBoughTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const rng = createRng(33409);

  // Draw branching dark twigs + crisp layered foliage needles/leaves for high-res 1920x1080 silhouettes
  ctx.strokeStyle = '#33281d';
  ctx.lineWidth = 4;
  for (let b = 0; b < 9; b++) {
    const a = (b / 9) * Math.PI * 2 + rng() * 0.3;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.5);
    ctx.lineTo(size * 0.5 + Math.cos(a) * size * 0.36, size * 0.5 + Math.sin(a) * size * 0.36);
    ctx.stroke();
  }

  for (let i = 0; i < 640; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.65) * size * 0.44;
    const cx = size * 0.5 + Math.cos(a) * rad;
    const cy = size * 0.5 + Math.sin(a) * rad;
    const leafLen = 14 + rng() * 16;
    const leafW = 4.5 + rng() * 4.5;
    const rot = a + (rng() - 0.5) * 1.1;

    const shade = rng();
    if (shade < 0.32) ctx.fillStyle = '#1f3618';
    else if (shade < 0.72) ctx.fillStyle = '#2e4e21';
    else if (shade < 0.92) ctx.fillStyle = '#3f6429';
    else ctx.fillStyle = '#537733';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, leafLen, leafW, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createFernFrondTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Central rachis stem
  ctx.strokeStyle = '#3c5a22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.98);
  ctx.lineTo(size * 0.5, size * 0.04);
  ctx.stroke();

  // Paired serrated pinnae leaflets
  const pairs = 18;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = size * (0.92 - t * 0.84);
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * size * 0.42 + 6;
    const leafletH = 7.5 * (1 - t * 0.45);
    ctx.fillStyle = t > 0.65 ? '#486d28' : '#314f1c';

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(size * 0.5, y);
      ctx.rotate(side * -0.22);
      ctx.beginPath();
      ctx.ellipse(side * span * 0.5, 0, span * 0.5, leafletH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCrossedBoughGeometry() {
  const planes = [];
  const angles = [
    { rx: 0.25, ry: 0.0, rz: 0.1 },
    { rx: -0.22, ry: Math.PI / 3, rz: -0.08 },
    { rx: 0.18, ry: (Math.PI * 2) / 3, rz: 0.12 },
    { rx: Math.PI * 0.42, ry: 0.4, rz: 0 }
  ];

  const base = new THREE.PlaneGeometry(1.9, 1.9);
  const pos = [];
  const norm = [];
  const uv = [];
  const idx = [];
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  let vOff = 0;

  for (const ang of angles) {
    e.set(ang.rx, ang.ry, ang.rz);
    q.setFromEuler(e);
    mat.compose(new THREE.Vector3(0, 0, 0), q, new THREE.Vector3(1, 1, 1));
    nMat.getNormalMatrix(mat);
    const pAttr = base.attributes.position;
    const nAttr = base.attributes.normal;
    const uAttr = base.attributes.uv;

    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i).applyMatrix4(mat);
      // Slight dome lift so bough catches sun on top
      n.fromBufferAttribute(nAttr, i).applyMatrix3(nMat).add(new THREE.Vector3(0, 0.55, 0)).normalize();
      pos.push(v.x, v.y, v.z);
      norm.push(n.x, n.y, n.z);
      uv.push(uAttr.getX(i), uAttr.getY(i));
    }
    for (let i = 0; i < base.index.count; i++) {
      idx.push(base.index.getX(i) + vOff);
    }
    vOff += pAttr.count;
  }
  base.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function createFernRosetteGeometry() {
  const segs = 10;
  const fronds = 8;
  const pos = [];
  const norm = [];
  const uv = [];
  const idx = [];
  let vOff = 0;

  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + (f % 2) * 0.22;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const len = 0.72 + (f % 3) * 0.14;
    const archH = 0.32 + (f % 2) * 0.1;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const forward = t * len;
      const y = Math.sin(t * Math.PI * 0.78) * archH;
      const w = 0.24 * Math.sin(Math.pow(t, 0.7) * Math.PI * 0.92 + 0.15);

      for (const side of [-1, 1]) {
        const lx = side * w;
        const wx = lx * cosY + forward * sinY;
        const wz = -lx * sinY + forward * cosY;
        pos.push(wx, y, wz);
        norm.push(sinY * 0.2, 0.96, cosY * 0.2);
        uv.push(side < 0 ? 0 : 1, t);
      }
    }

    for (let i = 0; i < segs; i++) {
      const a = vOff + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    vOff += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Detailed 3D instanced garden forest (trunks, crisp needle/leaf canopy boughs, ferns, and forest floor skirt).
 */
export class PondForest {
  constructor(sharedWaterUniforms) {
    this.group = new THREE.Group();
    this.disposables = [];

    const rng = createRng(60291);

    // 1. Seamless outer forest ground skirt (from r=8.5m out to r=32m)
    const skirtGeo = new THREE.RingGeometry(8.5, 32.0, 96, 18);
    skirtGeo.rotateX(-Math.PI / 2);
    const sPos = skirtGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const z = sPos.getZ(i);
      sPos.setY(i, getOuterForestGroundY(x, z));
    }
    skirtGeo.computeVertexNormals();
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0
    });
    applyForestSkirtShader(skirtMat, sharedWaterUniforms);
    const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    skirtMesh.receiveShadow = true;
    this.group.add(skirtMesh);
    this.disposables.push(skirtGeo, skirtMat);

    // 2. Tree Trunks (InstancedMesh)
    const { map: barkMap, normalMap: barkNormal } = createBarkTextures();
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.25, 1.0, 10, 4);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkMap,
      normalMap: barkNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.88,
      metalness: 0.0
    });

    // 3. Tree Canopy Boughs (InstancedMesh with crisp alpha-tested needle/leaf cluster texture)
    const boughTex = createFoliageBoughTexture();
    const boughGeo = createCrossedBoughGeometry();
    const boughMat = new THREE.MeshStandardMaterial({
      map: boughTex,
      alphaTest: 0.36,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    applyForestFoliageShader(boughMat, sharedWaterUniforms, false);

    const treeCount = 78;
    const trunkMatrices = [];
    const boughMatrices = [];
    const boughColors = [];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < treeCount; i++) {
      // Distribute trees naturally in concentric woodland rings (7.5m to 25m)
      const ring = i < 24 ? 0 : i < 52 ? 1 : 2;
      const angle = (i / (ring === 0 ? 24 : ring === 1 ? 28 : 26)) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const dist = (ring === 0 ? 7.8 : ring === 1 ? 12.6 : 18.2) + rng() * 3.8;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Carve a scenic northern forest clearing (-Z) for Sun/Moon AND keep south camera approach (+Z) unobstructed for portrait phones & zoom-out
      const northAngle = Math.abs(Math.atan2(x, -z));
      const southAngle = Math.abs(Math.atan2(x, z));
      if (z < -3.0 && northAngle < 0.48) {
        continue;
      }
      if (z > 3.0 && southAngle < 0.72 && ring < 2) {
        continue;
      }

      const y = getOuterForestGroundY(x, z) - 0.15;
      const edgeScale = (z < -2.0 && northAngle < 0.68) || (z > 2.0 && southAngle < 0.85) ? 0.72 : 1.0;
      const height = (4.2 + rng() * 3.6 + ring * 0.9) * edgeScale;
      const trunkRad = 0.75 + rng() * 0.65;

      dummy.position.set(x, y, z);
      dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
      dummy.scale.set(trunkRad, height, trunkRad);
      dummy.updateMatrix();
      trunkMatrices.push(dummy.matrix.clone());

      // 4-6 foliage bough clusters forming multi-tiered Japanese pine / garden woodland crown
      const tiers = 4 + Math.floor(rng() * 3);
      for (let t = 0; t < tiers; t++) {
        const tierFrac = t / Math.max(1, tiers - 1);
        const by = y + height * (0.48 + tierFrac * 0.54);
        const spread = (1.0 - tierFrac * 0.55) * (0.95 + rng() * 0.65);
        const ox = (rng() - 0.5) * 0.75;
        const oz = (rng() - 0.5) * 0.75;

        dummy.position.set(x + ox, by, z + oz);
        dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
        dummy.scale.set(spread * 1.25, spread * 0.95, spread * 1.25);
        dummy.updateMatrix();
        boughMatrices.push(dummy.matrix.clone());

        color.setHSL(0.27 + (rng() - 0.5) * 0.05, 0.34 + rng() * 0.14, 0.32 + tierFrac * 0.12 + rng() * 0.08);
        boughColors.push(color.clone());
      }
    }

    const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkMatrices.length);
    trunksMesh.castShadow = true;
    trunksMesh.receiveShadow = true;
    for (let i = 0; i < trunkMatrices.length; i++) {
      trunksMesh.setMatrixAt(i, trunkMatrices[i]);
    }
    trunksMesh.instanceMatrix.needsUpdate = true;

    const boughsMesh = new THREE.InstancedMesh(boughGeo, boughMat, boughMatrices.length);
    boughsMesh.castShadow = true;
    boughsMesh.receiveShadow = true;
    for (let i = 0; i < boughMatrices.length; i++) {
      boughsMesh.setMatrixAt(i, boughMatrices[i]);
      boughsMesh.setColorAt(i, boughColors[i]);
    }
    boughsMesh.instanceMatrix.needsUpdate = true;
    if (boughsMesh.instanceColor) boughsMesh.instanceColor.needsUpdate = true;

    this.group.add(trunksMesh, boughsMesh);
    this.disposables.push(barkMap, barkNormal, trunkGeo, trunkMat, boughTex, boughGeo, boughMat);

    // 4. Forest Ferns & Undergrowth around pond bank & tree bases (InstancedMesh)
    const fernTex = createFernFrondTexture();
    const fernGeo = createFernRosetteGeometry();
    const fernMat = new THREE.MeshStandardMaterial({
      map: fernTex,
      alphaTest: 0.32,
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    applyForestFoliageShader(fernMat, sharedWaterUniforms, true);

    const fernCount = 92;
    const fernMatrices = [];
    const fernColors = [];

    for (let i = 0; i < fernCount; i++) {
      const a = rng() * Math.PI * 2;
      const rim = getPondBoundaryRadius(a);
      const r = rim + 0.85 + Math.pow(rng(), 0.75) * 6.5;
      const fx = Math.cos(a) * r;
      const fz = Math.sin(a) * r;
      // Keep southern default camera overlook clean without ferns poking the lens
      if (fz > 4.2 && Math.abs(fx) < 4.5) continue;

      const fy = getOuterForestGroundY(fx, fz) - 0.02;
      const sc = 0.62 + rng() * 0.62;

      dummy.position.set(fx, fy, fz);
      dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
      dummy.scale.set(sc, sc * (0.85 + rng() * 0.35), sc);
      dummy.updateMatrix();
      fernMatrices.push(dummy.matrix.clone());

      color.setHSL(0.25 + (rng() - 0.5) * 0.04, 0.38 + rng() * 0.12, 0.36 + rng() * 0.12);
      fernColors.push(color.clone());
    }

    const fernsMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernMatrices.length);
    fernsMesh.castShadow = false;
    fernsMesh.receiveShadow = true;
    for (let i = 0; i < fernMatrices.length; i++) {
      fernsMesh.setMatrixAt(i, fernMatrices[i]);
      fernsMesh.setColorAt(i, fernColors[i]);
    }
    fernsMesh.instanceMatrix.needsUpdate = true;
    if (fernsMesh.instanceColor) fernsMesh.instanceColor.needsUpdate = true;

    this.group.add(fernsMesh);
    this.disposables.push(fernTex, fernGeo, fernMat);
  }

  dispose() {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
  }
}