import * as THREE from 'three';
import { WATER_SIZE } from '../utils/pondMath.js';
import { testRenderTargetSupport } from '../utils/webglCapabilities.js';
import {
  waterSurfaceVertexShader,
  waterSurfaceFragmentShader
} from '../shaders/waterSurfaceShaders.js';

export class WaterSurface {
  constructor(renderer, pondInfoTexture, waterSim, deviceProfile, noiseAtlasTexture) {
    this.renderer = renderer;
    this.waterSim = waterSim;
    this.pondInfoTexture = pondInfoTexture;
    this.refractionScale = deviceProfile ? deviceProfile.refractionScale : 1.0;
    this.reflectionScale = deviceProfile ? deviceProfile.reflectionScale : 0.5;
    const segments = deviceProfile ? deviceProfile.waterSegments : 160;
    const godRaySteps = deviceProfile ? deviceProfile.godRaySteps : 5;

    const dpr = deviceProfile ? deviceProfile.dpr : Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(window.innerWidth * dpr));
    const height = Math.max(1, Math.floor(window.innerHeight * dpr));

    const targetType = testRenderTargetSupport(renderer, THREE.HalfFloatType, 0)
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;

    this.refractionTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * this.refractionScale)),
      Math.max(1, Math.floor(height * this.refractionScale)),
      {
        type: targetType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false
      }
    );

    this.reflectionTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * this.reflectionScale)),
      Math.max(1, Math.floor(height * this.reflectionScale)),
      {
        type: targetType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false
      }
    );

    this.reflectCamera = new THREE.PerspectiveCamera();
    this._mirroredTarget = new THREE.Vector3();
    this._viewProj = new THREE.Matrix4();
    this._reflectViewProj = new THREE.Matrix4();

    const geometry = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, segments, segments);
    this.material = new THREE.ShaderMaterial({
      vertexShader: waterSurfaceVertexShader,
      fragmentShader: waterSurfaceFragmentShader,
      uniforms: {
        tWater: { value: waterSim.currentTexture },
        tPondInfo: { value: pondInfoTexture },
        tNoiseAtlas: { value: noiseAtlasTexture },
        tRefraction: { value: this.refractionTarget.texture },
        tReflection: { value: this.reflectionTarget.texture },
        tEnvCube: { value: null },
        uViewProj: { value: this._viewProj },
        uReflectViewProj: { value: this._reflectViewProj },
        uHeightScale: { value: 0.90 },
        uSimTexelSize: { value: new THREE.Vector2(1 / waterSim.resolution, 1 / waterSim.resolution) },
        uWaterSize: { value: WATER_SIZE },
        uNormalStrength: { value: 1.75 },
        uRefractionStrength: { value: 0.19 },
        uReflectionDistort: { value: 0.38 },
        uWaterDensity: { value: 0.18 },
        uClarity: { value: 0.91 },
        uFallbackMode: { value: waterSim.isFallback ? 1.0 : 0.0 },
        uGodSteps: { value: godRaySteps },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(-0.22, 0.165, -0.96).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uDeepWaterColor: { value: new THREE.Color(0x0b2c2a) },
        uShallowWaterColor: { value: new THREE.Color(0x215249) },
        uNightFactor: { value: 0.0 }
      },
      transparent: true,
      depthWrite: false,
      toneMapped: true
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.0;
    this.mesh.renderOrder = 2;

    this._prevClearColor = new THREE.Color();
  }

  setEnvironmentCube(cubeTexture) {
    this.material.uniforms.tEnvCube.value = cubeTexture;
  }

  setWaterDensity(density) {
    const clamped = Math.max(0.0, Math.min(1.0, density));
    this.material.uniforms.uWaterDensity.value = clamped;
    this.material.uniforms.uClarity.value = 1.0 - clamped * 0.58;
  }

  setLighting({ sunDir, sunColor, deepWaterColor, shallowWaterColor, nightFactor }) {
    if (sunDir) this.material.uniforms.uSunDir.value.copy(sunDir).normalize();
    if (sunColor) this.material.uniforms.uSunColor.value.copy(sunColor);
    if (deepWaterColor) this.material.uniforms.uDeepWaterColor.value.copy(deepWaterColor);
    if (shallowWaterColor) this.material.uniforms.uShallowWaterColor.value.copy(shallowWaterColor);
    if (typeof nightFactor === 'number') this.material.uniforms.uNightFactor.value = nightFactor;
  }

  resize(pixelWidth, pixelHeight) {
    const w = Math.max(1, pixelWidth);
    const h = Math.max(1, pixelHeight);
    this.refractionTarget.setSize(
      Math.max(1, Math.floor(w * this.refractionScale)),
      Math.max(1, Math.floor(h * this.refractionScale))
    );
    this.reflectionTarget.setSize(
      Math.max(1, Math.floor(w * this.reflectionScale)),
      Math.max(1, Math.floor(h * this.reflectionScale))
    );
  }

  renderRefractionPass(scene, camera, hiddenObjects, onBeforeRefraction, onAfterRefraction) {
    for (let i = 0; i < hiddenObjects.length; i++) {
      hiddenObjects[i].visible = false;
    }
    if (onBeforeRefraction) onBeforeRefraction();

    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.getClearColor(this._prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();

    this.renderer.setRenderTarget(this.refractionTarget);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(this._prevClearColor, prevClearAlpha);

    if (onAfterRefraction) onAfterRefraction();
    for (let i = 0; i < hiddenObjects.length; i++) {
      hiddenObjects[i].visible = true;
    }
  }

  renderReflectionPass(scene, camera, controlsTarget, hiddenObjects, onBeforeReflection, onAfterReflection) {
    this.reflectCamera.fov = camera.fov;
    this.reflectCamera.aspect = camera.aspect;
    this.reflectCamera.near = camera.near;
    this.reflectCamera.far = camera.far;
    this.reflectCamera.updateProjectionMatrix();

    this.reflectCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
    this._mirroredTarget.set(controlsTarget.x, -controlsTarget.y, controlsTarget.z);
    this.reflectCamera.up.set(0, 1, 0);
    this.reflectCamera.lookAt(this._mirroredTarget);
    this.reflectCamera.updateMatrixWorld();

    this._reflectViewProj.multiplyMatrices(
      this.reflectCamera.projectionMatrix,
      this.reflectCamera.matrixWorldInverse
    );

    for (let i = 0; i < hiddenObjects.length; i++) {
      hiddenObjects[i].visible = false;
    }
    if (onBeforeReflection) onBeforeReflection();

    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.getClearColor(this._prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();

    this.renderer.setRenderTarget(this.reflectionTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(scene, this.reflectCamera);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(this._prevClearColor, prevClearAlpha);

    if (onAfterReflection) onAfterReflection();
    for (let i = 0; i < hiddenObjects.length; i++) {
      hiddenObjects[i].visible = true;
    }
  }

  update(time, camera) {
    this._viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.material.uniforms.tWater.value = this.waterSim.currentTexture;
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uCameraPos.value.copy(camera.position);
  }

  dispose() {
    this.refractionTarget.dispose();
    this.reflectionTarget.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
