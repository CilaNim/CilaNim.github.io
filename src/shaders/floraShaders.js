import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

/**
 * Instanced buoyant shader for lily pads & lotus blossoms:
 * Reads per-instance aPadData (centerX, centerZ, radius, seed) and samples tWater
 * for live vertical lift and pitch/roll wave tilting + botanical Subsurface Scattering (SSS).
 */
export function applyBuoyantFloraShader(material, sharedUniforms, floraUniforms, isPetal = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, floraUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute vec4 aPadData; // xy = world center XZ, z = pad radius, w = seed

        uniform sampler2D tWater;
        uniform float uWaterSize;
        uniform float uHeightScale;
        uniform float uFallbackMode;
        uniform float uTime;

        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying vec2 vFloraUv;
        varying vec3 vFloraLocal;
        varying float vPadSeed;

        float readFloraWaterH(vec2 uv) {
          vec4 tex = texture2D(tWater, clamp(uv, 0.002, 0.998));
          return uFallbackMode > 0.5 ? (tex.r - 0.5) * 0.70 : tex.r;
        }
        `
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #include <beginnormal_vertex>
        vec2 cUvN = vec2(aPadData.x / uWaterSize + 0.5, 0.5 - aPadData.y / uWaterSize);
        float spanWorld = max(aPadData.z * 0.72, 0.24);
        float stepUvN = spanWorld / uWaterSize;
        float hLN = readFloraWaterH(cUvN - vec2(stepUvN, 0.0));
        float hRN = readFloraWaterH(cUvN + vec2(stepUvN, 0.0));
        float hDN = readFloraWaterH(cUvN - vec2(0.0, stepUvN));
        float hUN = readFloraWaterH(cUvN + vec2(0.0, stepUvN));

        float twoSpan = 2.0 * spanWorld;
        float slopeX = ((hRN - hLN) / twoSpan) * uHeightScale;
        float slopeZ = ((hDN - hUN) / twoSpan) * uHeightScale;

        mat3 instRotMat = mat3(1.0);
        #ifdef USE_INSTANCING
          instRotMat = mat3(
            normalize(instanceMatrix[0].xyz),
            normalize(instanceMatrix[1].xyz),
            normalize(instanceMatrix[2].xyz)
          );
        #endif
        vec3 worldSlope = vec3(-slopeX, 0.0, -slopeZ);
        vec3 localSlope = transpose(mat3(modelMatrix) * instRotMat) * worldSlope;
        objectNormal = normalize(objectNormal + localSlope * 0.92);
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vFloraUv = uv;
        vFloraLocal = position;
        vPadSeed = aPadData.w;

        vec2 cUv = vec2(aPadData.x / uWaterSize + 0.5, 0.5 - aPadData.y / uWaterSize);
        float hC = readFloraWaterH(cUv) * uHeightScale;

        vec4 worldPre = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          worldPre = instanceMatrix * worldPre;
        #endif
        worldPre = modelMatrix * worldPre;

        float dx = worldPre.x - aPadData.x;
        float dz = worldPre.z - aPadData.y;
        float tiltY = (dx * slopeX + dz * slopeZ) * 0.96;
        float idleBob = sin(uTime * 1.15 + aPadData.w * 6.28) * 0.004;
        // Scale Y of instanceMatrix is kept at 1.0 so local Y displacement equals world Y meters
        transformed.y += hC + tiltY + idleBob;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 pondWp = vec4(transformed, 1.0);
        vec3 pondWn = objectNormal;
        #ifdef USE_INSTANCING
          pondWp = instanceMatrix * pondWp;
          mat3 iMat = mat3(instanceMatrix);
          pondWn /= vec3(dot(iMat[0], iMat[0]), dot(iMat[1], iMat[1]), dot(iMat[2], iMat[2]));
          pondWn = iMat * pondWn;
        #endif
        vPondWorldPos = (modelMatrix * pondWp).xyz;
        vPondWorldNormal = normalize(mat3(modelMatrix) * pondWn);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;

        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying vec2 vFloraUv;
        varying vec3 vFloraLocal;
        varying float vPadSeed;

        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <color_fragment>',
        isPetal
          ? /* glsl */ `
        #include <color_fragment>
        float petalT = clamp(vFloraUv.y, 0.0, 1.0);
        float rib = sin(vFloraUv.x * 3.14159 * 10.0) * 0.5 + 0.5;
        vec3 baseCream = vec3(0.89, 0.87, 0.78);
        vec3 midBlush = mix(vec3(0.92, 0.83, 0.84), vec3(0.93, 0.90, 0.82), step(0.55, fract(vPadSeed * 13.7)));
        vec3 tipRose = mix(vec3(0.84, 0.56, 0.62), vec3(0.95, 0.88, 0.82), step(0.55, fract(vPadSeed * 13.7)));
        vec3 petalCol = mix(baseCream, midBlush, smoothstep(0.15, 0.65, petalT));
        petalCol = mix(petalCol, tipRose, smoothstep(0.6, 1.0, petalT));
        petalCol *= 0.95 + 0.06 * rib;
        diffuseColor.rgb *= petalCol;
        `
          : /* glsl */ `
        #include <color_fragment>
        float rNorm = clamp(vFloraUv.x, 0.0, 1.0);
        float angle = vFloraUv.y * 6.2831853;
        float mottle = texture2D(tNoiseAtlas, vFloraLocal.xz * 0.45 + vPadSeed * 0.17).b;

        float veinPhase = abs(sin(angle * 8.0 + sin(rNorm * 5.0) * 0.25));
        float vein = pow(1.0 - veinPhase, 12.0) * smoothstep(0.05, 0.25, rNorm) * (1.0 - smoothstep(0.75, 0.98, rNorm));

        vec3 innerLeaf = vec3(0.20, 0.36, 0.14);
        vec3 outerLeaf = vec3(0.15, 0.28, 0.11);
        vec3 veinCol = vec3(0.32, 0.47, 0.19);
        vec3 rimBronze = vec3(0.34, 0.22, 0.14);

        vec3 leafCol = mix(innerLeaf, outerLeaf, smoothstep(0.2, 0.92, rNorm));
        leafCol *= 0.82 + 0.34 * mottle;
        leafCol = mix(leafCol, veinCol, vein * 0.55);
        leafCol = mix(leafCol, rimBronze, smoothstep(0.86, 1.0, rNorm) * (0.45 + 0.35 * mottle));

        diffuseColor.rgb = leafCol;
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        reflectedLight.directDiffuse *= canopy;
        reflectedLight.directSpecular *= canopy;

        // Botanical Subsurface Scattering (SSS) for translucent leaves & lotus petals
        vec3 viewW = normalize(cameraPosition - vPondWorldPos);
        vec3 sunW = normalize(uSunDir);
        vec3 normW = normalize(vPondWorldNormal);
        float forwardScatter = pow(clamp(dot(viewW, -sunW + normW * 0.35), 0.0, 1.0), 2.4);
        float wrap = max(0.0, dot(normW, sunW) * 0.5 + 0.5);
        vec3 sssColor = ${isPetal ? 'vec3(1.0, 0.72, 0.78)' : 'vec3(0.46, 0.78, 0.22)'};
        float sssPower = ${isPetal ? '0.48' : '0.32'};
        reflectedLight.indirectDiffuse += diffuseColor.rgb * sssColor * (forwardScatter * sssPower + wrap * 0.14) * uSunColor * canopy;
        `
      );
  };
  material.customProgramCacheKey = () => (isPetal ? 'lotus-petal-instanced-v2' : 'lily-pad-instanced-v2');
}

export function applyReedShader(material, sharedUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec3 vPondWorldPos;
        varying float vReedHeight;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vReedHeight = clamp(uv.y, 0.0, 1.0);
        vec4 instBase = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          instBase = instanceMatrix * instBase;
        #endif
        vec4 worldPosBase = modelMatrix * instBase;
        float sway = sin(uTime * 1.45 + worldPosBase.x * 1.3 + worldPosBase.z * 0.9) * 0.09
                   + sin(uTime * 2.3 + worldPosBase.z * 2.1) * 0.03;
        transformed.x += sway * vReedHeight * vReedHeight;
        transformed.z += sway * 0.6 * vReedHeight * vReedHeight;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 reedWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          reedWp = instanceMatrix * reedWp;
        #endif
        vPondWorldPos = (modelMatrix * reedWp).xyz;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec3 vPondWorldPos;
        varying float vReedHeight;
        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 baseCol = vec3(0.14, 0.20, 0.09);
        vec3 tipCol = vec3(0.32, 0.41, 0.16);
        diffuseColor.rgb = mix(baseCol, tipCol, smoothstep(0.0, 0.9, vReedHeight));
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        reflectedLight.directDiffuse *= canopy;
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-reed-instanced-v2';
}