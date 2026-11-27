import * as THREE from 'three';
import {
  clamp,
  createRng,
  getPondBedHeight,
  getPondBoundaryRadius,
  lerp
} from '../utils/pondMath.js';
import { createKoiGeometry } from './KoiGeometry.js';
import { createKoiAtlasTexture, createSharedScaleNormalTexture } from './KoiTextures.js';
import { createKoiMaterial } from './KoiMaterial.js';

const MAX_FISH = 24;
const LUT_STEPS = 360;

/**
 * Builds a convex-smoothed inner swim contour LUT that stays inside deep pond water
 * (bedY <= -0.38) and safely clear of all perimeter rim boulders so Koi never wedge in shoreline coves.
 */
function buildSafeSwimRadiusLUT(boulderSpecs) {
  const raw = new Float32Array(LUT_STEPS);
  const outerBoulders = boulderSpecs.filter((b) => !b.submerged);

  for (let i = 0; i < LUT_STEPS; i++) {
    const theta = (i / LUT_STEPS) * Math.PI * 2.0;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const maxRim = Math.max(1.8, getPondBoundaryRadius(theta) - 0.72);

    let safeR = maxRim;
    while (safeR > 1.35) {
      const x = cosT * safeR;
      const z = sinT * safeR;
      const bedY = getPondBedHeight(x, z);
      let blocked = bedY > -0.38;

      if (!blocked) {
        for (let bIdx = 0; bIdx < outerBoulders.length; bIdx++) {
          const b = outerBoulders[bIdx];
          if (Math.hypot(x - b.x, z - b.z) < b.collisionRadius + 0.56) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) break;
      safeR -= 0.08;
    }

    raw[i] = safeR;
  }

  // Smooth inward notches between adjacent boulders without ever expanding outward into rocks
  const smoothed = new Float32Array(LUT_STEPS);
  for (let pass = 0; pass < 3; pass++) {
    const src = pass === 0 ? raw : smoothed;
    const tmp = new Float32Array(LUT_STEPS);
    for (let i = 0; i < LUT_STEPS; i++) {
      let acc = 0;
      for (let k = -4; k <= 4; k++) {
        const idx = (i + k + LUT_STEPS) % LUT_STEPS;
        acc += src[idx];
      }
      tmp[i] = Math.min(raw[i], acc / 9);
    }
    smoothed.set(tmp);
  }

  return smoothed;
}

export class KoiSchool {
  constructor(boulderSpecs, sharedWaterUniforms, waterSim) {
    this.boulderSpecs = boulderSpecs;
    this.innerBoulders = boulderSpecs.filter((b) => b.submerged);
    this.safeRadiusLUT = buildSafeSwimRadiusLUT(boulderSpecs);
    this.waterSim = waterSim;
    this.visibleCount = 16;

    this.geometry = createKoiGeometry();
    const { texture: atlasTexture, rects: atlasRects } = createKoiAtlasTexture();
    this.atlasTexture = atlasTexture;
    this.scaleNormalTex = createSharedScaleNormalTexture();
    this.material = createKoiMaterial(this.atlasTexture, this.scaleNormalTex, sharedWaterUniforms);

    // Per-instance attributes for vertex-shader spine skinning & atlas tiling
    this.swimDataArray = new Float32Array(MAX_FISH * 4);
    this.swimDataAttr = new THREE.InstancedBufferAttribute(this.swimDataArray, 4);
    this.swimDataAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aSwimData', this.swimDataAttr);

    this.atlasRectArray = new Float32Array(MAX_FISH * 4);
    for (let i = 0; i < MAX_FISH; i++) {
      const rect = atlasRects[i % atlasRects.length];
      this.atlasRectArray[i * 4] = rect.x;
      this.atlasRectArray[i * 4 + 1] = rect.y;
      this.atlasRectArray[i * 4 + 2] = rect.z;
      this.atlasRectArray[i * 4 + 3] = rect.w;
    }
    this.geometry.setAttribute('aAtlasRect', new THREE.InstancedBufferAttribute(this.atlasRectArray, 4));

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_FISH);
    this.mesh.count = this.visibleCount;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;

    this.fishList = [];
    const rng = createRng(77123);

    for (let i = 0; i < MAX_FISH; i++) {
      const scale = 0.68 + rng() * 0.42;

      let px = 0;
      let pz = 0;
      let py = -0.38;
      for (let attempt = 0; attempt < 40; attempt++) {
        const a = rng() * Math.PI * 2;
        const maxSafe = this._sampleSafeRadius(a, scale) * 0.72;
        const r = maxSafe * (0.2 + rng() * 0.65);
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r;
        const bedY = getPondBedHeight(cx, cz);
        let clear = bedY < -0.48;
        if (clear) {
          for (const b of this.innerBoulders) {
            if (Math.hypot(cx - b.x, cz - b.z) < b.collisionRadius + 0.65 * scale) {
              clear = false;
              break;
            }
          }
        }
        if (clear) {
          px = cx;
          pz = cz;
          py = clamp(-0.24 - rng() * 0.46, bedY + 0.22, -0.17);
          break;
        }
      }

      const headingAngle = rng() * Math.PI * 2;
      const baseSpeed = 0.62 + rng() * 0.34;
      const forward = new THREE.Vector3(Math.sin(headingAngle), 0, Math.cos(headingAngle)).normalize();
      const vel = forward.clone().multiplyScalar(baseSpeed);
      const pos = new THREE.Vector3(px, py, pz);
      const quat = new THREE.Quaternion();

      this.fishList.push({
        id: i,
        scale,
        pos,
        vel,
        forward,
        quat,
        baseSpeed,
        speed: baseSpeed,
        preferredDepth: -0.24 - rng() * 0.48,
        swimPhase: rng() * Math.PI * 2,
        tailFreq: 6.2 + rng() * 1.5,
        tailAmp: 1.0,
        turnBend: 0,
        iridTint: rng(),
        wanderAngle: headingAngle,
        fleeTimer: 0,
        fleeIntensity: 0,
        fleeDir: new THREE.Vector3(),
        wakeCooldown: rng() * 0.25,
        checkPos: pos.clone(),
        stallElapsed: 0
      });
    }

    this._sep = new THREE.Vector3();
    this._ali = new THREE.Vector3();
    this._coh = new THREE.Vector3();
    this._steer = new THREE.Vector3();
    this._diff = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._rotMat = new THREE.Matrix4();
    this._targetQuat = new THREE.Quaternion();
    this._scaleVec = new THREE.Vector3();
    this._instanceMat = new THREE.Matrix4();

    // Initialize instance matrices immediately
    this.update(0.016);
  }

  _sampleSafeRadius(theta, fishScale) {
    const norm = ((theta / (Math.PI * 2.0)) % 1.0 + 1.0) % 1.0;
    const fIdx = norm * LUT_STEPS;
    const i0 = Math.floor(fIdx) % LUT_STEPS;
    const i1 = (i0 + 1) % LUT_STEPS;
    const frac = fIdx - Math.floor(fIdx);
    const contourR = lerp(this.safeRadiusLUT[i0], this.safeRadiusLUT[i1], frac);
    // Keep tail fin tip (-0.54 * scale) and snout (+0.46 * scale) comfortably clear of bank & rocks
    return Math.max(1.15, contourR - 0.40 * fishScale);
  }

  setFishCount(count) {
    this.visibleCount = clamp(Math.round(count), 1, MAX_FISH);
    this.mesh.count = this.visibleCount;
  }

  /**
   * Triggers complex flee behavior: startled fish accelerate and increase tail beat frequency.
   * If trapped between click epicenter and pond edge, steers tangentially/inward away from rim boulders.
   */
  triggerScare(clickPoint, scareRadius) {
    for (let i = 0; i < this.visibleCount; i++) {
      const fish = this.fishList[i];
      const dx = fish.pos.x - clickPoint.x;
      const dz = fish.pos.z - clickPoint.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= scareRadius) {
        const proximity = clamp(1.0 - dist / scareRadius, 0.25, 1.0);
        let dirX = dist > 0.02 ? dx / dist : -fish.forward.x;
        let dirZ = dist > 0.02 ? dz / dist : -fish.forward.z;

        const r = Math.hypot(fish.pos.x, fish.pos.z);
        const boundR = this._sampleSafeRadius(Math.atan2(fish.pos.z, fish.pos.x), fish.scale);
        if (r > boundR * 0.60 && r > 0.001) {
          const rx = fish.pos.x / r;
          const rz = fish.pos.z / r;
          const outwardDot = dirX * rx + dirZ * rz;
          if (outwardDot > 0.12) {
            const tx1 = -rz;
            const tz1 = rx;
            const sideSign = tx1 * fish.forward.x + tz1 * fish.forward.z >= 0 ? 1 : -1;
            const tx = tx1 * sideSign;
            const tz = tz1 * sideSign;
            const blend = clamp((r - boundR * 0.60) / (boundR * 0.40), 0.35, 1.0);
            dirX = lerp(dirX, tx * 0.85 - rx * 0.52, blend);
            dirZ = lerp(dirZ, tz * 0.85 - rz * 0.52, blend);
            const len = Math.hypot(dirX, dirZ) || 1;
            dirX /= len;
            dirZ /= len;
          }
        }

        fish.fleeDir.set(dirX, -0.20, dirZ).normalize();
        fish.fleeTimer = Math.max(fish.fleeTimer, 1.45 + proximity * 1.2);
        fish.fleeIntensity = Math.max(fish.fleeIntensity, proximity);
        fish.speed = Math.max(fish.speed, fish.baseSpeed * (2.4 + 1.7 * proximity));
        fish.wakeCooldown = 0.0;
      }
    }
  }

  update(dt) {
    const activeCount = this.visibleCount;

    for (let i = 0; i < activeCount; i++) {
      const fish = this.fishList[i];

      this._sep.set(0, 0, 0);
      this._ali.set(0, 0, 0);
      this._coh.set(0, 0, 0);
      let sepCount = 0;
      let flockCount = 0;

      for (let j = 0; j < activeCount; j++) {
        if (i === j) continue;
        const other = this.fishList[j];
        this._diff.subVectors(fish.pos, other.pos);
        const dSq = this._diff.lengthSq();
        if (dSq > 5.76 || dSq < 0.000001) continue;

        const d = Math.sqrt(dSq);
        const personalSpace = 0.68 * (fish.scale + other.scale);

        if (d < personalSpace) {
          this._diff.multiplyScalar(1.0 / dSq);
          this._sep.add(this._diff);
          sepCount++;
        }

        if (fish.fleeTimer <= 0.1) {
          this._ali.add(other.forward);
          this._coh.add(other.pos);
          flockCount++;
        }
      }

      this._steer.set(0, 0, 0);

      if (sepCount > 0) {
        this._sep.divideScalar(sepCount).normalize().multiplyScalar(2.35);
        this._steer.add(this._sep);
      }

      if (flockCount > 0) {
        this._ali.divideScalar(flockCount).normalize().multiplyScalar(0.85);
        this._coh.divideScalar(flockCount).sub(fish.pos).normalize().multiplyScalar(0.70);
        this._steer.add(this._ali).add(this._coh);
      }

      fish.wanderAngle += Math.sin(fish.swimPhase * 0.27 + fish.id) * 1.5 * dt;
      this._steer.x += Math.cos(fish.wanderAngle) * 0.52;
      this._steer.z += Math.sin(fish.wanderAngle) * 0.52;

      const r = Math.hypot(fish.pos.x, fish.pos.z);
      const theta = Math.atan2(fish.pos.z, fish.pos.x);
      const boundR = this._sampleSafeRadius(theta, fish.scale);
      let edgeUrgency = 0;

      if (r > boundR * 0.72 && r > 0.001) {
        edgeUrgency = clamp((r - boundR * 0.72) / (boundR * 0.28), 0, 1.5);
        const rx = fish.pos.x / r;
        const rz = fish.pos.z / r;
        // Smooth inward turn + tangential glide back toward open water before reaching rim
        const tx = -rz;
        const tz = rx;
        const tSign = tx * fish.forward.x + tz * fish.forward.z >= 0 ? 1 : -1;
        this._steer.x += (-rx * 1.15 + tx * tSign * 0.42) * edgeUrgency * 6.8;
        this._steer.z += (-rz * 1.15 + tz * tSign * 0.42) * edgeUrgency * 6.8;
      }

      for (let bIdx = 0; bIdx < this.innerBoulders.length; bIdx++) {
        const b = this.innerBoulders[bIdx];
        const bx = fish.pos.x - b.x;
        const bz = fish.pos.z - b.z;
        const distB = Math.hypot(bx, bz);
        const safeR = b.collisionRadius + 0.62 * fish.scale;
        if (distB < safeR && distB > 0.001) {
          const rockUrg = (safeR - distB) / safeR;
          edgeUrgency = Math.max(edgeUrgency, rockUrg * 1.2);
          this._steer.x += (bx / distB) * rockUrg * 8.4;
          this._steer.z += (bz / distB) * rockUrg * 8.4;
        }
      }

      const bedY = getPondBedHeight(fish.pos.x, fish.pos.z);
      const safeMaxY = -0.14;
      const safeMinY = Math.min(safeMaxY - 0.04, Math.max(-0.92, bedY + 0.20 * fish.scale));
      const targetY = clamp(
        fish.preferredDepth + Math.sin(fish.id * 1.9 + fish.swimPhase * 0.08) * 0.13,
        safeMinY,
        safeMaxY
      );
      this._steer.y += (targetY - fish.pos.y) * 2.6;

      let targetSpeed = fish.baseSpeed;
      let turnResponsiveness = lerp(2.8, 9.2, clamp(edgeUrgency, 0, 1));

      if (fish.fleeTimer > 0) {
        fish.fleeTimer = Math.max(0, fish.fleeTimer - dt);
        const activeFlee = clamp(fish.fleeTimer / 1.4, 0, 1) * fish.fleeIntensity;
        targetSpeed = fish.baseSpeed * (1.0 + 2.65 * activeFlee);
        turnResponsiveness = Math.max(turnResponsiveness, 11.5);

        let fx = fish.fleeDir.x;
        let fz = fish.fleeDir.z;
        if (r > boundR * 0.74 && r > 0.001) {
          const rx = fish.pos.x / r;
          const rz = fish.pos.z / r;
          const outwardDot = fx * rx + fz * rz;
          if (outwardDot > 0) {
            const tx1 = -rz;
            const tz1 = rx;
            const sign = tx1 * fish.forward.x + tz1 * fish.forward.z >= 0 ? 1 : -1;
            fx = fx - rx * outwardDot * 1.45 + tx1 * sign * outwardDot * 0.65;
            fz = fz - rz * outwardDot * 1.45 + tz1 * sign * outwardDot * 0.65;
          }
        }
        this._steer.x += fx * 7.0 * activeFlee;
        this._steer.y += fish.fleeDir.y * 4.5 * activeFlee;
        this._steer.z += fz * 7.0 * activeFlee;

        if (fish.fleeTimer <= 0.01) {
          fish.fleeIntensity = 0;
        }
      }

      this._desired.copy(fish.forward).multiplyScalar(1.15).addScaledVector(this._steer, dt * turnResponsiveness);
      if (this._desired.lengthSq() > 0.0001) {
        this._desired.normalize();
      } else {
        this._desired.copy(fish.forward);
      }

      const crossY = fish.forward.x * this._desired.z - fish.forward.z * this._desired.x;
      const targetTurnBend = clamp(crossY * 14.0, -1.0, 1.0);
      fish.turnBend = lerp(fish.turnBend, targetTurnBend, Math.min(1, dt * 8.0));

      fish.forward.lerp(this._desired, Math.min(1, dt * turnResponsiveness)).normalize();

      const speedSmooth = fish.fleeTimer > 0 ? 9.0 : 2.3;
      fish.speed = lerp(fish.speed, targetSpeed, Math.min(1, dt * speedSmooth));

      fish.vel.copy(fish.forward).multiplyScalar(fish.speed);
      fish.pos.addScaledVector(fish.vel, dt);

      // Hard safety clamp against inner rocks + smoothed shoreline contour with inward deflection
      for (let bIdx = 0; bIdx < this.innerBoulders.length; bIdx++) {
        const b = this.innerBoulders[bIdx];
        const bx = fish.pos.x - b.x;
        const bz = fish.pos.z - b.z;
        const distB = Math.hypot(bx, bz);
        const hardR = b.collisionRadius + 0.48 * fish.scale;
        if (distB < hardR && distB > 0.001) {
          const nx = bx / distB;
          const nz = bz / distB;
          fish.pos.x = b.x + nx * hardR;
          fish.pos.z = b.z + nz * hardR;
          const intoRock = fish.forward.x * nx + fish.forward.z * nz;
          if (intoRock < 0.25) {
            fish.forward.x += nx * (0.35 - intoRock);
            fish.forward.z += nz * (0.35 - intoRock);
            fish.forward.normalize();
          }
        }
      }

      const newR = Math.hypot(fish.pos.x, fish.pos.z);
      const newBound = this._sampleSafeRadius(Math.atan2(fish.pos.z, fish.pos.x), fish.scale);
      if (newR > newBound && newR > 0.001) {
        const rx = fish.pos.x / newR;
        const rz = fish.pos.z / newR;
        fish.pos.x = rx * newBound;
        fish.pos.z = rz * newBound;
        const intoWall = fish.forward.x * rx + fish.forward.z * rz;
        if (intoWall > -0.25) {
          // Reflect heading smoothly inward so fish never slides permanently glued along bank
          fish.forward.x -= rx * (intoWall + 0.42);
          fish.forward.z -= rz * (intoWall + 0.42);
          if (fish.forward.lengthSq() < 0.001) {
            fish.forward.set(-rx, 0, -rz);
          }
          fish.forward.normalize();
          fish.wanderAngle = Math.atan2(fish.forward.z, fish.forward.x);
        }
      }

      const newBedY = getPondBedHeight(fish.pos.x, fish.pos.z);
      const hardFloor = Math.min(-0.16, newBedY + 0.18 * fish.scale);
      if (fish.pos.y < hardFloor) {
        fish.pos.y = hardFloor;
        if (fish.forward.y < 0) fish.forward.y = 0.06;
      }
      if (fish.pos.y > -0.13) {
        fish.pos.y = -0.13;
        if (fish.forward.y > 0) fish.forward.y = -0.06;
      }

      // Anti-stall recovery: if any fish lingers nearly motionless, smoothly steer back toward deep pond center
      fish.stallElapsed += dt;
      if (fish.stallElapsed >= 0.65) {
        const netDist = fish.pos.distanceTo(fish.checkPos);
        fish.checkPos.copy(fish.pos);
        fish.stallElapsed = 0;
        if (netDist < 0.16) {
          const toCenterAngle = Math.atan2(-fish.pos.z, -fish.pos.x) + (fish.id % 2 === 0 ? 0.32 : -0.32);
          fish.wanderAngle = toCenterAngle;
          fish.forward.set(Math.cos(toCenterAngle), 0, Math.sin(toCenterAngle)).normalize();
          fish.speed = Math.max(fish.speed, fish.baseSpeed);
        }
      }

      this._lookTarget.copy(fish.pos).add(fish.forward);
      this._rotMat.lookAt(this._lookTarget, fish.pos, this._up);
      this._targetQuat.setFromRotationMatrix(this._rotMat);
      fish.quat.slerp(this._targetQuat, Math.min(1, dt * 12.0));

      this._scaleVec.setScalar(fish.scale);
      this._instanceMat.compose(fish.pos, fish.quat, this._scaleVec);
      this.mesh.setMatrixAt(i, this._instanceMat);

      const speedRatio = fish.speed / fish.baseSpeed;
      const targetTailFreq = 6.4 * Math.pow(speedRatio, 1.15);
      fish.tailFreq = lerp(fish.tailFreq, targetTailFreq, Math.min(1, dt * 8.5));
      fish.swimPhase += dt * fish.tailFreq;
      fish.tailAmp = clamp(0.88 + (speedRatio - 1.0) * 0.25, 0.85, 1.65);

      const sIdx = i * 4;
      this.swimDataArray[sIdx] = fish.swimPhase;
      this.swimDataArray[sIdx + 1] = fish.tailAmp;
      this.swimDataArray[sIdx + 2] = fish.turnBend;
      this.swimDataArray[sIdx + 3] = fish.iridTint;

      fish.wakeCooldown -= dt;
      if (fish.wakeCooldown <= 0 && (fish.pos.y > -0.34 || fish.fleeTimer > 0.2)) {
        const depthFactor = clamp(1.0 - (-fish.pos.y - 0.1) / 0.35, 0.0, 1.0);
        const wakePower = (0.005 + 0.007 * (speedRatio - 1.0)) * Math.max(depthFactor, fish.fleeTimer > 0.2 ? 0.40 : 0.0);
        if (wakePower > 0.001) {
          this.waterSim.addImpulseWorld(
            fish.pos.x - fish.forward.x * 0.22 * fish.scale,
            fish.pos.z - fish.forward.z * 0.22 * fish.scale,
            0.22 * fish.scale,
            -wakePower
          );
        }
        fish.wakeCooldown = fish.fleeTimer > 0 ? 0.045 : 0.095;
      }
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    this.swimDataAttr.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.atlasTexture.dispose();
    this.scaleNormalTex.dispose();
    this.material.dispose();
  }
}