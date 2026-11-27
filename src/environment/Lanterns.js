import * as THREE from 'three';
import { getPondBedHeight, getPondBoundaryRadius } from '../utils/pondMath.js';

function mergeLanternGeometries(parts) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of parts) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const idx = new Uint32Array(totalIdx);
  let vOff = 0;
  let iOff = 0;

  for (const g of parts) {
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    pos.set(pAttr.array, vOff * 3);
    norm.set(nAttr.array, vOff * 3);
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        idx[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    } else {
      for (let i = 0; i < pAttr.count; i++) {
        idx[iOff + i] = vOff + i;
      }
      iOff += pAttr.count;
    }
    vOff += pAttr.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function buildIronStandGeometry() {
  const parts = [];

  // Solid bolted circular ground base flange (y = 0..0.06)
  const baseFlange = new THREE.CylinderGeometry(0.155, 0.168, 0.026, 24);
  baseFlange.translate(0, 0.013, 0);
  parts.push(baseFlange);

  const flangeBevelRing = new THREE.TorusGeometry(0.152, 0.006, 8, 24);
  flangeBevelRing.rotateX(Math.PI * 0.5);
  flangeBevelRing.translate(0, 0.024, 0);
  parts.push(flangeBevelRing);

  const basePlinth = new THREE.CylinderGeometry(0.066, 0.098, 0.034, 20);
  basePlinth.translate(0, 0.043, 0);
  parts.push(basePlinth);

  // 6 hexagonal anchor bolts around the base flange rim
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(0.011, 0.012, 0.016, 6);
    bolt.rotateY(a);
    bolt.translate(Math.cos(a) * 0.128, 0.034, Math.sin(a) * 0.128);
    parts.push(bolt);
  }

  // Slender dark forged iron post (y = 0.04..1.18) with lower pedestal swell
  const shaft = new THREE.CylinderGeometry(0.031, 0.045, 1.14, 16);
  shaft.translate(0, 0.61, 0);
  parts.push(shaft);

  const lowerSwell = new THREE.CylinderGeometry(0.044, 0.056, 0.18, 16);
  lowerSwell.translate(0, 0.145, 0);
  parts.push(lowerSwell);

  // Decorative iron collar rings around the shaft
  const baseSocketRing = new THREE.TorusGeometry(0.058, 0.008, 8, 20);
  baseSocketRing.rotateX(Math.PI * 0.5);
  baseSocketRing.translate(0, 0.065, 0);
  parts.push(baseSocketRing);

  const lowerCollarSleeve = new THREE.CylinderGeometry(0.048, 0.050, 0.022, 16);
  lowerCollarSleeve.translate(0, 0.24, 0);
  parts.push(lowerCollarSleeve);

  const lowerCollarRing = new THREE.TorusGeometry(0.048, 0.009, 10, 20);
  lowerCollarRing.rotateX(Math.PI * 0.5);
  lowerCollarRing.translate(0, 0.24, 0);
  parts.push(lowerCollarRing);

  const midCollarSleeve = new THREE.CylinderGeometry(0.043, 0.043, 0.048, 16);
  midCollarSleeve.translate(0, 0.62, 0);
  parts.push(midCollarSleeve);

  const midCollarCenter = new THREE.TorusGeometry(0.045, 0.011, 10, 20);
  midCollarCenter.rotateX(Math.PI * 0.5);
  midCollarCenter.translate(0, 0.62, 0);
  parts.push(midCollarCenter);

  for (const offset of [-0.026, 0.026]) {
    const lipRing = new THREE.TorusGeometry(0.041, 0.0065, 8, 20);
    lipRing.rotateX(Math.PI * 0.5);
    lipRing.translate(0, 0.62 + offset, 0);
    parts.push(lipRing);
  }

  const upperNeckSleeve = new THREE.CylinderGeometry(0.038, 0.040, 0.028, 16);
  upperNeckSleeve.translate(0, 0.98, 0);
  parts.push(upperNeckSleeve);

  const upperNeckRing = new THREE.TorusGeometry(0.039, 0.009, 10, 20);
  upperNeckRing.rotateX(Math.PI * 0.5);
  upperNeckRing.translate(0, 0.98, 0);
  parts.push(upperNeckRing);

  // Flared iron cradle / bracket collar at the top (y = 1.12..1.20)
  const bracketAnchorRing = new THREE.TorusGeometry(0.036, 0.007, 8, 20);
  bracketAnchorRing.rotateX(Math.PI * 0.5);
  bracketAnchorRing.translate(0, 1.07, 0);
  parts.push(bracketAnchorRing);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const strut = new THREE.BoxGeometry(0.015, 0.125, 0.016);
    strut.rotateZ(-0.52);
    strut.translate(0.06, 1.124, 0);
    strut.rotateY(a);
    parts.push(strut);
  }

  const cradleBell = new THREE.CylinderGeometry(0.082, 0.035, 0.05, 16);
  cradleBell.translate(0, 1.145, 0);
  parts.push(cradleBell);

  const cradleSeat = new THREE.CylinderGeometry(0.118, 0.082, 0.026, 16);
  cradleSeat.translate(0, 1.183, 0);
  parts.push(cradleSeat);

  const cradleRim = new THREE.TorusGeometry(0.116, 0.008, 8, 24);
  cradleRim.rotateX(Math.PI * 0.5);
  cradleRim.translate(0, 1.192, 0);
  parts.push(cradleRim);

  return mergeLanternGeometries(parts);
}

function buildCurvedPagodaRoofGeometry() {
  const nTheta = 32;
  const thetaStart = Math.PI * 0.25;
  const rings = [
    { r: 0.132, y: 1.412, sqWeight: 0.35, lift: 0.0 },
    { r: 0.214, y: 1.416, sqWeight: 0.72, lift: 0.018 },
    { r: 0.218, y: 1.428, sqWeight: 0.72, lift: 0.024 },
    { r: 0.162, y: 1.433, sqWeight: 0.68, lift: 0.010 },
    { r: 0.116, y: 1.456, sqWeight: 0.58, lift: 0.004 },
    { r: 0.076, y: 1.490, sqWeight: 0.45, lift: 0.001 },
    { r: 0.044, y: 1.534, sqWeight: 0.25, lift: 0.0 },
    { r: 0.026, y: 1.576, sqWeight: 0.0, lift: 0.0 }
  ];

  const verts = [];
  const indices = [];

  // Index 0: closed underside ceiling center; Index 1: apex center
  verts.push(0, 1.412, 0);
  verts.push(0, 1.582, 0);

  const ringStart = 2;
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    for (let k = 0; k < nTheta; k++) {
      const theta = thetaStart + (k / nTheta) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const sq = 1.0 / Math.max(Math.abs(cosT), Math.abs(sinT));
      const cNorm = (sq - 1.0) / (Math.SQRT2 - 1.0);
      const rad = ring.r * (1.0 + (sq - 1.0) * ring.sqWeight);
      const y = ring.y + ring.lift * cNorm;
      verts.push(cosT * rad, y, sinT * rad);
    }
  }

  // Underside center fan
  for (let k = 0; k < nTheta; k++) {
    const kNext = (k + 1) % nTheta;
    indices.push(0, ringStart + k, ringStart + kNext);
  }

  // Quads connecting profile rings from underside -> eave -> concave slope
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const r0 = ringStart + ri * nTheta;
    const r1 = ringStart + (ri + 1) * nTheta;
    for (let k = 0; k < nTheta; k++) {
      const kNext = (k + 1) % nTheta;
      indices.push(r0 + k, r1 + k, r0 + kNext);
      indices.push(r0 + kNext, r1 + k, r1 + kNext);
    }
  }

  // Apex center fan
  const topRing = ringStart + (rings.length - 1) * nTheta;
  for (let k = 0; k < nTheta; k++) {
    const kNext = (k + 1) % nTheta;
    indices.push(topRing + k, 1, topRing + kNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildOuterLanternHeadGeometry() {
  const parts = [];

  // Base tray seated cleanly atop the iron stand cradle (y = 1.18..1.24)
  const lowerSocket = new THREE.CylinderGeometry(0.145, 0.106, 0.026, 8);
  lowerSocket.translate(0, 1.193, 0);
  parts.push(lowerSocket);

  const trayBody = new THREE.CylinderGeometry(0.174, 0.145, 0.026, 8);
  trayBody.translate(0, 1.217, 0);
  parts.push(trayBody);

  const trayRim = new THREE.TorusGeometry(0.164, 0.007, 8, 8);
  trayRim.rotateX(Math.PI * 0.5);
  trayRim.translate(0, 1.229, 0);
  parts.push(trayRim);

  const hearthPlatter = new THREE.CylinderGeometry(0.156, 0.168, 0.012, 8);
  hearthPlatter.translate(0, 1.234, 0);
  parts.push(hearthPlatter);

  // 4 frame corner posts with plinth feet & capitals around the luminous chamber
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const px = Math.cos(a) * 0.112;
    const pz = Math.sin(a) * 0.112;

    const post = new THREE.BoxGeometry(0.032, 0.172, 0.032);
    post.translate(px, 1.322, pz);
    parts.push(post);

    const foot = new THREE.BoxGeometry(0.042, 0.016, 0.042);
    foot.translate(px, 1.244, pz);
    parts.push(foot);

    const capital = new THREE.BoxGeometry(0.042, 0.016, 0.042);
    capital.translate(px, 1.4, pz);
    parts.push(capital);
  }

  // Upper chamber architrave cap under the pagoda eaves
  const architrave = new THREE.CylinderGeometry(0.148, 0.136, 0.02, 8);
  architrave.translate(0, 1.41, 0);
  parts.push(architrave);

  // Curved pagoda roof with upturned corner eaves
  parts.push(buildCurvedPagodaRoofGeometry());

  // Ornate lotus finial (roban pedestal, ukebana petal cup, hoju jewel & tip, up to y = 1.66)
  const finialPedestal = new THREE.CylinderGeometry(0.042, 0.056, 0.018, 8);
  finialPedestal.translate(0, 1.581, 0);
  parts.push(finialPedestal);

  const lotusCup = new THREE.CylinderGeometry(0.048, 0.028, 0.022, 10);
  lotusCup.translate(0, 1.599, 0);
  parts.push(lotusCup);

  const lotusRing = new THREE.TorusGeometry(0.036, 0.007, 8, 12);
  lotusRing.rotateX(Math.PI * 0.5);
  lotusRing.translate(0, 1.608, 0);
  parts.push(lotusRing);

  const lotusBud = new THREE.SphereGeometry(0.026, 12, 10);
  lotusBud.scale(1.0, 1.22, 1.0);
  lotusBud.translate(0, 1.622, 0);
  parts.push(lotusBud);

  const finialTip = new THREE.ConeGeometry(0.011, 0.018, 10);
  finialTip.translate(0, 1.651, 0);
  parts.push(finialTip);

  return mergeLanternGeometries(parts);
}

/**
 * Creates 4 outer Japanese garden lanterns mounted on tall dark cast-iron stands
 * plus 4 submerged underwater pond lamps.
 * Geometry groups render via THREE.InstancedMesh and drive real PointLights
 * illuminating the pond from outside and inside.
 */
export class PondLanterns {
  constructor(boulderSpecs, sharedWaterUniforms) {
    this.group = new THREE.Group();
    this.enabled = true;
    this.lights = [];
    this.disposables = [];

    // 1. Outer Garden Lanterns on Tall Cast-Iron Stands (4 along pond rim)
    const outerAngles = [0.46, 2.02, 3.68, 5.20];
    const outerPositions = outerAngles.map((a) => {
      const r = getPondBoundaryRadius(a) + 0.68;
      let x = Math.cos(a) * r;
      let z = Math.sin(a) * r;
      for (const b of boulderSpecs) {
        const dx = x - b.x;
        const dz = z - b.z;
        const d = Math.hypot(dx, dz);
        const minDist = b.collisionRadius + 0.35;
        if (d < minDist && d > 0.001) {
          x = b.x + (dx / d) * minDist;
          z = b.z + (dz / d) * minDist;
        }
      }
      const y = Math.max(0.06, getPondBedHeight(x, z));
      return { x, y, z, rotY: a + Math.PI * 0.5 };
    });

    const ironStandGeo = buildIronStandGeometry();
    const ironStandMat = new THREE.MeshStandardMaterial({
      color: 0x202428,
      roughness: 0.40,
      metalness: 0.86
    });

    const outerHeadGeo = buildOuterLanternHeadGeometry();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x62615c,
      roughness: 0.86,
      metalness: 0.04
    });

    const coreGeo = new THREE.CylinderGeometry(0.084, 0.084, 0.165, 12);
    coreGeo.translate(0, 1.32, 0);
    this.outerCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffe4bd,
      emissive: new THREE.Color(0xff9d3b),
      emissiveIntensity: 2.4,
      roughness: 0.4,
      metalness: 0.0
    });

    const outerStandInst = new THREE.InstancedMesh(ironStandGeo, ironStandMat, outerPositions.length);
    outerStandInst.castShadow = true;
    outerStandInst.receiveShadow = true;

    const outerHeadInst = new THREE.InstancedMesh(outerHeadGeo, stoneMat, outerPositions.length);
    outerHeadInst.castShadow = true;
    outerHeadInst.receiveShadow = true;

    const outerCoreInst = new THREE.InstancedMesh(coreGeo, this.outerCoreMat, outerPositions.length);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < outerPositions.length; i++) {
      const p = outerPositions[i];
      dummy.position.set(p.x, p.y - 0.02, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(1.05);
      dummy.updateMatrix();
      outerStandInst.setMatrixAt(i, dummy.matrix);
      outerHeadInst.setMatrixAt(i, dummy.matrix);
      outerCoreInst.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        const light = new THREE.PointLight(0xffa446, 5.2, 11.5, 1.45);
        light.position.set(p.x, p.y + 1.35, p.z);
        this.group.add(light);
        this.lights.push({ light, baseIntensity: 5.2, phase: i * 1.7, isOuter: true });
      }
    }
    outerStandInst.instanceMatrix.needsUpdate = true;
    outerHeadInst.instanceMatrix.needsUpdate = true;
    outerCoreInst.instanceMatrix.needsUpdate = true;
    outerStandInst.computeBoundingSphere();
    outerHeadInst.computeBoundingSphere();
    outerCoreInst.computeBoundingSphere();
    this.group.add(outerStandInst, outerHeadInst, outerCoreInst);
    this.disposables.push(
      ironStandGeo,
      ironStandMat,
      outerHeadGeo,
      stoneMat,
      coreGeo,
      this.outerCoreMat
    );

    // 2. Submerged Underwater Pond Lights (4 inside the pond basin)
    const innerAngles = [1.05, 2.52, 4.12, 5.52];
    const innerFrac = [0.46, 0.48, 0.42, 0.50];
    const innerPositions = innerAngles.map((a, idx) => {
      const r = getPondBoundaryRadius(a) * innerFrac[idx];
      let x = Math.cos(a) * r;
      let z = Math.sin(a) * r;
      for (const b of boulderSpecs) {
        const dx = x - b.x;
        const dz = z - b.z;
        const d = Math.hypot(dx, dz);
        const minDist = b.collisionRadius + 0.32;
        if (d < minDist && d > 0.001) {
          x = b.x + (dx / d) * minDist;
          z = b.z + (dz / d) * minDist;
        }
      }
      const y = getPondBedHeight(x, z);
      return { x, y, z };
    });

    const housingGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.065, 16);
    housingGeo.translate(0, 0.032, 0);
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x2f3330,
      roughness: 0.45,
      metalness: 0.55
    });

    const lensGeo = new THREE.SphereGeometry(0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    lensGeo.translate(0, 0.055, 0);
    this.innerLensMat = new THREE.MeshStandardMaterial({
      color: 0xffeacc,
      emissive: new THREE.Color(0xffc864),
      emissiveIntensity: 2.3,
      roughness: 0.18,
      metalness: 0.05
    });

    // Clip underwater fixtures cleanly during planar reflection pass
    for (const mat of [housingMat, this.innerLensMat]) {
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, sharedWaterUniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vLampWorldPos;')
          .replace(
            '#include <project_vertex>',
            /* glsl */ `
            #include <project_vertex>
            vec4 lwp = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              lwp = instanceMatrix * lwp;
            #endif
            vLampWorldPos = (modelMatrix * lwp).xyz;
            `
          );
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uClipBelowWater;\nvarying vec3 vLampWorldPos;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nif (uClipBelowWater > 0.5 && vLampWorldPos.y < -0.025) discard;');
      };
    }

    const innerHousingInst = new THREE.InstancedMesh(housingGeo, housingMat, innerPositions.length);
    innerHousingInst.receiveShadow = true;
    const innerLensInst = new THREE.InstancedMesh(lensGeo, this.innerLensMat, innerPositions.length);

    for (let i = 0; i < innerPositions.length; i++) {
      const p = innerPositions[i];
      dummy.position.set(p.x, p.y - 0.015, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      innerHousingInst.setMatrixAt(i, dummy.matrix);
      innerLensInst.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        const light = new THREE.PointLight(0xffcb70, 5.8, 9.2, 1.35);
        light.position.set(p.x, p.y + 0.16, p.z);
        this.group.add(light);
        this.lights.push({ light, baseIntensity: 5.8, phase: i * 2.1, isOuter: false });
      }
    }
    innerHousingInst.instanceMatrix.needsUpdate = true;
    innerLensInst.instanceMatrix.needsUpdate = true;
    this.group.add(innerHousingInst, innerLensInst);
    this.disposables.push(housingGeo, housingMat, lensGeo, this.innerLensMat);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.outerCoreMat.emissiveIntensity = this.enabled ? 2.4 : 0.0;
    this.innerLensMat.emissiveIntensity = this.enabled ? 2.3 : 0.0;
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].light.visible = true;
      if (!this.enabled) {
        this.lights[i].light.intensity = 0.0;
      }
    }
  }

  update(time, nightFactor = 0.0) {
    if (!this.enabled) return;
    // Boost warm garden lantern radiance gently at Dusk & Night while keeping subtle daylight presence
    const moodMul = 0.65 + nightFactor * 0.85;
    for (let i = 0; i < this.lights.length; i++) {
      const entry = this.lights[i];
      const flicker = entry.isOuter
        ? 0.94 + 0.06 * Math.sin(time * 3.8 + entry.phase) * Math.cos(time * 6.3 + entry.phase)
        : 0.96 + 0.04 * Math.sin(time * 2.2 + entry.phase);
      entry.light.intensity = entry.baseIntensity * moodMul * flicker;
    }
  }

  dispose() {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
  }
}