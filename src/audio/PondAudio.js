import * as THREE from 'three';

/**
 * Procedural 3D-spatialized Web Audio water acoustics engine:
 * - Soft continuous pond stream/lapping soundscape + sporadic natural micro-bubbles
 * - Physical Minnaert bubble cavity pinch-off synthesis with delayed secondary splash droplets
 * - Silky hand-through-water swirl acoustics when dragging waves
 * - Subtle stone-walled pond impulse reverb + iOS/macOS Safari gesture unlock
 */
export class PondAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.wetSend = null;
    this.convolver = null;
    this.ambientGain = null;
    this.pinkNoiseBuffer = null;
    this.whiteNoiseBuffer = null;

    this.enabled = true;
    this._unlocked = false;
    this._ambientStarted = false;
    this._trickleTimer = 0;
    this._lastSwirlTime = 0;

    this._forward = new THREE.Vector3();
    this._up = new THREE.Vector3();

    this._onVisibilityChange = () => {
      if (!this.ctx || !this.ambientGain) return;
      const target = document.hidden || !this.enabled ? 0.0 : 0.20;
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _buildNoiseBuffers(ctx) {
    const sr = ctx.sampleRate;
    const whiteLen = Math.floor(sr * 1.2);
    this.whiteNoiseBuffer = ctx.createBuffer(1, whiteLen, sr);
    const wData = this.whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // Seamless 3.2s Paul Kellet pink-filtered noise loop for organic soft water flow
    const pinkLen = Math.floor(sr * 3.2);
    this.pinkNoiseBuffer = ctx.createBuffer(1, pinkLen, sr);
    const pData = this.pinkNoiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pinkLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
      b6 = white * 0.115926;
    }
    // Crossfade loop ends (first & last 0.08s) to prevent any click on loop boundary
    const fadeSamples = Math.min(Math.floor(sr * 0.08), Math.floor(pinkLen * 0.1));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = pinkLen - fadeSamples + i;
      const mixed = pData[i] * t + pData[tailIdx] * (1 - t);
      pData[i] = mixed;
      pData[tailIdx] = mixed;
    }
  }

  _buildPondReverb(ctx) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.48);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.8);
        lp = lp * 0.62 + (Math.random() * 2 - 1) * 0.38;
        data[i] = lp * decay * 0.45;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    return conv;
  }

  _ensureContext() {
    if (!this.enabled) return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -15;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.80;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._buildNoiseBuffers(this.ctx);

      this.convolver = this._buildPondReverb(this.ctx);
      this.wetSend = this.ctx.createGain();
      this.wetSend.gain.value = 0.28;
      this.wetSend.connect(this.convolver);
      this.convolver.connect(this.compressor);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this._ambientStarted) {
      this._startAmbientWater();
    }

    return true;
  }

  _startAmbientWater() {
    if (!this.ctx || this._ambientStarted) return;
    this._ambientStarted = true;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.setValueAtTime(0.0001, now);
    this.ambientGain.gain.linearRampToValueAtTime(this.enabled && !document.hidden ? 0.20 : 0.0, now + 0.8);
    this.ambientGain.connect(this.compressor);

    // Gentle pond shore lapping & water flow bed
    const streamSrc = ctx.createBufferSource();
    streamSrc.buffer = this.pinkNoiseBuffer;
    streamSrc.loop = true;

    const lowLapFilter = ctx.createBiquadFilter();
    lowLapFilter.type = 'lowpass';
    lowLapFilter.frequency.value = 260;
    lowLapFilter.Q.value = 0.7;

    const trickleFilter = ctx.createBiquadFilter();
    trickleFilter.type = 'bandpass';
    trickleFilter.frequency.value = 880;
    trickleFilter.Q.value = 1.65;

    const lapGain = ctx.createGain();
    lapGain.gain.value = 0.34;
    const trickleGain = ctx.createGain();
    trickleGain.gain.value = 0.15;

    // Slow organic breathing LFOs modulating wave lap and trickle resonance
    const lfo1 = ctx.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.value = 0.19;
    const lfo1Depth = ctx.createGain();
    lfo1Depth.gain.value = 85;
    lfo1.connect(lfo1Depth);
    lfo1Depth.connect(lowLapFilter.frequency);

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.31;
    const lfo2Depth = ctx.createGain();
    lfo2Depth.gain.value = 260;
    lfo2.connect(lfo2Depth);
    lfo2Depth.connect(trickleFilter.frequency);

    streamSrc.connect(lowLapFilter);
    lowLapFilter.connect(lapGain);
    lapGain.connect(this.ambientGain);

    streamSrc.connect(trickleFilter);
    trickleFilter.connect(trickleGain);
    trickleGain.connect(this.ambientGain);

    streamSrc.start(now);
    lfo1.start(now);
    lfo2.start(now);

    // Delicate ambient water droplets & spring bubbles
    this._trickleTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.enabled || document.hidden) return;
      if (Math.random() > 0.62) return;
      const delay = Math.random() * 0.16;
      const pitch = 900 + Math.random() * 1900;
      const dur = 0.032 + Math.random() * 0.036;
      const gain = 0.012 + Math.random() * 0.022;
      const x = (Math.random() - 0.5) * 6.0;
      const z = (Math.random() - 0.5) * 6.0;
      this._scheduleDroplet(x, z, pitch, pitch * (1.85 + Math.random() * 0.6), dur, gain, delay);
    }, 340);
  }

  _createPanner(worldX, worldZ) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const panner = ctx.createPanner();
    try {
      panner.panningModel = 'HRTF';
    } catch {
      panner.panningModel = 'equalpower';
    }
    panner.distanceModel = 'inverse';
    panner.refDistance = 3.2;
    panner.maxDistance = 42.0;
    panner.rolloffFactor = 1.1;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(worldX, now);
      panner.positionY.setValueAtTime(0.0, now);
      panner.positionZ.setValueAtTime(worldZ, now);
    } else if (panner.setPosition) {
      panner.setPosition(worldX, 0.0, worldZ);
    }
    panner.connect(this.compressor);
    if (this.wetSend) panner.connect(this.wetSend);
    return panner;
  }

  /**
   * Synthesizes a realistic Minnaert resonant water bubble / droplet (exponential upward chirp).
   */
  _scheduleDroplet(x, z, fStart, fEnd, dur, peakGain, offsetSec = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const startT = ctx.currentTime + offsetSec;
    const panner = this._createPanner(x, z);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, startT);
    osc.frequency.exponentialRampToValueAtTime(Math.max(fStart * 1.15, fEnd), startT + dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((fStart + fEnd) * 0.55, startT);
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startT);
    gain.gain.linearRampToValueAtTime(peakGain, startT + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startT + dur + 0.015);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(panner);

    osc.start(startT);
    osc.stop(startT + dur + 0.025);
    osc.onended = () => {
      panner.disconnect();
    };
  }

  unlock() {
    if (!this._ensureContext() || this._unlocked || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
      this._unlocked = true;
    } catch {
      // Retry on next gesture if audio driver blocks initial unlock
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.enabled ? 0.80 : 0.0, now, 0.04);
      }
      if (this.ambientGain) {
        this.ambientGain.gain.setTargetAtTime(this.enabled && !document.hidden ? 0.20 : 0.0, now, 0.08);
      }
    }
  }

  updateListener(camera) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    const t = this.ctx.currentTime;

    camera.getWorldDirection(this._forward);
    this._up.copy(camera.up).applyQuaternion(camera.quaternion).normalize();

    if (listener.positionX) {
      listener.positionX.setValueAtTime(camera.position.x, t);
      listener.positionY.setValueAtTime(camera.position.y, t);
      listener.positionZ.setValueAtTime(camera.position.z, t);
      listener.forwardX.setValueAtTime(this._forward.x, t);
      listener.forwardY.setValueAtTime(this._forward.y, t);
      listener.forwardZ.setValueAtTime(this._forward.z, t);
      listener.upX.setValueAtTime(this._up.x, t);
      listener.upY.setValueAtTime(this._up.y, t);
      listener.upZ.setValueAtTime(this._up.z, t);
    } else if (listener.setPosition) {
      listener.setPosition(camera.position.x, camera.position.y, camera.position.z);
      listener.setOrientation(
        this._forward.x,
        this._forward.y,
        this._forward.z,
        this._up.x,
        this._up.y,
        this._up.z
      );
    }
  }

  /**
   * Realistic multi-stage water impact: hydro-thump + pink rush + wet spray + Minnaert bubbles & secondary droplets.
   */
  playSplash(worldPoint, strength = 1.0) {
    if (!this._ensureContext()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const amp = Math.max(0.18, Math.min(1.5, strength));
    const panner = this._createPanner(worldPoint.x, worldPoint.z);

    // 1. Sub-surface hydro displacement thump
    const thump = ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(88 + Math.random() * 16, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.14 * amp, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    thump.connect(thumpGain);
    thumpGain.connect(panner);
    thump.start(now);
    thump.stop(now + 0.12);

    // 2. Smooth organic pink-noise water rush (main displacement)
    const rushSrc = ctx.createBufferSource();
    rushSrc.buffer = this.pinkNoiseBuffer;
    const rushBand = ctx.createBiquadFilter();
    rushBand.type = 'bandpass';
    rushBand.Q.value = 1.1;
    rushBand.frequency.setValueAtTime(980 + amp * 260, now);
    rushBand.frequency.exponentialRampToValueAtTime(240, now + 0.32);

    const rushGain = ctx.createGain();
    rushGain.gain.setValueAtTime(0.0001, now);
    rushGain.gain.linearRampToValueAtTime(0.32 * amp, now + 0.015);
    rushGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    rushSrc.connect(rushBand);
    rushBand.connect(rushGain);
    rushGain.connect(panner);
    rushSrc.start(now, Math.random() * 1.5, 0.38);

    // 3. Delicate high-frequency micro-spray crisp transient
    const spraySrc = ctx.createBufferSource();
    spraySrc.buffer = this.whiteNoiseBuffer;
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass';
    sprayFilter.Q.value = 1.8;
    sprayFilter.frequency.setValueAtTime(2800 + Math.random() * 500, now);
    sprayFilter.frequency.exponentialRampToValueAtTime(1100, now + 0.12);

    const sprayGain = ctx.createGain();
    sprayGain.gain.setValueAtTime(0.0001, now);
    sprayGain.gain.linearRampToValueAtTime(0.11 * amp, now + 0.006);
    sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    spraySrc.connect(sprayFilter);
    sprayFilter.connect(sprayGain);
    sprayGain.connect(panner);
    spraySrc.start(now, Math.random() * 0.4, 0.15);

    // 4. Primary Minnaert hollow water cavity bubble + delayed secondary splash droplets
    const baseF = 340 + Math.random() * 110;
    this._scheduleDroplet(worldPoint.x, worldPoint.z, baseF, baseF * 2.45, 0.068, 0.13 * amp, 0.012);

    const secondaryDrops = 3;
    for (let i = 0; i < secondaryDrops; i++) {
      const delay = 0.065 + i * 0.075 + Math.random() * 0.035;
      const dropPitch = (560 + i * 240) * (0.88 + Math.random() * 0.28);
      const dropGain = (0.068 / (i + 1.1)) * amp;
      const jx = worldPoint.x + (Math.random() - 0.5) * 0.45;
      const jz = worldPoint.z + (Math.random() - 0.5) * 0.45;
      this._scheduleDroplet(jx, jz, dropPitch, dropPitch * 2.15, 0.044, dropGain, delay);
    }

    rushSrc.onended = () => {
      panner.disconnect();
    };
  }

  /**
   * Gentle water swirl & soft bubble trail when dragging fingers or cursor across the surface.
   */
  playSwirl(worldPoint, moveDistance = 0.12) {
    if (!this._ensureContext()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - this._lastSwirlTime < 0.075) return;
    this._lastSwirlTime = now;

    const amp = Math.max(0.15, Math.min(0.65, moveDistance * 1.9));
    const panner = this._createPanner(worldPoint.x, worldPoint.z);

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(520 + Math.random() * 240, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.16);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.12 * amp, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(panner);
    src.start(now, Math.random() * 2.0, 0.2);

    if (Math.random() < 0.55) {
      const f = 720 + Math.random() * 680;
      this._scheduleDroplet(worldPoint.x, worldPoint.z, f, f * 1.95, 0.036, 0.038 * amp, 0.02);
    }

    src.onended = () => {
      panner.disconnect();
    };
  }

  dispose() {
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this._trickleTimer) {
      clearInterval(this._trickleTimer);
      this._trickleTimer = 0;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}