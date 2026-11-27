import * as THREE from 'three';
import { applyKoiShader } from '../shaders/koiShaders.js';

/**
 * Shared PBR MeshPhysicalMaterial for the entire instanced Koi school
 * featuring thin-film pearlescent iridescence, wet mucus clearcoat, and scale normal mapping.
 */
export function createKoiMaterial(atlasTexture, scaleNormalTexture, sharedWaterUniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    map: atlasTexture,
    normalMap: scaleNormalTexture,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
    iridescence: 0.34,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [140, 420],
    envMapIntensity: 1.15
  });

  applyKoiShader(material, sharedWaterUniforms);
  return material;
}