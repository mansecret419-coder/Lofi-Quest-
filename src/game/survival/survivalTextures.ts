import Phaser from 'phaser';
import { SURVIVAL_ENEMIES } from '../../data/survivalEnemies';
import type { SurvivalEnemyDef } from '../../types/survival';

export function getEnemyTextureKey(enemyId: string): string {
  return `srv-enemy-${enemyId}`;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function addCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement) {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, canvas);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawEnemySprite(scene: Phaser.Scene, def: SurvivalEnemyDef) {
  const key = getEnemyTextureKey(def.id);
  if (scene.textures.exists(key)) return;

  const w = 96;
  const h = 96;
  const [canvas, ctx] = makeCanvas(w, h);
  const { body, accent, highlight, eye, outline } = def.palette;

  ctx.save();
  ctx.translate(48, 56);
  ctx.lineWidth = 3;
  ctx.strokeStyle = outline;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const drawEyes = (lx: number, ly: number, rx: number, ry: number, r = 3.2) => {
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx - 1, ly - 1, Math.max(1, r * 0.35), 0, Math.PI * 2);
    ctx.arc(rx - 1, ry - 1, Math.max(1, r * 0.35), 0, Math.PI * 2);
    ctx.fill();
  };

  switch (def.shape) {
    case 'wolf':
    case 'fox': {
      const isFox = def.shape === 'fox';
      // Fluffy tail
      ctx.fillStyle = isFox ? highlight : accent;
      ctx.beginPath();
      ctx.moveTo(-22, 4);
      ctx.quadraticCurveTo(-40, -14, -36, 12);
      ctx.quadraticCurveTo(-28, 18, -18, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Legs
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -18, 10, 8, 16, 3);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 8, 10, 8, 16, 3);
      ctx.fill();
      ctx.stroke();

      // Body
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(-2, 4, 24, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head + ears
      ctx.beginPath();
      ctx.ellipse(18, -6, 15, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(10, -16);
      ctx.lineTo(14, -29);
      ctx.lineTo(20, -17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(20, -17);
      ctx.lineTo(26, -30);
      ctx.lineTo(30, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Snout
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.ellipse(29, -3, 8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = outline;
      ctx.beginPath();
      ctx.arc(34, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      drawEyes(19, -9, 25, -9, 2.8);
      break;
    }
    case 'boar':
    case 'wolverine': {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -18, 12, 9, 14, 3);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 8, 12, 9, 14, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 2, 27, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stripe / mane
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.ellipse(-2, -10, 18, 6, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Tusks (boar) or claws (wolverine)
      if (def.shape === 'boar') {
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(24, 6);
        ctx.quadraticCurveTo(36, 4, 32, -7);
        ctx.lineTo(22, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(26, 2, 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(13, -5, 20, -4, 3);
      break;
    }
    case 'leopard': {
      // Long tail
      ctx.strokeStyle = body;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-22, 4);
      ctx.quadraticCurveTo(-38, -10, -34, -22);
      ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;

      ctx.fillStyle = body;
      drawRoundedRect(ctx, -18, 10, 8, 15, 3);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 9, 10, 8, 15, 3);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(-2, 4, 24, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spots
      ctx.fillStyle = accent;
      [
        [-12, 2],
        [-2, 7],
        [6, 0],
        [-7, -4],
      ].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(19, -5, 13, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, -16, 4.5, 0, Math.PI * 2);
      ctx.arc(24, -16, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(17, -7, 24, -7, 2.7);
      break;
    }
    case 'spider': {
      // 6 cartoon legs
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4;
      [-1, 1].forEach((side) => {
        [-10, 0, 10].forEach((dy, idx) => {
          ctx.beginPath();
          ctx.moveTo(side * 10, dy * 0.4 + 2);
          ctx.lineTo(side * (24 + idx * 3), dy - 6);
          ctx.lineTo(side * (31 + idx * 2), dy + 14);
          ctx.stroke();
        });
      });
      ctx.lineWidth = 3;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-8, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(6, 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(6, -1, 12, -1, 3);
      break;
    }
    case 'bear': {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -20, 12, 12, 16, 4);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 8, 12, 12, 16, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.ellipse(18, -14, 17, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, -26, 6, 0, Math.PI * 2);
      ctx.arc(25, -26, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.ellipse(27, -11, 7, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(15, -16, 22, -16, 2.8);
      break;
    }
    case 'golem': {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -22, 14, 14, 18, 4);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 8, 14, 14, 18, 4);
      ctx.fill();
      ctx.stroke();

      // Rocky crystal torso
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-26, 16);
      ctx.lineTo(-32, -12);
      ctx.lineTo(-14, -30);
      ctx.lineTo(14, -30);
      ctx.lineTo(32, -12);
      ctx.lineTo(26, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shoulder crystal highlight
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.moveTo(-12, -26);
      ctx.lineTo(4, -38);
      ctx.lineTo(14, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing visor face
      ctx.fillStyle = '#082f49';
      drawRoundedRect(ctx, -14, -14, 28, 14, 5);
      ctx.fill();
      drawEyes(-5, -7, 7, -7, 3.6);
      break;
    }
    case 'serpent': {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(-28, 14);
      ctx.bezierCurveTo(-12, 24, 2, -6, 16, -6);
      ctx.stroke();
      ctx.strokeStyle = body;
      ctx.lineWidth = 13;
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(20, -10, 15, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.moveTo(14, -20);
      ctx.lineTo(20, -32);
      ctx.lineTo(25, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawEyes(20, -13, 27, -12, 2.8);
      break;
    }
    case 'demon': {
      // Glowing cape aura
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-22, -16);
      ctx.lineTo(22, -16);
      ctx.lineTo(32, 26);
      ctx.lineTo(-32, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Torso
      ctx.fillStyle = body;
      drawRoundedRect(ctx, -20, -24, 40, 42, 12);
      ctx.fill();
      ctx.stroke();

      // Horns
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.lineTo(-26, -40);
      ctx.lineTo(-4, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, -22);
      ctx.lineTo(26, -40);
      ctx.lineTo(4, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawEyes(-7, -8, 8, -8, 4);
      break;
    }
    case 'wraith': {
      // Floating ethereal cloak
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-20, -22);
      ctx.quadraticCurveTo(0, -40, 20, -22);
      ctx.lineTo(28, 22);
      ctx.lineTo(12, 12);
      ctx.lineTo(0, 26);
      ctx.lineTo(-12, 12);
      ctx.lineTo(-28, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, -10, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.arc(0, -10, 11, 0, Math.PI * 2);
      ctx.fill();
      drawEyes(-5, -10, 6, -10, 3.4);
      break;
    }
    case 'goat': {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -16, 12, 8, 15, 3);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, 8, 12, 8, 15, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(-2, 4, 22, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(16, -9, 12, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Curved horns
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(12, -18);
      ctx.quadraticCurveTo(0, -34, -8, -22);
      ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      drawEyes(15, -10, 21, -10, 2.7);
      break;
    }
    case 'lizard': {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-22, 8);
      ctx.quadraticCurveTo(-38, 18, -32, 0);
      ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 6, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = highlight;
      [-10, 0, 10].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx - 4, -4);
        ctx.lineTo(sx, -13);
        ctx.lineTo(sx + 4, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      drawEyes(14, 2, 20, 2, 2.8);
      break;
    }
    case 'crab': {
      // Big pincers
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-26, -8, 10, 0.3, Math.PI * 1.8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(26, -8, 10, -Math.PI * 0.8, Math.PI * 0.7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 6, 24, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(-7, -2, 7, -2, 3.2);
      break;
    }
    case 'stalker': {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-22, 24);
      ctx.lineTo(-26, -8);
      ctx.lineTo(-10, -28);
      ctx.lineTo(12, -26);
      ctx.lineTo(28, -4);
      ctx.lineTo(22, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.lineTo(-4, -36);
      ctx.lineTo(6, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawEyes(-4, -8, 8, -8, 3.8);
      break;
    }
    case 'moth':
    case 'bat': {
      const isBat = def.shape === 'bat';
      ctx.fillStyle = isBat ? accent : body;
      // Left & right wings
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-28, -30, -38, -6);
      ctx.quadraticCurveTo(-28, 18, -6, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(28, -30, 38, -6);
      ctx.quadraticCurveTo(28, 18, 6, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isBat ? body : accent;
      ctx.beginPath();
      ctx.ellipse(0, 2, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(-4, -3, 5, -3, 2.8);
      break;
    }
    case 'owl':
    case 'raven': {
      const isOwl = def.shape === 'owl';
      // Wings
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(-18, 2, 14, 10, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(18, 2, 14, 10, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Beak
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(10, 4);
      ctx.lineTo(0, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isOwl) {
        drawEyes(-6, -7, 6, -7, 3.8);
      } else {
        drawEyes(-5, -7, 6, -7, 2.9);
      }
      break;
    }
  }

  ctx.restore();
  addCanvasTexture(scene, key, canvas);
}

function drawPropsAndVfx(scene: Phaser.Scene) {
  // Snowball projectile
  {
    const [c, ctx] = makeCanvas(32, 32);
    const grad = ctx.createRadialGradient(12, 11, 2, 16, 16, 13);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#bae6fd');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(16, 16, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    addCanvasTexture(scene, 'srv-snowball', c);
  }

  // Non-lethal frost orb (enemy caster)
  {
    const [c, ctx] = makeCanvas(30, 30);
    const grad = ctx.createRadialGradient(11, 11, 2, 15, 15, 12);
    grad.addColorStop(0, '#f0abfc');
    grad.addColorStop(0.55, '#818cf8');
    grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#e0e7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(15, 15, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    addCanvasTexture(scene, 'srv-frost-orb', c);
  }

  // Sparkle calm puff
  {
    const [c, ctx] = makeCanvas(28, 28);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 12 : 4.5;
      const a = (i * Math.PI) / 4;
      const x = 14 + Math.cos(a) * r;
      const y = 14 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    addCanvasTexture(scene, 'srv-calm-star', c);
  }

  // Unstable / cracking ice tile
  {
    const [c, ctx] = makeCanvas(64, 64);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 64, 16);
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(28, 34);
    ctx.lineTo(22, 52);
    ctx.moveTo(42, 10);
    ctx.lineTo(36, 28);
    ctx.lineTo(50, 46);
    ctx.stroke();
    addCanvasTexture(scene, 'srv-tile-unstable', c);
  }

  // Collapsing Frostfall platform tile
  {
    const [c, ctx] = makeCanvas(64, 34);
    ctx.fillStyle = '#67e8f9';
    drawRoundedRect(ctx, 2, 2, 60, 28, 8);
    ctx.fill();
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#f0f9ff';
    ctx.fillRect(6, 5, 52, 8);
    ctx.strokeStyle = '#155e75';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 12);
    ctx.lineTo(26, 26);
    ctx.moveTo(44, 10);
    ctx.lineTo(38, 25);
    ctx.stroke();
    addCanvasTexture(scene, 'srv-tile-collapsing', c);
  }

  // Environmental landmarks (simple readable alpine/tundra/frostfall silhouettes)
  {
    const [c, ctx] = makeCanvas(160, 140);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 26, 58, 108, 78, 6);
    ctx.fill();
    ctx.stroke();
    // Snowy roof
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(12, 62);
    ctx.lineTo(80, 14);
    ctx.lineTo(148, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing window + door
    ctx.fillStyle = '#fef08a';
    drawRoundedRect(ctx, 42, 76, 26, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    drawRoundedRect(ctx, 88, 82, 28, 54, 4);
    ctx.fill();
    ctx.stroke();
    addCanvasTexture(scene, 'srv-prop-cabin', c);
  }

  {
    const [c, ctx] = makeCanvas(120, 190);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 32, 34, 56, 152, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    drawRoundedRect(ctx, 24, 12, 72, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(60, 26, 9, 0, Math.PI * 2);
    ctx.fill();
    addCanvasTexture(scene, 'srv-prop-watchtower', c);
  }

  {
    const [c, ctx] = makeCanvas(150, 130);
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(75, 128, 62, Math.PI, 0);
    ctx.lineTo(116, 128);
    ctx.arc(75, 128, 34, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    addCanvasTexture(scene, 'srv-prop-arch', c);
  }

  {
    const [c, ctx] = makeCanvas(150, 118);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 114);
    ctx.quadraticCurveTo(75, -18, 142, 114);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(75, 114, 34, Math.PI, 0);
    ctx.fill();
    addCanvasTexture(scene, 'srv-prop-cave', c);
  }

  {
    const [c, ctx] = makeCanvas(90, 180);
    const grad = ctx.createLinearGradient(0, 0, 0, 180);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(18, 0, 54, 180);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(32, 14);
    ctx.lineTo(32, 168);
    ctx.moveTo(58, 28);
    ctx.lineTo(58, 162);
    ctx.stroke();
    addCanvasTexture(scene, 'srv-prop-waterfall', c);
  }

  {
    const [c, ctx] = makeCanvas(120, 150);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 8);
    ctx.lineTo(94, 80);
    ctx.lineTo(78, 146);
    ctx.lineTo(42, 146);
    ctx.lineTo(26, 80);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(60, 22);
    ctx.lineTo(78, 78);
    ctx.lineTo(58, 110);
    ctx.closePath();
    ctx.fill();
    addCanvasTexture(scene, 'srv-prop-crystal', c);
  }

  {
    const [c, ctx] = makeCanvas(110, 145);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(46, 98, 18, 44);
    ctx.strokeRect(46, 98, 18, 44);
    ctx.fillStyle = '#0f766e';
    [
      [55, 16, 26, 62, 84, 62],
      [55, 42, 18, 92, 92, 92],
      [55, 68, 12, 116, 98, 116],
    ].forEach(([tx, ty, lx, ly, rx, ry]) => {
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(lx, ly);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    addCanvasTexture(scene, 'srv-prop-tree', c);
  }

  {
    const [c, ctx] = makeCanvas(130, 110);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(18, 36, 28, 70);
    ctx.strokeRect(18, 36, 28, 70);
    ctx.fillRect(58, 60, 52, 46);
    ctx.strokeRect(58, 60, 52, 46);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(14, 32, 36, 10);
    addCanvasTexture(scene, 'srv-prop-ruin', c);
  }
}

export function generateSurvivalTextures(scene: Phaser.Scene): void {
  drawPropsAndVfx(scene);
  for (const def of SURVIVAL_ENEMIES) {
    drawEnemySprite(scene, def);
  }
}
