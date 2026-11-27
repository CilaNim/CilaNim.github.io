import * as THREE from 'three';
import { testRenderTargetSupport } from '../utils/webglCapabilities.js';

export const CYCLE_DURATION_SECONDS = 600; // 10-minute full 24h cycle

export const PRESET_HOURS = {
  Утро: 8.5,
  Полдень: 13.0,
  Закат: 19.25,
  Ночь: 23.5
};

const TIME_PRESETS = {
  Утро: {
    sunDir: new THREE.Vector3(-0.22, 0.165, -0.96).normalize(),
    moonDir: new THREE.Vector3(0.20, 0.16, -0.965).normalize(),
    sunColor: new THREE.Color(0xffecd0),
    sunIntensity: 2.75,
    sunVisibility: 1.0,
    moonVisibility: 0.58,
    nightFactor: 0.0,
    hemiSky: new THREE.Color(0xb8d4e8),
    hemiGround: new THREE.Color(0x3a4a30),
    hemiIntensity: 0.85,
    skyZenith: new THREE.Color(0x4a7eb3),
    skyHorizon: new THREE.Color(0xdbe4da),
    sunHalo: new THREE.Color(0xffe1ae),
    foliageLit: new THREE.Color(0x486932),
    foliageShadow: new THREE.Color(0x1f301b),
    deepWater: new THREE.Color(0x0b2c29),
    shallowWater: new THREE.Color(0x1f5047),
    fogColor: new THREE.Color(0xc5d2c7),
    fogDensity: 0.010,
    exposure: 1.02
  },
  Полдень: {
    sunDir: new THREE.Vector3(0.08, 0.28, -0.956).normalize(),
    moonDir: new THREE.Vector3(-0.24, 0.165, -0.956).normalize(),
    sunColor: new THREE.Color(0xfff9ee),
    sunIntensity: 3.15,
    sunVisibility: 1.0,
    moonVisibility: 0.38,
    nightFactor: 0.0,
    hemiSky: new THREE.Color(0xa6cef2),
    hemiGround: new THREE.Color(0x455638),
    hemiIntensity: 0.94,
    skyZenith: new THREE.Color(0x3471b8),
    skyHorizon: new THREE.Color(0xcbe0ec),
    sunHalo: new THREE.Color(0xfff5d8),
    foliageLit: new THREE.Color(0x527536),
    foliageShadow: new THREE.Color(0x20321b),
    deepWater: new THREE.Color(0x0a3230),
    shallowWater: new THREE.Color(0x1c6057),
    fogColor: new THREE.Color(0xc3d6df),
    fogDensity: 0.009,
    exposure: 1.0
  },
  Закат: {
    sunDir: new THREE.Vector3(-0.25, 0.135, -0.958).normalize(),
    moonDir: new THREE.Vector3(0.22, 0.165, -0.961).normalize(),
    sunColor: new THREE.Color(0xff9e5c),
    sunIntensity: 2.55,
    sunVisibility: 1.0,
    moonVisibility: 0.74,
    nightFactor: 0.15,
    hemiSky: new THREE.Color(0x9b89b2),
    hemiGround: new THREE.Color(0x2a3122),
    hemiIntensity: 0.72,
    skyZenith: new THREE.Color(0x313b69),
    skyHorizon: new THREE.Color(0xe6976c),
    sunHalo: new THREE.Color(0xffbd75),
    foliageLit: new THREE.Color(0x5a572c),
    foliageShadow: new THREE.Color(0x1a2219),
    deepWater: new THREE.Color(0x081e22),
    shallowWater: new THREE.Color(0x1c3d3a),
    fogColor: new THREE.Color(0xb88b76),
    fogDensity: 0.011,
    exposure: 1.05
  },
  Ночь: {
    sunDir: new THREE.Vector3(0.14, 0.165, -0.976).normalize(),
    moonDir: new THREE.Vector3(0.14, 0.165, -0.976).normalize(),
    sunColor: new THREE.Color(0xa6c0f0),
    sunIntensity: 0.96,
    sunVisibility: 0.0,
    moonVisibility: 1.0,
    nightFactor: 1.0,
    hemiSky: new THREE.Color(0x23355c),
    hemiGround: new THREE.Color(0x0d1512),
    hemiIntensity: 0.44,
    skyZenith: new THREE.Color(0x050914),
    skyHorizon: new THREE.Color(0x182744),
    sunHalo: new THREE.Color(0x88aae6),
    foliageLit: new THREE.Color(0x1c2b22),
    foliageShadow: new THREE.Color(0x080f0d),
    deepWater: new THREE.Color(0x030c12),
    shallowWater: new THREE.Color(0x0a212b),
    fogColor: new THREE.Color(0x101c30),
    fogDensity: 0.012,
    exposure: 1.08
  }
};

// Continuous 24-hour keyframe track wrapping cleanly from 00:00 -> 24:00
const HOUR_KEYFRAMES = [
  { hour: 0.0, state: TIME_PRESETS.Ночь },
  {
    hour: 4.5,
    state: {
      ...TIME_PRESETS.Ночь,
      sunDir: new THREE.Vector3(-0.24, 0.11, -0.964).normalize(),
      moonDir: new THREE.Vector3(0.18, 0.155, -0.971).normalize(),
      nightFactor: 0.94
    }
  },
  {
    hour: 6.0,
    state: {
      sunDir: new THREE.Vector3(-0.28, 0.095, -0.955).normalize(),
      moonDir: new THREE.Vector3(0.22, 0.145, -0.964).normalize(),
      sunColor: new THREE.Color(0xffb47e),
      sunIntensity: 1.55,
      sunVisibility: 0.68,
      moonVisibility: 0.82,
      nightFactor: 0.42,
      hemiSky: new THREE.Color(0x7c86ad),
      hemiGround: new THREE.Color(0x222c20),
      hemiIntensity: 0.62,
      skyZenith: new THREE.Color(0x253864),
      skyHorizon: new THREE.Color(0xdc9b82),
      sunHalo: new THREE.Color(0xffc38c),
      deepWater: new THREE.Color(0x071f24),
      shallowWater: new THREE.Color(0x183c3b),
      fogColor: new THREE.Color(0xa6948c),
      fogDensity: 0.011,
      exposure: 1.04
    }
  },
  { hour: 8.5, state: TIME_PRESETS.Утро },
  { hour: 13.0, state: TIME_PRESETS.Полдень },
  {
    hour: 16.8,
    state: {
      ...TIME_PRESETS.Полдень,
      sunDir: new THREE.Vector3(0.20, 0.21, -0.957).normalize(),
      moonDir: new THREE.Vector3(-0.20, 0.155, -0.967).normalize(),
      sunColor: new THREE.Color(0xffe5b8),
      sunIntensity: 2.85,
      moonVisibility: 0.48,
      skyZenith: new THREE.Color(0x4174ad),
      skyHorizon: new THREE.Color(0xdccbb2)
    }
  },
  { hour: 19.25, state: TIME_PRESETS.Закат },
  {
    hour: 21.0,
    state: {
      sunDir: new THREE.Vector3(-0.26, 0.08, -0.962).normalize(),
      moonDir: new THREE.Vector3(0.16, 0.165, -0.973).normalize(),
      sunColor: new THREE.Color(0x96a8db),
      sunIntensity: 1.08,
      sunVisibility: 0.12,
      moonVisibility: 0.96,
      nightFactor: 0.82,
      hemiSky: new THREE.Color(0x30416b),
      hemiGround: new THREE.Color(0x121915),
      hemiIntensity: 0.48,
      skyZenith: new THREE.Color(0x0b1224),
      skyHorizon: new THREE.Color(0x3a3754),
      sunHalo: new THREE.Color(0x9ca4d8),
      deepWater: new THREE.Color(0x041016),
      shallowWater: new THREE.Color(0x0d2630),
      fogColor: new THREE.Color(0x1b2338),
      fogDensity: 0.012,
      exposure: 1.07
    }
  },
  { hour: 23.5, state: TIME_PRESETS.Ночь },
  { hour: 24.0, state: TIME_PRESETS.Ночь }
];

export function formatHours24(hours) {
  const norm = ((Number(hours) || 0) % 24 + 24) % 24;
  const totalMinutes = Math.round(norm * 60) % 1440;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseHours24(rawInput) {
  if (typeof rawInput === 'number') {
    if (!Number.isFinite(rawInput) || rawInput < 0 || rawInput > 24) return null;
    return rawInput === 24 ? 0 : rawInput;
  }
  const str = String(rawInput ?? '').trim();
  if (!str) return null;

  const colonMatch = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(str);
  if (colonMatch) {
    const hh = Number(colonMatch[1]);
    const mm = Number(colonMatch[2]);
    if (hh < 0 || hh > 24 || mm < 0 || mm > 59) return null;
    if (hh === 24 && mm > 0) return null;
    const h = hh + mm / 60;
    return h >= 24 ? 0 : h;
  }

  const num = Number(str.replace(',', '.'));
  if (Number.isFinite(num) && num >= 0 && num <= 24) {
    return num >= 24 ? 0 : num;
  }
  return null;
}

function nearestPresetNameForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.75 && h < 11.0) return 'Утро';
  if (h >= 11.0 && h < 17.5) return 'Полдень';
  if (h >= 17.5 && h < 20.75) return 'Закат';
  return 'Ночь';
}

const skyDomeVertexShader = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const skyDomeFragmentShader = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunHalo;
uniform float uSunVisibility;
uniform float uMoonVisibility;
uniform float uNightFactor;
uniform float uSunHover;
uniform float uMoonHover;
uniform float uTime;

varying vec3 vWorldDir;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), u.x),
      mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x),
      u.y
    ),
    mix(
      mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x),
      mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x),
      u.y
    ),
    u.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise3(p);
    p = p * 2.04 + 13.7;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vWorldDir);
  float elev = clamp(d.y, -0.2, 1.0);

  // Atmospheric gradient
  float horizonMix = pow(1.0 - clamp(elev, 0.0, 1.0), 2.2);
  vec3 sky = mix(uSkyZenith, uSkyHorizon, horizonMix);

  // Night starfield above horizon
  if (uNightFactor > 0.05 && elev > 0.02) {
    vec3 starCell = floor(d * 240.0);
    float sRnd = hash31(starCell);
    if (sRnd > 0.992) {
      vec3 cellCenter = normalize(starCell + 0.5);
      float angularDist = length(d - cellCenter) * 240.0;
      float starPin = smoothstep(0.45, 0.05, angularDist);
      float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + sRnd * 90.0);
      vec3 starCol = mix(vec3(0.78, 0.86, 1.0), vec3(1.0, 0.92, 0.8), fract(sRnd * 73.1));
      sky += starCol * starPin * twinkle * uNightFactor * smoothstep(0.02, 0.22, elev) * 1.45;
    }
  }

  // Soft wispy high clouds
  if (elev > 0.02) {
    vec2 cloudUv = d.xz / (elev + 0.22) * 0.65;
    float cloudNoise = fbm3(vec3(cloudUv + vec2(uTime * 0.004, 0.0), 1.2));
    float cloudMask = smoothstep(0.54, 0.84, cloudNoise) * smoothstep(0.02, 0.24, elev);
    float sunGlow = max(dot(d, normalize(uSunDir)), 0.0);
    vec3 cloudColor = mix(uSkyHorizon * 1.05, uSunHalo * 1.15, pow(sunGlow, 3.0) * 0.55);
    sky = mix(sky, cloudColor, cloudMask * mix(0.36, 0.14, uNightFactor));
  }

  // Visible Sun disc + Mie atmospheric corona
  if (uSunVisibility > 0.01) {
    vec3 sDir = normalize(uSunDir);
    float sunCos = max(dot(d, sDir), 0.0);
    float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
    float hoverBoost = 1.0 + uSunHover * 0.42;

    sky += uSunHalo * pow(sunCos, 6.0) * 0.34 * uSunVisibility;
    sky += uSunHalo * pow(sunCos, 48.0) * 0.65 * hoverBoost * uSunVisibility;

    float sunDisc = 1.0 - smoothstep(0.024, 0.032, sunAngle);
    float sunCorona = exp(-sunAngle * 24.0) * (0.9 + uSunHover * 0.75);
    sky += uSunHalo * (sunDisc * 4.2 + sunCorona * 0.85) * uSunVisibility;
  }

  // Visible Textured Moon disc (lunar Maria craters + silver aura)
  if (uMoonVisibility > 0.01) {
    vec3 mDir = normalize(uMoonDir);
    float moonCos = max(dot(d, mDir), 0.0);
    float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
    float hoverBoost = 1.0 + uMoonHover * 0.48;

    float moonRadius = 0.036;
    float moonGlow = exp(-moonAngle * 18.0) * (0.28 + 0.52 * uNightFactor) * hoverBoost;
    sky += vec3(0.65, 0.78, 1.0) * moonGlow * uMoonVisibility;

    if (moonAngle < moonRadius * 1.15) {
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
      vec3 mUp = cross(mDir, mRight);
      vec2 discXY = vec2(dot(d, mRight), dot(d, mUp)) / moonRadius;
      float r2 = dot(discXY, discXY);
      float discMask = 1.0 - smoothstep(0.92, 1.0, sqrt(r2));

      float zSphere = sqrt(max(0.0, 1.0 - r2));
      vec3 lunarNormal = normalize(vec3(discXY.x, discXY.y, zSphere));

      float maria = fbm3(lunarNormal * 2.8 + vec3(1.4, -0.8, 2.1));
      float craters = fbm3(lunarNormal * 9.5 + vec3(-2.2, 3.1, 0.7));
      vec3 lunarBase = mix(vec3(0.62, 0.66, 0.73), vec3(0.94, 0.96, 1.0), smoothstep(0.36, 0.72, maria));
      lunarBase *= 0.84 + 0.24 * craters;

      float phaseShade = mix(0.65, 1.0, clamp(dot(lunarNormal, normalize(vec3(-0.35, 0.3, 0.88))), 0.0, 1.0));
      vec3 moonLit = lunarBase * phaseShade * mix(0.85, 2.2, uNightFactor) * hoverBoost;
      sky = mix(sky, moonLit, discMask * uMoonVisibility);
    }
  }

  if (d.y < 0.0) {
    sky = mix(uSkyHorizon * mix(0.65, 0.35, uNightFactor), uSkyZenith * 0.4, smoothstep(0.0, -0.35, d.y));
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

export class LightingRig {
  constructor(renderer, scene, deviceProfile) {
    this.renderer = renderer;
    this.scene = scene;
    this.currentPresetName = 'Утро';
    this.currentHour = PRESET_HOURS.Утро;
    this._lastBakedHour = -99;

    this.activePreset = {
      sunDir: TIME_PRESETS.Утро.sunDir.clone(),
      moonDir: TIME_PRESETS.Утро.moonDir.clone(),
      sunColor: TIME_PRESETS.Утро.sunColor.clone(),
      sunIntensity: TIME_PRESETS.Утро.sunIntensity,
      sunVisibility: TIME_PRESETS.Утро.sunVisibility,
      moonVisibility: TIME_PRESETS.Утро.moonVisibility,
      nightFactor: TIME_PRESETS.Утро.nightFactor,
      hemiSky: TIME_PRESETS.Утро.hemiSky.clone(),
      hemiGround: TIME_PRESETS.Утро.hemiGround.clone(),
      hemiIntensity: TIME_PRESETS.Утро.hemiIntensity,
      skyZenith: TIME_PRESETS.Утро.skyZenith.clone(),
      skyHorizon: TIME_PRESETS.Утро.skyHorizon.clone(),
      sunHalo: TIME_PRESETS.Утро.sunHalo.clone(),
      deepWater: TIME_PRESETS.Утро.deepWater.clone(),
      shallowWater: TIME_PRESETS.Утро.shallowWater.clone(),
      fogColor: TIME_PRESETS.Утро.fogColor.clone(),
      fogDensity: TIME_PRESETS.Утро.fogDensity,
      exposure: TIME_PRESETS.Утро.exposure
    };

    const shadowSize = deviceProfile ? deviceProfile.shadowMapSize : 2048;
    const cubeType = testRenderTargetSupport(renderer, THREE.HalfFloatType, 0)
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;

    this.sunLight = new THREE.DirectionalLight(0xffecd0, 2.75);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 36.0;
    const d = 10.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xb8d4e8, 0x3a4a30, 0.85);
    scene.add(this.hemiLight);

    this.envScene = new THREE.Scene();
    this.envSkyMat = new THREE.ShaderMaterial({
      vertexShader: skyDomeVertexShader,
      fragmentShader: skyDomeFragmentShader,
      uniforms: {
        uSunDir: { value: new THREE.Vector3() },
        uMoonDir: { value: new THREE.Vector3() },
        uSkyZenith: { value: new THREE.Color() },
        uSkyHorizon: { value: new THREE.Color() },
        uSunHalo: { value: new THREE.Color() },
        uSunVisibility: { value: 1.0 },
        uMoonVisibility: { value: 0.4 },
        uNightFactor: { value: 0.0 },
        uSunHover: { value: 0.0 },
        uMoonHover: { value: 0.0 },
        uTime: { value: 0.0 }
      },
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false
    });
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 14), this.envSkyMat);
    this.envScene.add(this.envDome);

    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(256, {
      type: cubeType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    });
    this.cubeCamera = new THREE.CubeCamera(0.1, 40, this.cubeRenderTarget);
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileCubemapShader();
    this.envPMREM = null;

    this.backdropSkyMat = new THREE.ShaderMaterial({
      vertexShader: skyDomeVertexShader,
      fragmentShader: skyDomeFragmentShader.replace(
        'gl_FragColor = vec4(sky, 1.0);',
        'gl_FragColor = vec4(sky, 1.0);\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>'
      ),
      uniforms: this.envSkyMat.uniforms,
      side: THREE.BackSide,
      depthWrite: false
    });
    this.backdropDome = new THREE.Mesh(new THREE.SphereGeometry(75, 32, 18), this.backdropSkyMat);
    scene.add(this.backdropDome);

    scene.fog = new THREE.FogExp2(0xc5d2c7, 0.011);
    this.applyPreset('Утро');
  }

  get envCubeTexture() {
    return this.cubeRenderTarget.texture;
  }

  getPresetHour(name) {
    return name in PRESET_HOURS ? PRESET_HOURS[name] : PRESET_HOURS.Утро;
  }

  getActivePreset() {
    return this.activePreset;
  }

  setCelestialHover(sunHover, moonHover) {
    this.envSkyMat.uniforms.uSunHover.value = sunHover ? 1.0 : 0.0;
    this.envSkyMat.uniforms.uMoonHover.value = moonHover ? 1.0 : 0.0;
  }

  update(time) {
    this.envSkyMat.uniforms.uTime.value = time;
  }

  detectCelestialHover(rayDir) {
    const preset = this.activePreset;
    const sunDot = rayDir.dot(preset.sunDir);
    const moonDot = rayDir.dot(preset.moonDir);
    const sunHit = preset.sunVisibility > 0.05 && Math.acos(Math.min(1, Math.max(-1, sunDot))) < 0.085;
    const moonHit = preset.moonVisibility > 0.05 && Math.acos(Math.min(1, Math.max(-1, moonDot))) < 0.085;
    return { sunHit, moonHit };
  }

  setTimeOfDayHours(hours, { forceEnvBake = false } = {}) {
    const h = ((Number(hours) || 0) % 24 + 24) % 24;
    this.currentHour = h;
    this.currentPresetName = nearestPresetNameForHour(h);

    let k0 = HOUR_KEYFRAMES[0];
    let k1 = HOUR_KEYFRAMES[HOUR_KEYFRAMES.length - 1];
    for (let i = 0; i < HOUR_KEYFRAMES.length - 1; i++) {
      if (h >= HOUR_KEYFRAMES[i].hour && h <= HOUR_KEYFRAMES[i + 1].hour) {
        k0 = HOUR_KEYFRAMES[i];
        k1 = HOUR_KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, k1.hour - k0.hour);
    const alpha = Math.max(0, Math.min(1, (h - k0.hour) / span));
    const t = alpha * alpha * (3 - 2 * alpha); // smoothstep easing across hours
    const a = k0.state;
    const b = k1.state;
    const out = this.activePreset;

    out.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize();
    out.moonDir.lerpVectors(a.moonDir, b.moonDir, t).normalize();
    out.sunColor.lerpColors(a.sunColor, b.sunColor, t);
    out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t;
    out.sunVisibility = a.sunVisibility + (b.sunVisibility - a.sunVisibility) * t;
    out.moonVisibility = a.moonVisibility + (b.moonVisibility - a.moonVisibility) * t;
    out.nightFactor = a.nightFactor + (b.nightFactor - a.nightFactor) * t;
    out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
    out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
    out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t;
    out.skyZenith.lerpColors(a.skyZenith, b.skyZenith, t);
    out.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t);
    out.sunHalo.lerpColors(a.sunHalo, b.sunHalo, t);
    out.deepWater.lerpColors(a.deepWater, b.deepWater, t);
    out.shallowWater.lerpColors(a.shallowWater, b.shallowWater, t);
    out.fogColor.lerpColors(a.fogColor, b.fogColor, t);
    out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * t;
    out.exposure = a.exposure + (b.exposure - a.exposure) * t;

    this.sunLight.position.copy(out.sunDir).multiplyScalar(14.0);
    this.sunLight.color.copy(out.sunColor);
    this.sunLight.intensity = out.sunIntensity;

    this.hemiLight.color.copy(out.hemiSky);
    this.hemiLight.groundColor.copy(out.hemiGround);
    this.hemiLight.intensity = out.hemiIntensity;

    this.envSkyMat.uniforms.uSunDir.value.copy(out.sunDir);
    this.envSkyMat.uniforms.uMoonDir.value.copy(out.moonDir);
    this.envSkyMat.uniforms.uSkyZenith.value.copy(out.skyZenith);
    this.envSkyMat.uniforms.uSkyHorizon.value.copy(out.skyHorizon);
    this.envSkyMat.uniforms.uSunHalo.value.copy(out.sunHalo);
    this.envSkyMat.uniforms.uSunVisibility.value = out.sunVisibility;
    this.envSkyMat.uniforms.uMoonVisibility.value = out.moonVisibility;
    this.envSkyMat.uniforms.uNightFactor.value = out.nightFactor;

    this.renderer.toneMappingExposure = out.exposure;
    if (this.scene.fog) {
      this.scene.fog.color.copy(out.fogColor);
      this.scene.fog.density = out.fogDensity;
    }

    const hourDiff = Math.abs(h - this._lastBakedHour);
    const wrappedDiff = Math.min(hourDiff, Math.abs(24 - hourDiff));
    let envUpdated = false;
    if (forceEnvBake || this._lastBakedHour < 0 || wrappedDiff >= 0.22) {
      this._lastBakedHour = h;
      const prevTarget = this.renderer.getRenderTarget();
      this.cubeCamera.update(this.renderer, this.envScene);
      this.renderer.setRenderTarget(prevTarget);

      if (this.envPMREM) this.envPMREM.dispose();
      this.envPMREM = this.pmremGenerator.fromCubemap(this.cubeRenderTarget.texture);
      this.scene.environment = this.envPMREM.texture;
      envUpdated = true;
    }

    return { preset: out, envUpdated };
  }

  applyPreset(name) {
    const targetName = name in PRESET_HOURS ? name : 'Утро';
    const targetHour = PRESET_HOURS[targetName];
    const { preset } = this.setTimeOfDayHours(targetHour, { forceEnvBake: true });
    this.currentPresetName = targetName;
    return preset;
  }

  dispose() {
    this.cubeRenderTarget.dispose();
    this.pmremGenerator.dispose();
    if (this.envPMREM) this.envPMREM.dispose();
    this.envDome.geometry.dispose();
    this.envSkyMat.dispose();
    this.backdropDome.geometry.dispose();
    this.backdropSkyMat.dispose();
  }
}