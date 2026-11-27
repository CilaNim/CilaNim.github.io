import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

export function applyRockShader(material, sharedUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aRockSeed;
        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        varying float vRockSeed;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vRockSeed = aRockSeed;

        vec4 pondWorld = vec4(transformed, 1.0);
        vec3 pondNorm = objectNormal;
        #ifdef USE_INSTANCING
          pondWorld = instanceMatrix * pondWorld;
          mat3 instMat = mat3(instanceMatrix);
          pondNorm /= vec3(dot(instMat[0], instMat[0]), dot(instMat[1], instMat[1]), dot(instMat[2], instMat[2]));
          pondNorm = instMat * pondNorm;
        #endif
        vPondWorldPos = (modelMatrix * pondWorld).xyz;
        vPondWorldNormal = normalize(mat3(modelMatrix) * pondNorm);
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
        varying float vRockSeed;

        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (uRefractionPass > 0.5 && vPondWorldPos.y > 0.045) {
          discard;
        }
        if (uClipBelowWater > 0.5 && vPondWorldPos.y < -0.025) {
          discard;
        }

        vec3 wp = vPondWorldPos;
        vec3 wn = normalize(vPondWorldNormal);

        float seedShift = vRockSeed * 0.173;
        vec4 rockSample1 = texture2D(tNoiseAtlas, wp.xz * 0.34 + vec2(wp.y * 0.27, seedShift));
        vec4 rockSample2 = texture2D(tNoiseAtlas, wp.xz * 1.15 - vec2(seedShift * 0.5, wp.y * 0.65));
        float grain1 = rockSample1.b;
        float grain2 = rockSample2.b;
        float crystal = rockSample2.a;
        float veinSignal = abs(rockSample1.a - 0.5);
        float creviceDark = 1.0 - smoothstep(0.0, 0.06, veinSignal) * 0.32;

        vec3 darkBasalt = mix(vec3(0.17, 0.18, 0.19), vec3(0.22, 0.19, 0.17), fract(vRockSeed * 3.17));
        vec3 warmGranite = mix(vec3(0.34, 0.32, 0.28), vec3(0.41, 0.35, 0.29), fract(vRockSeed * 5.41));
        vec3 quartzFleck = vec3(0.56, 0.53, 0.47);
        vec3 lichenSpot = vec3(0.46, 0.48, 0.34);

        vec3 stoneColor = mix(darkBasalt, warmGranite, smoothstep(0.24, 0.78, grain1 * 0.65 + grain2 * 0.35));
        stoneColor = mix(stoneColor, quartzFleck, smoothstep(0.78, 0.95, crystal) * 0.44);
        stoneColor *= (0.84 + 0.30 * grain2) * creviceDark;

        float lichenMask = smoothstep(0.14, 0.32, wp.y) * smoothstep(0.2, 0.6, wn.y)
                         * smoothstep(0.72, 0.88, rockSample2.b);
        stoneColor = mix(stoneColor, lichenSpot, lichenMask * 0.40);

        // Velvety moss on sunlit upper stone faces using LUT noise
        float mossSlope = smoothstep(0.35, 0.74, wn.y);
        float aboveWater = smoothstep(0.05, 0.20, wp.y);
        float mossMask = mossSlope * aboveWater * smoothstep(0.38, 0.64, grain1 * 0.72 + crystal * 0.28);

        vec3 mossDark = vec3(0.11, 0.19, 0.07);
        vec3 mossBright = vec3(0.27, 0.38, 0.13);
        vec3 mossColor = mix(mossDark, mossBright, crystal);
        stoneColor = mix(stoneColor, mossColor, mossMask);

        float wetZone = smoothstep(-0.18, -0.02, wp.y) * (1.0 - smoothstep(0.03, 0.17, wp.y));
        float submergedTint = smoothstep(0.02, -0.15, wp.y);
        stoneColor *= mix(1.0, 0.52, max(wetZone, submergedTint * 0.65));

        diffuseColor.rgb = stoneColor;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        vec3 wpR = vPondWorldPos;
        vec3 wnR = normalize(vPondWorldNormal);
        float mossNoise = texture2D(tNoiseAtlas, wpR.xz * 0.34 + vec2(wpR.y * 0.27, vRockSeed * 0.173)).b;
        float mossR = smoothstep(0.35, 0.74, wnR.y) * smoothstep(0.05, 0.20, wpR.y)
                    * smoothstep(0.38, 0.64, mossNoise);
        float wetR = smoothstep(-0.18, -0.01, wpR.y) * (1.0 - smoothstep(0.03, 0.17, wpR.y));
        roughnessFactor = mix(0.74, 0.95, mossR);
        roughnessFactor = mix(roughnessFactor, 0.15, wetR);
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        float canopy = computeCanopyLight(vPondWorldPos.xz, uTime);
        reflectedLight.directDiffuse *= canopy;
        reflectedLight.directSpecular *= canopy;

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
          float topCatch = smoothstep(-0.1, 0.8, normalize(vPondWorldNormal).y);
          reflectedLight.directDiffuse += uSunColor * caustics * (0.45 + 0.55 * topCatch) * canopy;
        }
        `
      );
  };
  material.customProgramCacheKey = () => 'pond-rock-fast-v4';
}