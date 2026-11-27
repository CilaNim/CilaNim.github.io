import * as THREE from 'three';
import { WATER_SIM_RES, WATER_SIZE, getPondBedHeight, worldToWaterUV } from '../utils/pondMath.js';
import { detectGPGPUCapabilities } from '../utils/webglCapabilities.js';
import {
  waterSimVertexShader,
  waterSimStepFragmentShader,
  waterImpulseFragmentShader
} from '../shaders/waterSimShaders.js';

const MAX_IMPULSES = 28;
const CPU_FALLBACK_RES = 128;

export class WaterSimulation {
  constructor(renderer, pondInfoTexture) {
    this.renderer = renderer;
    this.pondInfoTexture = pondInfoTexture;
    this.capabilities = detectGPGPUCapabilities(renderer);
    this.isFallback = this.capabilities.fallbackRequired;
    this.resolution = this.isFallback ? CPU_FALLBACK_RES : WATER_SIM_RES;

    this.pendingImpulses = [];
    this.accumulator = 0;
    this.fixedStep = 1 / 60;
    this.damping = 0.990;
    this.waveSpeed = 0.92;
    this._uvScratch = new THREE.Vector2();

    if (this.isFallback) {
      this._initCPUFallback();
    } else {
      this._initGPGPU(this.capabilities.preferredSimType);
    }
  }

  _initGPGPU(simType) {
    const rtOptions = {
      type: simType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false
    };

    this.targetA = new THREE.WebGLRenderTarget(this.resolution, this.resolution, rtOptions);
    this.targetB = new THREE.WebGLRenderTarget(this.resolution, this.resolution, rtOptions);
    this.currentIndex = 0;

    const prevTarget = this.renderer.getRenderTarget();
    const prevClearColor = this.renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = this.renderer.getClearAlpha();
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.setRenderTarget(this.targetA);
    this.renderer.clear();
    this.renderer.setRenderTarget(this.targetB);
    this.renderer.clear();
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(prevClearColor, prevClearAlpha);

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const texelSize = new THREE.Vector2(1 / this.resolution, 1 / this.resolution);

    this.stepMaterial = new THREE.ShaderMaterial({
      vertexShader: waterSimVertexShader,
      fragmentShader: waterSimStepFragmentShader,
      uniforms: {
        tWater: { value: null },
        tPondInfo: { value: this.pondInfoTexture },
        uTexelSize: { value: texelSize },
        uDamping: { value: this.damping },
        uWaveSpeed: { value: this.waveSpeed }
      },
      depthTest: false,
      depthWrite: false
    });

    this.impulseArray = Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4());
    this.impulseMaterial = new THREE.ShaderMaterial({
      vertexShader: waterSimVertexShader,
      fragmentShader: waterImpulseFragmentShader,
      uniforms: {
        tWater: { value: null },
        tPondInfo: { value: this.pondInfoTexture },
        uImpulseCount: { value: 0 },
        uImpulses: { value: this.impulseArray }
      },
      depthTest: false,
      depthWrite: false
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.stepMaterial);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  _initCPUFallback() {
    const n = this.resolution;
    this.cpuHeight = new Float32Array(n * n);
    this.cpuVel = new Float32Array(n * n);
    this.cpuMask = new Uint8Array(n * n);
    this.cpuTexData = new Uint8Array(n * n * 4);

    for (let row = 0; row < n; row++) {
      const v = (row + 0.5) / n;
      const z = (0.5 - v) * WATER_SIZE;
      for (let col = 0; col < n; col++) {
        const u = (col + 0.5) / n;
        const x = (u - 0.5) * WATER_SIZE;
        this.cpuMask[row * n + col] = getPondBedHeight(x, z) < -0.015 ? 1 : 0;
      }
    }

    this.cpuTexture = new THREE.DataTexture(
      this.cpuTexData,
      n,
      n,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.cpuTexture.minFilter = THREE.LinearFilter;
    this.cpuTexture.magFilter = THREE.LinearFilter;
    this.cpuTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.cpuTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.cpuTexture.needsUpdate = true;
  }

  get currentTexture() {
    if (this.isFallback) return this.cpuTexture;
    return this.currentIndex === 0 ? this.targetA.texture : this.targetB.texture;
  }

  _getReadTarget() {
    return this.currentIndex === 0 ? this.targetA : this.targetB;
  }

  _getWriteTarget() {
    return this.currentIndex === 0 ? this.targetB : this.targetA;
  }

  _swap() {
    this.currentIndex = 1 - this.currentIndex;
  }

  setDamping(damping) {
    this.damping = damping;
    if (this.stepMaterial) {
      this.stepMaterial.uniforms.uDamping.value = damping;
    }
  }

  addImpulseUV(u, v, worldRadius = 0.32, strength = -0.045) {
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    if (this.pendingImpulses.length >= MAX_IMPULSES) return;
    const uvRadius = worldRadius / WATER_SIZE;
    this.pendingImpulses.push({ u, v, uvRadius, strength });
  }

  addImpulseWorld(x, z, worldRadius = 0.32, strength = -0.045) {
    worldToWaterUV(x, z, this._uvScratch);
    this.addImpulseUV(this._uvScratch.x, this._uvScratch.y, worldRadius, strength);
  }

  _flushImpulses() {
    if (this.pendingImpulses.length === 0) return;

    if (this.isFallback) {
      const n = this.resolution;
      for (const imp of this.pendingImpulses) {
        const cx = imp.u * n;
        const cy = imp.v * n;
        const radPx = imp.uvRadius * n;
        const rCeil = Math.ceil(radPx);
        for (let dy = -rCeil; dy <= rCeil; dy++) {
          const y = Math.floor(cy + dy);
          if (y < 1 || y >= n - 1) continue;
          for (let dx = -rCeil; dx <= rCeil; dx++) {
            const x = Math.floor(cx + dx);
            if (x < 1 || x >= n - 1) continue;
            const idx = y * n + x;
            if (!this.cpuMask[idx]) continue;
            const dist = Math.hypot(x - cx, y - cy);
            if (dist < radPx) {
              const t = dist / Math.max(radPx, 0.001);
              let drop = 0.5 + 0.5 * Math.cos(t * Math.PI);
              drop *= drop;
              this.cpuHeight[idx] = Math.max(-0.35, Math.min(0.35, this.cpuHeight[idx] + drop * imp.strength * 0.42));
              this.cpuVel[idx] = Math.max(-0.25, Math.min(0.25, this.cpuVel[idx] + drop * imp.strength * 0.58));
            }
          }
        }
      }
      this.pendingImpulses.length = 0;
      return;
    }

    const count = Math.min(this.pendingImpulses.length, MAX_IMPULSES);
    for (let i = 0; i < count; i++) {
      const imp = this.pendingImpulses[i];
      this.impulseArray[i].set(imp.u, imp.v, imp.uvRadius, imp.strength);
    }
    this.pendingImpulses.length = 0;

    const readTarget = this._getReadTarget();
    const writeTarget = this._getWriteTarget();

    this.impulseMaterial.uniforms.tWater.value = readTarget.texture;
    this.impulseMaterial.uniforms.uImpulseCount.value = count;
    this.quad.material = this.impulseMaterial;

    this.renderer.setRenderTarget(writeTarget);
    this.renderer.render(this.scene, this.camera);
    this._swap();
  }

  _stepPDE() {
    if (this.isFallback) {
      const n = this.resolution;
      const h = this.cpuHeight;
      const v = this.cpuVel;
      const m = this.cpuMask;
      for (let y = 1; y < n - 1; y++) {
        for (let x = 1; x < n - 1; x++) {
          const idx = y * n + x;
          if (!m[idx]) {
            h[idx] = 0;
            v[idx] = 0;
            continue;
          }
          const hC = h[idx];
          const hL = m[idx - 1] ? h[idx - 1] : hC;
          const hR = m[idx + 1] ? h[idx + 1] : hC;
          const hD = m[idx - n] ? h[idx - n] : hC;
          const hU = m[idx + n] ? h[idx + n] : hC;
          const avg = 0.25 * (hL + hR + hD + hU);
          v[idx] = (v[idx] + (avg - hC) * this.waveSpeed) * this.damping;
        }
      }
      for (let i = 0; i < n * n; i++) {
        if (m[i]) {
          h[i] = Math.max(-0.35, Math.min(0.35, h[i] + v[i]));
        }
      }
      return;
    }

    const readTarget = this._getReadTarget();
    const writeTarget = this._getWriteTarget();

    this.stepMaterial.uniforms.tWater.value = readTarget.texture;
    this.quad.material = this.stepMaterial;

    this.renderer.setRenderTarget(writeTarget);
    this.renderer.render(this.scene, this.camera);
    this._swap();
  }

  update(deltaTime) {
    const prevTarget = this.renderer.getRenderTarget();

    this._flushImpulses();

    this.accumulator = Math.min(this.accumulator + deltaTime, this.fixedStep * 4);
    let steps = 0;
    while (this.accumulator >= this.fixedStep && steps < 3) {
      this._stepPDE();
      this.accumulator -= this.fixedStep;
      steps++;
    }

    if (this.isFallback) {
      const count = this.resolution * this.resolution;
      for (let i = 0; i < count; i++) {
        const packed = Math.max(0, Math.min(255, Math.round((this.cpuHeight[i] / 0.7 + 0.5) * 255)));
        const pIdx = i * 4;
        this.cpuTexData[pIdx] = packed;
        this.cpuTexData[pIdx + 1] = 128;
        this.cpuTexData[pIdx + 2] = 0;
        this.cpuTexData[pIdx + 3] = 255;
      }
      this.cpuTexture.needsUpdate = true;
    }

    this.renderer.setRenderTarget(prevTarget);
  }

  dispose() {
    if (this.isFallback) {
      this.cpuTexture.dispose();
    } else {
      this.targetA.dispose();
      this.targetB.dispose();
      this.quad.geometry.dispose();
      this.stepMaterial.dispose();
      this.impulseMaterial.dispose();
    }
  }
}