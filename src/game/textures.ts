import Phaser from 'phaser';
import { PlayerCosmetic } from '../types/game';
import { LOFI_GAMEPLAY_FRAMES, drawRecoloredLofiToCanvas } from '../utils/lofiSprites';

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

function makeCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  tex.refresh();
}

export function generateGameTextures(scene: Phaser.Scene, cosmetic: PlayerCosmetic) {
  // Build official tall Lofi animation frames (200x200 transparent sprites) with scarf-only cosmetic recoloring
  for (const frame of LOFI_GAMEPLAY_FRAMES) {
    if (!scene.textures.exists(frame.rawKey)) continue;
    const sourceImg = scene.textures.get(frame.rawKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | undefined;
    if (!sourceImg) continue;
    const w =
      sourceImg instanceof HTMLImageElement
        ? sourceImg.naturalWidth || sourceImg.width
        : sourceImg.width;
    const h =
      sourceImg instanceof HTMLImageElement
        ? sourceImg.naturalHeight || sourceImg.height
        : sourceImg.height;
    makeCanvasTexture(scene, frame.textureKey, w || 200, h || 200, (ctx) => {
      drawRecoloredLofiToCanvas(sourceImg, ctx, cosmetic.scarfColor);
    });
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

  // Ice Spikes Hazard (48x24)
  makeCanvasTexture(scene, 'ice-spikes', 48, 24, (ctx) => {
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = '#0b223f';
    ctx.lineWidth = 2.2;
    for (let x = 0; x < 48; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 1, 23);
      ctx.lineTo(x + 8, 3);
      ctx.lineTo(x + 15, 23);
      ctx.closePath();
      ctx.fill();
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
}
