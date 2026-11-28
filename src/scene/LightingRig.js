import * as THREE from 'three';
import { testRenderTargetSupport } from '../utils/webglCapabilities.js';

export const CYCLE_DURATION_SECONDS = 600; // 10-minute full 24h cycle

export const PRESET_HOURS = {
  Утро: 8.5,
  Полдень: 13.0,
  Закат: 19.25,
  Ночь: 23.5
};

const TWO_PI = Math.PI * 2;

export function computeSunBodyDir(hour, out = new THREE.Vector3()) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  // Smooth, monotonic 24h orbital curve centered on 12:30 zenith; +/-PI/2 aligns to 05:30 East and 19:30 West
  const phase0 = ((h - 12.5) / 24.0) * TWO_PI;
  const theta = phase0 - 0.271 * Math.sin(phase0);
  const c = Math.cos(theta);
  const x = -0.46 * Math.sin(theta);
  const y = 0.055 + 0.1725 * c + 0.1225 * c * c;
  const z = -Math.sqrt(Math.max(0.60, 1.0 - x * x - y * y));
  return out.set(x, y, z).normalize();
}

export function computeMoonDir(hour, out = new THREE.Vector3()) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  // Smooth, monotonic offset 24h orbital curve centered on 00:00 midnight zenith; +/-PI/2 aligns to 17:30 East and 06:30 West
  const phase0 = (h / 24.0) * TWO_PI;
  const theta = phase0 - 0.132 * Math.sin(phase0);
  const c = Math.cos(theta);
  const x = -0.44 * Math.sin(theta);
  const y = 0.120 + 0.120 * c + 0.060 * c * c;
  const z = -Math.sqrt(Math.max(0.60, 1.0 - x * x - y * y));
  return out.set(x, y, z).normalize();
}

function computeSceneLightDir(sunBodyDir, moonDir, nightFactor, out = new THREE.Vector3()) {
  const tRaw = Math.max(0, Math.min(1, (nightFactor - 0.18) / 0.67));
  const blend = tRaw * tRaw * (3 - 2 * tRaw);
  return out.lerpVectors(sunBodyDir, moonDir, blend).normalize();
}

const TIME_PRESETS = {
  Утро: {
    sunBodyDir: computeSunBodyDir(PRESET_HOURS.Утро),
    moonDir: computeMoonDir(PRESET_HOURS.Утро),
    sunDir: computeSceneLightDir(
      computeSunBodyDir(PRESET_HOURS.Утро),
      computeMoonDir(PRESET_HOURS.Утро),
      0.0
    ),
    sunColor: new THREE.Color(0xffecd0),
    sunIntensity: 2.75,
    sunVisibility: 1.0,
    moonVisibility: 0.52,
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
    sunBodyDir: computeSunBodyDir(PRESET_HOURS.Полдень),
    moonDir: computeMoonDir(PRESET_HOURS.Полдень),
    sunDir: computeSceneLightDir(
      computeSunBodyDir(PRESET_HOURS.Полдень),
      computeMoonDir(PRESET_HOURS.Полдень),
      0.0
    ),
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
    sunBodyDir: computeSunBodyDir(PRESET_HOURS.Закат),
    moonDir: computeMoonDir(PRESET_HOURS.Закат),
    sunDir: computeSceneLightDir(
      computeSunBodyDir(PRESET_HOURS.Закат),
      computeMoonDir(PRESET_HOURS.Закат),
      0.15
    ),
    sunColor: new THREE.Color(0xff9e5c),
    sunIntensity: 2.55,
    sunVisibility: 1.0,
    moonVisibility: 0.78,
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
    sunBodyDir: computeSunBodyDir(PRESET_HOURS.Ночь),
    moonDir: computeMoonDir(PRESET_HOURS.Ночь),
    sunDir: computeSceneLightDir(
      computeSunBodyDir(PRESET_HOURS.Ночь),
      computeMoonDir(PRESET_HOURS.Ночь),
      1.0
    ),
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
    hour: 4.4,
    state: {
      ...TIME_PRESETS.Ночь,
      sunVisibility: 0.0,
      moonVisibility: 0.95,
      nightFactor: 0.95,
      skyZenith: new THREE.Color(0x080f22),
      skyHorizon: new THREE.Color(0x202d4c)
    }
  },
  {
    hour: 5.5,
    state: {
      sunColor: new THREE.Color(0xff9c70),
      sunIntensity: 1.32,
      sunVisibility: 0.55,
      moonVisibility: 0.86,
      nightFactor: 0.55,
      hemiSky: new THREE.Color(0x6d7aa6),
      hemiGround: new THREE.Color(0x1f281d),
      hemiIntensity: 0.58,
      skyZenith: new THREE.Color(0x1f315e),
      skyHorizon: new THREE.Color(0xe09380),
      sunHalo: new THREE.Color(0xffb684),
      deepWater: new THREE.Color(0x061b21),
      shallowWater: new THREE.Color(0x153536),
      fogColor: new THREE.Color(0x9a8986),
      fogDensity: 0.011,
      exposure: 1.05
    }
  },
  {
    hour: 6.4,
    state: {
      sunColor: new THREE.Color(0xffc388),
      sunIntensity: 1.98,
      sunVisibility: 0.92,
      moonVisibility: 0.72,
      nightFactor: 0.16,
      hemiSky: new THREE.Color(0x96a8c8),
      hemiGround: new THREE.Color(0x2e3b27),
      hemiIntensity: 0.72,
      skyZenith: new THREE.Color(0x365b92),
      skyHorizon: new THREE.Color(0xe4b898),
      sunHalo: new THREE.Color(0xffcf94),
      deepWater: new THREE.Color(0x082427),
      shallowWater: new THREE.Color(0x1a4440),
      fogColor: new THREE.Color(0xbbb2a4),
      fogDensity: 0.0105,
      exposure: 1.03
    }
  },
  { hour: 8.5, state: TIME_PRESETS.Утро },
  { hour: 13.0, state: TIME_PRESETS.Полдень },
  {
    hour: 16.8,
    state: {
      ...TIME_PRESETS.Полдень,
      sunColor: new THREE.Color(0xffe5b8),
      sunIntensity: 2.85,
      moonVisibility: 0.48,
      skyZenith: new THREE.Color(0x4174ad),
      skyHorizon: new THREE.Color(0xdccbb2)
    }
  },
  {
    hour: 18.3,
    state: {
      sunColor: new THREE.Color(0xffbe80),
      sunIntensity: 2.68,
      sunVisibility: 1.0,
      moonVisibility: 0.62,
      nightFactor: 0.05,
      hemiSky: new THREE.Color(0xa69cc0),
      hemiGround: new THREE.Color(0x333b28),
      hemiIntensity: 0.78,
      skyZenith: new THREE.Color(0x385891),
      skyHorizon: new THREE.Color(0xebae84),
      sunHalo: new THREE.Color(0xffcc88),
      deepWater: new THREE.Color(0x092427),
      shallowWater: new THREE.Color(0x1d4742),
      fogColor: new THREE.Color(0xc4a48f),
      fogDensity: 0.0105,
      exposure: 1.04
    }
  },
  { hour: 19.25, state: TIME_PRESETS.Закат },
  {
    hour: 20.1,
    state: {
      sunColor: new THREE.Color(0xa0a9da),
      sunIntensity: 1.15,
      sunVisibility: 0.34,
      moonVisibility: 0.90,
      nightFactor: 0.56,
      hemiSky: new THREE.Color(0x485680),
      hemiGround: new THREE.Color(0x181f1a),
      hemiIntensity: 0.54,
      skyZenith: new THREE.Color(0x162247),
      skyHorizon: new THREE.Color(0x7c5468),
      sunHalo: new THREE.Color(0xc28a8c),
      deepWater: new THREE.Color(0x05141b),
      shallowWater: new THREE.Color(0x112d35),
      fogColor: new THREE.Color(0x3a364a),
      fogDensity: 0.0115,
      exposure: 1.07
    }
  },
  {
    hour: 21.2,
    state: {
      sunColor: new THREE.Color(0xa2b8eb),
      sunIntensity: 0.98,
      sunVisibility: 0.0,
      moonVisibility: 0.97,
      nightFactor: 0.88,
      hemiSky: new THREE.Color(0x283a64),
      hemiGround: new THREE.Color(0x101714),
      hemiIntensity: 0.46,
      skyZenith: new THREE.Color(0x080f20),
      skyHorizon: new THREE.Color(0x242c49),
      sunHalo: new THREE.Color(0x90a8dc),
      deepWater: new THREE.Color(0x030e14),
      shallowWater: new THREE.Color(0x0b232d),
      fogColor: new THREE.Color(0x151f33),
      fogDensity: 0.012,
      exposure: 1.08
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

  // Atmospheric Rayleigh / Mie horizon gradient
  float absElev = clamp(elev, 0.0, 1.0);
  float horizonMix = pow(1.0 - absElev, 2.05);
  float mieHorizon = pow(1.0 - absElev, 6.2);
  vec3 sky = mix(uSkyZenith, uSkyHorizon, horizonMix);

  vec3 sDir = normalize(uSunDir);
  vec3 mDir = normalize(uMoonDir);
  float sunCos = max(dot(d, sDir), 0.0);
  float moonCos = max(dot(d, mDir), 0.0);

  // Golden & rose dawn/sunset scattering belts near the horizon
  float sunLow = uSunVisibility * (1.0 - smoothstep(0.05, 0.28, sDir.y));
  if (sunLow > 0.01 && elev > -0.05) {
    float goldBand = pow(sunCos, 2.4) * mieHorizon;
    float roseBand = pow(1.0 - absElev, 3.4) * smoothstep(0.0, 0.18, absElev + 0.02) * (0.42 + 0.58 * sunCos);
    sky += vec3(1.0, 0.56, 0.24) * goldBand * sunLow * 0.62;
    sky += vec3(0.78, 0.34, 0.48) * roseBand * sunLow * 0.34;
  }

  // Subtle cool lunar horizon mist at night
  if (uNightFactor > 0.02 && elev > -0.02) {
    sky += vec3(0.28, 0.42, 0.72) * pow(moonCos, 3.0) * mieHorizon * uNightFactor * 0.24;
  }

  // Night starfield, varied stellar magnitudes, scintillation & subtle Milky Way stardust
  if (uNightFactor > 0.03 && elev > 0.015) {
    float starElevMask = smoothstep(0.015, 0.20, elev);

    // Subtle tilted Milky Way band across the northern sky
    vec3 mwAxis = normalize(vec3(0.54, 0.60, -0.58));
    float galacticPlane = exp(-pow(dot(d, mwAxis) * 3.8, 2.0));
    float mwCloud = fbm3(d * 3.1 - vec3(1.0, 0.5, 2.2));
    float mwDust = fbm3(d * 6.4 + vec3(2.1, -1.3, 0.8));
    float mwIntensity = galacticPlane * smoothstep(0.26, 0.74, mwCloud) * (0.45 + 0.55 * smoothstep(0.24, 0.76, mwDust));
    sky += vec3(0.20, 0.26, 0.46) * mwIntensity * 0.38 * uNightFactor * starElevMask;

    // Tier 1: brighter varied-magnitude chromatic stars
    vec3 starCell = floor(d * 225.0);
    float sRnd = hash31(starCell);
    if (sRnd > 0.9905) {
      vec3 cellCenter = normalize(starCell + 0.5);
      float angularDist = length(d - cellCenter) * 225.0;
      float starPin = smoothstep(0.46, 0.04, angularDist);
      float mag = 0.55 + 1.15 * pow(fract(sRnd * 137.3), 1.5);
      float twinkle = 0.70 + 0.30 * sin(uTime * (2.0 + fract(sRnd * 19.7) * 2.8) + sRnd * 120.0);
      float temp = fract(sRnd * 73.1);
      vec3 starCol = mix(vec3(0.74, 0.86, 1.0), vec3(1.0, 0.86, 0.70), temp);
      sky += starCol * starPin * mag * twinkle * uNightFactor * starElevMask * 1.35;
    }

    // Tier 2: fine faint pinpoint stardust (denser along Milky Way)
    vec3 faintCell = floor(d * 380.0);
    float fRnd = hash31(faintCell + 19.3);
    float fThresh = mix(0.992, 0.980, galacticPlane);
    if (fRnd > fThresh) {
      vec3 fCenter = normalize(faintCell + 0.5);
      float fDist = length(d - fCenter) * 380.0;
      float fPin = smoothstep(0.42, 0.05, fDist);
      float fTwinkle = 0.78 + 0.22 * sin(uTime * 1.7 + fRnd * 85.0);
      sky += vec3(0.84, 0.90, 1.0) * fPin * fTwinkle * uNightFactor * starElevMask * 0.55;
    }
  }

  // Multi-layered 3D wispy cumulus & cirrus clouds tinted by Sun & Moon light
  if (elev > 0.015) {
    vec2 skyPlaneUv = d.xz / (elev + 0.20);
    float cloudElevMask = smoothstep(0.015, 0.18, elev);

    // High feathery cirrus streaks
    vec2 cirrusBase = skyPlaneUv * vec2(0.46, 1.15) + vec2(uTime * 0.0028, uTime * 0.0009);
    float cirrusWarp = fbm3(vec3(cirrusBase * 1.35, 3.7));
    float cirrusNoise = fbm3(vec3(cirrusBase + cirrusWarp * 0.45, 5.1));
    float cirrusMask = smoothstep(0.56, 0.86, cirrusNoise) * cloudElevMask;

    // Sculpted mid-level wispy cumulus puffs with directional sun/moon lighting
    vec2 cumUv = skyPlaneUv * 0.68 + vec2(uTime * 0.0046, -uTime * 0.0014);
    float cumDensity = fbm3(vec3(cumUv, 1.2));
    float cumLitSample = fbm3(vec3(cumUv + sDir.xz * 0.085, 1.2));
    float cumMask = smoothstep(0.51, 0.82, cumDensity) * cloudElevMask;
    float cumEdgeLight = clamp((cumDensity - cumLitSample) * 2.8 + 0.52, 0.15, 1.0);

    vec3 dayCloudShadow = mix(uSkyZenith, uSkyHorizon, 0.64);
    vec3 dayCloudLit = mix(uSkyHorizon * 1.08, uSunHalo * 1.18, 0.35 + 0.55 * pow(sunCos, 3.0) * uSunVisibility);
    vec3 cumColor = mix(dayCloudShadow, dayCloudLit, cumEdgeLight);

    // Lunar silver rim lighting on clouds at night
    vec3 nightCloudRim = vec3(0.36, 0.48, 0.74) * (0.25 + 0.85 * pow(moonCos, 4.0)) * uMoonVisibility;
    cumColor = mix(cumColor, mix(uSkyHorizon * 0.85, nightCloudRim, 0.62), uNightFactor);

    vec3 cirrusColor = mix(dayCloudLit, nightCloudRim * 1.15 + uSkyHorizon * 0.45, uNightFactor);
    sky = mix(sky, cirrusColor, cirrusMask * mix(0.24, 0.10, uNightFactor));
    sky = mix(sky, cumColor, cumMask * mix(0.40, 0.16, uNightFactor));
  }

  // Visible Sun disc (crisp limb darkening + Mie corona)
  if (uSunVisibility > 0.01) {
    float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
    float hoverBoost = 1.0 + uSunHover * 0.44;
    float horizonExtinct = smoothstep(-0.025, 0.045, d.y);

    sky += uSunHalo * pow(sunCos, 5.5) * 0.32 * uSunVisibility;
    sky += uSunHalo * pow(sunCos, 42.0) * 0.62 * hoverBoost * uSunVisibility;

    // Subtle 6-ray optical corona shimmer around solar limb
    vec3 sRight = normalize(cross(vec3(0.0, 1.0, 0.0), sDir));
    vec3 sUp = cross(sDir, sRight);
    vec2 sunLocal = vec2(dot(d, sRight), dot(d, sUp));
    float rayAngle = atan(sunLocal.y, sunLocal.x);
    float coronaRays = 0.88 + 0.12 * cos(rayAngle * 6.0 + uTime * 0.25);

    float sunR = sunAngle / 0.028;
    float sunDisc = (1.0 - smoothstep(0.90, 1.04, sunR)) * horizonExtinct;
    float limbDark = pow(max(0.0, 1.0 - min(sunR, 1.0) * min(sunR, 1.0)), 0.35);
    vec3 solarCore = mix(uSunHalo * 3.6, vec3(4.9, 4.5, 3.8), limbDark);
    float sunCorona = exp(-sunAngle * 22.0) * (0.90 + uSunHover * 0.78) * coronaRays;
    sky += (solarCore * sunDisc + uSunHalo * sunCorona * 0.88) * uSunVisibility;
  }

  // Visible Textured Moon disc (cratered Maria, sunlit rim/terminator phase gradient, silver halo)
  if (uMoonVisibility > 0.01) {
    float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
    float hoverBoost = 1.0 + uMoonHover * 0.50;

    float moonRadius = 0.037;
    float moonOuterHalo = exp(-moonAngle * 14.0) * (0.24 + 0.48 * uNightFactor);
    float moonInnerAureole = exp(-moonAngle * 42.0) * (0.26 + 0.44 * uNightFactor);
    sky += vec3(0.68, 0.80, 1.0) * (moonOuterHalo + moonInnerAureole) * hoverBoost * uMoonVisibility;

    if (moonAngle < moonRadius * 1.15) {
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
      vec3 mUp = cross(mDir, mRight);
      vec2 discXY = vec2(dot(d, mRight), dot(d, mUp)) / moonRadius;
      float r2 = dot(discXY, discXY);
      float discMask = 1.0 - smoothstep(0.92, 1.0, sqrt(r2));

      float zSphere = sqrt(max(0.0, 1.0 - r2));
      vec3 lunarNormal = normalize(vec3(discXY.x, discXY.y, zSphere));

      // Multi-scale lunar seas (Maria), bright highlands, and crisp impact crater rims
      float maria = fbm3(lunarNormal * 2.5 + vec3(1.4, -0.8, 2.1));
      float highlands = fbm3(lunarNormal * 6.4 + vec3(-2.2, 3.1, 0.7));
      float microCraters = vnoise3(lunarNormal * 18.0 + vec3(0.5, -1.7, 2.9));
      float craterRim = smoothstep(0.62, 0.82, microCraters) * 0.16;

      vec3 mariaCol = vec3(0.54, 0.59, 0.67);
      vec3 highlandCol = vec3(0.93, 0.95, 1.0);
      vec3 lunarBase = mix(mariaCol, highlandCol, smoothstep(0.36, 0.72, maria));
      lunarBase *= 0.82 + 0.24 * highlands + craterRim;

      // Sun-coupled phase illumination + Earthshine on shadowed limb + crisp sunlit rim
      vec3 sunInMoonTangent = vec3(dot(sDir, mRight), dot(sDir, mUp), max(0.25, dot(sDir, mDir)));
      vec3 phaseLightDir = normalize(mix(normalize(vec3(-0.42, 0.30, 0.86)), normalize(sunInMoonTangent), 0.42));
      float ndotl = dot(lunarNormal, phaseLightDir);
      float terminator = smoothstep(-0.18, 0.55, ndotl);
      float earthshine = 0.24;
      float rimHighlight = pow(1.0 - zSphere, 2.4) * smoothstep(-0.1, 0.6, ndotl) * 0.34;
      float phaseShade = mix(earthshine, 1.0, terminator) + rimHighlight;

      vec3 nightMoon = lunarBase * phaseShade * 2.15 * hoverBoost;
      vec3 dayMoon = sky * 0.62 + lunarBase * phaseShade * 0.72 * hoverBoost;
      vec3 moonLit = mix(dayMoon, nightMoon, uNightFactor);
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
      sunBodyDir: TIME_PRESETS.Утро.sunBodyDir.clone(),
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
    const sunDot = rayDir.dot(preset.sunBodyDir);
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

    // Continuous monotonic orbital trajectories for Sun & Moon, plus smooth light/caustic handoff at night
    computeSunBodyDir(h, out.sunBodyDir);
    computeMoonDir(h, out.moonDir);
    computeSceneLightDir(out.sunBodyDir, out.moonDir, out.nightFactor, out.sunDir);

    this.sunLight.position.copy(out.sunDir).multiplyScalar(14.0);
    this.sunLight.color.copy(out.sunColor);
    this.sunLight.intensity = out.sunIntensity;

    this.hemiLight.color.copy(out.hemiSky);
    this.hemiLight.groundColor.copy(out.hemiGround);
    this.hemiLight.intensity = out.hemiIntensity;

    this.envSkyMat.uniforms.uSunDir.value.copy(out.sunBodyDir);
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
    if (forceEnvBake || this._lastBakedHour < 0 || wrappedDiff >= 0.12) {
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
