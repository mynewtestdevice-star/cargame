import * as THREE from 'three';
import { createSeededRandom } from '../../utils/math';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltBumpMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBumpMap: THREE.CanvasTexture;
  facadeMaps: THREE.CanvasTexture[];
  facadeRoughnessMaps: THREE.CanvasTexture[];
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  texture: THREE.CanvasTexture,
  options: {
    color?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
    clamp?: boolean;
  } = {}
): THREE.CanvasTexture {
  texture.colorSpace = options.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (options.clamp) {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  if (options.repeatX !== undefined || options.repeatY !== undefined) {
    texture.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  if (options.anisotropy !== undefined) {
    texture.anisotropy = options.anisotropy;
  }
  texture.needsUpdate = true;
  return texture;
}

function createAsphaltTextures(anisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#31353b';
  cctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#c8c8c8'; // ~0.78 roughness base
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(101);

  // Subtle aggregate grain & mineral flecks
  for (let i = 0; i < 24000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = rand() > 0.85 ? 2 : 1;
    const tone = 38 + Math.floor(rand() * 34);
    cctx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 5})`;
    cctx.fillRect(x, y, w, w);

    const bTone = 96 + Math.floor(rand() * 68);
    bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
    bctx.fillRect(x, y, w, w);

    const rTone = 175 + Math.floor(rand() * 65);
    rctx.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
    rctx.fillRect(x, y, w, w);
  }

  // Subtle longitudinal tire wear bands (darker & slightly smoother)
  const tireBands = [0.22, 0.36, 0.64, 0.78];
  for (const band of tireBands) {
    const bx = band * size;
    const grad = cctx.createLinearGradient(bx - 26, 0, bx + 26, 0);
    grad.addColorStop(0, 'rgba(18,20,24,0)');
    grad.addColorStop(0.5, 'rgba(18,20,24,0.22)');
    grad.addColorStop(1, 'rgba(18,20,24,0)');
    cctx.fillStyle = grad;
    cctx.fillRect(bx - 26, 0, 52, size);

    const rgrad = rctx.createLinearGradient(bx - 26, 0, bx + 26, 0);
    rgrad.addColorStop(0, 'rgba(130,130,130,0)');
    rgrad.addColorStop(0.5, 'rgba(130,130,130,0.42)');
    rgrad.addColorStop(1, 'rgba(130,130,130,0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(bx - 26, 0, 52, size);
  }

  const asphaltMap = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    color: true,
    repeatX: 2,
    repeatY: 36,
    anisotropy,
  });
  const asphaltRoughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), {
    repeatX: 2,
    repeatY: 36,
    anisotropy,
  });
  const asphaltBumpMap = configureTexture(new THREE.CanvasTexture(bumpCanvas), {
    repeatX: 2,
    repeatY: 36,
    anisotropy,
  });

  return { asphaltMap, asphaltRoughnessMap, asphaltBumpMap };
}

function createSidewalkTextures(anisotropy: number) {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = createSeededRandom(202);

  cctx.fillStyle = '#c8c2b7';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const tileSize = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = Math.floor((rand() - 0.5) * 14);
      cctx.fillStyle = `rgb(${198 + shade}, ${193 + shade}, ${184 + shade})`;
      cctx.fillRect(tx * tileSize + 2, ty * tileSize + 2, tileSize - 4, tileSize - 4);
      bctx.fillStyle = '#9a9a9a';
      bctx.fillRect(tx * tileSize + 2, ty * tileSize + 2, tileSize - 4, tileSize - 4);
    }
  }

  // Fine stone speckle
  for (let i = 0; i < 4000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const delta = rand() > 0.5 ? 22 : -22;
    cctx.fillStyle = delta > 0 ? 'rgba(255,252,245,0.12)' : 'rgba(60,55,48,0.12)';
    cctx.fillRect(x, y, 2, 2);
  }

  // Expansion joints
  cctx.strokeStyle = 'rgba(110,104,96,0.55)';
  cctx.lineWidth = 2;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    const pos = i * tileSize;
    cctx.beginPath();
    cctx.moveTo(pos, 0);
    cctx.lineTo(pos, size);
    cctx.moveTo(0, pos);
    cctx.lineTo(size, pos);
    cctx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.stroke();
  }

  const sidewalkMap = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    color: true,
    repeatX: 2,
    repeatY: 70,
    anisotropy,
  });
  const sidewalkBumpMap = configureTexture(new THREE.CanvasTexture(bumpCanvas), {
    repeatX: 2,
    repeatY: 70,
    anisotropy,
  });

  return { sidewalkMap, sidewalkBumpMap };
}

interface FacadeStyle {
  seed: number;
  wallColor: string;
  mullionColor: string;
  glassTop: string;
  glassBottom: string;
  cols: number;
  rows: number;
  windowRatioW: number;
  windowRatioH: number;
  warmLitChance: number;
}

const FACADE_STYLES: FacadeStyle[] = [
  // 0: Warm architectural limestone with tall recessed bronze-tinted glazing
  {
    seed: 301,
    wallColor: '#cfc6b8',
    mullionColor: '#5c554c',
    glassTop: '#7ea2be',
    glassBottom: '#2d3f50',
    cols: 6,
    rows: 10,
    windowRatioW: 0.68,
    windowRatioH: 0.66,
    warmLitChance: 0.16,
  },
  // 1: Modern anodized charcoal & cool silver glass curtain wall
  {
    seed: 302,
    wallColor: '#363c44',
    mullionColor: '#697482',
    glassTop: '#8db4d1',
    glassBottom: '#26384b',
    cols: 8,
    rows: 12,
    windowRatioW: 0.84,
    windowRatioH: 0.78,
    warmLitChance: 0.2,
  },
  // 2: Pale precast concrete with horizontal louver bands
  {
    seed: 303,
    wallColor: '#d8d7d2',
    mullionColor: '#8d9096',
    glassTop: '#84a6be',
    glassBottom: '#324250',
    cols: 5,
    rows: 9,
    windowRatioW: 0.78,
    windowRatioH: 0.56,
    warmLitChance: 0.14,
  },
  // 3: Architectural sandstone / warm muted clay modern facade
  {
    seed: 304,
    wallColor: '#b79e88',
    mullionColor: '#4e443d',
    glassTop: '#7d9db5',
    glassBottom: '#2c3944',
    cols: 6,
    rows: 10,
    windowRatioW: 0.64,
    windowRatioH: 0.62,
    warmLitChance: 0.18,
  },
];

function createFacadeTexturePair(style: FacadeStyle, anisotropy: number) {
  const w = 512;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  const rand = createSeededRandom(style.seed);

  // Masonry / concrete frame (matte ~0.78 roughness)
  cctx.fillStyle = style.wallColor;
  cctx.fillRect(0, 0, w, h);

  rctx.fillStyle = '#c9c9c9';
  rctx.fillRect(0, 0, w, h);

  // Subtle architectural stone noise
  for (let i = 0; i < 2400; i++) {
    const px = Math.floor(rand() * w);
    const py = Math.floor(rand() * h);
    cctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    cctx.fillRect(px, py, 3, 3);
  }

  const cellW = w / style.cols;
  const cellH = h / style.rows;
  const winW = cellW * style.windowRatioW;
  const winH = cellH * style.windowRatioH;
  const padX = (cellW - winW) * 0.5;
  const padY = (cellH - winH) * 0.5;

  for (let row = 0; row < style.rows; row++) {
    // Horizontal floor spandrel shadow line
    cctx.fillStyle = 'rgba(0,0,0,0.08)';
    cctx.fillRect(0, row * cellH, w, 2);

    for (let col = 0; col < style.cols; col++) {
      const wx = col * cellW + padX;
      const wy = row * cellH + padY;

      // Dark recessed window frame
      cctx.fillStyle = style.mullionColor;
      cctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);

      // Glass vertical reflection gradient
      const grad = cctx.createLinearGradient(wx, wy, wx, wy + winH);
      const isLit = rand() < style.warmLitChance;
      if (isLit) {
        grad.addColorStop(0, '#a8b7c0');
        grad.addColorStop(0.55, '#c9b694');
        grad.addColorStop(1, '#5d5345');
      } else {
        const shift = (rand() - 0.5) * 0.16;
        grad.addColorStop(0, style.glassTop);
        grad.addColorStop(0.55 + shift, '#506b82');
        grad.addColorStop(1, style.glassBottom);
      }
      cctx.fillStyle = grad;
      cctx.fillRect(wx, wy, winW, winH);

      // Subtle diagonal sky specular reflection band on glass
      cctx.fillStyle = 'rgba(255,255,255,0.09)';
      cctx.beginPath();
      cctx.moveTo(wx, wy);
      cctx.lineTo(wx + winW * 0.55, wy);
      cctx.lineTo(wx + winW * 0.25, wy + winH);
      cctx.lineTo(wx, wy + winH);
      cctx.closePath();
      cctx.fill();

      // Thin center vertical mullion
      cctx.fillStyle = style.mullionColor;
      cctx.fillRect(wx + winW * 0.5 - 1, wy, 2, winH);

      // Smooth reflective glass in roughness map (~0.12)
      rctx.fillStyle = '#202020';
      rctx.fillRect(wx, wy, winW, winH);
    }
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), {
      color: true,
      anisotropy,
    }),
    roughnessMap: configureTexture(new THREE.CanvasTexture(roughCanvas), {
      anisotropy,
    }),
  };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Soft rectangular-oval shadow matching vehicle chassis footprint
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, 1.85);
  const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, 118);
  grad.addColorStop(0, 'rgba(6, 8, 12, 0.82)');
  grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.52)');
  grad.addColorStop(0.82, 'rgba(6, 8, 12, 0.16)');
  grad.addColorStop(1, 'rgba(6, 8, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return configureTexture(new THREE.CanvasTexture(canvas), {
    color: false,
    clamp: true,
  });
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const { asphaltMap, asphaltRoughnessMap, asphaltBumpMap } = createAsphaltTextures(maxAnisotropy);
  const { sidewalkMap, sidewalkBumpMap } = createSidewalkTextures(maxAnisotropy);

  const facadeMaps: THREE.CanvasTexture[] = [];
  const facadeRoughnessMaps: THREE.CanvasTexture[] = [];
  for (const style of FACADE_STYLES) {
    const pair = createFacadeTexturePair(style, maxAnisotropy);
    facadeMaps.push(pair.map);
    facadeRoughnessMaps.push(pair.roughnessMap);
  }

  const contactShadowMap = createContactShadowTexture();

  const allTextures: THREE.CanvasTexture[] = [
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    sidewalkMap,
    sidewalkBumpMap,
    ...facadeMaps,
    ...facadeRoughnessMaps,
    contactShadowMap,
  ];

  return {
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    sidewalkMap,
    sidewalkBumpMap,
    facadeMaps,
    facadeRoughnessMaps,
    contactShadowMap,
    dispose: () => {
      for (const tex of allTextures) tex.dispose();
    },
  };
}
