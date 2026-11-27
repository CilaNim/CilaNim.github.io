import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

/**
 * InstancedMesh shader for Nishikigoi:
 * - Per-instance spine traveling-wave vertex skinning via InstancedBufferAttribute (aSwimData)
 * - Per-instance 4x4 texture atlas lookup via aAtlasRect
 * - Thin-film iridescent pearlescent scale shimmer + underwater caustics + canopy light
 */
export function applyKoiShader(material, sharedWaterUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedWaterUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aSpinePos;
        attribute float aFinFactor;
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
        float ampEnv = 0.012 + 0.145 * pow(sT, 1.65);
        float dWaveSlope = cos(aSwimData.x - sT * 5.6) * (-5.6) * ampEnv * aSwimData.y + aSwimData.z * sT * 0.36;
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

        float headRecoil = (1.0 - smoothstep(0.0, 0.24, sT)) * 0.018;
        float bodyWave = sin(aSwimData.x - sT * 5.6) * (ampEnv + headRecoil) * aSwimData.y;
        float finLag = aFinFactor * 0.036 * sin(aSwimData.x - sT * 7.2 - 0.9) * aSwimData.y;
        float turnCurve = aSwimData.z * sT * sT * 0.19;
        transformed.x += bodyWave + finLag + turnCurve;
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

        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying float vFinFactor;
        varying vec2 vBodyUv;
        varying vec4 vAtlasRect;
        varying float vIridTint;

        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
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
        roughnessFactor = mix(0.20, 0.40, clamp(vFinFactor, 0.0, 1.0));
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        reflectedLight.directDiffuse *= canopy;
        reflectedLight.directSpecular *= canopy;

        // Subtle pearlescent iridescence on wet Koi scales + translucent fin glow
        vec3 wn = normalize(vPondWorldNormal);
        vec3 viewW = normalize(cameraPosition - vPondWorldPos);
        float ndotv = clamp(abs(dot(wn, viewW)), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, 2.6);
        vec3 pearlShift = mix(vec3(0.10, 0.13, 0.14), vec3(0.16, 0.12, 0.07), vIridTint);
        reflectedLight.indirectSpecular += pearlShift * rim * (1.0 - vFinFactor * 0.45);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vFinFactor * 0.24 * canopy;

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
          float backFacing = smoothstep(-0.1, 0.78, wn.y);
          reflectedLight.directDiffuse += uSunColor * caustics * 0.75 * backFacing * canopy;
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'koi-fish-instanced-v2';
}