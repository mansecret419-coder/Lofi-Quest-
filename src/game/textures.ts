import Phaser from 'phaser';
import { PlayerCosmetic } from '../types/game';
import {
  LOFI_FRAME_SIZE,
  LOFI_GAMEPLAY_FRAMES,
  LOFI_SHEET_COLS,
  LOFI_SHEET_ROWS,
  LOFI_SPRITESHEET_KEY,
  drawRecoloredLofiToCanvas,
} from '../utils/lofiSprites';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const MAX_LOFI_SHEET_CACHE = 16;
const lofiSheetCanvasCache = new Map<string, HTMLCanvasElement>();

function makeCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  if (scene.textures.exists(key)) {
    return scene.textures.get(key);
  }
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return null;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  tex.refresh();
  return tex;
}

export function generateGameTextures(scene: Phaser.Scene, cosmetic: PlayerCosmetic): boolean {
  // Build unified official tall Lofi spritesheet (4x4 grid of 200x200 frames) with cached scarf recoloring
  const scarfKey = cosmetic.scarfColor.toLowerCase();
  const sheetWidth = LOFI_SHEET_COLS * LOFI_FRAME_SIZE;
  const sheetHeight = LOFI_SHEET_ROWS * LOFI_FRAME_SIZE;
  let sheetChanged = false;

  const alreadyMatchingSheet =
    scene.textures.exists(LOFI_SPRITESHEET_KEY) &&
    scene.registry.get('lofiSheetScarf') === scarfKey;

  if (!alreadyMatchingSheet) {
    let cachedCanvas = lofiSheetCanvasCache.get(scarfKey);
    if (!cachedCanvas) {
      const built = document.createElement('canvas');
      built.width = sheetWidth;
      built.height = sheetHeight;
      const builtCtx = built.getContext('2d');

      const scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = LOFI_FRAME_SIZE;
      scratchCanvas.height = LOFI_FRAME_SIZE;
      const scratchCtx = scratchCanvas.getContext('2d');

      let allFramesPresent = true;
      if (builtCtx) {
        for (const frame of LOFI_GAMEPLAY_FRAMES) {
          const col = frame.frameIndex % LOFI_SHEET_COLS;
          const row = Math.floor(frame.frameIndex / LOFI_SHEET_COLS);
          const cellX = col * LOFI_FRAME_SIZE;
          const cellY = row * LOFI_FRAME_SIZE;

          if (scene.textures.exists(frame.rawKey)) {
            const sourceImg = scene.textures.get(frame.rawKey).getSourceImage() as
              | HTMLImageElement
              | HTMLCanvasElement
              | undefined;
            if (sourceImg && scratchCtx) {
              scratchCtx.clearRect(0, 0, LOFI_FRAME_SIZE, LOFI_FRAME_SIZE);
              drawRecoloredLofiToCanvas(sourceImg, scratchCtx, cosmetic.scarfColor);
              builtCtx.drawImage(scratchCanvas, cellX, cellY, LOFI_FRAME_SIZE, LOFI_FRAME_SIZE);
            } else if (sourceImg) {
              builtCtx.drawImage(sourceImg, cellX, cellY, LOFI_FRAME_SIZE, LOFI_FRAME_SIZE);
            } else {
              allFramesPresent = false;
            }
          } else {
            allFramesPresent = false;
          }
        }
      }

      if (allFramesPresent) {
        if (lofiSheetCanvasCache.size >= MAX_LOFI_SHEET_CACHE) {
          const oldestKey = lofiSheetCanvasCache.keys().next().value;
          if (oldestKey !== undefined) {
            lofiSheetCanvasCache.delete(oldestKey);
          }
        }
        lofiSheetCanvasCache.set(scarfKey, built);
      }
      cachedCanvas = built;
    }

    if (scene.textures.exists(LOFI_SPRITESHEET_KEY)) {
      scene.textures.remove(LOFI_SPRITESHEET_KEY);
    }
    const sheetTex = scene.textures.createCanvas(LOFI_SPRITESHEET_KEY, sheetWidth, sheetHeight);
    if (sheetTex) {
      const sheetCtx = sheetTex.getContext();
      sheetCtx.clearRect(0, 0, sheetWidth, sheetHeight);
      sheetCtx.drawImage(cachedCanvas, 0, 0, sheetWidth, sheetHeight);

      for (const frame of LOFI_GAMEPLAY_FRAMES) {
        const col = frame.frameIndex % LOFI_SHEET_COLS;
        const row = Math.floor(frame.frameIndex / LOFI_SHEET_COLS);
        sheetTex.add(
          frame.frameIndex,
          0,
          col * LOFI_FRAME_SIZE,
          row * LOFI_FRAME_SIZE,
          LOFI_FRAME_SIZE,
          LOFI_FRAME_SIZE
        );
      }

      sheetTex.refresh();
      scene.registry.set('lofiSheetScarf', scarfKey);
      sheetChanged = true;
    }
  }

  // Daytime snowy stone tile (64x64)
  makeCanvasTexture(scene, 'tile-snow-day', 64, 64, (ctx) => {
    ctx.fillStyle = '#4f6d8f';
    ctx.fillRect(0, 14, 64, 50);
    ctx.fillStyle = '#385273';
    ctx.fillRect(4, 24, 26, 16);
    ctx.fillRect(34, 28, 24, 14);
    ctx.fillRect(14, 44, 34, 14);
    ctx.strokeStyle = '#182840';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    // Crisp snow cap
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 18);
    ctx.quadraticCurveTo(50, 25, 38, 17);
    ctx.quadraticCurveTo(24, 24, 12, 16);
    ctx.quadraticCurveTo(4, 21, 0, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(0, 0, 64, 4);
  });

  // Night moonlit ruins tile (64x64)
  makeCanvasTexture(scene, 'tile-snow-night', 64, 64, (ctx) => {
    ctx.fillStyle = '#2d2954';
    ctx.fillRect(0, 14, 64, 50);
    ctx.fillStyle = '#1f1c3d';
    ctx.fillRect(6, 24, 24, 16);
    ctx.fillRect(35, 30, 22, 14);
    ctx.fillRect(16, 46, 32, 12);
    ctx.strokeStyle = '#0e0c24';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    // Moonlit snow cap
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 17);
    ctx.quadraticCurveTo(48, 24, 36, 16);
    ctx.quadraticCurveTo(20, 23, 8, 16);
    ctx.lineTo(0, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(0, 0, 64, 3);
  });

  // Wooden bridge plank (96x24)
  makeCanvasTexture(scene, 'tile-bridge', 96, 24, (ctx) => {
    ctx.fillStyle = '#8b542f';
    drawRoundedRect(ctx, 2, 4, 92, 16, 5);
    ctx.fill();
    ctx.strokeStyle = '#2b180c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = '#c08457';
    ctx.beginPath();
    ctx.moveTo(10, 9);
    ctx.lineTo(86, 9);
    ctx.moveTo(32, 4);
    ctx.lineTo(32, 20);
    ctx.moveTo(64, 4);
    ctx.lineTo(64, 20);
    ctx.stroke();
  });

  // Gold Coin (30x30)
  makeCanvasTexture(scene, 'coin', 30, 30, (ctx) => {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#2b180c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(15, 15, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(15, 15, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(13.5, 9, 3, 12);
  });

  // Sui Droplet Collectible (28x34)
  makeCanvasTexture(scene, 'sui-shard', 28, 34, (ctx) => {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#09172e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 3);
    ctx.quadraticCurveTo(25, 16, 25, 22);
    ctx.arc(14, 22, 11, 0, Math.PI);
    ctx.quadraticCurveTo(3, 16, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(14, 22, 6, -0.5, 2.5);
    ctx.stroke();
  });

  // Purple Frost Slime Enemy (44x36)
  for (const frame of [0, 1]) {
    makeCanvasTexture(scene, `slime-${frame}`, 44, 36, (ctx) => {
      const squish = frame === 1 ? 3 : 0;
      ctx.fillStyle = '#4c2c7a';
      ctx.strokeStyle = '#0f0821';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, 32);
      ctx.quadraticCurveTo(6, 6 + squish, 22, 6 + squish);
      ctx.quadraticCurveTo(38, 6 + squish, 40, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7e52bd';
      ctx.beginPath();
      ctx.ellipse(17, 15 + squish, 7, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();
      // Angry eyes
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(15, 21 + squish, 3.2, 0, Math.PI * 2);
      ctx.arc(28, 21 + squish, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f0821';
      ctx.beginPath();
      ctx.arc(15, 21 + squish, 1.4, 0, Math.PI * 2);
      ctx.arc(28, 21 + squish, 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Danger Red Spikes Hazard (48x24)
  makeCanvasTexture(scene, 'ice-spikes', 48, 24, (ctx) => {
    // Subtle crimson aura behind each spike for immediate contrast on snow & dark ruins
    for (let x = 0; x < 48; x += 16) {
      const cx = x + 8;
      const glow = ctx.createRadialGradient(cx, 15, 1, cx, 15, 11);
      glow.addColorStop(0, 'rgba(239, 68, 68, 0.42)');
      glow.addColorStop(0.6, 'rgba(220, 38, 38, 0.18)');
      glow.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x, 2, 16, 22);
    }

    ctx.lineJoin = 'miter';
    ctx.lineWidth = 2.2;

    for (let x = 0; x < 48; x += 16) {
      const leftX = x + 1.2;
      const tipX = x + 8;
      const rightX = x + 14.8;
      const tipY = 2.5;
      const baseY = 22.8;

      // Primary rich crimson red body (lit left/center)
      const bodyGrad = ctx.createLinearGradient(tipX, tipY, tipX, baseY);
      bodyGrad.addColorStop(0, '#ef4444');
      bodyGrad.addColorStop(0.55, '#dc2626');
      bodyGrad.addColorStop(1, '#991b1b');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(leftX, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(rightX, baseY);
      ctx.closePath();
      ctx.fill();

      // Darker red right facet shading for 3D depth & sharp blade edge
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY + 0.5);
      ctx.lineTo(rightX, baseY);
      ctx.lineTo(tipX, baseY);
      ctx.closePath();
      ctx.fill();

      // Subtle bright red/rose highlight along left edge and center ridge
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(leftX + 1.6, baseY - 1.5);
      ctx.lineTo(tipX - 0.3, tipY + 1.6);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 202, 202, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY + 2);
      ctx.lineTo(tipX, baseY - 2);
      ctx.stroke();

      // Crisp dark ink outline matching LOFI QUEST art style
      ctx.strokeStyle = '#2a060b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(leftX, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(rightX, baseY);
      ctx.closePath();
      ctx.stroke();
    }
  });

  // Movable Wooden Crate (48x48)
  makeCanvasTexture(scene, 'crate', 48, 48, (ctx) => {
    ctx.fillStyle = '#a06237';
    ctx.strokeStyle = '#2b180c';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 2, 2, 44, 44, 5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#6c3e1e';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 32, 32);
    ctx.beginPath();
    ctx.moveTo(9, 9);
    ctx.lineTo(39, 39);
    ctx.moveTo(39, 9);
    ctx.lineTo(9, 39);
    ctx.stroke();
  });

  // Rune Switch Plate (56x18)
  for (const active of [false, true]) {
    makeCanvasTexture(scene, active ? 'rune-on' : 'rune-off', 56, 18, (ctx) => {
      ctx.fillStyle = active ? '#0ea5e9' : '#475569';
      ctx.strokeStyle = '#09172e';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 2, 5, 52, 11, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = active ? '#a5f3fc' : '#94a3b8';
      ctx.fillRect(14, 2, 28, 4);
    });
  }

  // Stone Ice Barrier Gate (42x184) sized to block tall Lofi until unlocked
  makeCanvasTexture(scene, 'ice-gate', 42, 184, (ctx) => {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#08203e';
    ctx.lineWidth = 3.5;
    drawRoundedRect(ctx, 3, 3, 36, 178, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 18);
    ctx.lineTo(14, 166);
    ctx.moveTo(28, 18);
    ctx.lineTo(28, 166);
    ctx.stroke();
  });

  // Glowing Ancient Crystal (44x58)
  makeCanvasTexture(scene, 'ancient-crystal', 44, 58, (ctx) => {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(22, 29, 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, 4);
    ctx.lineTo(38, 22);
    ctx.lineTo(32, 50);
    ctx.lineTo(22, 55);
    ctx.lineTo(12, 50);
    ctx.lineTo(6, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#cffafe';
    ctx.beginPath();
    ctx.moveTo(22, 9);
    ctx.lineTo(30, 22);
    ctx.lineTo(22, 46);
    ctx.lineTo(16, 22);
    ctx.closePath();
    ctx.fill();
  });

  // Castle Portal Archway (116x168) scaled proportionally to tall Lofi
  makeCanvasTexture(scene, 'portal-arch', 116, 168, (ctx) => {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    drawRoundedRect(ctx, 6, 8, 104, 156, 52);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    drawRoundedRect(ctx, 24, 30, 68, 134, 34);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.globalAlpha = 0.45;
    drawRoundedRect(ctx, 36, 44, 44, 114, 22);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  // Rescue Cage (68x74)
  for (const open of [false, true]) {
    makeCanvasTexture(scene, open ? 'cage-open' : 'cage-locked', 68, 74, (ctx) => {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
      drawRoundedRect(ctx, 4, 8, 60, 62, 8);
      ctx.fill();
      ctx.stroke();
      if (!open) {
        for (const bx of [16, 28, 40, 52]) {
          ctx.beginPath();
          ctx.moveTo(bx, 10);
          ctx.lineTo(bx, 68);
          ctx.stroke();
        }
        // Golden Lock
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(26, 34, 16, 14);
        ctx.strokeRect(26, 34, 16, 14);
      }
    });
  }

  // Stranded Villager (36x50)
  makeCanvasTexture(scene, 'villager', 36, 50, (ctx) => {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    // Coat
    ctx.fillStyle = '#3b82f6';
    drawRoundedRect(ctx, 8, 22, 20, 22, 6);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(18, 15, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Winter Beanie
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(18, 11, 9, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(15, 16, 1.4, 0, Math.PI * 2);
    ctx.arc(21, 16, 1.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Wooden directional sign (56x64)
  makeCanvasTexture(scene, 'wood-sign', 56, 64, (ctx) => {
    ctx.fillStyle = '#6d3e1e';
    ctx.strokeStyle = '#2b180c';
    ctx.lineWidth = 2.5;
    ctx.fillRect(24, 28, 8, 34);
    ctx.strokeRect(24, 28, 8, 34);
    ctx.fillStyle = '#a06237';
    ctx.beginPath();
    ctx.moveTo(6, 12);
    ctx.lineTo(42, 12);
    ctx.lineTo(52, 22);
    ctx.lineTo(42, 32);
    ctx.lineTo(6, 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Snowflake particle (8x8)
  makeCanvasTexture(scene, 'snowflake', 8, 8, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4, 4, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  return sheetChanged;
}
