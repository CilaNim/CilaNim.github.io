import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

/**
 * InstancedMesh shader for Nishikigoi:
 * - Per-instance spine traveling-wave vertex skinning via InstancedBufferAttribute (aSwimData)
 * - Fin-specific pectoral sculling, caudal/dorsal ripple, and gentle barbel sway (aFinKind)
 * - Per-instance 4x4 texture atlas lookup via aAtlasRect
 * - Ginrin metallic micro-specular, thin-film pearlescent iridescence, fin backlight SSS, and caustics
 */
export function applyKoiShader(material, sharedWaterUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(
      shader.uniforms,
      {
        uRefractionPass: { value: 0.0 },
        uClipBelowWater: { value: 0.0 },
        uNightFactor: { value: 0.0 }
      },
      sharedWaterUniforms
    );

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aSpinePos;
        attribute float aFinFactor;
        attribute float aFinKind;  // 0=body/eye, 1=barbel, 2=caudal, 3=dorsal, 4=leftPec, 5=rightPec, 6=pelvic, 7=anal
        attribute vec4 aSwimData;  // x = swimPhase, y = tailAmp, z = turnBend, w = iridescenceTint
        attribute vec4 aAtlasRect; // xy = uv offset, zw = uv scale

        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying float vFinFactor;
        varying vec2 vBodyUv;
        varying vec4 vAtlasRect;
        varying float vIridTint;
        `
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #include <beginnormal_vertex>
        float sT = clamp(aSpinePos, 0.0, 1.0);
        float ampEnv = 0.011 + 0.148 * pow(sT, 1.62);
        float dWaveSlope = cos(aSwimData.x - sT * 5.6) * (-5.6) * ampEnv * aSwimData.y + aSwimData.z * sT * 0.38;
        objectNormal = normalize(objectNormal + vec3(0.0, 0.0, -dWaveSlope * 0.42));
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vFinFactor = aFinFactor;
        vBodyUv = uv;
        vAtlasRect = aAtlasRect;
        vIridTint = aSwimData.w;

        float headRecoil = (1.0 - smoothstep(0.0, 0.24, sT)) * 0.017;
        float bodyWave = sin(aSwimData.x - sT * 5.6) * (ampEnv + headRecoil) * aSwimData.y;
        float turnCurve = aSwimData.z * sT * sT * 0.20;

        float finOffsetX = 0.0;
        float finOffsetY = 0.0;
        float finOffsetZ = 0.0;

        if (aFinKind > 0.5 && aFinKind < 1.5) {
          // Sensory barbels: gentle fluid drag trailing from snout root
          float barbelTip = smoothstep(0.022, 0.068, length(position.xy - vec2(sign(position.x) * 0.020, -0.012)));
          finOffsetX = sin(aSwimData.x * 0.85 - 0.6) * 0.0045 * barbelTip * aSwimData.y;
          finOffsetY = cos(aSwimData.x * 0.70) * 0.0025 * barbelTip;
          finOffsetZ = -abs(sin(aSwimData.x * 0.85)) * 0.003 * barbelTip * aSwimData.y;
        } else if (aFinKind > 3.5 && aFinKind < 5.5) {
          // Left (4) & Right (5) Pectoral Fins: graceful sculling & turning feather
          float pecSide = aFinKind < 4.5 ? -1.0 : 1.0;
          float scullPhase = aSwimData.x * 0.56 + pecSide * 0.38;
          float scullTurn = clamp(1.0 - pecSide * aSwimData.z * 0.45, 0.45, 1.55);
          float fPow = pow(aFinFactor, 1.15);
          finOffsetY = sin(scullPhase) * 0.018 * fPow * scullTurn;
          finOffsetZ = -cos(scullPhase) * 0.015 * fPow * scullTurn;
          finOffsetX = pecSide * cos(scullPhase) * 0.006 * fPow;
        } else if (aFinKind > 1.5 && aFinKind < 2.5) {
          // Caudal Tail Fin: supple trailing wave + subtle lobe undulation
          finOffsetX = aFinFactor * 0.044 * sin(aSwimData.x - sT * 7.4 - 0.95) * aSwimData.y;
          finOffsetY = aFinFactor * 0.007 * sin(aSwimData.x * 0.9 - position.y * 14.0);
        } else if (aFinKind > 2.5 && aFinKind < 3.5) {
          // Dorsal Crest Fin: graceful S-ripple lagging dorsal spine
          finOffsetX = aFinFactor * 0.030 * sin(aSwimData.x - sT * 6.8 - 0.85) * aSwimData.y;
        } else if (aFinFactor > 0.001) {
          // Pelvic & Anal Fins
          finOffsetX = aFinFactor * 0.020 * sin(aSwimData.x - sT * 6.4 - 0.75) * aSwimData.y;
        }

        transformed.x += bodyWave + turnCurve + finOffsetX;
        transformed.y += finOffsetY;
        transformed.z += finOffsetZ;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 koiWp = vec4(transformed, 1.0);
        vec3 koiWn = objectNormal;
        #ifdef USE_INSTANCING
          koiWp = instanceMatrix * koiWp;
          mat3 instMat = mat3(instanceMatrix);
          koiWn /= vec3(dot(instMat[0], instMat[0]), dot(instMat[1], instMat[1]), dot(instMat[2], instMat[2]));
          koiWn = instMat * koiWn;
        #endif
        vPondWorldPos = (modelMatrix * koiWp).xyz;
        vPondWorldNormal = normalize(mat3(modelMatrix) * koiWn);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D tWater;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uTime;
        uniform float uWaterSize;
        uniform float uSimTexel;
        uniform float uFallbackMode;
        uniform float uRefractionPass;
        uniform float uClipBelowWater;

        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying float vFinFactor;
        varying vec2 vBodyUv;
        varying vec4 vAtlasRect;
        varying float vIridTint;

        ${GLSL_NOISE_AND_CAUSTICS}

        float evalGinrinCell(vec2 bodyUv, float finFactor, float iridTint, out vec2 cellLocal) {
          float rowF = (1.0 - bodyUv.y - 0.198) * 32.0 / 0.644;
          float sRow = floor(rowF);
          vec2 sGrid = vec2(bodyUv.x * 26.0 - 0.5 * mod(sRow, 2.0), rowF);
          cellLocal = fract(sGrid) - 0.5;
          float cellRnd = hash21(floor(sGrid) + vec2(iridTint * 19.0, 7.0));
          return step(0.76 - iridTint * 0.14, cellRnd)
               * step(0.18, bodyUv.y) * step(bodyUv.y, 0.78)
               * (1.0 - step(0.01, finFactor));
        }
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        if (uRefractionPass > 0.5 && vPondWorldPos.y > 0.045) {
          discard;
        }
        if (uClipBelowWater > 0.5 && vPondWorldPos.y < -0.025) {
          discard;
        }
        #ifdef USE_MAP
          vec2 atlasUv = vAtlasRect.xy + vBodyUv * vAtlasRect.zw;
          vec4 sampledDiffuseColor = texture2D(map, atlasUv);
          diffuseColor *= sampledDiffuseColor;
        #endif
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float isBodyScale = step(0.16, vBodyUv.y) * step(vBodyUv.y, 0.80) * (1.0 - step(0.01, vFinFactor));
        roughnessFactor = mix(0.18, 0.42, clamp(vFinFactor, 0.0, 1.0));
        roughnessFactor = mix(roughnessFactor, 0.14, isBodyScale * 0.35);
        `
      )
      .replace(
        '#include <metalnessmap_fragment>',
        /* glsl */ `
        #include <metalnessmap_fragment>
        vec2 ginLocalM;
        float ginMaskM = evalGinrinCell(vBodyUv, vFinFactor, vIridTint, ginLocalM);
        metalnessFactor = mix(metalnessFactor, 0.38, ginMaskM * 0.75);
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        float dayWeight = mix(1.0, 0.32, clamp(uNightFactor, 0.0, 1.0));
        reflectedLight.directDiffuse *= canopy;
        reflectedLight.directSpecular *= canopy;

        // World-space normal including 512x512 scale relief
        vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 viewW = normalize(cameraPosition - vPondWorldPos);
        vec3 sunW = normalize(uSunDir);
        float ndotv = clamp(abs(dot(wn, viewW)), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, 2.4);

        // Pearlescent thin-film iridescence on wet Koi scales
        vec3 pearlShift = mix(vec3(0.09, 0.14, 0.16), vec3(0.18, 0.13, 0.07), vIridTint);
        reflectedLight.indirectSpecular += pearlShift * rim * (1.0 - vFinFactor * 0.45) * mix(1.0, 0.48, uNightFactor);

        // Ginrin jewel-like micro-specular glitter on individual diamond scale facets
        vec2 cellLocal;
        float sGlintZone = evalGinrinCell(vBodyUv, vFinFactor, vIridTint, cellLocal);
        if (sGlintZone > 0.5) {
          vec3 halfW = normalize(sunW + viewW);
          float microSpec = pow(max(dot(wn, halfW), 0.0), 46.0);
          float diamondCenter = 1.0 - smoothstep(0.08, 0.46, abs(cellLocal.x) + abs(cellLocal.y));
          reflectedLight.directSpecular += uSunColor * microSpec * diamondCenter * 0.95 * canopy * dayWeight;
        }

        // Translucent fin subsurface scattering (backlight glow tinted by fin hue & sun color)
        if (vFinFactor > 0.001) {
          float forwardScatter = pow(clamp(dot(viewW, -sunW + wn * 0.30), 0.0, 1.0), 2.2);
          float wrapLight = max(0.0, dot(wn, sunW) * 0.5 + 0.5);
          vec3 sssTint = mix(vec3(1.0), uSunColor, 0.52);
          float sssPower = (0.24 + 0.52 * forwardScatter + 0.14 * wrapLight + rim * 0.18) * dayWeight;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * sssTint * vFinFactor * sssPower * canopy;
        }

        // Crisp animated water caustics across submerged bodies
        if (vPondWorldPos.y < 0.0) {
          float caustics = computeWaterCaustics(
            vPondWorldPos,
            uSunDir,
            uTime,
            tWater,
            uWaterSize,
            uSimTexel,
            uFallbackMode
          );
          float backFacing = smoothstep(-0.14, 0.76, wn.y);
          reflectedLight.directDiffuse += uSunColor * caustics * 0.80 * backFacing * canopy * dayWeight;
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'koi-fish-instanced-v3';
}
