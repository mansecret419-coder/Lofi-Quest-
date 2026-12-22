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

  // Map 2 Frozen Tundra tile (64x64)
  makeCanvasTexture(scene, 'tile-tundra', 64, 64, (ctx) => {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 12, 64, 52);
    ctx.fillStyle = '#152a45';
    ctx.fillRect(6, 24, 24, 16);
    ctx.fillRect(34, 28, 22, 14);
    ctx.fillRect(14, 46, 34, 12);
    ctx.strokeStyle = '#091526';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.fillStyle = '#a5f3fc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 15);
    ctx.lineTo(48, 20);
    ctx.lineTo(30, 14);
    ctx.lineTo(14, 21);
    ctx.lineTo(0, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 64, 4);
  });

  // Map 3 Frostfall green alpine grass tile (64x64)
  makeCanvasTexture(scene, 'tile-frostfall-grass', 64, 64, (ctx) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 16, 64, 48);
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, 26, 24, 15);
    ctx.fillRect(36, 30, 22, 14);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 18);
    ctx.quadraticCurveTo(48, 24, 34, 17);
    ctx.quadraticCurveTo(18, 24, 0, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#86efac';
    ctx.fillRect(0, 0, 64, 4);
  });

  // Map 3 Frostfall purple crystal stone tile (64x64)
  makeCanvasTexture(scene, 'tile-frostfall-crystal', 64, 64, (ctx) => {
    ctx.fillStyle = '#3b265c';
    ctx.fillRect(0, 14, 64, 50);
    ctx.fillStyle = '#2a1a45';
    ctx.fillRect(6, 24, 24, 16);
    ctx.fillRect(34, 28, 22, 14);
    ctx.strokeStyle = '#140c24';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(0, 0, 64, 14);
    ctx.fillStyle = '#f3e8ff';
    ctx.fillRect(0, 0, 64, 4);
  });

  // Snow-dusted pine tree prop (74x124)
  makeCanvasTexture(scene, 'pine-tree', 74, 124, (ctx) => {
    ctx.fillStyle = '#5c3419';
    ctx.fillRect(31, 92, 12, 30);
    const layers = [
      { y: 12, w: 36, h: 36 },
      { y: 34, w: 50, h: 38 },
      { y: 58, w: 66, h: 42 },
    ];
    layers.forEach((l) => {
      ctx.fillStyle = '#14532d';
      ctx.strokeStyle = '#072213';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(37, l.y);
      ctx.lineTo(37 + l.w / 2, l.y + l.h);
      ctx.lineTo(37 - l.w / 2, l.y + l.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(37, l.y + 2);
      ctx.lineTo(37 + l.w * 0.25, l.y + l.h * 0.42);
      ctx.lineTo(37 - l.w * 0.25, l.y + l.h * 0.42);
      ctx.closePath();
      ctx.fill();
    });
  });

  // Berry bush collectible (42x38)
  makeCanvasTexture(scene, 'berry-bush', 42, 38, (ctx) => {
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(13, 24, 10, 0, Math.PI * 2);
    ctx.arc(29, 24, 10, 0, Math.PI * 2);
    ctx.arc(21, 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb7185';
    for (const [bx, by] of [
      [14, 21],
      [21, 13],
      [27, 22],
      [20, 25],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Fallen branch / timber collectible (44x24)
  makeCanvasTexture(scene, 'wood-branch', 44, 24, (ctx) => {
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#291407';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, 4, 9, 36, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(31, 3);
    ctx.stroke();
  });

  // Shelter unbuilt & built (96x76)
  makeCanvasTexture(scene, 'shelter-unbuilt', 96, 76, (ctx) => {
    ctx.strokeStyle = '#93c5fd';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(12, 70);
    ctx.lineTo(48, 18);
    ctx.lineTo(84, 70);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
  });

  makeCanvasTexture(scene, 'shelter-built', 96, 76, (ctx) => {
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#291407';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 72);
    ctx.lineTo(48, 14);
    ctx.lineTo(88, 72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(48, 56, 10, Math.PI, 0);
    ctx.lineTo(58, 72);
    ctx.lineTo(38, 72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(48, 14);
    ctx.lineTo(66, 40);
    ctx.lineTo(30, 40);
    ctx.closePath();
    ctx.fill();
  });

  // Fireplace broken & lit (56x54)
  for (const lit of [false, true]) {
    makeCanvasTexture(scene, lit ? 'fireplace-lit' : 'fireplace-broken', 56, 54, (ctx) => {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      for (const sx of [10, 22, 34]) {
        drawRoundedRect(ctx, sx, 38, 12, 12, 4);
        ctx.fill();
        ctx.stroke();
      }
      if (lit) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(28, 10);
        ctx.quadraticCurveTo(42, 24, 34, 40);
        ctx.lineTo(22, 40);
        ctx.quadraticCurveTo(14, 24, 28, 10);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(28, 19);
        ctx.quadraticCurveTo(34, 28, 30, 39);
        ctx.lineTo(26, 39);
        ctx.quadraticCurveTo(22, 28, 28, 19);
        ctx.fill();
      }
    });
  }

  // Yeti carved stone symbol (54x64)
  makeCanvasTexture(scene, 'yeti-symbol', 54, 64, (ctx) => {
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 6, 4, 42, 56, 10);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(27, 26, 11, 0, Math.PI * 2);
    ctx.moveTo(19, 17);
    ctx.lineTo(15, 11);
    ctx.moveTo(35, 17);
    ctx.lineTo(39, 11);
    ctx.moveTo(20, 44);
    ctx.lineTo(34, 44);
    ctx.stroke();
  });

  // Journal page / ancient record (32x36)
  makeCanvasTexture(scene, 'journal-page', 32, 36, (ctx) => {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, 4, 4, 24, 28, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(9, 11);
    ctx.lineTo(23, 11);
    ctx.moveTo(9, 17);
    ctx.lineTo(23, 17);
    ctx.moveTo(9, 23);
    ctx.lineTo(19, 23);
    ctx.stroke();
  });

  // Navigation device (40x40)
  makeCanvasTexture(scene, 'nav-device', 40, 40, (ctx) => {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#291407';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(20, 20, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(20, 20, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(20, 11);
    ctx.lineTo(24, 20);
    ctx.lineTo(20, 29);
    ctx.lineTo(16, 20);
    ctx.closePath();
    ctx.fill();
  });

  // Heart of Winter fragment (40x52)
  makeCanvasTexture(scene, 'heart-fragment', 40, 52, (ctx) => {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.beginPath();
    ctx.arc(20, 26, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06b6d4';
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(34, 20);
    ctx.lineTo(26, 47);
    ctx.lineTo(14, 47);
    ctx.lineTo(6, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Ancient Sea Map (46x38)
  makeCanvasTexture(scene, 'ancient-map', 46, 38, (ctx) => {
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, 4, 5, 38, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(11, 24);
    ctx.quadraticCurveTo(23, 10, 35, 18);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Shipwreck wheel / mechanism (52x52)
  makeCanvasTexture(scene, 'ship-wheel', 52, 52, (ctx) => {
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(26, 26, 16, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(26, 26);
      ctx.lineTo(26 + Math.cos(a) * 22, 26 + Math.sin(a) * 22);
      ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(26, 26, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Ancient vessel (140x92)
  makeCanvasTexture(scene, 'ancient-vessel', 140, 92, (ctx) => {
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#291407';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 56);
    ctx.lineTo(130, 56);
    ctx.lineTo(112, 86);
    ctx.lineTo(28, 86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(66, 12, 6, 44);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(72, 14);
    ctx.lineTo(116, 36);
    ctx.lineTo(72, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Purple Frostfall Crystal (54x82)
  makeCanvasTexture(scene, 'purple-crystal', 54, 82, (ctx) => {
    ctx.fillStyle = 'rgba(192, 132, 252, 0.25)';
    ctx.beginPath();
    ctx.arc(27, 45, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9333ea';
    ctx.strokeStyle = '#3b0764';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(27, 6);
    ctx.lineTo(44, 34);
    ctx.lineTo(38, 76);
    ctx.lineTo(16, 76);
    ctx.lineTo(10, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath();
    ctx.moveTo(27, 13);
    ctx.lineTo(34, 35);
    ctx.lineTo(27, 68);
    ctx.lineTo(21, 35);
    ctx.closePath();
    ctx.fill();
  });

  // Crystal Tower off/on (58x112)
  for (const active of [false, true]) {
    makeCanvasTexture(scene, active ? 'crystal-tower-on' : 'crystal-tower-off', 58, 112, (ctx) => {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 14, 42, 30, 66, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = active ? '#c084fc' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(29, 8);
      ctx.lineTo(45, 28);
      ctx.lineTo(38, 46);
      ctx.lineTo(20, 46);
      ctx.lineTo(13, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  // Thaw Fox AI Story Companion (48x36)
  makeCanvasTexture(scene, 'thaw-fox', 48, 36, (ctx) => {
    // Tail
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(10, 22, 8, 5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Body
    ctx.beginPath();
    ctx.ellipse(24, 24, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(35, 16, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ears
    ctx.beginPath();
    ctx.moveTo(30, 10);
    ctx.lineTo(32, 3);
    ctx.lineTo(36, 9);
    ctx.moveTo(37, 9);
    ctx.lineTo(41, 3);
    ctx.lineTo(42, 11);
    ctx.fill();
    ctx.stroke();
    // Cream chest & eye
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(32, 24, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(38, 15, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Frost Spirit NPC (54x76)
  makeCanvasTexture(scene, 'frost-spirit', 54, 76, (ctx) => {
    ctx.fillStyle = 'rgba(103, 232, 249, 0.22)';
    ctx.beginPath();
    ctx.arc(27, 36, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(27, 10);
    ctx.quadraticCurveTo(45, 28, 36, 56);
    ctx.lineTo(27, 68);
    ctx.lineTo(18, 56);
    ctx.quadraticCurveTo(9, 28, 27, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfeff';
    ctx.beginPath();
    ctx.arc(22, 30, 2.5, 0, Math.PI * 2);
    ctx.arc(32, 30, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Boss 1: Frostpeak Sentinel (96x120)
  makeCanvasTexture(scene, 'boss-sentinel', 96, 120, (ctx) => {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 3.5;
    drawRoundedRect(ctx, 18, 28, 60, 74, 14);
    ctx.fill();
    ctx.stroke();
    // Shoulder ice spikes
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(14, 38);
    ctx.lineTo(4, 14);
    ctx.lineTo(28, 28);
    ctx.moveTo(82, 38);
    ctx.lineTo(92, 14);
    ctx.lineTo(68, 28);
    ctx.fill();
    ctx.stroke();
    // Core & Visor
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, 28, 40, 40, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(39, 47, 3.5, 0, Math.PI * 2);
    ctx.arc(57, 47, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(48, 76, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  // Boss 2: Tundra Behemoth (128x108)
  makeCanvasTexture(scene, 'boss-behemoth', 128, 108, (ctx) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#091526';
    ctx.lineWidth = 3.5;
    drawRoundedRect(ctx, 16, 26, 96, 68, 22);
    ctx.fill();
    ctx.stroke();
    // Ice horns
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(28, 30);
    ctx.lineTo(10, 6);
    ctx.lineTo(42, 24);
    ctx.moveTo(100, 30);
    ctx.lineTo(118, 6);
    ctx.lineTo(86, 24);
    ctx.fill();
    ctx.stroke();
    // Glowing eyes
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(46, 52, 5, 0, Math.PI * 2);
    ctx.arc(82, 52, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Boss 3: The Last Guardian (110x142)
  makeCanvasTexture(scene, 'boss-guardian', 110, 142, (ctx) => {
    ctx.fillStyle = '#312e81';
    ctx.strokeStyle = '#090d24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(55, 16);
    ctx.lineTo(94, 52);
    ctx.lineTo(86, 132);
    ctx.lineTo(24, 132);
    ctx.lineTo(16, 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ice Crown
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.moveTo(35, 34);
    ctx.lineTo(42, 8);
    ctx.lineTo(55, 24);
    ctx.lineTo(68, 8);
    ctx.lineTo(75, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Eyes & Core
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(45, 48, 4, 0, Math.PI * 2);
    ctx.arc(65, 48, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(55, 84, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // Heart of Winter suspended orb (72x72)
  makeCanvasTexture(scene, 'heart-of-winter', 72, 72, (ctx) => {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.beginPath();
    ctx.arc(36, 36, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(36, 6);
    ctx.lineTo(60, 36);
    ctx.lineTo(36, 66);
    ctx.lineTo(12, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Ice projectile (26x26)
  makeCanvasTexture(scene, 'ice-projectile', 26, 26, (ctx) => {
    ctx.fillStyle = '#a855f7';
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(13, 13, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Emergent Flower Bloom (32x34)
  makeCanvasTexture(scene, 'flower-bloom', 32, 34, (ctx) => {
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 32);
    ctx.lineTo(16, 15);
    ctx.stroke();
    ctx.fillStyle = '#f472b6';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(16 + Math.cos(a) * 6, 12 + Math.sin(a) * 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(16, 12, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Frostfall Waterfall Backdrop Prop (86x180)
  makeCanvasTexture(scene, 'waterfall-prop', 86, 180, (ctx) => {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    drawRoundedRect(ctx, 12, 0, 62, 180, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.fillRect(26, 8, 8, 164);
    ctx.fillRect(48, 18, 6, 154);
  });
}
