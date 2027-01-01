import * as THREE from 'three';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export interface ProceduralTextureSet {
  corkMap: THREE.CanvasTexture;
  corkBump: THREE.CanvasTexture;
  paperMap: THREE.CanvasTexture;
  paperBump: THREE.CanvasTexture;
  ashMap: THREE.CanvasTexture;
  ashBump: THREE.CanvasTexture;
  haloMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  if (isColor) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.needsUpdate = true;
  return texture;
}

function createCorkCanvases(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  // Warm cork base
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#BA7D47');
  grad.addColorStop(0.5, '#CC9057');
  grad.addColorStop(1, '#BA7D47');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = createRng(40219);
  const tones = ['#D8A36D', '#E2B888', '#B1743E', '#A46835', '#D29A63', '#E8C59A'];

  // Organic layered cork speckles wrapping seamlessly horizontally
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 5 + rand() * 18;
    const ry = 2.5 + rand() * 8;
    const rot = (rand() - 0.5) * 0.55;
    const tone = tones[Math.floor(rand() * tones.length)];
    const alpha = 0.25 + rand() * 0.45;
    const bumpVal = Math.floor(105 + rand() * 50);

    for (const dx of [-size, 0, size]) {
      ctx.save();
      ctx.translate(x + dx, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + dx, y);
      bCtx.rotate(rot);
      bCtx.globalAlpha = 0.35;
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
  }

  // Fine tactile paper pores
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.4;
    ctx.globalAlpha = 0.08 + rand() * 0.12;
    ctx.fillStyle = rand() > 0.5 ? '#5E3818' : '#F4D8B3';
    ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;

  // Subtle dark edge line near tipping junction
  const topShade = ctx.createLinearGradient(0, 0, 0, 26);
  topShade.addColorStop(0, 'rgba(65, 38, 16, 0.28)');
  topShade.addColorStop(1, 'rgba(65, 38, 16, 0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, size, 26);

  return { color, bump };
}

function createPaperCanvases(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  ctx.fillStyle = '#EAE5DC';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = createRng(99317);

  // Fine laid-paper horizontal burn rings
  for (let y = 0; y < size; y += 6) {
    const shade = rand() > 0.5 ? 218 : 228;
    ctx.fillStyle = `rgba(${shade}, ${shade - 4}, ${shade - 10}, 0.24)`;
    ctx.fillRect(0, y, size, 1.5);

    const bVal = rand() > 0.5 ? 112 : 146;
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1.5);
  }

  // Fibrous paper grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3;
    const h = 0.7 + rand() * 1.2;
    const light = rand() > 0.45;
    ctx.globalAlpha = 0.04 + rand() * 0.08;
    ctx.fillStyle = light ? '#FBF8F3' : '#BDB4A6';
    ctx.fillRect(x, y, w, h);

    bCtx.globalAlpha = 0.22;
    const bv = light ? 156 : 104;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  // Faint scorch/nicotine warmth right at the top seam (where ember sits)
  const tipGrad = ctx.createLinearGradient(0, 0, 0, 44);
  tipGrad.addColorStop(0, 'rgba(66, 39, 18, 0.78)');
  tipGrad.addColorStop(0.28, 'rgba(132, 82, 34, 0.34)');
  tipGrad.addColorStop(1, 'rgba(132, 82, 34, 0)');
  ctx.fillStyle = tipGrad;
  ctx.fillRect(0, 0, size, 44);

  return { color, bump };
}

function createAshCanvases(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  ctx.fillStyle = '#4A4744';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  const rand = createRng(77123);
  const ashTones = ['#282524', '#3A3735', '#5C5854', '#7C7872', '#9A958E', '#B1ACA4'];

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5.5;
    const tone = ashTones[Math.floor(rand() * ashTones.length)];
    ctx.globalAlpha = 0.28 + rand() * 0.55;
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = Math.floor(40 + rand() * 190);
    bCtx.globalAlpha = 0.45;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  // Fine charred striations
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.globalAlpha = 0.2 + rand() * 0.35;
    ctx.fillStyle = rand() > 0.35 ? '#1B1918' : '#C8C3BC';
    ctx.fillRect(x, y, 1 + rand() * 8, 1);
  }
  ctx.globalAlpha = 1;

  return { color, bump };
}

function createHaloCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 214, 152, 0.92)');
  grad.addColorStop(0.16, 'rgba(248, 128, 52, 0.56)');
  grad.addColorStop(0.42, 'rgba(216, 72, 24, 0.20)');
  grad.addColorStop(0.72, 'rgba(130, 32, 10, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const cork = createCorkCanvases();
  const paper = createPaperCanvases();
  const ash = createAshCanvases();
  const haloCanvas = createHaloCanvas();

  const corkMap = finalizeTexture(cork.color, true, maxAnisotropy, 1, 1);
  const corkBump = finalizeTexture(cork.bump, false, maxAnisotropy, 1, 1);
  const paperMap = finalizeTexture(paper.color, true, maxAnisotropy, 1, 1);
  const paperBump = finalizeTexture(paper.bump, false, maxAnisotropy, 1, 1);
  const ashMap = finalizeTexture(ash.color, true, maxAnisotropy, 1, 1);
  const ashBump = finalizeTexture(ash.bump, false, maxAnisotropy, 1, 1);

  const haloMap = new THREE.CanvasTexture(haloCanvas);
  haloMap.colorSpace = THREE.SRGBColorSpace;
  haloMap.needsUpdate = true;

  return {
    corkMap,
    corkBump,
    paperMap,
    paperBump,
    ashMap,
    ashBump,
    haloMap,
    dispose: () => {
      corkMap.dispose();
      corkBump.dispose();
      paperMap.dispose();
      paperBump.dispose();
      ashMap.dispose();
      ashBump.dispose();
      haloMap.dispose();
    },
  };
}
