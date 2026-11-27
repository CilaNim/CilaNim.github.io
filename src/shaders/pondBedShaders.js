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

vec3 proceduralPebbles(vec2 p, out float pebbleMask, out float gapAo) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 bestId = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 rnd = hash22B(n + g);
      vec2 r = g + (0.15 + 0.7 * rnd) - f;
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

  float edgeDist = sqrt(d2) - sqrt(d1);
  pebbleMask = smoothstep(0.03, 0.16, edgeDist);
  gapAo = smoothstep(0.0, 0.24, edgeDist);

  float stoneSeed = hash21B(bestId);
  vec3 c1 = vec3(0.24, 0.22, 0.19);
  vec3 c2 = vec3(0.42, 0.36, 0.28);
  vec3 c3 = vec3(0.32, 0.34, 0.33);
  vec3 c4 = vec3(0.49, 0.41, 0.31);
  vec3 stoneCol = mix(c1, c2, smoothstep(0.0, 0.45, stoneSeed));
  stoneCol = mix(stoneCol, c3, smoothstep(0.42, 0.72, stoneSeed));
  stoneCol = mix(stoneCol, c4, smoothstep(0.75, 1.0, stoneSeed));
  stoneCol *= 0.85 + 0.28 * vnoise2B(p * 3.1 + stoneSeed * 19.0);
  return stoneCol;
}

void main() {
  vec2 xz = vBakeWorldPos.xz;
  float h = vBakeWorldPos.y;

  float macro = fbm2B(xz * 0.55);
  float fine = fbm2B(xz * 3.8 + 4.2);
  float micro = vnoise2B(xz * 22.0);
  float grassBlade = vnoise2B(xz * 54.0);

  vec3 wetSand = mix(vec3(0.34, 0.29, 0.22), vec3(0.45, 0.38, 0.29), macro);
  vec3 deepSilt = mix(vec3(0.11, 0.14, 0.11), vec3(0.17, 0.19, 0.15), fine);

  float pMask1, pAo1;
  vec3 pebblesLarge = proceduralPebbles(xz * 3.4 + vec2(macro * 0.35), pMask1, pAo1);
  float pMask2, pAo2;
  vec3 pebblesSmall = proceduralPebbles(xz * 7.8 - vec2(fine * 0.4), pMask2, pAo2);

  float gravelZone = smoothstep(-1.15, -0.18, h) * smoothstep(0.28, -0.02, h);
  float pebbleBlend = clamp((pMask1 * 0.65 + pMask2 * 0.45) * (0.38 + 0.62 * gravelZone), 0.0, 1.0);
  vec3 bedAlbedo = mix(wetSand, mix(pebblesLarge, pebblesSmall, 0.45), pebbleBlend);
  bedAlbedo *= mix(0.72, 1.05, mix(pAo1, pAo2, 0.4));

  float siltMask = smoothstep(-0.55, -1.45, h);
  bedAlbedo = mix(bedAlbedo, deepSilt, siltMask * 0.72);

  vec3 bankSoil = mix(vec3(0.16, 0.13, 0.09), vec3(0.24, 0.20, 0.14), fine * 0.7 + micro * 0.3);
  vec3 bankMoss = mix(vec3(0.12, 0.20, 0.08), vec3(0.25, 0.35, 0.14), macro * 0.55 + micro * 0.3 + grassBlade * 0.15);
  float mossCoverage = smoothstep(0.06, 0.24, h) * smoothstep(0.28, 0.66, macro * 0.55 + fine * 0.3 + micro * 0.15);
  vec3 bankAlbedo = mix(bankSoil, bankMoss, mossCoverage) * (0.86 + 0.24 * grassBlade);

  float bankBlend = smoothstep(-0.02, 0.14, h);
  vec3 finalBedColor = mix(bedAlbedo, bankAlbedo, bankBlend);

  float wetBand = smoothstep(-0.04, 0.01, h) * (1.0 - smoothstep(0.04, 0.18, h));
  finalBedColor *= mix(1.0, 0.56, wetBand);

  float bedBump = clamp(fine * 0.62 + micro * 0.38, 0.0, 1.0);
  gl_FragColor = vec4(finalBedColor, bedBump);
}
`;

export function applyPondBedShader(material, sharedUniforms, bakedBedTexture, terrainSize) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, {
      tBakedBed: { value: bakedBedTexture },
      uTerrainSize: { value: terrainSize }
    });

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
        roughnessFactor = mix(0.88, 0.22, wetRoughMask);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        vec2 bedBumpUv = clamp(vPondWorldPos.xz / uTerrainSize + 0.5, 0.001, 0.999);
        float bedBump = texture2D(tBakedBed, bedBumpUv).a;
        vec3 vSigmaX = normalize(dFdx(-vViewPosition));
        vec3 vSigmaY = normalize(dFdy(-vViewPosition));
        vec3 r1 = cross(vSigmaY, normal);
        vec3 r2 = cross(normal, vSigmaX);
        float fDet = dot(vSigmaX, r1) * faceDirection;
        vec3 vGrad = sign(fDet) * (dFdx(bedBump) * r1 + dFdy(bedBump) * r2);
        normal = normalize(abs(fDet) * normal - vGrad * 0.48);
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
          float caustics = computeWaterCaustics(
            vPondWorldPos,
            uSunDir,
            uTime,
            tWater,
            uWaterSize,
            uSimTexel,
            uFallbackMode
          );
          reflectedLight.directDiffuse += uSunColor * caustics * 0.52 * canopy;
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-bed-baked-v3';
}