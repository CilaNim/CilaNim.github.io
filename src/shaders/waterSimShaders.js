export const waterSimVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * 2D discrete Laplacian wave equation in position-velocity form (RG channels).
 * Enforces Neumann boundary reflections along shoreline and protruding rocks via tPondInfo.
 */
export const waterSimStepFragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D tWater;
uniform sampler2D tPondInfo;
uniform vec2 uTexelSize;
uniform float uDamping;
uniform float uWaveSpeed;

varying vec2 vUv;

void main() {
  vec4 pondInfo = texture2D(tPondInfo, vUv);
  float mask = pondInfo.r;

  if (mask < 0.16) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 state = texture2D(tWater, vUv).rg;

  vec2 uvL = clamp(vUv - vec2(uTexelSize.x, 0.0), 0.0, 1.0);
  vec2 uvR = clamp(vUv + vec2(uTexelSize.x, 0.0), 0.0, 1.0);
  vec2 uvD = clamp(vUv - vec2(0.0, uTexelSize.y), 0.0, 1.0);
  vec2 uvU = clamp(vUv + vec2(0.0, uTexelSize.y), 0.0, 1.0);

  // Neumann boundary: reflect height across dry edges (dh/dn = 0)
  float hL = texture2D(tPondInfo, uvL).r > 0.16 ? texture2D(tWater, uvL).r : state.r;
  float hR = texture2D(tPondInfo, uvR).r > 0.16 ? texture2D(tWater, uvR).r : state.r;
  float hD = texture2D(tPondInfo, uvD).r > 0.16 ? texture2D(tWater, uvD).r : state.r;
  float hU = texture2D(tPondInfo, uvU).r > 0.16 ? texture2D(tWater, uvU).r : state.r;

  float average = 0.25 * (hL + hR + hD + hU);

  // Symplectic Euler integration of wave PDE
  state.g += (average - state.r) * uWaveSpeed;
  state.g *= uDamping;

  // Mild energy dissipation right on shallow gravel beaches
  float shoreDamp = mix(0.974, 1.0, smoothstep(0.0, 0.12, pondInfo.b));
  state.g *= shoreDamp;

  state.r = clamp(state.r + state.g, -0.35, 0.35);

  gl_FragColor = vec4(state.r, state.g, 0.0, 1.0);
}
`;

/**
 * Batched radial impulse splatting shader for cursor drops and fish surface wakes.
 */
export const waterImpulseFragmentShader = /* glsl */ `
precision highp float;

#define MAX_IMPULSES 28

uniform sampler2D tWater;
uniform sampler2D tPondInfo;
uniform int uImpulseCount;
uniform vec4 uImpulses[MAX_IMPULSES]; // xy = uv, z = uv radius, w = strength

varying vec2 vUv;

void main() {
  vec4 pondInfo = texture2D(tPondInfo, vUv);
  if (pondInfo.r < 0.16) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 state = texture2D(tWater, vUv).rg;

  for (int i = 0; i < MAX_IMPULSES; i++) {
    if (i >= uImpulseCount) break;
    vec4 imp = uImpulses[i];
    float dist = distance(vUv, imp.xy);
    if (dist < imp.z) {
      float t = dist / max(imp.z, 0.0001);
      // Smooth raised cosine drop profile
      float drop = 0.5 + 0.5 * cos(t * 3.14159265);
      drop = drop * drop;
      state.r += drop * imp.w * 0.42;
      state.g += drop * imp.w * 0.58;
    }
  }

  state.r = clamp(state.r, -0.35, 0.35);
  state.g = clamp(state.g, -0.25, 0.25);

  gl_FragColor = vec4(state.r, state.g, 0.0, 1.0);
}
`;
