import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { testRenderTargetSupport } from '../utils/webglCapabilities.js';

/**
 * Cross-platform post-processing pipeline (Desktop, Mac Retina/Safari, iOS, Android):
 * Safely probes HalfFloat/MSAA FBO completeness before allocating EffectComposer buffers.
 */
export class PondComposer {
  constructor(renderer, scene, camera, deviceProfile) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = deviceProfile ? deviceProfile.dpr : Math.min(window.devicePixelRatio || 1, 2);

    const maxSamples = renderer.capabilities.isWebGL2
      ? Math.min(deviceProfile?.composerSamples ?? 2, renderer.capabilities.maxSamples || 0)
      : 0;
    const wantMSAA = deviceProfile ? deviceProfile.allowComposerMSAA : maxSamples > 0;

    let targetType = THREE.UnsignedByteType;
    let samples = 0;

    if (wantMSAA && maxSamples > 0 && testRenderTargetSupport(renderer, THREE.HalfFloatType, maxSamples)) {
      targetType = THREE.HalfFloatType;
      samples = maxSamples;
    } else if (testRenderTargetSupport(renderer, THREE.HalfFloatType, 0)) {
      targetType = THREE.HalfFloatType;
      samples = 0;
    }

    const composerTarget = new THREE.WebGLRenderTarget(width, height, {
      type: targetType,
      format: THREE.RGBAFormat,
      samples
    });

    this.composer = new EffectComposer(renderer, composerTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr))),
      0.24,
      0.28,
      0.84
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setBloomStrength(strength) {
    this.bloomPass.strength = strength;
  }

  resize(width, height, dpr) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
  }

  render() {
    this.composer.render();
  }

  dispose() {
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}
