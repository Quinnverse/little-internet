import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  FloorTone,
  HouseStyle,
  RoomLighting,
  WallpaperTone,
} from '../types.ts';

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(str)) {
        return true;
      }
    }
    const vendor = String(gl.getParameter(gl.VENDOR) ?? '');
    const ren = String(gl.getParameter(gl.RENDERER) ?? '');
    if (/SwiftShader|llvmpipe|softpipe|Mesa/i.test(`${vendor} ${ren}`)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new RoomEnvironment();
  const rt = pmrem.fromScene(env, 0.04);
  env.dispose();
  pmrem.dispose();
  return rt.texture;
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTexture(
  tone: FloorTone,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (tone === 'stone-tile') {
    ctx.fillStyle = '#DED8CE';
    ctx.fillRect(0, 0, 512, 512);
    const tile = 128;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const shade = ((x + y) / tile) % 2 === 0 ? '#E3DDD3' : '#D9D2C7';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
        // Subtle stone speckles
        ctx.fillStyle = 'rgba(120,110,98,0.12)';
        for (let i = 0; i < 14; i++) {
          ctx.fillRect(
            x + 8 + ((i * 37) % (tile - 16)),
            y + 10 + ((i * 53) % (tile - 20)),
            3,
            2
          );
        }
      }
    }
    return finalizeCanvasTexture(canvas, anisotropy, 2, 2);
  }

  if (tone === 'tatami-mat') {
    ctx.fillStyle = '#CEC8A6';
    ctx.fillRect(0, 0, 512, 512);
    // Woven straw lines
    ctx.strokeStyle = 'rgba(130, 124, 92, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 512; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    // Dark green cloth tatami borders
    ctx.strokeStyle = '#3B5644';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 250, 502);
    ctx.strokeRect(256, 5, 250, 502);
    return finalizeCanvasTexture(canvas, anisotropy, 2, 2);
  }

  // honey-oak or cedar-plank
  const isCedar = tone === 'cedar-plank';
  ctx.fillStyle = isCedar ? '#BA9066' : '#DABF9D';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const toneShift = (row % 3) * 6 - 6;
    const r = (isCedar ? 184 : 216) + toneShift;
    const g = (isCedar ? 142 : 188) + toneShift;
    const b = (isCedar ? 100 : 152) + toneShift;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y + 1, 512, plankH - 2);

    // Wood grain streaks
    ctx.strokeStyle = isCedar ? 'rgba(102, 68, 38, 0.16)' : 'rgba(138, 102, 66, 0.14)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) {
      const gy = y + 10 + k * 11;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (k % 2 === 0 ? 3 : -3), 340, gy - 2, 512, gy + 1);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = isCedar ? 'rgba(92, 60, 34, 0.35)' : 'rgba(132, 98, 66, 0.25)';
    ctx.fillRect(0, y, 512, 2);
    const splitX = ((row * 173 + 90) % 420) + 40;
    ctx.fillRect(splitX, y, 2, plankH);
  }

  return finalizeCanvasTexture(canvas, anisotropy, 2.5, 2.5);
}

export function createWallTexture(
  tone: WallpaperTone,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const baseMap: Record<WallpaperTone, string> = {
    'warm-linen': '#F3EDE2',
    'sage-plaster': '#E2EBE1',
    'blush-paper': '#F5E7E9',
    'midnight-ink': '#2A303D',
  };
  ctx.fillStyle = baseMap[tone];
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical paper/linen weave
  const lineAlpha = tone === 'midnight-ink' ? 'rgba(255,255,255,0.03)' : 'rgba(120,104,84,0.045)';
  ctx.fillStyle = lineAlpha;
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 1, 256);
  }
  for (let y = 0; y < 256; y += 6) {
    ctx.fillRect(0, y, 256, 1);
  }

  return finalizeCanvasTexture(canvas, anisotropy, 3, 2);
}

export function createRugTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EFE5D5';
  ctx.fillRect(0, 0, 512, 384);

  // Terracotta & sage border stripes
  ctx.strokeStyle = '#C25934';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, 464, 336);

  ctx.strokeStyle = '#2F6B4F';
  ctx.lineWidth = 6;
  ctx.strokeRect(44, 44, 424, 296);

  // Soft woven crosshatch
  ctx.fillStyle = 'rgba(130, 108, 86, 0.08)';
  for (let x = 56; x < 456; x += 12) {
    ctx.fillRect(x, 54, 2, 276);
  }

  return finalizeCanvasTexture(canvas, anisotropy, 1, 1);
}

export function createNotebookTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  // Cream spread
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, 512, 360);

  // Center crease shadow
  const grad = ctx.createLinearGradient(244, 0, 268, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, 'rgba(110,90,70,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(240, 0, 32, 360);

  // Ruled lines on left page
  ctx.strokeStyle = '#E6DFD3';
  ctx.lineWidth = 2;
  for (let y = 52; y < 325; y += 26) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(226, y);
    ctx.stroke();
  }

  // Handwritten ink lines & tiny taped polaroid
  ctx.fillStyle = '#4A433C';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(32, 42 + i * 26, 120 + ((i * 29) % 55), 4);
  }

  // Little glued polaroid on right page
  ctx.save();
  ctx.translate(370, 130);
  ctx.rotate(0.08);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#D5CBBF';
  ctx.lineWidth = 3;
  ctx.fillRect(-60, -70, 120, 136);
  ctx.strokeRect(-60, -70, 120, 136);
  ctx.fillStyle = '#6EA38C';
  ctx.fillRect(-48, -58, 96, 86);
  ctx.fillStyle = '#E8A87C';
  ctx.beginPath();
  ctx.arc(16, -24, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Golden star stickers
  ctx.fillStyle = '#F2C14E';
  ctx.beginPath();
  ctx.arc(330, 265, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(375, 280, 11, 0, Math.PI * 2);
  ctx.fill();

  return finalizeCanvasTexture(canvas, anisotropy, 1, 1);
}

export function createRetroMonitorTexture(
  siteTitle: string,
  handle: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Retro OS teal desktop
  ctx.fillStyle = '#1E463C';
  ctx.fillRect(0, 0, 512, 384);

  // Classic browser window
  ctx.fillStyle = '#F6F1E6';
  ctx.fillRect(36, 30, 440, 300);

  // Titlebar
  ctx.fillStyle = '#2F6B4F';
  ctx.fillRect(36, 30, 440, 34);
  ctx.fillStyle = '#FAF8F4';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(handle.slice(0, 28), 52, 53);

  // Address strip
  ctx.fillStyle = '#E8E0D1';
  ctx.fillRect(48, 74, 416, 24);
  ctx.fillStyle = '#57534E';
  ctx.font = '13px monospace';
  ctx.fillText(`https://${handle}`, 58, 90);

  // Site heading inside screen
  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 20px serif';
  ctx.fillText(siteTitle.slice(0, 26), 54, 134);

  // Two tiny scrapbook cards
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(54, 152, 190, 145);
  ctx.fillStyle = '#C25934';
  ctx.fillRect(64, 162, 170, 82);
  ctx.fillStyle = '#57534E';
  ctx.fillRect(64, 256, 130, 10);
  ctx.fillRect(64, 274, 95, 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(262, 152, 190, 145);
  ctx.fillStyle = '#2F6B4F';
  ctx.fillRect(272, 162, 170, 82);
  ctx.fillStyle = '#57534E';
  ctx.fillRect(272, 256, 140, 10);
  ctx.fillRect(272, 274, 105, 8);

  // Taskbar
  ctx.fillStyle = '#CFC7B8';
  ctx.fillRect(0, 346, 512, 38);
  ctx.fillStyle = '#2F6B4F';
  ctx.fillRect(10, 353, 80, 24);

  return finalizeCanvasTexture(canvas, anisotropy, 1, 1);
}

export function createWindowViewTexture(
  houseStyle: HouseStyle,
  lighting: RoomLighting,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const isNight = lighting === 'night-lamp';
  const isRain = lighting === 'rainy-afternoon';

  const skyTop = isNight ? '#162033' : isRain ? '#9FB1BA' : '#8FC3DF';
  const skyBot = isNight ? '#2B3A55' : isRain ? '#CBD7DC' : '#E7F2F7';

  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(1, skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  if (isNight) {
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.arc(360, 95, 32, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 24; i++) {
      ctx.fillRect((i * 89) % 480 + 16, (i * 53) % 210 + 18, 3, 3);
    }
  } else if (!isRain) {
    ctx.fillStyle = 'rgba(255, 247, 214, 0.9)';
    ctx.beginPath();
    ctx.arc(380, 92, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  if (houseStyle === 'villa') {
    // Ocean band
    ctx.fillStyle = isNight ? '#20374F' : '#538FB3';
    ctx.fillRect(0, 236, 512, 148);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(60, 265, 95, 4);
    ctx.fillRect(280, 292, 110, 4);
  } else if (houseStyle === 'cabin') {
    // Pine silhouettes
    ctx.fillStyle = isNight ? '#1D3326' : '#3C6A4C';
    for (let i = 0; i < 6; i++) {
      const cx = 55 + i * 82;
      ctx.beginPath();
      ctx.moveTo(cx, 150 + (i % 2) * 28);
      ctx.lineTo(cx - 56, 384);
      ctx.lineTo(cx + 56, 384);
      ctx.closePath();
      ctx.fill();
    }
  } else if (houseStyle === 'courtyard') {
    // Bamboo stalks
    ctx.strokeStyle = isNight ? '#2D4A30' : '#558452';
    ctx.lineWidth = 14;
    for (const bx of [90, 145, 375, 430]) {
      ctx.beginPath();
      ctx.moveTo(bx, 384);
      ctx.lineTo(bx + 10, 0);
      ctx.stroke();
    }
  } else {
    // Loft rooftops & distant hills
    ctx.fillStyle = isNight ? '#242B3A' : '#85A38C';
    ctx.beginPath();
    ctx.moveTo(0, 384);
    ctx.lineTo(0, 265);
    ctx.quadraticCurveTo(160, 210, 320, 260);
    ctx.quadraticCurveTo(430, 290, 512, 240);
    ctx.lineTo(512, 384);
    ctx.closePath();
    ctx.fill();
  }

  if (isRain) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      const rx = (i * 47 + 20) % 500;
      const ry = (i * 71 + 15) % 320;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 42);
      ctx.stroke();
    }
  }

  return finalizeCanvasTexture(canvas, anisotropy, 1, 1);
}

export function createPolaroidTexture(
  paletteIdx: number,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 190;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, 160, 190);

  const palettes = [
    ['#D58863', '#2F6B4F'],
    ['#6EA0BC', '#E7C88B'],
    ['#7C9878', '#D7C1A7'],
    ['#C25934', '#EBC9A6'],
  ];
  const [bg, fg] = palettes[paletteIdx % palettes.length];
  ctx.fillStyle = bg;
  ctx.fillRect(14, 14, 132, 130);

  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(80, 74, 34, 0, Math.PI * 2);
  ctx.fill();

  return finalizeCanvasTexture(canvas, anisotropy, 1, 1);
}
