import * as THREE from 'three';

/**
 * Tests whether a WebGLRenderTarget configuration is complete on the active GPU driver.
 */
export function testRenderTargetSupport(renderer, type, samples = 0) {
  const gl = renderer.getContext();
  let rt = null;
  try {
    rt = new THREE.WebGLRenderTarget(2, 2, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      samples
    });
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    renderer.setRenderTarget(prevTarget);
    return status === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    return false;
  } finally {
    if (rt) rt.dispose();
  }
}

/**
 * Probes WebGL float/half-float texture & FBO renderability extensions.
 * Performs a real 2x2 FBO completeness check so unsupported drivers trigger CPU heightfield fallback.
 */
export function detectGPGPUCapabilities(renderer) {
  const gl = renderer.getContext();
  const isWebGL2 = renderer.capabilities.isWebGL2;

  const hasColorBufferFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));
  const hasColorBufferHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
  const hasOESFloat = isWebGL2 || Boolean(gl.getExtension('OES_texture_float'));
  const hasOESHalfFloat = isWebGL2 || Boolean(gl.getExtension('OES_texture_half_float'));
  const hasFloatLinear = Boolean(gl.getExtension('OES_texture_float_linear'));
  const hasHalfFloatLinear = isWebGL2 || Boolean(gl.getExtension('OES_texture_half_float_linear'));

  const supportsHalfFloatFBO =
    hasOESHalfFloat &&
    (isWebGL2 || hasColorBufferHalfFloat || hasColorBufferFloat) &&
    testRenderTargetSupport(renderer, THREE.HalfFloatType, 0);

  const supportsFloatFBO =
    hasOESFloat &&
    (hasColorBufferFloat || !isWebGL2) &&
    testRenderTargetSupport(renderer, THREE.FloatType, 0);

  let preferredSimType = null;
  if (supportsHalfFloatFBO && hasHalfFloatLinear) {
    preferredSimType = THREE.HalfFloatType;
  } else if (supportsFloatFBO && hasFloatLinear) {
    preferredSimType = THREE.FloatType;
  } else if (supportsHalfFloatFBO) {
    preferredSimType = THREE.HalfFloatType;
  } else if (supportsFloatFBO) {
    preferredSimType = THREE.FloatType;
  }

  return {
    isWebGL2,
    hasColorBufferFloat,
    hasColorBufferHalfFloat,
    hasOESFloat,
    hasOESHalfFloat,
    hasFloatLinear,
    hasHalfFloatLinear,
    supportsHalfFloatFBO,
    supportsFloatFBO,
    preferredSimType,
    fallbackRequired: preferredSimType === null
  };
}