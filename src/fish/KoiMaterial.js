import * as THREE from 'three';
import { applyKoiShader } from '../shaders/koiShaders.js';

/**
 * Shared PBR MeshPhysicalMaterial for the entire instanced Koi school
 * featuring thin-film pearlescent iridescence, wet mucus clearcoat, and 512x512 scale normal mapping.
 */
export function createKoiMaterial(atlasTexture, scaleNormalTexture, sharedWaterUniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    map: atlasTexture,
    normalMap: scaleNormalTexture,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughness: 0.20,
    metalness: 0.08,
    ior: 1.38,
    specularIntensity: 0.92,
    clearcoat: 0.62,
    clearcoatRoughness: 0.14,
    iridescence: 0.42,
    iridescenceIOR: 1.37,
    iridescenceThicknessRange: [150, 460],
    envMapIntensity: 1.2
  });

  applyKoiShader(material, sharedWaterUniforms);
  return material;
}
