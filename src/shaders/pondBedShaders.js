import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

/**
 * One-time offscreen bake shader generating static gravel pebbles, sand, silt, moss, and bump height.
 */
export const pondBedBakeVertexShader = /* glsl */ `
uniform float uTerrainSize;
varying vec3 vBakeWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vBakeWorldPos = wp.xyz;
  gl_Position = vec4(wp.x / (uTerrainSize * 0.5), wp.z / (uTerrainSize * 0.5), 0.0, 1.0);
}
`;

export const pondBedBakeFragmentShader = /* glsl */ `
precision highp float;
varying vec3 vBakeWorldPos;

float hash21B(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22B(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise2B(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21B(i + vec2(0.0, 0.0)), hash21B(i + vec2(1.0, 0.0)), u.x),
    mix(hash21B(i + vec2(0.0, 1.0)), hash21B(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2B(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2B(p);
    p = rot * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

vec3 voronoiCell2D(vec2 p, float jitter, out float edgeDist) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 bestId = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 rnd = hash22B(n + g);
      vec2 r = g + (0.5 - jitter * 0.5 + jitter * rnd) - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        bestId = n + g;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }

  edgeDist = sqrt(d2) - sqrt(d1);
  return vec3(bestId, hash21B(bestId));
}

vec3 proceduralPebbles(vec2 p, out float pebbleMask, out float gapAo, out float domeHeight) {
  float edgeDist;
  vec3 cell = voronoiCell2D(p, 0.70, edgeDist);
  float stoneSeed = cell.z;

  pebbleMask = smoothstep(0.03, 0.16, edgeDist);
  gapAo = smoothstep(0.0, 0.24, edgeDist);
  float microGrain = vnoise2B(p * 3.1 + stoneSeed * 19.0);
  domeHeight = smoothstep(0.015, 0.34, edgeDist) * (0.76 + 0.24 * microGrain);

  vec3 c1 = vec3(0.24, 0.22, 0.19);
  vec3 c2 = vec3(0.42, 0.36, 0.28);
  vec3 c3 = vec3(0.32, 0.34, 0.33);
  vec3 c4 = vec3(0.49, 0.41, 0.31);
  vec3 stoneCol = mix(c1, c2, smoothstep(0.0, 0.45, stoneSeed));
  stoneCol = mix(stoneCol, c3, smoothstep(0.42, 0.72, stoneSeed));
  stoneCol = mix(stoneCol, c4, smoothstep(0.75, 1.0, stoneSeed));
  stoneCol *= 0.85 + 0.28 * microGrain;
  return stoneCol;
}

vec3 proceduralSlateFlagstones(vec2 p, out float slabMask, out float bevelAo, out float slabHeight) {
  vec2 warped = p + vec2(fbm2B(p * 0.65) - 0.5, fbm2B(p * 0.65 + 7.3) - 0.5) * 0.18;
  float edgeDist;
  vec3 cell = voronoiCell2D(warped, 0.60, edgeDist);
  float seed = hash21B(cell.xy + 11.7);

  slabMask = smoothstep(0.022, 0.068, edgeDist);
  bevelAo = smoothstep(0.0, 0.12, edgeDist);

  float strata = vnoise2B(vec2(warped.x * 6.4 + seed * 13.0, warped.y * 2.1 - seed * 5.0));
  slabHeight = smoothstep(0.022, 0.14, edgeDist) * (0.88 + 0.12 * strata);

  vec3 darkSlate = vec3(0.15, 0.17, 0.19);
  vec3 blueSlate = vec3(0.22, 0.25, 0.26);
  vec3 warmShale = vec3(0.27, 0.26, 0.23);
  vec3 col = mix(darkSlate, blueSlate, smoothstep(0.15, 0.65, seed));
  col = mix(col, warmShale, smoothstep(0.70, 0.98, seed));
  col *= 0.84 + 0.28 * strata;
  return col;
}

vec3 proceduralSunkenLeaves(vec2 p, out float leafMask, out float leafShadow) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  leafMask = 0.0;
  leafShadow = 0.0;
  vec3 leafColor = vec3(0.42, 0.16, 0.08);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = n + vec2(float(i), float(j));
      float exists = hash21B(cell + vec2(4.1, 8.7));
      if (exists > 0.78) {
        vec2 rnd = hash22B(cell + vec2(19.3, 2.5));
        vec2 center = vec2(float(i), float(j)) + (0.24 + 0.52 * rnd);
        vec2 delta = f - center;
        float ang = hash21B(cell + 31.4) * 6.2831853;
        float cs = cos(ang);
        float sn = sin(ang);
        vec2 lp = vec2(cs * delta.x + sn * delta.y, -sn * delta.x + cs * delta.y);

        float scale = 0.17 + 0.09 * hash21B(cell + 53.2);
        vec2 q = lp / scale;
        float r = length(q);
        if (r < 1.35) {
          float qAng = r > 0.001 ? atan(q.y, q.x) : 0.0;
          float lobes = 0.56 + 0.44 * pow(max(0.0001, 0.5 + 0.5 * cos(qAng * 5.0)), 1.55);
          float stemBias = smoothstep(-0.45, 0.55, q.x + 0.32);
          float leafR = lobes * mix(0.46, 1.0, stemBias);

          float m = 1.0 - smoothstep(leafR - 0.12, leafR + 0.05, r);
          float sh = (1.0 - smoothstep(leafR - 0.04, leafR + 0.28, length(q - vec2(0.08, -0.07)))) * 0.36;
          if (m > leafMask) {
            leafMask = m;
            float huePick = hash21B(cell + 71.9);
            vec3 momijiRed = vec3(0.42, 0.13, 0.07);
            vec3 burntAmber = vec3(0.51, 0.24, 0.08);
            vec3 ochreGold = vec3(0.44, 0.30, 0.10);
            vec3 chosen = mix(momijiRed, burntAmber, smoothstep(0.15, 0.65, huePick));
            chosen = mix(chosen, ochreGold, smoothstep(0.65, 0.98, huePick));
            float veinDark = 1.0 - (1.0 - smoothstep(0.0, 0.14, abs(q.y))) * 0.22;
            leafColor = chosen * veinDark * (0.86 + 0.24 * stemBias);
          }
          leafShadow = max(leafShadow, sh);
        }
      }
    }
  }
  return leafColor;
}

void main() {
  vec2 xz = vBakeWorldPos.xz;
  float h = vBakeWorldPos.y;

  float macro = fbm2B(xz * 0.55);
  float fine = fbm2B(xz * 3.8 + 4.2);
  float micro = vnoise2B(xz * 22.0);
  float grassFibers = vnoise2B(vec2(xz.x * 46.0 + macro * 6.0, xz.y * 16.0)) * 0.58 + vnoise2B(xz * 62.0) * 0.42;

  // Sandy ripple bars across submerged sand shelves & mid-basin flats
  float ripplePhase = xz.x * 3.8 + xz.y * 2.4 + macro * 3.1 + fbm2B(xz * 1.25) * 1.5;
  float sandRipple = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(ripplePhase));
  float sandZone = smoothstep(-1.35, -0.45, h) * smoothstep(-0.08, -0.32, h);

  vec3 wetSand = mix(vec3(0.32, 0.27, 0.20), vec3(0.45, 0.38, 0.28), macro * 0.72 + sandRipple * 0.28);
  wetSand *= mix(0.92, 1.08, sandRipple * sandZone);

  // 3-scale river cobbles, medium pebbles, and fine gravel
  float pMaskL, pAoL, pDomeL;
  vec3 pebblesLarge = proceduralPebbles(xz * 1.85 + vec2(macro * 0.28), pMaskL, pAoL, pDomeL);
  float pMaskM, pAoM, pDomeM;
  vec3 pebblesMedium = proceduralPebbles(xz * 4.35 - vec2(fine * 0.35), pMaskM, pAoM, pDomeM);
  float pMaskF, pAoF, pDomeF;
  vec3 pebblesFine = proceduralPebbles(xz * 9.8 + vec2(macro * 0.45 - fine * 0.35), pMaskF, pAoF, pDomeF);

  float gravelZone = smoothstep(-1.15, -0.14, h) * smoothstep(0.26, -0.02, h);
  float largeWeight = pMaskL * (0.28 + 0.72 * gravelZone) * 0.48;
  float medWeight = pMaskM * (0.35 + 0.65 * gravelZone) * 0.52;
  float fineWeight = pMaskF * (0.42 + 0.58 * gravelZone) * 0.44;
  float totalPebbleBlend = clamp(largeWeight + medWeight * (1.0 - largeWeight * 0.55) + fineWeight * 0.45, 0.0, 1.0);

  vec3 gravelCol = mix(pebblesFine, pebblesMedium, smoothstep(0.15, 0.85, pMaskM));
  gravelCol = mix(gravelCol, pebblesLarge, largeWeight * 0.85);
  vec3 bedAlbedo = mix(wetSand, gravelCol, totalPebbleBlend);
  float cobbleAo = mix(mix(pAoF, pAoM, 0.5), pAoL, largeWeight);
  bedAlbedo *= mix(0.68, 1.06, cobbleAo);

  // Flat submerged slate flagstones in shallow-to-mid shelves
  float slabMask, slabAo, slabHeight;
  vec3 slabCol = proceduralSlateFlagstones(xz * 1.32, slabMask, slabAo, slabHeight);
  float flagZone = smoothstep(-0.96, -0.52, h) * smoothstep(0.04, -0.08, h);
  float flagPatch = smoothstep(0.53, 0.74, fbm2B(xz * 0.42 + vec2(2.7, -1.9)));
  float flagBlend = slabMask * flagZone * flagPatch;
  bedAlbedo = mix(bedAlbedo, slabCol * mix(0.76, 1.04, slabAo), flagBlend * 0.90);

  // Sunken autumn / maple leaves nestled in shallow shelves
  float leafMaskA, leafShadowA;
  vec3 leafColA = proceduralSunkenLeaves(xz * 2.25, leafMaskA, leafShadowA);
  float leafMaskB, leafShadowB;
  vec3 leafColB = proceduralSunkenLeaves(xz * 3.45 + vec2(6.4, -3.1), leafMaskB, leafShadowB);
  float leafZone = smoothstep(-0.56, -0.34, h) * smoothstep(0.01, -0.07, h);
  float totalLeafShadow = max(leafShadowA, leafShadowB) * leafZone;
  bedAlbedo *= 1.0 - totalLeafShadow * 0.45;
  bedAlbedo = mix(bedAlbedo, leafColA, leafMaskA * leafZone * 0.88);
  bedAlbedo = mix(bedAlbedo, leafColB, leafMaskB * leafZone * 0.84);

  // Deep emerald silt & pond algae pockets
  float siltPatch = fbm2B(xz * 0.88 + vec2(-3.4, 5.1));
  vec3 deepSilt = mix(vec3(0.08, 0.13, 0.09), vec3(0.14, 0.19, 0.14), fine);
  vec3 emeraldAlgae = mix(vec3(0.06, 0.16, 0.10), vec3(0.11, 0.24, 0.14), siltPatch);
  float siltMask = smoothstep(-0.52, -1.42, h);
  float algaeMask = smoothstep(0.50, 0.78, siltPatch * 0.66 + (1.0 - cobbleAo) * 0.34) * smoothstep(0.01, -0.35, h);
  bedAlbedo = mix(bedAlbedo, deepSilt, siltMask * 0.74);
  bedAlbedo = mix(bedAlbedo, emeraldAlgae, algaeMask * 0.48);

  // Mossy earth & grass rim detailing above waterline
  vec3 bankSoil = mix(vec3(0.15, 0.12, 0.08), vec3(0.24, 0.19, 0.13), fine * 0.65 + micro * 0.35);
  vec3 bankMoss = mix(vec3(0.10, 0.19, 0.07), vec3(0.24, 0.36, 0.13), macro * 0.50 + micro * 0.25 + grassFibers * 0.25);
  vec3 bankGrass = mix(vec3(0.17, 0.28, 0.10), vec3(0.30, 0.40, 0.15), grassFibers);
  float mossCoverage = smoothstep(0.04, 0.22, h) * smoothstep(0.26, 0.64, macro * 0.52 + fine * 0.32 + micro * 0.16);
  float grassCoverage = smoothstep(0.14, 0.42, h) * smoothstep(0.38, 0.72, grassFibers * 0.6 + macro * 0.4);
  vec3 bankAlbedo = mix(bankSoil, bankMoss, mossCoverage);
  bankAlbedo = mix(bankAlbedo, bankGrass, grassCoverage * 0.65) * (0.85 + 0.24 * grassFibers);

  float bankBlend = smoothstep(-0.02, 0.13, h);
  vec3 finalBedColor = mix(bedAlbedo, bankAlbedo, bankBlend);

  float wetBand = smoothstep(-0.04, 0.01, h) * (1.0 - smoothstep(0.04, 0.18, h));
  finalBedColor *= mix(1.0, 0.54, wetBand);

  float cobbleBump = max(pDomeL * 0.56, max(pDomeM * 0.42, pDomeF * 0.28));
  float submergedBump = mix(
    cobbleBump * 0.52 + sandRipple * sandZone * 0.20 + fine * 0.16 + micro * 0.12,
    slabHeight * 0.68 + fine * 0.18 + micro * 0.14,
    flagBlend * 0.85
  );
  float bankBump = mossCoverage * 0.26 + grassFibers * 0.34 + fine * 0.24 + micro * 0.16;
  float bedBump = clamp(mix(submergedBump, bankBump, bankBlend), 0.0, 1.0);
  gl_FragColor = vec4(finalBedColor, bedBump);
}
`;

export function applyPondBedShader(material, sharedUniforms, bakedBedTexture, terrainSize) {
  material.onBeforeCompile = (shader) => {
    Object.assign(
      shader.uniforms,
      { uNightFactor: { value: 0.0 } },
      sharedUniforms,
      {
        tBakedBed: { value: bakedBedTexture },
        uTerrainSize: { value: terrainSize }
      }
    );

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vPondWorldPos;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vPondWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D tWater;
        uniform sampler2D tBakedBed;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uTime;
        uniform float uWaterSize;
        uniform float uTerrainSize;
        uniform float uSimTexel;
        uniform float uFallbackMode;
        uniform float uRefractionPass;
        uniform float uClipBelowWater;

        varying vec3 vPondWorldPos;

        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (uRefractionPass > 0.5 && vPondWorldPos.y > 0.045) {
          discard;
        }
        if (uClipBelowWater > 0.5 && vPondWorldPos.y < -0.025) {
          discard;
        }

        vec2 bedUv = clamp(vPondWorldPos.xz / uTerrainSize + 0.5, 0.001, 0.999);
        vec4 bakedBed = texture2D(tBakedBed, bedUv);
        diffuseColor.rgb = bakedBed.rgb;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float hRough = vPondWorldPos.y;
        float wetRoughMask = smoothstep(-0.05, 0.02, hRough) * (1.0 - smoothstep(0.04, 0.18, hRough));
        float bedBumpRough = texture2D(tBakedBed, clamp(vPondWorldPos.xz / uTerrainSize + 0.5, 0.001, 0.999)).a;
        float stoneRough = mix(0.84, 0.44, smoothstep(0.32, 0.72, bedBumpRough) * smoothstep(0.05, -0.45, hRough));
        roughnessFactor = mix(stoneRough, 0.20, wetRoughMask);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        vec2 bedBumpUv = clamp(vPondWorldPos.xz / uTerrainSize + 0.5, 0.001, 0.999);
        float bedBump = texture2D(tBakedBed, bedBumpUv).a;
        vec3 dPosX = dFdx(-vViewPosition);
        vec3 dPosY = dFdy(-vViewPosition);
        float lenX = length(dPosX);
        float lenY = length(dPosY);
        if (lenX > 1e-5 && lenY > 1e-5) {
          vec3 vSigmaX = dPosX / lenX;
          vec3 vSigmaY = dPosY / lenY;
          vec3 r1 = cross(vSigmaY, normal);
          vec3 r2 = cross(normal, vSigmaX);
          float fDet = dot(vSigmaX, r1) * faceDirection;
          if (abs(fDet) > 1e-4) {
            vec3 vGrad = sign(fDet) * (dFdx(bedBump) * r1 + dFdy(bedBump) * r2);
            normal = normalize(abs(fDet) * normal - vGrad * 1.32);
          }
        }
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        reflectedLight.directDiffuse *= canopy;
        reflectedLight.directSpecular *= canopy;

        float basinAo = mix(1.0, 0.76, smoothstep(-0.4, -1.6, vPondWorldPos.y));
        reflectedLight.indirectDiffuse *= basinAo;

        if (vPondWorldPos.y < 0.0) {
          vec3 causticsRgb = computeWaterCausticsRGB(
            vPondWorldPos,
            uSunDir,
            uTime,
            tWater,
            uWaterSize,
            uSimTexel,
            uFallbackMode
          );
          reflectedLight.directDiffuse += uSunColor * causticsRgb * 0.42 * canopy;
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-bed-baked-v4';
}
