import * as THREE from 'three';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  woodFloor: THREE.CanvasTexture;
  woodFloorBump: THREE.CanvasTexture;
  woodFloorRough: THREE.CanvasTexture;
  greenWallpaper: THREE.CanvasTexture;
  greenWallpaperBump: THREE.CanvasTexture;
  crimsonWallpaper: THREE.CanvasTexture;
  crimsonWallpaperBump: THREE.CanvasTexture;
  plasterCeiling: THREE.CanvasTexture;
  plasterCeilingBump: THREE.CanvasTexture;
  concreteFloor: THREE.CanvasTexture;
  concreteFloorBump: THREE.CanvasTexture;
  checkeredTile: THREE.CanvasTexture;
  checkeredTileRough: THREE.CanvasTexture;
  darkWood: THREE.CanvasTexture;
  darkWoodBump: THREE.CanvasTexture;
  rustedMetal: THREE.CanvasTexture;
  rustedMetalRough: THREE.CanvasTexture;
  fabricSofa: THREE.CanvasTexture;
  zombieSkin: THREE.CanvasTexture;
  zombieCloth: THREE.CanvasTexture;
  zombieClothDark: THREE.CanvasTexture;
  paintingPortrait: THREE.CanvasTexture;
  paintingLandscape: THREE.CanvasTexture;
  paintingFigure: THREE.CanvasTexture;
  rugTexture: THREE.CanvasTexture;
  redEyeGlow: THREE.CanvasTexture;
  muzzleGlow: THREE.CanvasTexture;
  bloodParticle: THREE.CanvasTexture;
  tvStaticCanvas: HTMLCanvasElement;
  tvStaticCtx: CanvasRenderingContext2D;
  tvStaticTex: THREE.CanvasTexture;
  dispose: () => void;
}

function createWoodPlanks(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  const [r, rctx] = makeCanvas(size, size);
  const rand = mulberry32(101);

  ctx.fillStyle = '#2d1e13';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b0b0b0';
  rctx.fillRect(0, 0, size, size);

  const planks = 6;
  const plankH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${54 + tone}, ${36 + Math.floor(tone * 0.7)}, ${22 + Math.floor(tone * 0.45)})`;
    ctx.fillRect(0, y + 1, size, plankH - 2);

    const roughBase = 135 + Math.floor(rand() * 65);
    rctx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    rctx.fillRect(0, y + 1, size, plankH - 2);

    const bumpBase = 128 + Math.floor((rand() - 0.5) * 32);
    bctx.fillStyle = `rgb(${bumpBase},${bumpBase},${bumpBase})`;
    bctx.fillRect(0, y + 1, size, plankH - 2);

    // Wood grain lines
    for (let g = 0; g < 18; g++) {
      const gy = y + 2 + rand() * (plankH - 4);
      const alpha = 0.08 + rand() * 0.16;
      ctx.strokeStyle = rand() > 0.5 ? `rgba(18,10,5,${alpha})` : `rgba(105,74,46,${alpha * 0.7})`;
      ctx.lineWidth = 1 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= size; x += 32) {
        ctx.lineTo(x, gy + Math.sin(x * 0.04 + g) * 2.2);
      }
      ctx.stroke();

      bctx.strokeStyle = `rgba(60,60,60,${alpha})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(0, gy);
      bctx.lineTo(size, gy);
      bctx.stroke();
    }

    // Joint seam
    const jx = Math.floor(rand() * (size - 40)) + 20;
    ctx.fillStyle = 'rgba(10,6,4,0.9)';
    ctx.fillRect(jx, y, 2, plankH);
    bctx.fillStyle = '#202020';
    bctx.fillRect(jx, y, 3, plankH);

    // Nail heads
    ctx.fillStyle = '#1b1a18';
    ctx.fillRect(jx - 6, y + 7, 2, 2);
    ctx.fillRect(jx - 6, y + plankH - 9, 2, 2);
    ctx.fillRect(jx + 7, y + 7, 2, 2);
    ctx.fillRect(jx + 7, y + plankH - 9, 2, 2);

    // Horizontal plank groove
    ctx.fillStyle = '#110a06';
    ctx.fillRect(0, y, size, 2);
    bctx.fillStyle = '#141414';
    bctx.fillRect(0, y, size, 2);
    rctx.fillStyle = '#efefef';
    rctx.fillRect(0, y, size, 2);
  }

  // Dark damp patches / grime stains
  for (let s = 0; s < 14; s++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sr = 12 + rand() * 34;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    grad.addColorStop(0, 'rgba(12,8,6,0.42)');
    grad.addColorStop(1, 'rgba(12,8,6,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);

    // Wetness on roughness map
    if (rand() > 0.65) {
      const rgrad = rctx.createRadialGradient(sx, sy, 2, sx, sy, sr * 0.7);
      rgrad.addColorStop(0, 'rgba(65,65,65,0.65)');
      rgrad.addColorStop(1, 'rgba(65,65,65,0)');
      rctx.fillStyle = rgrad;
      rctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
  }

  return {
    map: finalizeTexture(c, true, aniso),
    bump: finalizeTexture(b, false, aniso),
    rough: finalizeTexture(r, false, aniso),
  };
}

function createWallpaper(aniso: number, baseRgb: [number, number, number], stripeRgb: [number, number, number], seed: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  const rand = mulberry32(seed);

  ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Subtle vertical damask stripes
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = `rgba(${stripeRgb[0]},${stripeRgb[1]},${stripeRgb[2]},0.35)`;
    ctx.fillRect(x, 0, 12, size);
    bctx.fillStyle = '#a8a8a8';
    bctx.fillRect(x, 0, 12, size);

    // Ornate diamond motifs
    for (let y = 16; y < size; y += 64) {
      ctx.strokeStyle = `rgba(${stripeRgb[0] + 24},${stripeRgb[1] + 22},${stripeRgb[2] + 18},0.28)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 22, y - 14);
      ctx.lineTo(x + 30, y);
      ctx.lineTo(x + 22, y + 14);
      ctx.lineTo(x + 14, y);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = `rgba(${stripeRgb[0] + 18},${stripeRgb[1] + 14},${stripeRgb[2] + 12},0.18)`;
      ctx.beginPath();
      ctx.arc(x + 22, y + 32, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Noise & age speckles
  for (let i = 0; i < 650; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const a = rand() * 0.14;
    ctx.fillStyle = rand() > 0.5 ? `rgba(10,8,6,${a})` : `rgba(180,170,145,${a * 0.4})`;
    ctx.fillRect(px, py, 2 + rand() * 3, 2 + rand() * 3);
  }

  // Vertical water streaks from ceiling
  for (let d = 0; d < 12; d++) {
    const dx = rand() * size;
    const dh = 40 + rand() * 190;
    const grad = ctx.createLinearGradient(dx, 0, dx, dh);
    grad.addColorStop(0, 'rgba(12,9,7,0.58)');
    grad.addColorStop(1, 'rgba(12,9,7,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(dx - 6 - rand() * 8, 0, 12 + rand() * 16, dh);
  }

  // Peeling patches revealing dark plaster underneath
  for (let p = 0; p < 6; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = 16 + rand() * 36;
    const ph = 20 + rand() * 44;
    ctx.fillStyle = 'rgba(42,37,32,0.72)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw, py + 4);
    ctx.lineTo(px + pw - 5, py + ph);
    ctx.lineTo(px + 6, py + ph - 6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(155,148,132,0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    bctx.fillStyle = '#404040';
    bctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
  }

  return {
    map: finalizeTexture(c, true, aniso),
    bump: finalizeTexture(b, false, aniso),
  };
}

function createPlasterCeiling(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  const rand = mulberry32(303);

  ctx.fillStyle = '#3b3730';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 40; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sr = 18 + rand() * 45;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, rand() > 0.4 ? 'rgba(20,17,14,0.45)' : 'rgba(84,74,58,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Cracks
  for (let cr = 0; cr < 7; cr++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = 'rgba(12,10,8,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    bctx.strokeStyle = '#202020';
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    bctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += (rand() - 0.5) * 28;
      y += (rand() - 0.5) * 28;
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
    ctx.stroke();
    bctx.stroke();
  }

  return {
    map: finalizeTexture(c, true, aniso),
    bump: finalizeTexture(b, false, aniso),
  };
}

function createConcrete(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  const rand = mulberry32(404);

  ctx.fillStyle = '#333432';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 30 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgba(${v},${v + 2},${v},0.45)`;
    ctx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 5);

    const bv = 90 + Math.floor(rand() * 75);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 3, 3);
  }

  // Tile expansion grid
  ctx.strokeStyle = 'rgba(15,15,14,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Damp rust stains
  for (let s = 0; s < 8; s++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sr = 18 + rand() * 32;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(62,36,20,0.34)' : 'rgba(16,18,16,0.48)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  return {
    map: finalizeTexture(c, true, aniso),
    bump: finalizeTexture(b, false, aniso),
  };
}

function createCheckeredTile(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [r, rctx] = makeCanvas(size, size);
  const rand = mulberry32(505);
  const cells = 4;
  const step = size / cells;

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const dark = (x + y) % 2 === 0;
      const jitter = Math.floor(rand() * 14);
      ctx.fillStyle = dark
        ? `rgb(${24 + jitter},${24 + jitter},${26 + jitter})`
        : `rgb(${128 - jitter},${120 - jitter},${106 - jitter})`;
      ctx.fillRect(x * step, y * step, step, step);

      const rv = dark ? 80 + jitter * 2 : 120 + jitter * 2;
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x * step, y * step, step, step);

      ctx.strokeStyle = 'rgba(10,10,10,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * step, y * step, step, step);
    }
  }

  // Scuffs and grime
  for (let i = 0; i < 350; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = `rgba(22,18,14,${rand() * 0.25})`;
    ctx.fillRect(x, y, 4 + rand() * 8, 2 + rand() * 5);
  }

  return {
    map: finalizeTexture(c, true, aniso),
    rough: finalizeTexture(r, false, aniso),
  };
}

function createDarkWood(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  const rand = mulberry32(606);

  ctx.fillStyle = '#2d1b12';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(16,9,5,0.28)' : 'rgba(84,52,32,0.18)';
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 14, size * 0.3, x + (rand() - 0.5) * 14, size * 0.7, x, size);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(55,55,55,0.35)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x, size);
    bctx.stroke();
  }

  // Carved door panels hint
  ctx.strokeStyle = 'rgba(12,6,3,0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 20, size - 52, size / 2 - 30);
  ctx.strokeRect(26, size / 2 + 12, size - 52, size / 2 - 32);

  return {
    map: finalizeTexture(c, true, aniso),
    bump: finalizeTexture(b, false, aniso),
  };
}

function createRustedMetal(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [r, rctx] = makeCanvas(size, size);
  const rand = mulberry32(707);

  ctx.fillStyle = '#4a4e4f';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#707070';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 10 + rand() * 38;
    const rust = rand() > 0.38;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, rust ? 'rgba(92,42,18,0.58)' : 'rgba(28,32,34,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    if (rust) {
      const rg = rctx.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, 'rgba(220,220,220,0.85)');
      rg.addColorStop(1, 'rgba(220,220,220,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  return {
    map: finalizeTexture(c, true, aniso),
    rough: finalizeTexture(r, false, aniso),
  };
}

function createFabricSofa(aniso: number) {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(808);
  ctx.fillStyle = '#422c2a';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(18,12,12,0.28)' : 'rgba(110,78,66,0.12)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = 'rgba(20,14,14,0.18)';
    ctx.fillRect(x, 0, 1, size);
  }
  // Dusty flowers
  for (let i = 0; i < 16; i++) {
    const fx = rand() * size;
    const fy = rand() * size;
    ctx.fillStyle = 'rgba(128,96,76,0.28)';
    ctx.beginPath();
    ctx.arc(fx, fy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, true, aniso);
}

function createZombieSkin(aniso: number) {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(909);
  ctx.fillStyle = '#62685e';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 14;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const tint = rand();
    if (tint < 0.35) {
      g.addColorStop(0, 'rgba(65,18,18,0.45)');
    } else if (tint < 0.7) {
      g.addColorStop(0, 'rgba(38,44,36,0.42)');
    } else {
      g.addColorStop(0, 'rgba(126,128,118,0.28)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return finalizeTexture(c, true, aniso);
}

function createZombieCloth(aniso: number, base: string, seed: number) {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 5 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.55 ? 'rgba(68,12,12,0.52)' : 'rgba(12,12,10,0.48)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Tear streaks
  for (let t = 0; t < 12; t++) {
    ctx.fillStyle = 'rgba(10,6,6,0.5)';
    ctx.fillRect(rand() * size, rand() * size, 2, 10 + rand() * 24);
  }

  return finalizeTexture(c, true, aniso);
}

function createPainting(aniso: number, mode: 'portrait' | 'landscape' | 'figure') {
  const [c, ctx] = makeCanvas(128, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  if (mode === 'portrait') {
    grad.addColorStop(0, '#161412');
    grad.addColorStop(1, '#2f251c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 160);
    // Shoulders
    ctx.fillStyle = '#0e0d0c';
    ctx.beginPath();
    ctx.ellipse(64, 152, 46, 48, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Collar
    ctx.fillStyle = '#7e7668';
    ctx.beginPath();
    ctx.moveTo(52, 106);
    ctx.lineTo(64, 126);
    ctx.lineTo(76, 106);
    ctx.closePath();
    ctx.fill();
    // Pale long face
    ctx.fillStyle = '#8b8373';
    ctx.beginPath();
    ctx.ellipse(64, 72, 22, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hollow dark sockets with tiny red pinpoints
    ctx.fillStyle = '#0d0908';
    ctx.fillRect(50, 62, 10, 8);
    ctx.fillRect(68, 62, 10, 8);
    ctx.fillStyle = '#aa1818';
    ctx.fillRect(54, 65, 3, 3);
    ctx.fillRect(72, 65, 3, 3);
    // Thin shadowed mouth
    ctx.fillStyle = '#18100d';
    ctx.fillRect(55, 86, 18, 3);
  } else if (mode === 'landscape') {
    grad.addColorStop(0, '#1c242e');
    grad.addColorStop(0.6, '#38302c');
    grad.addColorStop(1, '#121510');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 160);
    // Pale moon
    ctx.fillStyle = '#9ca094';
    ctx.beginPath();
    ctx.arc(88, 42, 16, 0, Math.PI * 2);
    ctx.fill();
    // Crooked house silhouette
    ctx.fillStyle = '#0b0c0c';
    ctx.beginPath();
    ctx.moveTo(22, 118);
    ctx.lineTo(30, 74);
    ctx.lineTo(54, 52);
    ctx.lineTo(76, 76);
    ctx.lineTo(84, 118);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8f1b1b';
    ctx.fillRect(46, 84, 8, 10);
  } else {
    grad.addColorStop(0, '#0a0a0c');
    grad.addColorStop(1, '#261414');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 160);
    // Tall thin doorway
    ctx.fillStyle = '#050404';
    ctx.fillRect(36, 20, 56, 130);
    // Tall dark figure
    ctx.fillStyle = '#191414';
    ctx.fillRect(56, 46, 16, 98);
    ctx.beginPath();
    ctx.arc(64, 38, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e01616';
    ctx.fillRect(60, 36, 3, 3);
    ctx.fillRect(66, 36, 3, 3);
  }

  // Varnish grime
  ctx.fillStyle = 'rgba(20,14,8,0.22)';
  ctx.fillRect(0, 0, 128, 160);

  return finalizeTexture(c, true, aniso);
}

function createRugTexture(aniso: number) {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#3c1414';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#6d4b2d';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 108);
  ctx.strokeStyle = '#241010';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 212, 84);
  ctx.fillStyle = '#52221c';
  ctx.beginPath();
  ctx.moveTo(128, 30);
  ctx.lineTo(192, 64);
  ctx.lineTo(128, 98);
  ctx.lineTo(64, 64);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#755635';
  ctx.lineWidth = 2;
  ctx.stroke();
  return finalizeTexture(c, true, aniso);
}

function createGlowSprite(inner: string, mid: string, outer: string) {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, inner);
  g.addColorStop(0.28, mid);
  g.addColorStop(0.62, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer): TextureLibrary {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const wood = createWoodPlanks(aniso);
  const greenWp = createWallpaper(aniso, [28, 38, 31], [48, 62, 48], 201);
  const crimsonWp = createWallpaper(aniso, [48, 19, 20], [82, 28, 28], 202);
  const plaster = createPlasterCeiling(aniso);
  const concrete = createConcrete(aniso);
  const tile = createCheckeredTile(aniso);
  const darkWood = createDarkWood(aniso);
  const rusted = createRustedMetal(aniso);
  const fabricSofa = createFabricSofa(aniso);
  const zombieSkin = createZombieSkin(aniso);
  const zombieCloth = createZombieCloth(aniso, '#36312d', 911);
  const zombieClothDark = createZombieCloth(aniso, '#1f2226', 912);
  const paintingPortrait = createPainting(aniso, 'portrait');
  const paintingLandscape = createPainting(aniso, 'landscape');
  const paintingFigure = createPainting(aniso, 'figure');
  const rugTexture = createRugTexture(aniso);
  const redEyeGlow = createGlowSprite(
    'rgba(255,140,120,1)',
    'rgba(255,16,16,0.85)',
    'rgba(180,0,0,0.22)',
  );
  const muzzleGlow = createGlowSprite(
    'rgba(255,250,220,1)',
    'rgba(255,175,65,0.85)',
    'rgba(255,80,10,0.18)',
  );
  const bloodParticle = createGlowSprite(
    'rgba(170,12,12,1)',
    'rgba(120,8,8,0.85)',
    'rgba(60,0,0,0)',
  );

  const [tvStaticCanvas, tvStaticCtx] = makeCanvas(64, 48);
  tvStaticCtx.fillStyle = '#334455';
  tvStaticCtx.fillRect(0, 0, 64, 48);
  const tvStaticTex = new THREE.CanvasTexture(tvStaticCanvas);
  tvStaticTex.minFilter = THREE.NearestFilter;
  tvStaticTex.magFilter = THREE.NearestFilter;
  tvStaticTex.colorSpace = THREE.SRGBColorSpace;

  const all: THREE.Texture[] = [
    wood.map, wood.bump, wood.rough,
    greenWp.map, greenWp.bump,
    crimsonWp.map, crimsonWp.bump,
    plaster.map, plaster.bump,
    concrete.map, concrete.bump,
    tile.map, tile.rough,
    darkWood.map, darkWood.bump,
    rusted.map, rusted.rough,
    fabricSofa, zombieSkin, zombieCloth, zombieClothDark,
    paintingPortrait, paintingLandscape, paintingFigure,
    rugTexture, redEyeGlow, muzzleGlow, bloodParticle, tvStaticTex,
  ];

  return {
    woodFloor: wood.map,
    woodFloorBump: wood.bump,
    woodFloorRough: wood.rough,
    greenWallpaper: greenWp.map,
    greenWallpaperBump: greenWp.bump,
    crimsonWallpaper: crimsonWp.map,
    crimsonWallpaperBump: crimsonWp.bump,
    plasterCeiling: plaster.map,
    plasterCeilingBump: plaster.bump,
    concreteFloor: concrete.map,
    concreteFloorBump: concrete.bump,
    checkeredTile: tile.map,
    checkeredTileRough: tile.rough,
    darkWood: darkWood.map,
    darkWoodBump: darkWood.bump,
    rustedMetal: rusted.map,
    rustedMetalRough: rusted.rough,
    fabricSofa,
    zombieSkin,
    zombieCloth,
    zombieClothDark,
    paintingPortrait,
    paintingLandscape,
    paintingFigure,
    rugTexture,
    redEyeGlow,
    muzzleGlow,
    bloodParticle,
    tvStaticCanvas,
    tvStaticCtx,
    tvStaticTex,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
