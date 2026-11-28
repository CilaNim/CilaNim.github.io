import * as THREE from 'three';
import { TERRAIN_SIZE, getPondBedHeight } from '../utils/pondMath.js';
import {
  applyPondBedShader,
  pondBedBakeVertexShader,
  pondBedBakeFragmentShader
} from '../shaders/pondBedShaders.js';

export class PondBed {
  constructor(renderer, sharedWaterUniforms, deviceProfile) {
    const segments = deviceProfile ? deviceProfile.terrainSegments : 144;
    const bakeSize = deviceProfile ? deviceProfile.bedBakeSize : 2048;

    const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getPondBedHeight(x, z));
    }
    geometry.computeVertexNormals();

    // One-time GPU bake of static procedural pebbles, sand, silt, moss, and bump height
    this.bakedTarget = new THREE.WebGLRenderTarget(bakeSize, bakeSize, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      generateMipmaps: true,
      depthBuffer: false,
      stencilBuffer: false
    });
    this.bakedTarget.texture.colorSpace = THREE.NoColorSpace;
    this.bakedTarget.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);

    const bakeMat = new THREE.ShaderMaterial({
      vertexShader: pondBedBakeVertexShader,
      fragmentShader: pondBedBakeFragmentShader,
      uniforms: {
        uTerrainSize: { value: TERRAIN_SIZE }
      },
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false
    });

    const bakeScene = new THREE.Scene();
    const bakeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bakeMesh = new THREE.Mesh(geometry, bakeMat);
    bakeMesh.frustumCulled = false;
    bakeScene.add(bakeMesh);

    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.bakedTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(bakeScene, bakeCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);

    bakeScene.remove(bakeMesh);
    bakeMat.dispose();

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02
    });
    applyPondBedShader(this.material, sharedWaterUniforms, this.bakedTarget.texture, TERRAIN_SIZE);

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 0;
  }

  dispose() {
    this.bakedTarget.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
