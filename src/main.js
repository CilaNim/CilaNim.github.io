import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
  WATER_SIZE,
  buildPondInfoTexture,
  generateBoulderSpecs,
  getPondBedHeight,
  getPondBoundaryRadius,
  worldToWaterUV
} from './utils/pondMath.js';
import { createSharedNoiseAtlasTexture } from './utils/noiseAtlas.js';
import { detectDeviceProfile, computeEffectiveDpr } from './utils/deviceProfile.js';
import { WaterSimulation } from './water/WaterSimulation.js';
import { WaterSurface } from './water/WaterSurface.js';
import { PondBed } from './environment/PondBed.js';
import { PondRocks } from './environment/Rocks.js';
import { PondFlora } from './environment/Flora.js';
import { PondForest } from './environment/Forest.js';
import { PondLanterns } from './environment/Lanterns.js';
import { KoiSchool } from './fish/KoiSchool.js';
import {
  CYCLE_DURATION_SECONDS,
  LightingRig,
  formatHours24,
  parseHours24
} from './scene/LightingRig.js';
import { PondComposer } from './postprocessing/PondComposer.js';
import { PondAudio } from './audio/PondAudio.js';
import { createControlsPanel } from './ui/ControlsPanel.js';

function init() {
  const deviceProfile = detectDeviceProfile();
  const canvas = document.getElementById('pond-canvas');
  const celestialBadge = document.getElementById('celestial-badge');
  const interactionHint = document.getElementById('interaction-hint');
  const touchModeToggle = document.getElementById('touch-mode-toggle');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !deviceProfile.isMobile,
    alpha: false,
    powerPreference: 'high-performance'
  });

  renderer.setPixelRatio(deviceProfile.dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();

  const initialAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(46, initialAspect, 0.1, 160);
  if (initialAspect < 1.0) {
    camera.position.set(0.0, 8.3, 9.0);
  } else {
    camera.position.set(0.0, 6.7, 7.5);
  }

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.25, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.zoomSpeed = deviceProfile.isMac ? 0.82 : 1.0;
  controls.rotateSpeed = deviceProfile.isMobile ? 0.85 : 1.0;
  controls.minDistance = 4.2;
  controls.maxDistance = initialAspect < 1.0 ? 22.0 : 16.5;
  controls.minPolarAngle = 0.10;
  controls.maxPolarAngle = Math.PI * 0.494;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: null
  };
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_ROTATE
  };

  // Calibrated to 1920x1080 (16:9) reference framing across Desktop, Mac, Android, and iPhone
  function applyResponsiveCamera(aspect) {
    const safeAspect = Math.max(aspect, 0.45);
    const refAspect = 16 / 9;
    const baseFov = 46;
    const baseHalfTan = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5));
    if (safeAspect < 1.0) {
      const targetVFov = THREE.MathUtils.radToDeg(2 * Math.atan(baseHalfTan / Math.max(safeAspect, 0.52)));
      camera.fov = Math.min(70, Math.max(baseFov, targetVFov));
      controls.maxDistance = 22.0;
    } else if (safeAspect < refAspect) {
      // Gently widen vertical FOV on 16:10 Mac / 4:3 displays so horizontal 1920x1080 framing stays intact
      const blendTan = baseHalfTan * Math.pow(refAspect / safeAspect, 0.42);
      camera.fov = Math.min(56, THREE.MathUtils.radToDeg(2 * Math.atan(blendTan)));
      controls.maxDistance = 17.5;
    } else {
      camera.fov = baseFov;
      controls.maxDistance = 16.5;
    }
    camera.aspect = safeAspect;
    camera.updateProjectionMatrix();
  }
  applyResponsiveCamera(initialAspect);
  controls.update();

  const params = {
    waterDensity: 0.18,
    waveStrength: 1.0,
    scareRadius: 4.3,
    fishCount: 16,
    timeOfDay: 'Утро',
    time24h: '08:30',
    autoCycle: true,
    lanternsEnabled: true,
    bloomStrength: 0.24,
    soundEnabled: true
  };

  const boulderSpecs = generateBoulderSpecs();
  const pondInfoTexture = buildPondInfoTexture(boulderSpecs, 512);
  const noiseAtlasTexture = createSharedNoiseAtlasTexture();

  const waterSim = new WaterSimulation(renderer, pondInfoTexture);
  const waterSurface = new WaterSurface(renderer, pondInfoTexture, waterSim, deviceProfile, noiseAtlasTexture);
  scene.add(waterSurface.mesh);

  const lightingRig = new LightingRig(renderer, scene, deviceProfile);
  const initialPreset = lightingRig.getActivePreset();
  waterSurface.setEnvironmentCube(lightingRig.envCubeTexture);
  waterSurface.setLighting({
    sunDir: initialPreset.sunDir,
    sunColor: initialPreset.sunColor,
    deepWaterColor: initialPreset.deepWater,
    shallowWaterColor: initialPreset.shallowWater
  });
  waterSurface.setWaterDensity(params.waterDensity);

  const sharedWaterUniforms = {
    tWater: { value: waterSim.currentTexture },
    tNoiseAtlas: { value: noiseAtlasTexture },
    uSunDir: { value: initialPreset.sunDir.clone() },
    uSunColor: { value: initialPreset.sunColor.clone() },
    uTime: { value: 0 },
    uWaterSize: { value: WATER_SIZE },
    uSimTexel: { value: 1 / waterSim.resolution },
    uFallbackMode: { value: waterSim.isFallback ? 1.0 : 0.0 },
    uRefractionPass: { value: 0.0 },
    uClipBelowWater: { value: 0.0 }
  };

  const pondBed = new PondBed(renderer, sharedWaterUniforms, deviceProfile);
  scene.add(pondBed.mesh);

  const pondRocks = new PondRocks(boulderSpecs, sharedWaterUniforms);
  scene.add(pondRocks.group);

  const pondFlora = new PondFlora(boulderSpecs, sharedWaterUniforms);
  scene.add(pondFlora.group);

  const pondForest = new PondForest(sharedWaterUniforms);
  scene.add(pondForest.group);

  const pondLanterns = new PondLanterns(boulderSpecs, sharedWaterUniforms);
  pondLanterns.setEnabled(params.lanternsEnabled);
  scene.add(pondLanterns.group);

  const koiSchool = new KoiSchool(boulderSpecs, sharedWaterUniforms, waterSim);
  koiSchool.setFishCount(params.fishCount);
  scene.add(koiSchool.mesh);

  const composer = new PondComposer(renderer, scene, camera, deviceProfile);
  composer.setBloomStrength(params.bloomStrength);

  const pondAudio = new PondAudio();
  pondAudio.setEnabled(params.soundEnabled);

  function syncSceneLighting(preset, envUpdated) {
    if (envUpdated) {
      waterSurface.setEnvironmentCube(lightingRig.envCubeTexture);
    }
    waterSurface.setLighting({
      sunDir: preset.sunDir,
      sunColor: preset.sunColor,
      deepWaterColor: preset.deepWater,
      shallowWaterColor: preset.shallowWater
    });
    sharedWaterUniforms.uSunDir.value.copy(preset.sunDir);
    sharedWaterUniforms.uSunColor.value.copy(preset.sunColor);
  }

  let gui = null;

  function applyTimeHours(hours, forceEnvBake = false) {
    const { preset, envUpdated } = lightingRig.setTimeOfDayHours(hours, { forceEnvBake });
    syncSceneLighting(preset, envUpdated);
    if (gui) {
      gui.syncTimeControls(
        formatHours24(lightingRig.currentHour),
        params.autoCycle,
        lightingRig.currentPresetName
      );
    }
    if (forceEnvBake) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  gui = createControlsPanel(params, {
    onWaterDensityChange: (v) => waterSurface.setWaterDensity(v),
    onFishCountChange: (v) => koiSchool.setFishCount(v),
    onLanternsToggle: (v) => pondLanterns.setEnabled(v),
    onBloomChange: (v) => composer.setBloomStrength(v),
    onSoundToggle: (v) => pondAudio.setEnabled(v),
    onTimeOfDayChange: (name) => {
      params.autoCycle = false;
      applyTimeHours(lightingRig.getPresetHour(name), true);
    },
    onTime24hChange: (rawTime, { liveInput = false } = {}) => {
      const parsed = parseHours24(rawTime);
      if (parsed === null) {
        if (!liveInput) {
          gui.syncTimeControls(
            formatHours24(lightingRig.currentHour),
            params.autoCycle,
            lightingRig.currentPresetName
          );
        }
        return;
      }
      params.autoCycle = false;
      applyTimeHours(parsed, true);
    },
    onAutoCycleChange: (enabled) => {
      params.autoCycle = Boolean(enabled);
    }
  });

  waterSim.addImpulseWorld(0.4, -0.3, 0.36, -0.024);

  // Adaptive Hint & Touch Wave/Orbit Mode State
  let touchMode = 'orbit'; // 'orbit' | 'waves'

  function refreshInteractionHint(isTouch) {
    if (!interactionHint) return;
    if (isTouch) {
      interactionHint.textContent =
        touchMode === 'waves'
          ? 'Проведите по воде для волн • 2 пальца: зум'
          : 'Тап по воде: волна • 1 палец: обзор • 2: зум';
    } else if (deviceProfile.isMac) {
      interactionHint.textContent =
        'Кликните по воде для волны • Перетаскивайте для обзора • Option/Shift: волны';
    } else {
      interactionHint.textContent =
        'Кликните по воде, чтобы пустить волну • Перетаскивайте для вращения камеры';
    }
  }

  function enableTouchUI() {
    if (!document.body.classList.contains('is-touch-device')) {
      document.body.classList.add('is-touch-device');
    }
    refreshInteractionHint(true);
  }

  if (deviceProfile.isMobile || (deviceProfile.coarsePointer && deviceProfile.hasTouch) || (deviceProfile.hasTouch && window.innerWidth <= 1024)) {
    enableTouchUI();
  } else {
    refreshInteractionHint(false);
  }

  if (touchModeToggle) {
    touchModeToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      pondAudio.unlock();
      touchMode = touchMode === 'orbit' ? 'waves' : 'orbit';
      const isWaves = touchMode === 'waves';
      touchModeToggle.textContent = isWaves ? 'Режим: Волны' : 'Режим: Обзор';
      touchModeToggle.setAttribute('aria-pressed', String(isWaves));
      touchModeToggle.classList.toggle('wave-mode', isWaves);
      refreshInteractionHint(true);
    });
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const hitUV = new THREE.Vector2();

  const activePointers = new Map();
  let hadMultiTouch = false;
  let pointerDownInfo = null;
  let lastTapCandidate = null;
  let lastSplashStamp = 0;
  let isDrawingWaves = false;
  let lastDrawWorld = new THREE.Vector3(999, 0, 999);
  let lastDragScareTime = 0;

  function raycastWaterPlane(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.ray.intersectPlane(waterPlane, hitPoint);
    if (!hit) return false;
    if (Math.abs(hitPoint.x) > WATER_SIZE * 0.5 || Math.abs(hitPoint.z) > WATER_SIZE * 0.5) {
      return false;
    }

    let bedY = getPondBedHeight(hitPoint.x, hitPoint.z);
    if (bedY >= -0.02) {
      // Allow slight shoreline/rock-edge clicks to nudge inward into open water instead of silently failing
      const r = Math.hypot(hitPoint.x, hitPoint.z);
      const rim = getPondBoundaryRadius(Math.atan2(hitPoint.z, hitPoint.x));
      if (r > rim + 0.18 || r < 0.001) return false;
      hitPoint.x -= (hitPoint.x / r) * 0.28;
      hitPoint.z -= (hitPoint.z / r) * 0.28;
      bedY = getPondBedHeight(hitPoint.x, hitPoint.z);
      if (bedY >= -0.02) return false;
    }

    worldToWaterUV(hitPoint.x, hitPoint.z, hitUV);
    return true;
  }

  function updateCelestialHoverUI(clientX, clientY, pointerType) {
    if (pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const { sunHit, moonHit } = lightingRig.detectCelestialHover(raycaster.ray.direction);
    lightingRig.setCelestialHover(sunHit, moonHit);

    if (celestialBadge) {
      if (sunHit || moonHit) {
        celestialBadge.textContent = sunHit ? 'Солнце' : 'Луна';
        celestialBadge.style.transform = `translate(${Math.round(clientX + 14)}px, ${Math.round(clientY - 12)}px)`;
        celestialBadge.classList.add('visible');
      } else {
        celestialBadge.classList.remove('visible');
      }
    }
  }

  function triggerWaterClickSplash(point, uv, strengthScale = 1.0) {
    lastSplashStamp = performance.now();
    const amp = params.waveStrength * strengthScale;
    waterSim.addImpulseUV(uv.x, uv.y, 0.44, -0.105 * amp);
    koiSchool.triggerScare(point, params.scareRadius);
    pondAudio.playSplash(point, amp);
  }

  function resetPointerState() {
    activePointers.clear();
    hadMultiTouch = false;
    pointerDownInfo = null;
    if (isDrawingWaves) {
      isDrawingWaves = false;
      controls.enabled = true;
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('touchstart', () => pondAudio.unlock(), { passive: true });
  window.addEventListener('blur', resetPointerState);

  canvas.addEventListener('pointerdown', (e) => {
    pondAudio.unlock();

    if (e.pointerType === 'touch') {
      enableTouchUI();
    } else if (e.pointerType === 'mouse' && activePointers.size > 0) {
      // Recover cleanly if a mouse pointerup was missed outside window
      activePointers.clear();
      hadMultiTouch = false;
    }

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (activePointers.size > 1) {
      hadMultiTouch = true;
      if (isDrawingWaves) {
        isDrawingWaves = false;
        controls.enabled = true;
      }
      pointerDownInfo = null;
      lastTapCandidate = null;
      return;
    }

    pointerDownInfo = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      pointerType: e.pointerType
    };
    lastTapCandidate = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      pointerType: e.pointerType
    };

    const touchWaveDraw = e.pointerType === 'touch' && touchMode === 'waves';
    const desktopWaveDraw = e.button === 2 || (e.button === 0 && (e.shiftKey || e.altKey));

    if (touchWaveDraw || desktopWaveDraw) {
      controls.enabled = false;
      isDrawingWaves = true;
      if (raycastWaterPlane(e.clientX, e.clientY)) {
        lastDrawWorld.copy(hitPoint);
        waterSim.addImpulseUV(hitUV.x, hitUV.y, 0.34, -0.052 * params.waveStrength);
        koiSchool.triggerScare(hitPoint, params.scareRadius * 0.72);
        pondAudio.playSplash(hitPoint, params.waveStrength * 0.55);
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    updateCelestialHoverUI(e.clientX, e.clientY, e.pointerType);

    if (!isDrawingWaves || activePointers.size > 1) return;
    if (raycastWaterPlane(e.clientX, e.clientY)) {
      const moved = hitPoint.distanceTo(lastDrawWorld);
      if (moved >= 0.075) {
        lastDrawWorld.copy(hitPoint);
        waterSim.addImpulseUV(hitUV.x, hitUV.y, 0.28, -0.038 * params.waveStrength);
        pondAudio.playSwirl(hitPoint, moved);
        const now = performance.now() * 0.001;
        if (now - lastDragScareTime > 0.12) {
          lastDragScareTime = now;
          koiSchool.triggerScare(hitPoint, params.scareRadius * 0.6);
        }
      }
    }
  });

  function handlePointerRelease(e) {
    activePointers.delete(e.pointerId);

    if (isDrawingWaves) {
      isDrawingWaves = false;
      controls.enabled = true;
    }

    if (
      !hadMultiTouch &&
      pointerDownInfo &&
      pointerDownInfo.id === e.pointerId &&
      (pointerDownInfo.button === 0 || pointerDownInfo.pointerType === 'touch' || pointerDownInfo.pointerType === 'pen') &&
      !e.shiftKey &&
      !e.altKey
    ) {
      const tapThreshold = pointerDownInfo.pointerType === 'touch' ? 28 : 20;
      const dragDist = Math.hypot(e.clientX - pointerDownInfo.x, e.clientY - pointerDownInfo.y);
      if (dragDist <= tapThreshold && raycastWaterPlane(e.clientX, e.clientY)) {
        triggerWaterClickSplash(hitPoint, hitUV, 1.0);
      }
    }

    if (activePointers.size === 0) {
      hadMultiTouch = false;
      pointerDownInfo = null;
    }
  }

  // Deduplicated native click fallback for mobile Safari / Android WebViews where pointerup capture can drop
  canvas.addEventListener('click', (e) => {
    if (e.button !== 0 || e.shiftKey || e.altKey || hadMultiTouch) return;
    const now = performance.now();
    if (now - lastSplashStamp < 140) return;
    if (lastTapCandidate) {
      const dist = Math.hypot(e.clientX - lastTapCandidate.x, e.clientY - lastTapCandidate.y);
      const maxDist = lastTapCandidate.pointerType === 'touch' ? 28 : 20;
      if (dist > maxDist || now - lastTapCandidate.time > 850) return;
    }
    if (raycastWaterPlane(e.clientX, e.clientY)) {
      triggerWaterClickSplash(hitPoint, hitUV, 1.0);
    }
  });

  window.addEventListener('pointerup', handlePointerRelease);
  window.addEventListener('pointercancel', handlePointerRelease);
  canvas.addEventListener('lostpointercapture', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
      hadMultiTouch = false;
    }
  });

  function handleResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const curDpr = computeEffectiveDpr(w, h, deviceProfile);
    deviceProfile.dpr = curDpr;
    renderer.setPixelRatio(curDpr);
    renderer.setSize(w, h);
    applyResponsiveCamera(w / h);
    waterSurface.resize(Math.floor(w * curDpr), Math.floor(h * curDpr));
    composer.resize(w, h, curDpr);
  }
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => {
    setTimeout(handleResize, 120);
  });

  let lastTime = performance.now() * 0.001;
  let elapsedTime = 0;
  let frameCounter = 0;
  let animFrameId = 0;
  let contextLost = false;

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastTime = performance.now() * 0.001;
      resetPointerState();
    }
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(animFrameId);
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    lastTime = performance.now() * 0.001;
    animFrameId = requestAnimationFrame(animate);
  });

  const refractionHidden = [
    waterSurface.mesh,
    ...pondFlora.floatingObjects,
    pondForest.group,
    lightingRig.backdropDome
  ];
  const reflectionHidden = [waterSurface.mesh, koiSchool.mesh, pondRocks.cobblesMesh];

  function animate() {
    if (contextLost) return;
    animFrameId = requestAnimationFrame(animate);
    const now = performance.now() * 0.001;
    const dt = Math.min(now - lastTime, 0.05);
    lastTime = now;
    elapsedTime += dt;
    frameCounter++;
    const shadowInterval = deviceProfile.isMobile ? 3 : 2;
    if (frameCounter % shadowInterval === 1) {
      renderer.shadowMap.needsUpdate = true;
    }

    controls.update();

    const camGroundY = Math.max(0.0, getPondBedHeight(camera.position.x, camera.position.z));
    if (camera.position.y < camGroundY + 0.55) {
      camera.position.y = camGroundY + 0.55;
    }

    koiSchool.update(dt);
    waterSim.update(dt);

    if (params.autoCycle) {
      const nextHour = (lightingRig.currentHour + (dt / CYCLE_DURATION_SECONDS) * 24.0) % 24.0;
      const { preset, envUpdated } = lightingRig.setTimeOfDayHours(nextHour);
      syncSceneLighting(preset, envUpdated);
      if (frameCounter % 15 === 0) {
        gui.syncTimeControls(
          formatHours24(lightingRig.currentHour),
          params.autoCycle,
          lightingRig.currentPresetName
        );
      }
    }

    lightingRig.update(elapsedTime);
    pondLanterns.update(elapsedTime, lightingRig.getActivePreset().nightFactor);
    pondAudio.updateListener(camera);

    sharedWaterUniforms.tWater.value = waterSim.currentTexture;
    sharedWaterUniforms.uTime.value = elapsedTime;
    waterSurface.update(elapsedTime, camera);

    waterSurface.renderReflectionPass(
      scene,
      camera,
      controls.target,
      reflectionHidden,
      () => {
        sharedWaterUniforms.uClipBelowWater.value = 1.0;
      },
      () => {
        sharedWaterUniforms.uClipBelowWater.value = 0.0;
      }
    );

    waterSurface.renderRefractionPass(
      scene,
      camera,
      refractionHidden,
      () => {
        sharedWaterUniforms.uRefractionPass.value = 1.0;
      },
      () => {
        sharedWaterUniforms.uRefractionPass.value = 0.0;
      }
    );

    composer.render();
  }

  animate();

  window.__KOI_POND__ = {
    getDeviceProfile: () => deviceProfile,
    getCapabilities: () => waterSim.capabilities,
    getFishPositions: () =>
      koiSchool.fishList.slice(0, koiSchool.visibleCount).map((f) => ({
        id: f.id,
        x: f.pos.x,
        y: f.pos.y,
        z: f.pos.z,
        speed: f.speed,
        fleeTimer: f.fleeTimer,
        tailFreq: f.tailFreq
      })),
    triggerSplashAtWorld: (x, z) => {
      const uv = worldToWaterUV(x, z, new THREE.Vector2());
      triggerWaterClickSplash(new THREE.Vector3(x, 0, z), uv, 1.0);
    },
    setTime24h: (rawTime) => {
      const parsed = parseHours24(rawTime);
      if (parsed === null) return false;
      params.autoCycle = false;
      applyTimeHours(parsed, true);
      return true;
    },
    setAutoCycle: (enabled) => {
      params.autoCycle = Boolean(enabled);
      gui.syncTimeControls(
        formatHours24(lightingRig.currentHour),
        params.autoCycle,
        lightingRig.currentPresetName
      );
    },
    getSimInfo: () => ({
      fishCount: koiSchool.visibleCount,
      preset: lightingRig.currentPresetName,
      currentHour: Number(lightingRig.currentHour.toFixed(3)),
      time24h: formatHours24(lightingRig.currentHour),
      autoCycle: params.autoCycle,
      lanternsEnabled: pondLanterns.enabled,
      isFallbackSim: waterSim.isFallback,
      instancedMeshes: {
        koi: koiSchool.mesh.isInstancedMesh,
        rocks: pondRocks.bouldersMesh.isInstancedMesh,
        cobbles: pondRocks.cobblesMesh.isInstancedMesh
      }
    })
  };

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(animFrameId);
    gui.destroy();
    controls.dispose();
    composer.dispose();
    pondAudio.dispose();
    waterSim.dispose();
    waterSurface.dispose();
    pondBed.dispose();
    pondRocks.dispose();
    pondFlora.dispose();
    pondForest.dispose();
    pondLanterns.dispose();
    koiSchool.dispose();
    lightingRig.dispose();
    pondInfoTexture.dispose();
    noiseAtlasTexture.dispose();
    renderer.dispose();
  });
}

init();