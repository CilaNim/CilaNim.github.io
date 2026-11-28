import * as THREE from 'three';
import { createRng } from '../utils/pondMath.js';

const TILE_SIZE = 512;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 4;
const ATLAS_SIZE = TILE_SIZE * ATLAS_COLS; // 2048x2048

// Graduated scale grid shared between diffuse painting and normal map relief so scales align
const SCALE_ROWS = 32;
const SCALE_COLS = 26;
const SCALE_START_FRAC = 0.198;
const SCALE_END_FRAC = 0.842;

/**
 * Computes graduated Y position along the fish torso:
 * tighter around shoulder & caudal peduncle, fuller across mid-body flanks.
 */
function getGraduatedRowY(rowIndex, totalRows, size) {
  const startY = size * SCALE_START_FRAC;
  const spanY = size * (SCALE_END_FRAC - SCALE_START_FRAC);
  const t = rowIndex / totalRows;
  const warped = t - 0.055 * Math.sin(t * Math.PI * 2.0);
  return startY + warped * spanY;
}

function drawOrganicPatch(ctx, cx, cy, rx, ry, color, rng, lobes = 14) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const points = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const wobble = 0.70 + rng() * 0.56;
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

/**
 * Draws an organic pattern patch that wraps seamlessly across the ventral UV seam (x = 0 / size).
 */
function drawWrappedPatch(ctx, size, cx, cy, rx, ry, color, rng, lobes = 14) {
  drawOrganicPatch(ctx, cx, cy, rx, ry, color, rng, lobes);
  if (cx - rx * 1.35 < 0) {
    drawOrganicPatch(ctx, cx + size, cy, rx, ry, color, rng, lobes);
  } else if (cx + rx * 1.35 > size) {
    drawOrganicPatch(ctx, cx - size, cy, rx, ry, color, rng, lobes);
  }
}

/**
 * Draws anatomically graduated diamond/shield imbricated scales, Asagi dorsal netting,
 * lateral line pores, and occasional Ginrin metallic glitter scales.
 */
function drawScaleLattice(ctx, size, variety, rng) {
  ctx.save();
  const cellW = size / SCALE_COLS;
  const isGold = variety === 'ogon';
  const isAsagi = variety === 'asagi';
  const isTancho = variety === 'tancho';
  const ginrinChance = isGold ? 0.24 : isTancho ? 0.08 : 0.16;

  for (let r = 0; r < SCALE_ROWS; r++) {
    const y = getGraduatedRowY(r, SCALE_ROWS, size);
    const nextY = getGraduatedRowY(r + 1, SCALE_ROWS, size);
    const cellH = Math.max(4.0, nextY - y);
    const vNorm = r / SCALE_ROWS;
    const sizeScale = 0.84 + 0.30 * Math.sin(vNorm * Math.PI);
    const offset = (r % 2) * (cellW * 0.5);

    for (let c = -1; c <= SCALE_COLS + 1; c++) {
      const x = c * cellW + offset;
      const uFrac = x / size;
      const dorsalDist = Math.abs(uFrac - 0.5) * 2.0; // 0 = dorsal top, 1 = belly seam
      const visibility = (1.0 - Math.pow(dorsalDist, 2.3)) * (0.68 + 0.32 * (1.0 - vNorm * 0.65));
      if (visibility < 0.06) continue;

      const sw = cellW * 0.50 * sizeScale;
      const sh = cellH * 0.58;

      // Asagi dorsal reticulated indigo fukurin mesh fading cleanly toward flanks
      if (isAsagi && dorsalDist < 0.62) {
        const netFade = 1.0 - Math.pow(dorsalDist / 0.62, 1.8);
        ctx.beginPath();
        ctx.moveTo(x, y - sh * 0.9);
        ctx.quadraticCurveTo(x + sw, y - sh * 0.15, x, y + sh * 0.92);
        ctx.quadraticCurveTo(x - sw, y - sh * 0.15, x, y - sh * 0.9);
        ctx.fillStyle = `rgba(38, 56, 84, ${0.72 * netFade})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y - sh * 0.1, sw * 0.56, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(148, 178, 206, ${0.38 * netFade})`;
        ctx.fill();
      }

      // Crisp dark scale-pocket overlap arc
      ctx.beginPath();
      ctx.moveTo(x - sw * 0.92, y - sh * 0.15);
      ctx.quadraticCurveTo(x, y + sh * 1.15, x + sw * 0.92, y - sh * 0.15);
      ctx.strokeStyle = isGold
        ? `rgba(110, 58, 6, ${0.26 * visibility})`
        : isAsagi
          ? `rgba(22, 32, 48, ${0.32 * visibility})`
          : `rgba(24, 22, 20, ${0.16 * visibility})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pearlescent scale crown highlight
      ctx.beginPath();
      ctx.moveTo(x - sw * 0.68, y - sh * 0.08);
      ctx.quadraticCurveTo(x, y + sh * 0.72, x + sw * 0.68, y - sh * 0.08);
      ctx.strokeStyle = `rgba(255, 251, 240, ${(isGold ? 0.38 : 0.22) * visibility})`;
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // Occasional Ginrin metallic diamond glitter scale on upper flanks
      const scaleHash = ((r * 73856093) ^ (c * 19349663) ^ Math.floor(rng() * 11)) & 1023;
      if (dorsalDist < 0.58 && scaleHash / 1024 < ginrinChance) {
        const glint = 0.34 + (scaleHash % 17) * 0.025;
        ctx.fillStyle = isGold
          ? `rgba(255, 246, 195, ${glint * visibility})`
          : `rgba(255, 253, 248, ${glint * visibility})`;
        ctx.beginPath();
        ctx.moveTo(x, y - sh * 0.55);
        ctx.lineTo(x + sw * 0.48, y + sh * 0.10);
        ctx.lineTo(x, y + sh * 0.68);
        ctx.lineTo(x - sw * 0.48, y + sh * 0.10);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Subtle lateral line sensory seam along both flanks (u ~ 0.25 & u ~ 0.75)
  for (const lu of [0.25, 0.75]) {
    const lx = size * lu;
    ctx.strokeStyle = 'rgba(30, 26, 22, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lx, size * (SCALE_START_FRAC + 0.02));
    ctx.lineTo(lx, size * (SCALE_END_FRAC - 0.02));
    ctx.stroke();
  }

  ctx.restore();
}

function drawEyesAndDetails(ctx, size) {
  const eyeY = size * 0.088;
  const leftX = size * 0.305;
  const rightX = size * 0.695;
  const r = size * 0.024;

  for (const ex of [leftX, rightX]) {
    // Soft orbital socket rim shadow
    ctx.fillStyle = 'rgba(24, 20, 18, 0.38)';
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 1.28, 0, Math.PI * 2);
    ctx.fill();

    // Rich golden-amber metallic iris ring
    const irisGrad = ctx.createRadialGradient(ex, eyeY, r * 0.42, ex, eyeY, r * 1.12);
    irisGrad.addColorStop(0.0, '#f3ce6c');
    irisGrad.addColorStop(0.55, '#d5952a');
    irisGrad.addColorStop(1.0, '#8f5914');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Subtle radial iris fibers
    ctx.strokeStyle = 'rgba(255, 232, 165, 0.28)';
    ctx.lineWidth = 0.75;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * r * 0.68, eyeY + Math.sin(a) * r * 0.68);
      ctx.lineTo(ex + Math.cos(a) * r * 1.06, eyeY + Math.sin(a) * r * 1.06);
      ctx.stroke();
    }

    // Glossy jet-black pupil
    ctx.fillStyle = '#090a0d';
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 0.68, 0, Math.PI * 2);
    ctx.fill();

    // Primary & secondary corneal specular catchlights
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(ex - r * 0.26, eyeY - r * 0.28, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(ex + r * 0.24, eyeY + r * 0.26, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Paired nostril pits (nares) forward & medial to eyes
  for (const sign of [-1, 1]) {
    const nx = size * 0.5 + sign * size * 0.088;
    const ny = size * 0.044;
    ctx.fillStyle = 'rgba(26, 22, 20, 0.48)';
    ctx.beginPath();
    ctx.ellipse(nx, ny, size * 0.0085, size * 0.0055, sign * 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 245, 232, 0.30)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Soft mouth lip shadow fold at snout edge
  const lipGrad = ctx.createLinearGradient(0, 0, 0, size * 0.022);
  lipGrad.addColorStop(0.0, 'rgba(32, 24, 20, 0.34)');
  lipGrad.addColorStop(1.0, 'rgba(32, 24, 20, 0.0)');
  ctx.fillStyle = lipGrad;
  ctx.fillRect(size * 0.25, 0, size * 0.50, size * 0.022);

  // Curved operculum (gill cover) shadow crease & subtle margin highlight
  for (const sign of [-1, 1]) {
    const cx = size * 0.5 + sign * size * 0.23;
    ctx.strokeStyle = 'rgba(28, 22, 18, 0.30)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - sign * size * 0.09, size * 0.155);
    ctx.quadraticCurveTo(cx, size * 0.192, cx + sign * size * 0.08, size * 0.168);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 248, 236, 0.20)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - sign * size * 0.09, size * 0.151);
    ctx.quadraticCurveTo(cx, size * 0.188, cx + sign * size * 0.08, size * 0.164);
    ctx.stroke();
  }
}

/**
 * Draws the fin texture strip (bottom 15% of tile) with variety markings (motoguro, motaka, tejima)
 * and delicate branching bony fin rays fading smoothly toward translucent membranes.
 */
function paintFinStrip(ctx, size, bodyEndY, variety, hiRed, sumiBlack, shiroWhite, rng) {
  const finTop = bodyEndY;
  const finH = size - finTop;

  const finGrad = ctx.createLinearGradient(0, finTop, 0, size);
  if (variety === 'ogon') {
    finGrad.addColorStop(0.0, '#d9a43c');
    finGrad.addColorStop(0.55, '#eccb74');
    finGrad.addColorStop(1.0, '#f7e9be');
  } else if (variety === 'showa' || variety === 'hi-utsuri') {
    finGrad.addColorStop(0.0, '#1e2025');
    finGrad.addColorStop(0.32, variety === 'hi-utsuri' ? '#d4663a' : '#8a8882');
    finGrad.addColorStop(0.68, variety === 'hi-utsuri' ? '#efb68e' : '#ddd9cf');
    finGrad.addColorStop(1.0, '#f4f0e8');
  } else if (variety === 'asagi') {
    finGrad.addColorStop(0.0, hiRed);
    finGrad.addColorStop(0.42, '#e68c64');
    finGrad.addColorStop(0.78, '#f0dfd2');
    finGrad.addColorStop(1.0, '#f6f1ea');
  } else {
    finGrad.addColorStop(0.0, '#e9e1cf');
    finGrad.addColorStop(0.50, '#f3efe6');
    finGrad.addColorStop(1.0, '#faf8f2');
  }
  ctx.fillStyle = finGrad;
  ctx.fillRect(0, finTop, size, finH);

  // Classic Showa / Hi-Utsuri motoguro base blotches & Sanke tejima ink rays
  if (variety === 'showa' || variety === 'hi-utsuri') {
    ctx.fillStyle = sumiBlack;
    for (let k = 0; k < 4; k++) {
      const mx = size * (0.12 + k * 0.25 + (rng() - 0.5) * 0.06);
      ctx.beginPath();
      ctx.ellipse(mx, finTop + finH * 0.14, size * 0.08, finH * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variety === 'sanke') {
    ctx.strokeStyle = 'rgba(24, 26, 30, 0.72)';
    ctx.lineWidth = 2.6;
    for (let k = 0; k < 5; k++) {
      const rx = size * (0.14 + rng() * 0.72);
      ctx.beginPath();
      ctx.moveTo(rx, finTop);
      ctx.lineTo(rx + (rng() - 0.5) * 8.0, finTop + finH * (0.52 + rng() * 0.25));
      ctx.stroke();
    }
  }

  // Delicate branching bony fin rays (lepidotrichia) fading smoothly toward outer membrane
  const primaryRays = 28;
  const rayBaseColor =
    variety === 'ogon'
      ? [165, 110, 28]
      : variety === 'asagi'
        ? [175, 76, 46]
        : [122, 114, 102];

  for (let i = 0; i <= primaryRays; i++) {
    const x0 = (i / primaryRays) * size;
    const xSplit1 = x0 + (rng() - 0.5) * 2.5;
    const ySplit1 = finTop + finH * 0.42;
    const ySplit2 = finTop + finH * 0.74;

    const grad1 = ctx.createLinearGradient(x0, finTop, xSplit1, ySplit1);
    grad1.addColorStop(0.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.42)`);
    grad1.addColorStop(1.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.26)`);

    ctx.strokeStyle = grad1;
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.moveTo(x0, finTop);
    ctx.lineTo(xSplit1, ySplit1);
    ctx.stroke();

    // Fine pale highlight alongside ray bone
    ctx.strokeStyle = 'rgba(255, 252, 245, 0.16)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x0 + 1.1, finTop);
    ctx.lineTo(xSplit1 + 1.0, ySplit1);
    ctx.stroke();

    // Bifurcating secondary & tertiary branches fading smoothly toward tip
    for (const branchSign of [-1, 1]) {
      const xB1 = xSplit1 + branchSign * (size / primaryRays) * 0.22;
      const grad2 = ctx.createLinearGradient(xSplit1, ySplit1, xB1, ySplit2);
      grad2.addColorStop(0.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.25)`);
      grad2.addColorStop(1.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.11)`);
      ctx.strokeStyle = grad2;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(xSplit1, ySplit1);
      ctx.lineTo(xB1, ySplit2);
      ctx.stroke();

      for (const subSign of [-1, 1]) {
        const xB2 = xB1 + subSign * (size / primaryRays) * 0.12;
        const grad3 = ctx.createLinearGradient(xB1, ySplit2, xB2, size);
        grad3.addColorStop(0.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.11)`);
        grad3.addColorStop(1.0, `rgba(${rayBaseColor[0]}, ${rayBaseColor[1]}, ${rayBaseColor[2]}, 0.02)`);
        ctx.strokeStyle = grad3;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(xB1, ySplit2);
        ctx.lineTo(xB2, size);
        ctx.stroke();
      }
    }
  }

  // Smooth transition collar right at fin root border so mipmaps never sample raw seam artifacts
  ctx.fillStyle = variety === 'ogon' ? 'rgba(217, 164, 60, 0.18)' : 'rgba(244, 240, 232, 0.14)';
  ctx.fillRect(0, finTop - 2, size, 4);
}

function paintKoiTile(ctx, variety, seed) {
  const rng = createRng(seed);
  const bodyEndY = TILE_SIZE * 0.85;
  const hiRed = rng() > 0.45 ? '#cc3119' : '#da4320';
  const sumiBlack = '#1a1c20';
  const shiroWhite = '#f4efe4';
  const goldBase = rng() > 0.45 ? '#e2b244' : '#da8f2b';

  // 1. Base coat
  if (variety === 'ogon') {
    const grad = ctx.createLinearGradient(0, 0, TILE_SIZE, 0);
    grad.addColorStop(0.0, '#f2e4ba');
    grad.addColorStop(0.24, goldBase);
    grad.addColorStop(0.50, '#ecc45a');
    grad.addColorStop(0.76, goldBase);
    grad.addColorStop(1.0, '#f2e4ba');
    ctx.fillStyle = grad;
  } else if (variety === 'showa') {
    ctx.fillStyle = sumiBlack;
  } else if (variety === 'hi-utsuri') {
    const hiGrad = ctx.createLinearGradient(0, 0, TILE_SIZE, 0);
    hiGrad.addColorStop(0.0, '#e58a5e');
    hiGrad.addColorStop(0.22, '#da4820');
    hiGrad.addColorStop(0.50, '#ca3318');
    hiGrad.addColorStop(0.78, '#da4820');
    hiGrad.addColorStop(1.0, '#e58a5e');
    ctx.fillStyle = hiGrad;
  } else if (variety === 'asagi') {
    // Pale silver-indigo dorsal ground bordered along lower flanks by luminous vermilion Hi
    const asagiGrad = ctx.createLinearGradient(0, 0, TILE_SIZE, 0);
    asagiGrad.addColorStop(0.0, '#f0d8c8');
    asagiGrad.addColorStop(0.14, hiRed);
    asagiGrad.addColorStop(0.25, '#e26133');
    asagiGrad.addColorStop(0.32, '#8fa6be');
    asagiGrad.addColorStop(0.50, '#6c85a4');
    asagiGrad.addColorStop(0.68, '#8fa6be');
    asagiGrad.addColorStop(0.75, '#e26133');
    asagiGrad.addColorStop(0.86, hiRed);
    asagiGrad.addColorStop(1.0, '#f0d8c8');
    ctx.fillStyle = asagiGrad;
  } else {
    ctx.fillStyle = shiroWhite;
  }
  ctx.fillRect(0, 0, TILE_SIZE, bodyEndY + 4);

  // 2. Variety-specific Nishikigoi pattern markings
  if (variety === 'kohaku') {
    const patchCount = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < patchCount; i++) {
      const cy = TILE_SIZE * (0.09 + (i / patchCount) * 0.62 + (rng() - 0.5) * 0.05);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.14);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.14 + rng() * 0.13),
        TILE_SIZE * (0.075 + rng() * 0.08),
        hiRed,
        rng,
        15
      );
    }
  } else if (variety === 'tancho') {
    // Pure pearl-white body with crisp centered circular hi-red head crown (aspect-compensated for curved head)
    const crownCx = TILE_SIZE * 0.5;
    const crownCy = TILE_SIZE * 0.082;
    const crownRx = TILE_SIZE * 0.092;
    const crownRy = TILE_SIZE * 0.060;

    // Subtle soft kiwa edge + rich vermilion disc
    ctx.save();
    const crownGrad = ctx.createRadialGradient(
      crownCx,
      crownCy,
      crownRy * 0.25,
      crownCx,
      crownCy,
      crownRx * 1.05
    );
    crownGrad.addColorStop(0.0, '#de361b');
    crownGrad.addColorStop(0.78, '#c82b15');
    crownGrad.addColorStop(1.0, '#a82210');
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    const lobes = 24;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const w = 0.95 + rng() * 0.08;
      const px = crownCx + Math.cos(a) * crownRx * w;
      const py = crownCy + Math.sin(a) * crownRy * w;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (variety === 'sanke') {
    const redCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < redCount; i++) {
      const cy = TILE_SIZE * (0.10 + (i / redCount) * 0.62);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.12);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.13 + rng() * 0.10),
        TILE_SIZE * (0.075 + rng() * 0.065),
        hiRed,
        rng,
        14
      );
    }
    const blackCount = 4 + Math.floor(rng() * 4);
    for (let i = 0; i < blackCount; i++) {
      const cy = TILE_SIZE * (0.20 + rng() * 0.54);
      const cx = TILE_SIZE * (0.33 + rng() * 0.34);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.036 + rng() * 0.042),
        TILE_SIZE * (0.030 + rng() * 0.038),
        sumiBlack,
        rng,
        10
      );
    }
  } else if (variety === 'showa') {
    const whiteCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < whiteCount; i++) {
      const cy = TILE_SIZE * (0.14 + i * 0.27 + rng() * 0.07);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.18);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.19 + rng() * 0.11),
        TILE_SIZE * (0.088 + rng() * 0.055),
        shiroWhite,
        rng,
        14
      );
    }
    const redCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < redCount; i++) {
      const cy = TILE_SIZE * (0.09 + i * 0.28 + rng() * 0.09);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.16);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.14 + rng() * 0.10),
        TILE_SIZE * (0.072 + rng() * 0.052),
        hiRed,
        rng,
        13
      );
    }
  } else if (variety === 'hi-utsuri') {
    // Bold sumi black bands wrapping across vivid vermilion-orange torso & head
    const bandCount = 4;
    for (let i = 0; i < bandCount; i++) {
      const cy = TILE_SIZE * (0.08 + i * 0.21 + (rng() - 0.5) * 0.05);
      const cx = TILE_SIZE * (0.5 + (rng() - 0.5) * 0.24);
      drawWrappedPatch(
        ctx,
        TILE_SIZE,
        cx,
        cy,
        TILE_SIZE * (0.18 + rng() * 0.12),
        TILE_SIZE * (0.065 + rng() * 0.055),
        sumiBlack,
        rng,
        13
      );
    }
  } else if (variety === 'asagi') {
    // Warm vermilion cheek blushes along gill plates + pale silver-blue snout cap
    for (const sign of [-1, 1]) {
      drawOrganicPatch(
        ctx,
        TILE_SIZE * (0.5 + sign * 0.24),
        TILE_SIZE * 0.135,
        TILE_SIZE * 0.085,
        TILE_SIZE * 0.065,
        hiRed,
        rng,
        10
      );
    }
    const headGrad = ctx.createRadialGradient(
      TILE_SIZE * 0.5,
      TILE_SIZE * 0.08,
      TILE_SIZE * 0.02,
      TILE_SIZE * 0.5,
      TILE_SIZE * 0.09,
      TILE_SIZE * 0.16
    );
    headGrad.addColorStop(0.0, 'rgba(182, 206, 224, 0.72)');
    headGrad.addColorStop(1.0, 'rgba(182, 206, 224, 0.0)');
    ctx.fillStyle = headGrad;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE * 0.22);
  } else if (variety === 'ogon') {
    const dorsalGrad = ctx.createLinearGradient(TILE_SIZE * 0.22, 0, TILE_SIZE * 0.78, 0);
    dorsalGrad.addColorStop(0.0, 'rgba(180, 110, 20, 0.0)');
    dorsalGrad.addColorStop(0.5, 'rgba(202, 122, 22, 0.28)');
    dorsalGrad.addColorStop(1.0, 'rgba(180, 110, 20, 0.0)');
    ctx.fillStyle = dorsalGrad;
    ctx.fillRect(0, 0, TILE_SIZE, bodyEndY);
  }

  // 3. Soft belly counter-shading (matched across x=0 and x=TILE_SIZE for seamless wrap)
  const bellyTone = variety === 'ogon' ? '248, 240, 212' : '246, 242, 232';
  const leftBelly = ctx.createLinearGradient(0, 0, TILE_SIZE * 0.20, 0);
  leftBelly.addColorStop(0.0, `rgba(${bellyTone}, 0.88)`);
  leftBelly.addColorStop(1.0, `rgba(${bellyTone}, 0.0)`);
  ctx.fillStyle = leftBelly;
  ctx.fillRect(0, 0, TILE_SIZE * 0.20, bodyEndY);

  const rightBelly = ctx.createLinearGradient(TILE_SIZE * 0.80, 0, TILE_SIZE, 0);
  rightBelly.addColorStop(0.0, `rgba(${bellyTone}, 0.0)`);
  rightBelly.addColorStop(1.0, `rgba(${bellyTone}, 0.88)`);
  ctx.fillStyle = rightBelly;
  ctx.fillRect(TILE_SIZE * 0.80, 0, TILE_SIZE * 0.20, bodyEndY);

  // 4. Anatomical scales, head anatomy, and branching fin rays
  drawScaleLattice(ctx, TILE_SIZE, variety, rng);
  drawEyesAndDetails(ctx, TILE_SIZE);
  paintFinStrip(ctx, TILE_SIZE, bodyEndY, variety, hiRed, sumiBlack, shiroWhite, rng);
}

/**
 * Generates a single 2048x2048 texture atlas containing 16 unique Nishikigoi patterns
 * across 6 authentic varieties (Kohaku, Tancho, Sanke, Showa, Ogon, Asagi / Hi-Utsuri)
 * for single-draw-call InstancedMesh rendering.
 */
export function createKoiAtlasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');

  const varieties = [
    'kohaku', 'tancho', 'sanke', 'asagi',
    'showa', 'ogon', 'kohaku', 'hi-utsuri',
    'sanke', 'tancho', 'showa', 'ogon',
    'asagi', 'kohaku', 'hi-utsuri', 'sanke'
  ];
  const rects = [];
  const pad = 2.0 / ATLAS_SIZE;

  for (let row = 0; row < ATLAS_ROWS; row++) {
    for (let col = 0; col < ATLAS_COLS; col++) {
      const idx = row * ATLAS_COLS + col;
      const variety = varieties[idx % varieties.length];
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

/**
 * Generates a shared 512x512 tangent-space normal map with graduated imbricated scale domes,
 * operculum gill ridge, eye orbital bevel, lateral line groove, and branching fin-ray ribbing.
 */
export function createSharedScaleNormalTexture() {
  const size = 512;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d');

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // 1. Graduated layered diamond/shield scales aligned with diffuse atlas lattice
  const cellW = size / SCALE_COLS;
  for (let r = 0; r < SCALE_ROWS; r++) {
    const y = getGraduatedRowY(r, SCALE_ROWS, size);
    const nextY = getGraduatedRowY(r + 1, SCALE_ROWS, size);
    const cellH = Math.max(8.0, nextY - y);
    const vNorm = r / SCALE_ROWS;
    const sizeScale = 0.84 + 0.30 * Math.sin(vNorm * Math.PI);
    const offset = (r % 2) * (cellW * 0.5);

    for (let c = -1; c <= SCALE_COLS + 1; c++) {
      const x = c * cellW + offset;
      const rad = cellW * 0.52 * sizeScale;
      const grad = hCtx.createRadialGradient(x, y - cellH * 0.16, 1.0, x, y + cellH * 0.08, rad * 1.05);
      grad.addColorStop(0.0, 'rgba(242, 242, 242, 0.78)');
      grad.addColorStop(0.68, 'rgba(176, 176, 176, 0.58)');
      grad.addColorStop(0.92, 'rgba(92, 92, 92, 0.65)');
      grad.addColorStop(1.0, 'rgba(72, 72, 72, 0.45)');
      hCtx.fillStyle = grad;
      hCtx.beginPath();
      hCtx.ellipse(x, y, rad, cellH * 0.62, 0, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  // 2. Lateral line sensory seam & subtle pore indents along u ~ 0.25 and 0.75
  for (const lu of [0.25, 0.75]) {
    const lx = size * lu;
    hCtx.strokeStyle = 'rgba(70, 70, 70, 0.55)';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(lx, size * (SCALE_START_FRAC + 0.02));
    hCtx.lineTo(lx, size * (SCALE_END_FRAC - 0.02));
    hCtx.stroke();
  }

  // 3. Gill plate (operculum) ridge & crease on head flanks
  for (const sign of [-1, 1]) {
    const cx = size * 0.5 + sign * size * 0.23;
    hCtx.strokeStyle = 'rgba(210, 210, 210, 0.55)';
    hCtx.lineWidth = 4.5;
    hCtx.beginPath();
    hCtx.moveTo(cx - sign * size * 0.09, size * 0.150);
    hCtx.quadraticCurveTo(cx, size * 0.187, cx + sign * size * 0.08, size * 0.163);
    hCtx.stroke();

    hCtx.strokeStyle = 'rgba(68, 68, 68, 0.65)';
    hCtx.lineWidth = 3.0;
    hCtx.beginPath();
    hCtx.moveTo(cx - sign * size * 0.09, size * 0.157);
    hCtx.quadraticCurveTo(cx, size * 0.194, cx + sign * size * 0.08, size * 0.170);
    hCtx.stroke();
  }

  // 4. Fin-ray normal ribbing in bottom fin strip (y = 0.85 * size .. size)
  const finTop = size * 0.85;
  const finH = size - finTop;
  const primaryRays = 28;
  for (let i = 0; i <= primaryRays; i++) {
    const x0 = (i / primaryRays) * size;
    const ySplit1 = finTop + finH * 0.42;
    const ySplit2 = finTop + finH * 0.74;

    hCtx.strokeStyle = 'rgba(218, 218, 218, 0.62)';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(x0, finTop);
    hCtx.lineTo(x0, ySplit1);
    hCtx.stroke();

    for (const branchSign of [-1, 1]) {
      const xB1 = x0 + branchSign * (size / primaryRays) * 0.22;
      hCtx.strokeStyle = 'rgba(202, 202, 202, 0.48)';
      hCtx.lineWidth = 1.6;
      hCtx.beginPath();
      hCtx.moveTo(x0, ySplit1);
      hCtx.lineTo(xB1, ySplit2);
      hCtx.stroke();

      for (const subSign of [-1, 1]) {
        const xB2 = xB1 + subSign * (size / primaryRays) * 0.12;
        hCtx.strokeStyle = 'rgba(184, 184, 184, 0.32)';
        hCtx.lineWidth = 1.0;
        hCtx.beginPath();
        hCtx.moveTo(xB1, ySplit2);
        hCtx.lineTo(xB2, size);
        hCtx.stroke();
      }
    }
  }

  // Convert height field to tangent-space normal map
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const out = nImg.data;

  const strength = 2.75;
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
