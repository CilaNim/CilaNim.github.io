import { GLSL_NOISE_AND_CAUSTICS } from './commonNoise.js';

export function applyForestFoliageShader(material, sharedUniforms, isFern = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 fBase = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fBase = instanceMatrix * fBase;
        #endif
        vec4 fWp = modelMatrix * fBase;
        float swayAmp = ${isFern ? '0.045' : '0.075'} * clamp(position.y * 0.6 + 0.3, 0.0, 1.2);
        float gust = sin(uTime * 1.15 + fWp.x * 0.55 + fWp.z * 0.45)
                   + 0.45 * cos(uTime * 2.1 + fWp.z * 1.3);
        transformed.x += gust * swayAmp;
        transformed.z += gust * swayAmp * 0.55;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 fWorld = vec4(transformed, 1.0);
        vec3 fNorm = objectNormal;
        #ifdef USE_INSTANCING
          fWorld = instanceMatrix * fWorld;
          mat3 fMat = mat3(instanceMatrix);
          fNorm /= vec3(dot(fMat[0], fMat[0]), dot(fMat[1], fMat[1]), dot(fMat[2], fMat[2]));
          fNorm = fMat * fNorm;
        #endif
        vPondWorldPos = (modelMatrix * fWorld).xyz;
        vPondWorldNormal = normalize(mat3(modelMatrix) * fNorm);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vPondWorldPos;
        varying vec3 vPondWorldNormal;
        `
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        // Subsurface sunlit foliage translucency
        vec3 viewW = normalize(cameraPosition - vPondWorldPos);
        vec3 sunW = normalize(uSunDir);
        vec3 normW = normalize(vPondWorldNormal);
        float forwardScatter = pow(clamp(dot(viewW, -sunW + normW * 0.35), 0.0, 1.0), 2.5);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunColor * forwardScatter * ${isFern ? '0.28' : '0.22'};
        `
      );
  };
  material.customProgramCacheKey = () => (isFern ? 'forest-fern-v1' : 'forest-canopy-v1');
}

export function applyForestSkirtShader(material, sharedUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vPondWorldPos;
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vPondWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uRefractionPass;
        uniform float uClipBelowWater;
        varying vec3 vPondWorldPos;

        ${GLSL_NOISE_AND_CAUSTICS}
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        if (abs(vPondWorldPos.x) < 9.96 && abs(vPondWorldPos.z) < 9.96) {
          discard;
        }
        if (uRefractionPass > 0.5 || uClipBelowWater > 0.5) {
          if (vPondWorldPos.y < -0.025) discard;
        }
        vec2 xz = vPondWorldPos.xz;
        float macro = texture2D(tNoiseAtlas, xz * 0.048).b;
        float fine = texture2D(tNoiseAtlas, xz * 0.28 + 0.37).b;
        vec3 humus = mix(vec3(0.14, 0.12, 0.08), vec3(0.20, 0.17, 0.11), fine);
        vec3 moss = mix(vec3(0.13, 0.21, 0.09), vec3(0.22, 0.31, 0.13), macro * 0.65 + fine * 0.35);
        float mossCover = smoothstep(0.32, 0.68, macro * 0.6 + fine * 0.4);
        diffuseColor.rgb = mix(humus, moss, mossCover);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        float skirtBump = texture2D(tNoiseAtlas, vPondWorldPos.xz * 0.52).b;
        vec3 vSigmaX = normalize(dFdx(-vViewPosition));
        vec3 vSigmaY = normalize(dFdy(-vViewPosition));
        vec3 r1 = cross(vSigmaY, normal);
        vec3 r2 = cross(normal, vSigmaX);
        float fDet = dot(vSigmaX, r1) * faceDirection;
        vec3 vGrad = sign(fDet) * (dFdx(skirtBump) * r1 + dFdy(skirtBump) * r2);
        normal = normalize(abs(fDet) * normal - vGrad * 0.34);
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
  material.customProgramCacheKey = () => 'forest-skirt-v1';
}