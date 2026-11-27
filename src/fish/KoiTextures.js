import * as THREE from 'three';
import { createRng } from '../utils/pondMath.js';

const TILE_SIZE = 512;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 4;
const ATLAS_SIZE = TILE_SIZE * ATLAS_COLS; // 2048x2048

function drawOrganicPatch(ctx, cx, cy, rx, ry, color, rng, lobes = 12) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const points = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const wobble = 0.68 + rng() * 0.62;
    points.push({
      x: cx + Math.cos(a) * rx * wobble,
      y: cy + Math.sin(a) * ry * wobble
    });
  }
  const len = points.length;
  ctx.moveTo((points[len - 1].x + points[0].x) * 0.5, (points[len - 1].y + points[0].y) * 0.5);
  for (let i = 0; i < len; i++) {
    const next = points[(i + 1) % len];
    ctx.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + next.x) * 0.5, (points[i].y + next.y) * 0.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawScaleLattice(ctx, size, bodyEndY, isGold = false) {
  ctx.save();
  const rows = 28;
  const cols = 22;
  const startY = size * 0.21;
  const spanY = bodyEndY - startY;
  const cellH = spanY / rows;
  const cellW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y = startY + r * cellH;
    const vNorm = r / rows;
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const x = c * cellW + offset;
      const uNorm = Math.abs(x / size - 0.5) * 2.0;
      const visibility = (1.0 - Math.pow(uNorm, 2.2)) * (0.65 + 0.35 * (1.0 - vNorm));
      if (visibility < 0.08) continue;

      ctx.beginPath();
      ctx.arc(x, y, cellW * 0.48, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = isGold
        ? `rgba(115, 62, 8, ${0.22 * visibility})`
        : `rgba(28, 26, 24, ${0.14 * visibility})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y - 1.2, cellW * 0.42, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.strokeStyle = `rgba(255, 250, 238, ${(isGold ? 0.34 : 0.20) * visibility})`;
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEyesAndDetails(ctx, size) {
  const eyeY = size * 0.088;
  const leftX = size * 0.305;
  const rightX = size * 0.695;
  const r = size * 0.022;

  for (const ex of [leftX, rightX]) {
    ctx.fillStyle = '#c9b48a';
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 1.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#101114';
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(ex - r * 0.25, eyeY - r * 0.28, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(40, 32, 26, 0.22)';
  ctx.lineWidth = 2.0;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(size * 0.5 + sign * size * 0.14, size * 0.19, size * 0.08, sign > 0 ? 1.8 : 0.8, sign > 0 ? 2.6 : 1.4);
    ctx.stroke();
  }
}

function paintKoiTile(ctx, variety, seed) {
  const rng = createRng(seed);
  const bodyEndY = TILE_SIZE * 0.85;
  const hiRed = rng() > 0.45 ? '#c9381e' : '#d64724';
  const sumiBlack = '#1c1e22';
  const shiroWhite = '#f1ece0';
  const goldBase = rng() > 0.5 ? '#dfb047' : '#d98c2e';

  if (variety === 'ogon') {
    const grad = ctx.createLinearGradient(0, 0, TILE_SIZE, 0);
    grad.addColorStop(0.0, '#efe1b4');
    grad.addColorStop(0.25, goldBase);
    grad.addColorStop(0.5, '#e8bf57');
    grad.addColorStop(0.75, goldBase);
    grad.addColorStop(1.0, '#efe1b4');
    ctx.fillStyle = grad;
  } else if (variety === 'showa') {
    ctx.fillStyle = sumiBlack;
  } else {
    ctx.fillStyle = shiroWhite;
  }
  ctx.fillRect(0, 0, TILE_SIZE, bodyEndY);

  if (variety === 'kohaku') {
    const patchCount = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < patchCount; i++) {
      const cy = TILE_SIZE * (0.09 + (i / patchCount) * 0.64 + (rng() - 0.5) * 0.06);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.14);
      drawOrganicPatch(ctx, cx, cy, TILE_SIZE * (0.14 + rng() * 0.14), TILE_SIZE * (0.075 + rng() * 0.085), hiRed, rng, 14);
    }
  } else if (variety === 'sanke') {
    const redCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < redCount; i++) {
      const cy = TILE_SIZE * (0.11 + (i / redCount) * 0.62);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.12);
      drawOrganicPatch(ctx, cx, cy, TILE_SIZE * (0.13 + rng() * 0.11), TILE_SIZE * (0.08 + rng() * 0.07), hiRed, rng, 13);
    }
    const blackCount = 3 + Math.floor(rng() * 4);
    for (let i = 0; i < blackCount; i++) {
      const cy = TILE_SIZE * (0.18 + rng() * 0.58);
      const cx = TILE_SIZE * (0.34 + rng() * 0.32);
      drawOrganicPatch(ctx, cx, cy, TILE_SIZE * (0.038 + rng() * 0.045), TILE_SIZE * (0.032 + rng() * 0.042), sumiBlack, rng, 10);
    }
  } else if (variety === 'showa') {
    const whiteCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < whiteCount; i++) {
      const cy = TILE_SIZE * (0.15 + i * 0.28 + rng() * 0.08);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.18);
      drawOrganicPatch(ctx, cx, cy, TILE_SIZE * (0.19 + rng() * 0.12), TILE_SIZE * (0.09 + rng() * 0.06), shiroWhite, rng, 14);
    }
    const redCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < redCount; i++) {
      const cy = TILE_SIZE * (0.10 + i * 0.29 + rng() * 0.1);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.16);
      drawOrganicPatch(ctx, cx, cy, TILE_SIZE * (0.14 + rng() * 0.1), TILE_SIZE * (0.075 + rng() * 0.055), hiRed, rng, 12);
    }
  } else if (variety === 'ogon') {
    const dorsalGrad = ctx.createLinearGradient(TILE_SIZE * 0.25, 0, TILE_SIZE * 0.75, 0);
    dorsalGrad.addColorStop(0.0, 'rgba(180, 110, 20, 0.0)');
    dorsalGrad.addColorStop(0.5, 'rgba(195, 115, 22, 0.24)');
    dorsalGrad.addColorStop(1.0, 'rgba(180, 110, 20, 0.0)');
    ctx.fillStyle = dorsalGrad;
    ctx.fillRect(0, 0, TILE_SIZE, bodyEndY);
  }

  const leftBelly = ctx.createLinearGradient(0, 0, TILE_SIZE * 0.22, 0);
  leftBelly.addColorStop(0, 'rgba(244, 240, 230, 0.85)');
  leftBelly.addColorStop(1, 'rgba(244, 240, 230, 0.0)');
  ctx.fillStyle = leftBelly;
  ctx.fillRect(0, 0, TILE_SIZE * 0.22, bodyEndY);

  const rightBelly = ctx.createLinearGradient(TILE_SIZE * 0.78, 0, TILE_SIZE, 0);
  rightBelly.addColorStop(0, 'rgba(244, 240, 230, 0.0)');
  rightBelly.addColorStop(1, 'rgba(244, 240, 230, 0.85)');
  ctx.fillStyle = rightBelly;
  ctx.fillRect(TILE_SIZE * 0.78, 0, TILE_SIZE * 0.22, bodyEndY);

  drawScaleLattice(ctx, TILE_SIZE, bodyEndY, variety === 'ogon');
  drawEyesAndDetails(ctx, TILE_SIZE);

  const finGrad = ctx.createLinearGradient(0, bodyEndY, 0, TILE_SIZE);
  if (variety === 'ogon') {
    finGrad.addColorStop(0, '#dfb556');
    finGrad.addColorStop(1, '#f3dfab');
  } else if (variety === 'showa') {
    finGrad.addColorStop(0, '#36373b');
    finGrad.addColorStop(0.45, '#b8b5ad');
    finGrad.addColorStop(1, '#ebe7dd');
  } else {
    finGrad.addColorStop(0, '#e8e0cf');
    finGrad.addColorStop(0.55, '#f2eee4');
    finGrad.addColorStop(1, '#f8f5ee');
  }
  ctx.fillStyle = finGrad;
  ctx.fillRect(0, bodyEndY, TILE_SIZE, TILE_SIZE - bodyEndY);

  const rayCount = 34;
  ctx.strokeStyle = variety === 'ogon' ? 'rgba(170, 118, 35, 0.25)' : 'rgba(130, 120, 108, 0.22)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i <= rayCount; i++) {
    const x = (i / rayCount) * TILE_SIZE;
    ctx.beginPath();
    ctx.moveTo(x, bodyEndY);
    ctx.lineTo(x, TILE_SIZE);
    ctx.stroke();
  }
}

/**
 * Generates a single 2048x2048 texture atlas containing 16 unique Nishikigoi patterns
 * (Kohaku, Sanke, Ogon, Showa) for single-draw-call InstancedMesh rendering.
 */
export function createKoiAtlasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');

  const varieties = ['kohaku', 'sanke', 'ogon', 'showa'];
  const rects = [];
  const pad = 2.0 / ATLAS_SIZE;

  for (let row = 0; row < ATLAS_ROWS; row++) {
    for (let col = 0; col < ATLAS_COLS; col++) {
      const idx = row * ATLAS_COLS + col;
      const variety = varieties[(col + row) % varieties.length];
      const ox = col * TILE_SIZE;
      const oy = row * TILE_SIZE;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, TILE_SIZE, TILE_SIZE);
      ctx.clip();
      ctx.translate(ox, oy);
      paintKoiTile(ctx, variety, 1200 + idx * 193);
      ctx.restore();

      rects.push(
        new THREE.Vector4(
          col / ATLAS_COLS + pad,
          (ATLAS_ROWS - 1 - row) / ATLAS_ROWS + pad,
          1 / ATLAS_COLS - 2 * pad,
          1 / ATLAS_ROWS - 2 * pad
        )
      );
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, rects };
}

export function createSharedScaleNormalTexture() {
  const size = 256;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d');

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const rows = 28;
  const cols = 22;
  const startY = size * 0.21;
  const bodyEndY = size * 0.84;
  const cellH = (bodyEndY - startY) / rows;
  const cellW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y = startY + r * cellH;
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const x = c * cellW + offset;
      const grad = hCtx.createRadialGradient(x, y - cellH * 0.2, 0.5, x, y, cellW * 0.55);
      grad.addColorStop(0.0, 'rgba(235, 235, 235, 0.72)');
      grad.addColorStop(0.75, 'rgba(170, 170, 170, 0.55)');
      grad.addColorStop(1.0, 'rgba(85, 85, 85, 0.65)');
      hCtx.fillStyle = grad;
      hCtx.beginPath();
      hCtx.arc(x, y, cellW * 0.52, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const out = nImg.data;

  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = Math.max(0, y - 1);
      const yp = Math.min(size - 1, y + 1);

      const hL = hData[(y * size + xm) * 4] / 255;
      const hR = hData[(y * size + xp) * 4] / 255;
      const hU = hData[(ym * size + x) * 4] / 255;
      const hD = hData[(yp * size + x) * 4] / 255;

      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(normalCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}