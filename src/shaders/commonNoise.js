/**
 * Shared GLSL functions: hash/value noise, GPGPU height decoder (supporting Float/HalfFloat & RGBA8 fallback),
 * tileable-LUT Voronoi caustics modulated by live water waves, and fast canopy dapple gobos.
 */

export const GLSL_NOISE_AND_CAUSTICS = /* glsl */ `
uniform sampler2D tNoiseAtlas;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash21(i.xy + i.z * 37.0);
  float n100 = hash21(i.xy + vec2(1.0, 0.0) + i.z * 37.0);
  float n010 = hash21(i.xy + vec2(0.0, 1.0) + i.z * 37.0);
  float n110 = hash21(i.xy + vec2(1.0, 1.0) + i.z * 37.0);
  float n001 = hash21(i.xy + (i.z + 1.0) * 37.0);
  float n101 = hash21(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 37.0);
  float n011 = hash21(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 37.0);
  float n111 = hash21(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 37.0);
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

// Decodes water height from Float/HalfFloat FBO or RGBA8 CPU fallback texture
float sampleWaterHeight(sampler2D tWater, vec2 uv, float fallbackMode) {
  vec4 tex = texture2D(tWater, clamp(uv, 0.002, 0.998));
  if (fallbackMode > 0.5) {
    return (tex.r - 0.5) * 0.70;
  }
  return tex.r;
}

/**
 * Computes water-surface refracted & wave-focused caustics using pre-baked periodic Voronoi LUT
 * coupled with live GPGPU water curvature for crisp real-time performance.
 */
float computeWaterCaustics(
  vec3 worldPos,
  vec3 sunDir,
  float time,
  sampler2D tWater,
  float waterSize,
  float simTexel,
  float fallbackMode
) {
  if (worldPos.y >= 0.0) return 0.0;
  float depth = -worldPos.y;
  vec2 surfaceXZ = worldPos.xz + sunDir.xz / max(sunDir.y, 0.25) * depth * 0.65;
  vec2 waterUV = vec2(surfaceXZ.x / waterSize + 0.5, 0.5 - surfaceXZ.y / waterSize);

  float hC = sampleWaterHeight(tWater, waterUV, fallbackMode);
  float hL = sampleWaterHeight(tWater, waterUV - vec2(simTexel, 0.0), fallbackMode);
  float hR = sampleWaterHeight(tWater, waterUV + vec2(simTexel, 0.0), fallbackMode);
  float hD = sampleWaterHeight(tWater, waterUV - vec2(0.0, simTexel), fallbackMode);
  float hU = sampleWaterHeight(tWater, waterUV + vec2(0.0, simTexel), fallbackMode);

  float cellWorld = waterSize * simTexel;
  vec2 grad = vec2(hR - hL, hD - hU) / (2.0 * cellWorld);
  float convergence = (hL + hR + hD + hU - 4.0 * hC) * -32.0;

  vec2 refractedCoord = surfaceXZ * 0.165 - grad * (0.075 + depth * 0.15);
  float c1 = texture2D(tNoiseAtlas, refractedCoord + vec2(time * 0.015, -time * 0.011)).r;
  float c2 = texture2D(tNoiseAtlas, refractedCoord * 1.18 + vec2(-time * 0.012, time * 0.016)).g;

  float baseCaustic = c1 * 0.60 + c2 * 0.52;
  float waveFocus = clamp(convergence, -0.35, 1.55);
  float depthFade = smoothstep(0.02, 0.16, depth) * exp(-depth * 0.42);
  return max(0.0, (baseCaustic + waveFocus * 0.62) * depthFade);
}

/**
 * Fast drifting sunlit gaps through overhead garden foliage backed by LUT noise.
 */
float computeCanopyLight(vec2 xz, float time) {
  vec2 sway = vec2(sin(time * 0.32 + xz.y * 0.25), cos(time * 0.27 + xz.x * 0.22)) * 0.018;
  float largeCanopy = texture2D(tNoiseAtlas, xz * 0.045 + sway + vec2(0.14, -0.21)).b;
  float leafDapple = texture2D(tNoiseAtlas, xz * 0.14 + sway * 1.6 - vec2(0.37, 0.09)).b;
  float mask = smoothstep(0.32, 0.68, largeCanopy * 0.70 + leafDapple * 0.38);
  return mix(0.48, 1.05, mask);
}
`;