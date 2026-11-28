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

function buildForgedScrollGeometry(points, radius = 0.0085, tubularSegments = 18) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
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

  // 4 ornate forged-iron S-scroll base buttress ribs with curled foot volutes
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const scroll = buildForgedScrollGeometry(
      [
        new THREE.Vector3(0.112, 0.038, 0),
        new THREE.Vector3(0.144, 0.046, 0),
        new THREE.Vector3(0.130, 0.072, 0),
        new THREE.Vector3(0.088, 0.118, 0),
        new THREE.Vector3(0.060, 0.180, 0),
        new THREE.Vector3(0.046, 0.238, 0)
      ],
      0.0085,
      18
    );
    scroll.rotateY(a);
    parts.push(scroll);

    const voluteCap = new THREE.SphereGeometry(0.011, 8, 6);
    voluteCap.translate(Math.cos(a) * 0.112, 0.038, -Math.sin(a) * 0.112);
    parts.push(voluteCap);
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

  // Hammered rivet stud band around the mid-shaft collar & upper neck
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const midStud = new THREE.SphereGeometry(0.007, 6, 5);
    midStud.translate(Math.cos(a) * 0.047, 0.62, Math.sin(a) * 0.047);
    parts.push(midStud);

    const neckStud = new THREE.SphereGeometry(0.006, 6, 5);
    neckStud.translate(Math.cos(a) * 0.042, 0.98, Math.sin(a) * 0.042);
    parts.push(neckStud);
  }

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
    const bracketScroll = buildForgedScrollGeometry(
      [
        new THREE.Vector3(0.034, 1.072, 0),
        new THREE.Vector3(0.068, 1.105, 0),
        new THREE.Vector3(0.114, 1.158, 0),
        new THREE.Vector3(0.120, 1.190, 0),
        new THREE.Vector3(0.098, 1.194, 0)
      ],
      0.0075,
      14
    );
    bracketScroll.rotateY(a);
    parts.push(bracketScroll);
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

function buildBronzeTrimAndKumikoGeometry() {
  const parts = [];

  // Weathered bronze accent collars on the forged iron stand & lantern finial
  for (const [r, tube, y] of [
    [0.049, 0.0055, 0.24],
    [0.046, 0.006, 0.62],
    [0.041, 0.0055, 0.98],
    [0.122, 0.0055, 1.196],
    [0.038, 0.005, 1.608]
  ]) {
    const ring = new THREE.TorusGeometry(r, tube, 8, 24);
    ring.rotateX(Math.PI * 0.5);
    ring.translate(0, y, 0);
    parts.push(ring);
  }

  // Bronze octangular trim bands framing the lower hearth and upper eave architrave
  const hearthBronzeRim = new THREE.TorusGeometry(0.160, 0.0055, 6, 8);
  hearthBronzeRim.rotateX(Math.PI * 0.5);
  hearthBronzeRim.translate(0, 1.236, 0);
  parts.push(hearthBronzeRim);

  const architraveBronzeRim = new THREE.TorusGeometry(0.142, 0.0055, 6, 8);
  architraveBronzeRim.rotateX(Math.PI * 0.5);
  architraveBronzeRim.translate(0, 1.406, 0);
  parts.push(architraveBronzeRim);

  // 3D Kumiko lattice mullions across all 4 shoji window faces (+/-X, +/-Z)
  for (let f = 0; f < 4; f++) {
    const rotY = f * Math.PI * 0.5;
    const faceZ = 0.0845;

    // Top lintel & bottom sill frame rails
    for (const fy of [1.245, 1.397]) {
      const rail = new THREE.BoxGeometry(0.132, 0.009, 0.008);
      rail.translate(0, fy, faceZ);
      rail.rotateY(rotY);
      parts.push(rail);
    }

    // 2 inner horizontal kumiko bars
    for (const fy of [1.295, 1.347]) {
      const bar = new THREE.BoxGeometry(0.128, 0.006, 0.0065);
      bar.translate(0, fy, faceZ);
      bar.rotateY(rotY);
      parts.push(bar);
    }

    // 2 inner vertical kumiko stiles + 2 side frame jambs
    for (const fx of [-0.061, -0.022, 0.022, 0.061]) {
      const stileW = Math.abs(fx) > 0.05 ? 0.008 : 0.006;
      const stile = new THREE.BoxGeometry(stileW, 0.156, 0.0065);
      stile.translate(fx, 1.321, faceZ);
      stile.rotateY(rotY);
      parts.push(stile);
    }
  }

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

function buildUnderwaterHousingGeometry() {
  const parts = [];
  const baseBody = new THREE.CylinderGeometry(0.105, 0.136, 0.062, 20);
  baseBody.translate(0, 0.031, 0);
  parts.push(baseBody);

  const coolingFin = new THREE.TorusGeometry(0.120, 0.009, 8, 20);
  coolingFin.rotateX(Math.PI * 0.5);
  coolingFin.translate(0, 0.034, 0);
  parts.push(coolingFin);

  const topCollar = new THREE.CylinderGeometry(0.095, 0.108, 0.016, 20);
  topCollar.translate(0, 0.060, 0);
  parts.push(topCollar);

  return mergeLanternGeometries(parts);
}

function buildUnderwaterStoneBezelGeometry() {
  const parts = [];
  const stonePlinth = new THREE.CylinderGeometry(0.146, 0.186, 0.044, 12);
  stonePlinth.translate(0, 0.018, 0);
  parts.push(stonePlinth);

  const stoneCollar = new THREE.TorusGeometry(0.142, 0.022, 8, 12);
  stoneCollar.rotateX(Math.PI * 0.5);
  stoneCollar.translate(0, 0.034, 0);
  parts.push(stoneCollar);

  return mergeLanternGeometries(parts);
}

function buildUnderwaterBrassGuardGeometry() {
  const parts = [];

  const lensBezel = new THREE.TorusGeometry(0.089, 0.0095, 8, 24);
  lensBezel.rotateX(Math.PI * 0.5);
  lensBezel.translate(0, 0.062, 0);
  parts.push(lensBezel);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fastener = new THREE.CylinderGeometry(0.0055, 0.006, 0.010, 6);
    fastener.translate(Math.cos(a) * 0.092, 0.066, Math.sin(a) * 0.092);
    parts.push(fastener);
  }

  for (let i = 0; i < 2; i++) {
    const arch = buildForgedScrollGeometry(
      [
        new THREE.Vector3(-0.088, 0.060, 0),
        new THREE.Vector3(-0.072, 0.114, 0),
        new THREE.Vector3(0.0, 0.146, 0),
        new THREE.Vector3(0.072, 0.114, 0),
        new THREE.Vector3(0.088, 0.060, 0)
      ],
      0.0055,
      16
    );
    arch.rotateY(i * Math.PI * 0.5);
    parts.push(arch);
  }

  return mergeLanternGeometries(parts);
}

function applyLanternWaterClip(material, sharedWaterUniforms, cacheKey) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedWaterUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLanternWorldPos;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 lwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lwp = instanceMatrix * lwp;
        #endif
        vLanternWorldPos = (modelMatrix * lwp).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uClipBelowWater;\nuniform float uRefractionPass;\nvarying vec3 vLanternWorldPos;'
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (uRefractionPass > 0.5 && vLanternWorldPos.y > 0.045) discard;
        if (uClipBelowWater > 0.5 && vLanternWorldPos.y < -0.025) discard;
        `
      );
  };
  material.customProgramCacheKey = () => cacheKey;
}

function applyShojiPaperShader(material, sharedWaterUniforms, lanternUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedWaterUniforms, lanternUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aLanternSeed;
        varying vec3 vLanternWorldPos;
        varying vec3 vShojiLocal;
        varying vec3 vShojiNormal;
        varying float vLanternSeed;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vShojiLocal = position;
        vShojiNormal = objectNormal;
        vLanternSeed = aLanternSeed;
        vec4 lwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lwp = instanceMatrix * lwp;
        #endif
        vLanternWorldPos = (modelMatrix * lwp).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uClipBelowWater;
        uniform float uRefractionPass;
        uniform float uNightFactor;
        uniform float uLanternEnabled;
        varying vec3 vLanternWorldPos;
        varying vec3 vShojiLocal;
        varying vec3 vShojiNormal;
        varying float vLanternSeed;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (uRefractionPass > 0.5 && vLanternWorldPos.y > 0.045) discard;
        if (uClipBelowWater > 0.5 && vLanternWorldPos.y < -0.025) discard;

        float faceH = abs(vShojiNormal.x) > 0.5 ? vShojiLocal.z : vShojiLocal.x;
        float fu = clamp(faceH / 0.162 + 0.5, 0.0, 1.0);
        float fv = clamp((vShojiLocal.y - 1.241) / 0.160, 0.0, 1.0);

        // Delicate mulberry washi rice-paper fiber grain
        float fiberA = sin(fu * 88.0 + sin(fv * 29.0) * 1.4) * 0.5 + 0.5;
        float fiberB = sin(fv * 96.0 + cos(fu * 34.0) * 1.3) * 0.5 + 0.5;
        float paperGrain = 0.91 + 0.09 * (fiberA * 0.55 + fiberB * 0.45);
        diffuseColor.rgb = vec3(0.95, 0.89, 0.77) * paperGrain;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        float sFaceH = abs(vShojiNormal.x) > 0.5 ? vShojiLocal.z : vShojiLocal.x;
        float su = clamp(sFaceH / 0.162 + 0.5, 0.0, 1.0);
        float sv = clamp((vShojiLocal.y - 1.241) / 0.160, 0.0, 1.0);

        // Dancing candle flame center & gentle breeze sway per lantern
        float sway = 0.042 * sin(uTime * 3.4 + vLanternSeed * 3.7) * cos(uTime * 5.7 + vLanternSeed * 2.1);
        float breath = 0.92 + 0.08 * sin(uTime * 4.9 + vLanternSeed * 5.3) * cos(uTime * 7.8 + vLanternSeed);
        vec2 flameDelta = vec2((su - (0.5 + sway)) * 1.35, (sv - 0.36) * 1.05);
        float flameDist = length(flameDelta);

        float coreHeat = exp(-flameDist * flameDist * 7.2);
        float upperWarmth = smoothstep(0.0, 0.82, 1.0 - abs(su - 0.5) * 1.65) * (0.45 + 0.55 * exp(-abs(sv - 0.45) * 2.1));
        float edgeShade = smoothstep(0.06, 0.22, su) * smoothstep(0.94, 0.78, su) * smoothstep(0.04, 0.16, sv) * smoothstep(0.96, 0.84, sv);

        vec3 emberOuter = vec3(0.76, 0.26, 0.05);
        vec3 amberMid = vec3(1.0, 0.56, 0.16);
        vec3 flameCore = vec3(1.0, 0.90, 0.62);
        vec3 candleGrad = mix(emberOuter, amberMid, upperWarmth);
        candleGrad = mix(candleGrad, flameCore, coreHeat);

        float paperTex = 0.92 + 0.08 * sin(su * 84.0 + sv * 26.0);
        float nightBoost = mix(0.36, 1.35, uNightFactor);
        totalEmissiveRadiance = candleGrad * (0.35 + 1.35 * coreHeat + 0.45 * upperWarmth)
                              * mix(0.52, 1.0, edgeShade) * paperTex * breath * nightBoost * uLanternEnabled;
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-lantern-shoji-v1';
}

function applyUnderwaterLensShader(material, sharedWaterUniforms, lanternUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedWaterUniforms, lanternUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aLanternSeed;
        varying vec3 vLanternWorldPos;
        varying vec3 vLensLocal;
        varying float vLanternSeed;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vLensLocal = position - vec3(0.0, 0.055, 0.0);
        vLanternSeed = aLanternSeed;
        vec4 lwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lwp = instanceMatrix * lwp;
        #endif
        vLanternWorldPos = (modelMatrix * lwp).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uClipBelowWater;
        uniform float uRefractionPass;
        uniform float uNightFactor;
        uniform float uLanternEnabled;
        varying vec3 vLanternWorldPos;
        varying vec3 vLensLocal;
        varying float vLanternSeed;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (uRefractionPass > 0.5 && vLanternWorldPos.y > 0.045) discard;
        if (uClipBelowWater > 0.5 && vLanternWorldPos.y < -0.025) discard;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        vec3 ln = normalize(vLensLocal);
        float apex = clamp(ln.y, 0.0, 1.0);
        float shimmer = 0.94 + 0.06 * sin(uTime * 2.5 + vLanternSeed * 4.1);
        vec3 filament = mix(vec3(1.0, 0.56, 0.16), vec3(1.0, 0.90, 0.64), pow(apex, 1.6));
        float nightBoost = mix(0.45, 1.38, uNightFactor);
        totalEmissiveRadiance = filament * (0.85 + 1.45 * pow(apex, 2.0)) * shimmer * nightBoost * uLanternEnabled;
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-underwater-lens-v1';
}

/**
 * Creates 4 outer Japanese garden lanterns mounted on tall dark cast-iron stands
 * plus 4 submerged underwater pond lamps.
 * Geometry groups render via THREE.InstancedMesh and drive real PointLights
 * illuminating the pond from outside and inside.
 */
export class PondLanterns {
  constructor(boulderSpecs, sharedWaterUniforms, deviceProfile) {
    this.group = new THREE.Group();
    this.enabled = true;
    this.lights = [];
    this.disposables = [];

    const isMobile = Boolean(deviceProfile?.isMobile);
    this.lanternUniforms = {
      uNightFactor: { value: 0.0 },
      uLanternEnabled: { value: 1.0 }
    };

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
      color: 0x1e2226,
      roughness: 0.42,
      metalness: 0.86
    });
    applyLanternWaterClip(ironStandMat, sharedWaterUniforms, 'pond-lantern-iron-v1');

    const bronzeTrimGeo = buildBronzeTrimAndKumikoGeometry();
    const bronzeTrimMat = new THREE.MeshStandardMaterial({
      color: 0x4c3d2a,
      roughness: 0.42,
      metalness: 0.78
    });
    applyLanternWaterClip(bronzeTrimMat, sharedWaterUniforms, 'pond-lantern-bronze-v1');

    const outerHeadGeo = buildOuterLanternHeadGeometry();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x62615c,
      roughness: 0.86,
      metalness: 0.04
    });
    applyLanternWaterClip(stoneMat, sharedWaterUniforms, 'pond-lantern-stone-v1');

    const coreGeo = new THREE.BoxGeometry(0.162, 0.160, 0.162);
    coreGeo.translate(0, 1.321, 0);
    const outerSeeds = new Float32Array(outerPositions.length);
    for (let i = 0; i < outerPositions.length; i++) {
      outerSeeds[i] = (i + 1) * 1.73;
    }
    const outerSeedAttr = new THREE.InstancedBufferAttribute(outerSeeds, 1);
    coreGeo.setAttribute('aLanternSeed', outerSeedAttr);

    this.outerCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf6e6c8,
      emissive: new THREE.Color(0xff9d3b),
      emissiveIntensity: 2.2,
      roughness: 0.55,
      metalness: 0.0
    });
    applyShojiPaperShader(this.outerCoreMat, sharedWaterUniforms, this.lanternUniforms);

    const outerStandInst = new THREE.InstancedMesh(ironStandGeo, ironStandMat, outerPositions.length);
    outerStandInst.castShadow = true;
    outerStandInst.receiveShadow = true;

    const outerBronzeInst = new THREE.InstancedMesh(bronzeTrimGeo, bronzeTrimMat, outerPositions.length);
    outerBronzeInst.castShadow = true;
    outerBronzeInst.receiveShadow = true;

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
      outerBronzeInst.setMatrixAt(i, dummy.matrix);
      outerHeadInst.setMatrixAt(i, dummy.matrix);
      outerCoreInst.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        const baseIntensity = 5.4;
        const light = new THREE.PointLight(0xffa042, baseIntensity, 12.0, 1.45);
        light.position.set(p.x, p.y + 1.38, p.z);
        this.group.add(light);
        this.lights.push({ light, baseIntensity, phase: i * 1.7, isOuter: true });
      }
    }
    outerStandInst.instanceMatrix.needsUpdate = true;
    outerBronzeInst.instanceMatrix.needsUpdate = true;
    outerHeadInst.instanceMatrix.needsUpdate = true;
    outerCoreInst.instanceMatrix.needsUpdate = true;
    outerStandInst.computeBoundingSphere();
    outerBronzeInst.computeBoundingSphere();
    outerHeadInst.computeBoundingSphere();
    outerCoreInst.computeBoundingSphere();
    this.group.add(outerStandInst, outerBronzeInst, outerHeadInst, outerCoreInst);
    this.disposables.push(
      ironStandGeo,
      ironStandMat,
      bronzeTrimGeo,
      bronzeTrimMat,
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

    const housingGeo = buildUnderwaterHousingGeometry();
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x2c302e,
      roughness: 0.45,
      metalness: 0.58
    });
    applyLanternWaterClip(housingMat, sharedWaterUniforms, 'pond-underwater-housing-v1');

    const stoneBezelGeo = buildUnderwaterStoneBezelGeometry();
    const stoneBezelMat = new THREE.MeshStandardMaterial({
      color: 0x52544f,
      roughness: 0.88,
      metalness: 0.04
    });
    applyLanternWaterClip(stoneBezelMat, sharedWaterUniforms, 'pond-underwater-bezel-v1');

    const brassGuardGeo = buildUnderwaterBrassGuardGeometry();
    const brassGuardMat = new THREE.MeshStandardMaterial({
      color: 0xa67e3e,
      roughness: 0.36,
      metalness: 0.82
    });
    applyLanternWaterClip(brassGuardMat, sharedWaterUniforms, 'pond-underwater-brass-v1');

    const lensGeo = new THREE.SphereGeometry(0.084, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    lensGeo.translate(0, 0.055, 0);
    const innerSeeds = new Float32Array(innerPositions.length);
    for (let i = 0; i < innerPositions.length; i++) {
      innerSeeds[i] = (i + 1) * 2.17;
    }
    lensGeo.setAttribute('aLanternSeed', new THREE.InstancedBufferAttribute(innerSeeds, 1));

    this.innerLensMat = new THREE.MeshStandardMaterial({
      color: 0xffeacc,
      emissive: new THREE.Color(0xffc864),
      emissiveIntensity: 2.3,
      roughness: 0.16,
      metalness: 0.06
    });
    applyUnderwaterLensShader(this.innerLensMat, sharedWaterUniforms, this.lanternUniforms);

    const innerHousingInst = new THREE.InstancedMesh(housingGeo, housingMat, innerPositions.length);
    innerHousingInst.receiveShadow = true;
    const innerBezelInst = new THREE.InstancedMesh(stoneBezelGeo, stoneBezelMat, innerPositions.length);
    innerBezelInst.receiveShadow = true;
    const innerGuardInst = new THREE.InstancedMesh(brassGuardGeo, brassGuardMat, innerPositions.length);
    const innerLensInst = new THREE.InstancedMesh(lensGeo, this.innerLensMat, innerPositions.length);

    for (let i = 0; i < innerPositions.length; i++) {
      const p = innerPositions[i];
      dummy.position.set(p.x, p.y - 0.015, p.z);
      dummy.rotation.set(0, i * 0.85, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      innerHousingInst.setMatrixAt(i, dummy.matrix);
      innerBezelInst.setMatrixAt(i, dummy.matrix);
      innerGuardInst.setMatrixAt(i, dummy.matrix);
      innerLensInst.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 1) {
        const baseIntensity = 5.8;
        const light = new THREE.PointLight(0xffcb70, baseIntensity, 9.6, 1.35);
        light.position.set(p.x, p.y + 0.18, p.z);
        this.group.add(light);
        this.lights.push({ light, baseIntensity, phase: i * 2.1, isOuter: false });
      }
    }
    innerHousingInst.instanceMatrix.needsUpdate = true;
    innerBezelInst.instanceMatrix.needsUpdate = true;
    innerGuardInst.instanceMatrix.needsUpdate = true;
    innerLensInst.instanceMatrix.needsUpdate = true;
    innerHousingInst.computeBoundingSphere();
    innerBezelInst.computeBoundingSphere();
    innerGuardInst.computeBoundingSphere();
    innerLensInst.computeBoundingSphere();
    this.group.add(innerHousingInst, innerBezelInst, innerGuardInst, innerLensInst);
    this.disposables.push(
      housingGeo,
      housingMat,
      stoneBezelGeo,
      stoneBezelMat,
      brassGuardGeo,
      brassGuardMat,
      lensGeo,
      this.innerLensMat
    );
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.lanternUniforms.uLanternEnabled.value = this.enabled ? 1.0 : 0.0;
    this.outerCoreMat.emissiveIntensity = this.enabled ? 2.2 : 0.0;
    this.innerLensMat.emissiveIntensity = this.enabled ? 2.3 : 0.0;
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].light.visible = true;
      if (!this.enabled) {
        this.lights[i].light.intensity = 0.0;
      }
    }
  }

  update(time, nightFactor = 0.0) {
    this.lanternUniforms.uNightFactor.value = nightFactor;
    if (!this.enabled) return;
    // Boost warm garden lantern radiance smoothly at Dusk & Night while keeping subtle daylight presence
    const outerMood = 0.44 + nightFactor * 1.12;
    const innerMood = 0.48 + nightFactor * 1.08;
    for (let i = 0; i < this.lights.length; i++) {
      const entry = this.lights[i];
      const flicker = entry.isOuter
        ? 0.93 + 0.07 * Math.sin(time * 3.8 + entry.phase) * Math.cos(time * 6.3 + entry.phase)
        : 0.96 + 0.04 * Math.sin(time * 2.2 + entry.phase);
      entry.light.intensity = entry.baseIntensity * (entry.isOuter ? outerMood : innerMood) * flicker;
    }
  }

  dispose() {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
  }
}
