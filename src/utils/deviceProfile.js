/**
 * Detects device class (iOS/iPhone, Android, macOS, Desktop) and calibrates DPR,
 * FBO resolution, mesh density, shadow resolution, and shader steps around a Full HD 1920x1080 target.
 */
const FULL_HD_PIXELS = 1920 * 1080;

export function computeEffectiveDpr(width, height, profile) {
  const rawDpr = window.devicePixelRatio || 1;
  if (!profile.isMobile) {
    return Math.min(rawDpr, profile.maxDpr);
  }
  const logicalPixels = Math.max(1, width * height);
  // Keep mobile fillrate within 1920x1080 Full HD pixel budget while preserving Retina clarity on 390x844
  const budgetMaxDpr = Math.sqrt(FULL_HD_PIXELS / logicalPixels);
  return Math.max(1.0, Math.min(rawDpr, profile.maxDpr, budgetMaxDpr));
}

export function detectDeviceProfile() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMac = !isIOS && (/Mac/i.test(platform) || /Macintosh/i.test(ua));
  const isSafari = /^((?!chrome|android).)*safari/i.test(ua);

  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = 'ontouchstart' in window || maxTouchPoints > 0;
  const isMobile =
    isIOS ||
    isAndroid ||
    (coarsePointer && hasTouch && Math.min(window.innerWidth, window.innerHeight) <= 1080);

  const maxDpr = isMobile ? 2.0 : 1.75;
  const baseProfile = {
    isIOS,
    isAndroid,
    isMac,
    isSafari,
    isMobile,
    coarsePointer,
    hasTouch,
    maxDpr,
    waterSegments: isMobile ? 112 : 160,
    terrainSegments: isMobile ? 96 : 144,
    bedBakeSize: isMobile ? 1024 : 2048,
    shadowMapSize: isMobile ? 1024 : 1536,
    refractionScale: isMobile ? 0.85 : 1.0,
    reflectionScale: isMobile ? 0.40 : 0.50,
    godRaySteps: isMobile ? 3 : 5,
    composerSamples: !isMobile && !isSafari ? 2 : 0,
    allowComposerMSAA: !isMobile && !isSafari
  };

  baseProfile.dpr = computeEffectiveDpr(window.innerWidth, window.innerHeight, baseProfile);
  return baseProfile;
}
