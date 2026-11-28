import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

export const waterSurfaceVertexShader = /* glsl */ `
uniform sampler2D tWater;
uniform sampler2D tPondInfo;
uniform float uHeightScale;
uniform float uFallbackMode;
uniform mat4 uReflectViewProj;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying vec4 vReflectClip;

float readVertexWaterH(vec2 uv) {
  vec4 tex = texture2D(tWater, clamp(uv, 0.002, 0.998));
  return uFallbackMode > 0.5 ? (tex.r - 0.5) * 0.70 : tex.r;
}

void main() {
  vUv = uv;
  vec4 pondInfo = texture2D(tPondInfo, uv);
  float mask = pondInfo.r;
  float depth = max(0.0, -pondInfo.g);
  float h = readVertexWaterH(uv) * smoothstep(0.10, 0.68, mask) * smoothstep(0.015, 0.12, depth);

  vec3 displaced = position;
  displaced.z += h * uHeightScale;

  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPos.xyz;
  vClipPos = projectionMatrix * viewMatrix * worldPos;
  vReflectClip = uReflectViewProj * worldPos;
  gl_Position = vClipPos;
}
`;

export const waterSurfaceFragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D tWater;
uniform sampler2D tPondInfo;
uniform sampler2D tRefraction;
uniform sampler2D tReflection;
uniform samplerCube tEnvCube;

uniform mat4 uViewProj;
uniform mat4 uReflectViewProj;
uniform vec2 uSimTexelSize;
uniform float uWaterSize;
uniform float uNormalStrength;
uniform float uRefractionStrength;
uniform float uReflectionDistort;
uniform float uWaterDensity;
uniform float uClarity;
uniform float uFallbackMode;
uniform int uGodSteps;
uniform float uTime;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uDeepWaterColor;
uniform vec3 uShallowWaterColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying vec4 vReflectClip;

${GLSL_NOISE_AND_CAUSTICS}

void main() {
  vec4 pondInfo = texture2D(tPondInfo, vUv);
  float mask = pondInfo.r;
  float bedY = pondInfo.g;
  float shoreDist = pondInfo.b;

  float waterDepth = max(0.0, vWorldPos.y - bedY);
  if (mask < 0.06 && waterDepth < 0.004) {
    discard;
  }

  float hC = sampleWaterHeight(tWater, vUv, uFallbackMode);
  float hL = sampleWaterHeight(tWater, vUv - vec2(uSimTexelSize.x, 0.0), uFallbackMode);
  float hR = sampleWaterHeight(tWater, vUv + vec2(uSimTexelSize.x, 0.0), uFallbackMode);
  float hD = sampleWaterHeight(tWater, vUv - vec2(0.0, uSimTexelSize.y), uFallbackMode);
  float hU = sampleWaterHeight(tWater, vUv + vec2(0.0, uSimTexelSize.y), uFallbackMode);

  float twoCellWorld = 2.0 * uWaterSize * uSimTexelSize.x;
  float dHdx = (hR - hL) / twoCellWorld;
  float dHdz = (hD - hU) / twoCellWorld;

  float edgeSmooth = smoothstep(0.012, 0.10, waterDepth) * smoothstep(0.10, 0.50, mask);
  dHdx *= edgeSmooth;
  dHdz *= edgeSmooth;

  // Dual-scale rotated capillary ripples (gentle breeze swell + crisp fine shimmer)
  mat2 rot1 = mat2(0.86, 0.51, -0.51, 0.86);
  mat2 rot2 = mat2(0.62, -0.78, 0.78, 0.62);
  mat2 invRot1 = mat2(0.86, -0.51, 0.51, 0.86);
  mat2 invRot2 = mat2(0.62, 0.78, -0.78, 0.62);
  vec2 mUv1 = rot1 * (vWorldPos.xz * 0.14) + vec2(uTime * 0.011, -uTime * 0.008);
  vec2 mUv2 = rot2 * (vWorldPos.xz * 0.27) - vec2(uTime * 0.009, uTime * 0.014);
  const float capEps = 0.0045;
  vec2 g1 = vec2(
    texture2D(tNoiseAtlas, mUv1 + vec2(capEps, 0.0)).b - texture2D(tNoiseAtlas, mUv1 - vec2(capEps, 0.0)).b,
    texture2D(tNoiseAtlas, mUv1 + vec2(0.0, capEps)).b - texture2D(tNoiseAtlas, mUv1 - vec2(0.0, capEps)).b
  );
  vec2 g2 = vec2(
    texture2D(tNoiseAtlas, mUv2 + vec2(capEps, 0.0)).a - texture2D(tNoiseAtlas, mUv2 - vec2(capEps, 0.0)).a,
    texture2D(tNoiseAtlas, mUv2 + vec2(0.0, capEps)).a - texture2D(tNoiseAtlas, mUv2 - vec2(0.0, capEps)).a
  );
  vec2 capGrad = (invRot1 * g1) * 0.085 + (invRot2 * g2) * 0.050;

  float shoreQuiet = mix(0.32, 1.0, smoothstep(0.02, 0.22, shoreDist)) * edgeSmooth;
  vec3 N = normalize(vec3(
    -(dHdx * uNormalStrength + capGrad.x * shoreQuiet),
    1.0,
    -(dHdz * uNormalStrength + capGrad.y * shoreQuiet)
  ));

  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Schlick Fresnel (water IOR n = 1.333 -> F0 ~ 0.02)
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 5.0);

  // Orbit-invariant 3D-projected refraction with clean stone-contact fallback & chromatic aberration
  vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
  float depthAtten = smoothstep(0.012, 0.26, waterDepth) * smoothstep(0.06, 0.35, mask);
  vec3 refractShiftWorld = vec3(N.x, 0.0, N.z) * (uRefractionStrength * depthAtten);
  float chromaSpan = 0.13 * depthAtten;

  vec4 clipR = uViewProj * vec4(vWorldPos + refractShiftWorld * (1.0 + chromaSpan), 1.0);
  vec4 clipG = uViewProj * vec4(vWorldPos + refractShiftWorld, 1.0);
  vec4 clipB = uViewProj * vec4(vWorldPos + refractShiftWorld * (1.0 - chromaSpan), 1.0);

  vec2 uvR = clamp((clipR.xy / clipR.w) * 0.5 + 0.5, 0.002, 0.998);
  vec2 uvG = clamp((clipG.xy / clipG.w) * 0.5 + 0.5, 0.002, 0.998);
  vec2 uvB = clamp((clipB.xy / clipB.w) * 0.5 + 0.5, 0.002, 0.998);

  vec4 sR = texture2D(tRefraction, uvR);
  vec4 sG = texture2D(tRefraction, uvG);
  vec4 sB = texture2D(tRefraction, uvB);
  vec4 sBase = texture2D(tRefraction, clamp(screenUv, 0.002, 0.998));

  float density = clamp(uWaterDensity, 0.0, 1.0);
  float wettedMask = smoothstep(0.03, 0.22, mask);
  float depthBlend = exp(-waterDepth * 1.18) * mix(1.0, 0.56, density);
  vec3 waterBodyTint = mix(uDeepWaterColor, uShallowWaterColor, depthBlend);
  vec3 fallbackRefract = sBase.a > 0.5 ? sBase.rgb : waterBodyTint;

  vec3 refractedColor = vec3(
    sR.a > 0.5 ? sR.r : fallbackRefract.r,
    sG.a > 0.5 ? sG.g : fallbackRefract.g,
    sB.a > 0.5 ? sB.b : fallbackRefract.b
  );

  // Crystal-clear spring Beer-Lambert light absorption + full-basin density response
  float viewSlope = max(V.y, 0.25);
  float trueOpticalDepth = waterDepth / mix(1.0, viewSlope, 0.35);
  float baseOptical = mix(0.24, 1.08, density) * wettedMask;
  float opticalPath = trueOpticalDepth * mix(0.86, 1.14, density) + baseOptical;

  float densityMul = mix(0.12, 1.82, density);
  vec3 sigma = vec3(0.50, 0.19, 0.24) * densityMul;
  vec3 transmittance = exp(-sigma * opticalPath);

  float scatterLift = smoothstep(0.05, 0.85, density) * 0.14 * wettedMask;
  vec3 volumeTint = waterBodyTint * (1.0 + uSunColor * 0.16) + uShallowWaterColor * scatterLift;
  vec3 underwater = mix(volumeTint, refractedColor, transmittance);

  float basinDensityMix = density * 0.26 * wettedMask;
  underwater = mix(underwater, volumeTint, basinDensityMix);

  // Subtle stone/shore contact occlusion along the shallow meniscus
  float contactAo = mix(0.86, 1.0, smoothstep(0.006, 0.095, waterDepth));
  underwater *= contactAo;

  // Subtle crystalline sunbeam shafts without milky haze
  vec3 refractedRay = refract(-V, N, 0.75);
  float maxTrace = min(trueOpticalDepth, 1.75);
  float rayAccum = 0.0;
  float dither = hash21(gl_FragCoord.xy);
  const int MAX_GOD_STEPS = 5;
  int stepsUsed = max(1, min(uGodSteps, MAX_GOD_STEPS));
  for (int i = 0; i < MAX_GOD_STEPS; i++) {
    if (i >= stepsUsed) break;
    float stepT = (float(i) + dither) / float(stepsUsed);
    vec3 sampleP = vWorldPos + refractedRay * (stepT * maxTrace);
    if (sampleP.y < 0.0) {
      float d = -sampleP.y;
      vec2 surfXZ = sampleP.xz + L.xz / max(L.y, 0.28) * d * 0.72;
      float shaftGap = computeCanopyLight(surfXZ, uTime);
      vec2 surfUv = vec2(surfXZ.x / uWaterSize + 0.5, 0.5 - surfXZ.y / uWaterSize);
      float waveFocus = sampleWaterHeight(tWater, surfUv, uFallbackMode) * 14.0 + 0.55;
      float beam = smoothstep(0.56, 1.04, shaftGap) * clamp(waveFocus, 0.25, 1.35);
      rayAccum += beam * exp(-d * 0.85);
    }
  }
  float godRays = (rayAccum / float(stepsUsed)) * smoothstep(0.08, 0.45, waterDepth);
  underwater += uSunColor * godRays * 0.07 * clamp(uClarity, 0.25, 1.0);

  // Real-time Planar Reflections combined with procedural sky/canopy cubemap
  vec3 R = reflect(-V, N);
  if (R.y < 0.01) {
    R = normalize(vec3(R.x, abs(R.y) * 0.18 + 0.01, R.z));
  }
  vec3 cubeEnv = textureCube(tEnvCube, R).rgb;

  vec4 reflPerturbedClip = uReflectViewProj * vec4(vWorldPos + vec3(N.x, 0.0, N.z) * uReflectionDistort, 1.0);
  vec2 planarUv = (reflPerturbedClip.xy / max(reflPerturbedClip.w, 0.0001)) * 0.5 + 0.5;
  float planarValid = step(0.001, reflPerturbedClip.w)
                    * smoothstep(0.0, 0.06, planarUv.x) * smoothstep(1.0, 0.94, planarUv.x)
                    * smoothstep(0.0, 0.06, planarUv.y) * smoothstep(1.0, 0.94, planarUv.y);
  vec3 planarSample = texture2D(tReflection, clamp(planarUv, 0.002, 0.998)).rgb;
  vec3 envColor = mix(cubeEnv, planarSample, planarValid * 0.88);

  // Direct HDR solar/lunar specular highlights + subtle sky grazing glint
  float nightEst = max(clamp(uNightFactor, 0.0, 1.0), smoothstep(0.02, 0.22, uSunColor.b - uSunColor.r));
  vec3 H = normalize(L + V);
  float ndoth = max(dot(N, H), 0.0);
  float microFacet = 0.72 + 0.58 * clamp((g1.x + g2.x) * 4.0 + (g1.y - g2.y) * 4.0 + 0.5, 0.0, 1.0);
  float specSharp = pow(ndoth, 480.0) * mix(4.2, 2.6, nightEst) * microFacet;
  float specSheen = pow(ndoth, 64.0) * mix(0.20, 0.13, nightEst);
  vec3 skyGlint = cubeEnv * (0.035 + 0.075 * pow(1.0 - cosTheta, 3.0)) * (1.0 - planarValid * 0.45);
  vec3 specular = uSunColor * (specSharp + specSheen) * edgeSmooth + skyGlint * edgeSmooth;

  float reflFactor = clamp(fresnel * 1.05, 0.0, 0.88);
  vec3 finalColor = mix(underwater, envColor, reflFactor) + specular;

  // Delicate lacy Voronoi/LUT foam on steep wave crests and shoreline/stone contacts
  float gradMag = length(vec2(dHdx, dHdz));
  float crestFoam = smoothstep(0.022, 0.072, abs(hC)) * 0.36 + smoothstep(0.20, 0.54, gradMag) * 0.70;
  float contactZone = (1.0 - smoothstep(0.005, 0.068, waterDepth)) * smoothstep(0.10, 0.55, mask);
  float contactFoam = contactZone * (0.09 + 1.80 * gradMag);
  float foamPatch = texture2D(tNoiseAtlas, vWorldPos.xz * 0.72 + vec2(uTime * 0.012, -uTime * 0.010)).b;
  float foamWeb = texture2D(tNoiseAtlas, vWorldPos.xz * 1.48 - vec2(uTime * 0.016, uTime * 0.014)).r;
  float foamBubble = texture2D(tNoiseAtlas, vWorldPos.xz * 2.85 + vec2(uTime * 0.021, uTime * 0.017)).a;
  float lacyPattern = smoothstep(0.32, 0.76, foamWeb * 0.46 + foamPatch * 0.34 + foamBubble * 0.24);
  float foamMask = clamp((crestFoam * 0.54 + contactFoam * 0.52) * lacyPattern, 0.0, 0.56);
  vec3 foamColor = mix(envColor * 0.45 + vec3(0.45, 0.50, 0.50), uSunColor * 0.90 + vec3(0.10), 0.50) * mix(1.0, 0.55, nightEst);
  finalColor = mix(finalColor, foamColor, foamMask);

  float edgeAlpha = smoothstep(0.001, 0.025, waterDepth) * smoothstep(0.03, 0.20, mask);

  gl_FragColor = vec4(finalColor, edgeAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
