import Phaser from 'phaser';
import { PlayerCosmetic } from '../types/game';
import { drawRecoloredLofiToCanvas, LOFI_GAMEPLAY_FRAMES } from '../utils/lofiSprites';

function makeCanvasTex(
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

/**
 * Extracts crisp transparent 4-frame sit, walk, and run sprites from the project's
 * approved Thaw Fox green-screen sheet (src/assets/images/thaw_fox_frames_1798095408491.jpg).
 * Uses green-screen chroma-keying with despill so dark outlines and orange/white fur stay intact.
 */
export function buildThawFoxFramesFromSheet(scene: Phaser.Scene, rawKey = 'xmas-thaw-fox-raw'): boolean {
  if (!scene.textures.exists(rawKey)) return false;
  const sourceImg = scene.textures.get(rawKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!sourceImg) return false;

  const fullW =
    sourceImg instanceof HTMLImageElement ? sourceImg.naturalWidth || sourceImg.width : sourceImg.width;
  const fullH =
    sourceImg instanceof HTMLImageElement ? sourceImg.naturalHeight || sourceImg.height : sourceImg.height;
  if (!fullW || !fullH) return false;

  const cols = 4;
  const rows = 3;
  const cellW = Math.floor(fullW / cols);
  const cellH = Math.floor(fullH / rows);
  const outW = 96;
  const outH = 74;

  const rowNames: Array<'sit' | 'walk' | 'run'> = ['sit', 'walk', 'run'];

  const scratch = document.createElement('canvas');
  scratch.width = cellW;
  scratch.height = cellH;
  const sCtx = scratch.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return false;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      sCtx.clearRect(0, 0, cellW, cellH);
      sCtx.drawImage(sourceImg, c * cellW, r * cellH, cellW, cellH, 0, 0, cellW, cellH);
      const imgData = sCtx.getImageData(0, 0, cellW, cellH);
      const d = imgData.data;

      // Measure bounding box of non-green foreground so feet stay neatly anchored
      let minX = cellW;
      let maxX = 0;
      let minY = cellH;
      let maxY = 0;

      for (let i = 0; i < d.length; i += 4) {
        const rv = d[i];
        const gv = d[i + 1];
        const bv = d[i + 2];
        const gDominance = gv - Math.max(rv, bv);
        if (gv > 110 && gDominance > 42) {
          d[i + 3] = 0;
          continue;
        }
        // Soft edge despill for anti-aliased fringe
        if (gv > 90 && gDominance > 18) {
          const t = Math.max(0, Math.min(1, (gDominance - 18) / 24));
          d[i + 3] = Math.round(d[i + 3] * (1 - t));
          d[i + 1] = Math.round(Math.min(gv, Math.max(rv, bv) + 14));
        }
        if (d[i + 3] > 28) {
          const px = (i / 4) % cellW;
          const py = Math.floor(i / 4 / cellW);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }

      sCtx.putImageData(imgData, 0, 0);
      const texKey = `xmas-fox-${rowNames[r]}-${c}`;
      makeCanvasTex(scene, texKey, outW, outH, (ctx) => {
        ctx.imageSmoothingEnabled = true;
        if (maxX > minX && maxY > minY) {
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          const fitScale = Math.min((outW - 6) / bw, (outH - 6) / bh);
          const dw = bw * fitScale;
          const dh = bh * fitScale;
          ctx.drawImage(scratch, minX, minY, bw, bh, (outW - dw) / 2, outH - dh - 2, dw, dh);
        } else {
          ctx.drawImage(scratch, 0, 0, cellW, cellH, 0, 0, outW, outH);
        }
      });
    }
  }

  return true;
}

export function generateChristmasEventTextures(scene: Phaser.Scene, cosmetic: PlayerCosmetic) {
  // Reuse official tall Lofi animation frames with scarf-only cosmetic color
  for (const frame of LOFI_GAMEPLAY_FRAMES) {
    if (!scene.textures.exists(frame.rawKey)) continue;
    const sourceImg = scene.textures.get(frame.rawKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | undefined;
    if (!sourceImg) continue;
    const w =
      sourceImg instanceof HTMLImageElement ? sourceImg.naturalWidth || sourceImg.width : sourceImg.width;
    const h =
      sourceImg instanceof HTMLImageElement ? sourceImg.naturalHeight || sourceImg.height : sourceImg.height;
    makeCanvasTex(scene, frame.textureKey, w || 200, h || 200, (ctx) => {
      drawRecoloredLofiToCanvas(sourceImg, ctx, cosmetic.scarfColor);
    });
  }

  // Snowflake
  makeCanvasTex(scene, 'xmas-snow', 8, 8, (ctx) => {
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.arc(4, 4, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Scene 1/2 snowy stone brick tile with hanging icicles (64x64)
  makeCanvasTex(scene, 'xmas-tile-snow', 64, 64, (ctx) => {
    ctx.fillStyle = '#1e3a6e';
    ctx.fillRect(0, 14, 64, 50);
    // Cobblestones
    const bricks = [
      [2, 18, 28, 18],
      [34, 18, 28, 18],
      [14, 40, 36, 20],
      [0, 40, 12, 20],
      [52, 40, 12, 20],
    ];
    for (const [bx, by, bw, bh] of bricks) {
      ctx.fillStyle = '#2b4f8f';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#0c1c3a';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#4f7fc4';
      ctx.fillRect(bx + 2, by + 2, bw - 6, 4);
    }
    // Snow cap + dripping icicles
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 15);
    ctx.lineTo(54, 24);
    ctx.lineTo(44, 14);
    ctx.lineTo(31, 27);
    ctx.lineTo(20, 14);
    ctx.lineTo(8, 22);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(0, 0, 64, 5);
    ctx.fillRect(0, 11, 64, 3);
  });

  // Scene 2 slippery glazed ice block (64x64)
  makeCanvasTex(scene, 'xmas-tile-ice', 64, 64, (ctx) => {
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 0, 64, 14);
    ctx.fillStyle = '#cffafe';
    ctx.fillRect(0, 0, 64, 5);
    // Diagonal sheen stripes signaling slippery footing
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, 48);
    ctx.lineTo(28, 18);
    ctx.moveTo(32, 54);
    ctx.lineTo(54, 20);
    ctx.stroke();
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1, 1, 62, 62);
  });

  // Scene 2 timed collapsing cracked ice tile (64x28)
  makeCanvasTex(scene, 'xmas-tile-collapse', 64, 28, (ctx) => {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(1, 1, 62, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(3, 3, 58, 6);
    // Warning crack lines
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 3);
    ctx.lineTo(26, 13);
    ctx.lineTo(22, 23);
    ctx.moveTo(44, 3);
    ctx.lineTo(39, 15);
    ctx.lineTo(48, 22);
    ctx.stroke();
  });

  // Scene 3 dark cobalt fortress stone tile with cyan icicles (64x64)
  makeCanvasTex(scene, 'xmas-tile-lair', 64, 64, (ctx) => {
    ctx.fillStyle = '#151b3e';
    ctx.fillRect(0, 12, 64, 52);
    const stones = [
      [2, 16, 28, 20],
      [34, 16, 28, 20],
      [12, 40, 40, 22],
      [0, 40, 10, 22],
      [54, 40, 10, 22],
    ];
    for (const [bx, by, bw, bh] of stones) {
      ctx.fillStyle = '#232d63';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#090d24';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
    }
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(64, 12);
    ctx.lineTo(50, 23);
    ctx.lineTo(36, 11);
    ctx.lineTo(20, 25);
    ctx.lineTo(8, 12);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 64, 4);
  });

  // Wooden bridge plank (96x24)
  makeCanvasTex(scene, 'xmas-bridge', 96, 24, (ctx) => {
    ctx.fillStyle = '#7c4a21';
    ctx.strokeStyle = '#271408';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(2, 3, 92, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c08457';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 8);
    ctx.lineTo(86, 8);
    ctx.moveTo(32, 3);
    ctx.lineTo(32, 20);
    ctx.moveTo(64, 3);
    ctx.lineTo(64, 20);
    ctx.stroke();
  });

  // Cozy snowy village cabin (220x185)
  makeCanvasTex(scene, 'xmas-cabin', 220, 185, (ctx) => {
    // Chimney
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(148, 22, 28, 54);
    ctx.strokeRect(148, 22, 28, 54);
    // Log walls
    ctx.fillStyle = '#7c3f1c';
    ctx.fillRect(26, 84, 168, 96);
    ctx.strokeRect(26, 84, 168, 96);
    for (let y = 98; y < 176; y += 16) {
      ctx.strokeStyle = '#45210c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(192, y);
      ctx.stroke();
    }
    // Warm lit windows
    for (const wx of [44, 140]) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(wx, 112, 36, 36);
      ctx.strokeStyle = '#3b1d0a';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, 112, 36, 36);
      ctx.beginPath();
      ctx.moveTo(wx + 18, 112);
      ctx.lineTo(wx + 18, 148);
      ctx.moveTo(wx, 130);
      ctx.lineTo(wx + 36, 130);
      ctx.stroke();
    }
    // Door with wreath
    ctx.fillStyle = '#5b2b10';
    ctx.fillRect(94, 116, 32, 64);
    ctx.strokeStyle = '#291206';
    ctx.strokeRect(94, 116, 32, 64);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(110, 136, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(110, 128, 3, 0, Math.PI * 2);
    ctx.fill();
    // Pitched snowy roof
    ctx.fillStyle = '#3b1e0e';
    ctx.beginPath();
    ctx.moveTo(6, 92);
    ctx.lineTo(110, 22);
    ctx.lineTo(214, 92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(2, 92);
    ctx.lineTo(110, 16);
    ctx.lineTo(218, 92);
    ctx.lineTo(196, 92);
    ctx.lineTo(110, 34);
    ctx.lineTo(24, 92);
    ctx.closePath();
    ctx.fill();
    // Holiday string lights along eaves
    const lightColors = ['#ef4444', '#fde047', '#22c55e', '#38bdf8'];
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = lightColors[i % lightColors.length];
      ctx.beginPath();
      ctx.arc(24 + i * 17, 94 + (i % 2) * 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Snowman (54x78)
  makeCanvasTex(scene, 'xmas-snowman', 54, 78, (ctx) => {
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(27, 58, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(27, 36, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Scarf
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(15, 43, 24, 7);
    ctx.fillRect(30, 45, 7, 16);
    // Carrot nose
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(27, 35);
    ctx.lineTo(39, 38);
    ctx.lineTo(27, 40);
    ctx.closePath();
    ctx.fill();
    // Eyes & buttons
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(23, 32, 2, 0, Math.PI * 2);
    ctx.arc(31, 32, 2, 0, Math.PI * 2);
    ctx.arc(27, 54, 2, 0, Math.PI * 2);
    ctx.arc(27, 62, 2, 0, Math.PI * 2);
    ctx.fill();
    // Top hat
    ctx.fillRect(14, 22, 26, 4);
    ctx.fillRect(19, 8, 16, 15);
  });

  // Lantern post (40x112)
  makeCanvasTex(scene, 'xmas-lantern', 40, 112, (ctx) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(17, 26, 6, 84);
    ctx.fillRect(10, 102, 20, 8);
    ctx.fillRect(18, 22, 14, 5);
    // Glow halo
    const grad = ctx.createRadialGradient(26, 39, 2, 26, 39, 20);
    grad.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
    grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(26, 39, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.2;
    ctx.fillRect(19, 30, 14, 18);
    ctx.strokeRect(19, 30, 14, 18);
  });

  // Holiday wooden signpost arrow right (62x66)
  makeCanvasTex(scene, 'xmas-sign-right', 62, 66, (ctx) => {
    ctx.fillStyle = '#5b3216';
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 2.5;
    ctx.fillRect(26, 28, 10, 36);
    ctx.strokeRect(26, 28, 10, 36);
    ctx.fillStyle = '#92542b';
    ctx.beginPath();
    ctx.roundRect(8, 12, 46, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(18, 21);
    ctx.lineTo(35, 21);
    ctx.lineTo(35, 16);
    ctx.lineTo(46, 24);
    ctx.lineTo(35, 32);
    ctx.lineTo(35, 27);
    ctx.lineTo(18, 27);
    ctx.closePath();
    ctx.fill();
  });

  // Abandoned damaged Santa sleigh (166x90)
  makeCanvasTex(scene, 'xmas-sleigh', 166, 90, (ctx) => {
    // Gold runner (snapped on right side!)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(12, 78);
    ctx.quadraticCurveTo(50, 86, 118, 80);
    ctx.stroke();
    // Broken snapped piece lying angled
    ctx.beginPath();
    ctx.moveTo(126, 80);
    ctx.lineTo(154, 66);
    ctx.stroke();
    // Struts
    ctx.fillStyle = '#b45309';
    ctx.fillRect(42, 58, 7, 22);
    ctx.fillRect(100, 58, 7, 22);
    // Red ornate sleigh body (slightly tilted)
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 28);
    ctx.quadraticCurveTo(22, 66, 62, 68);
    ctx.lineTo(126, 60);
    ctx.quadraticCurveTo(148, 48, 152, 24);
    ctx.quadraticCurveTo(132, 34, 116, 44);
    ctx.lineTo(42, 46);
    ctx.quadraticCurveTo(32, 24, 16, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold trim & snowflake emblem
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(82, 52, 9, 0, Math.PI * 2);
    ctx.stroke();
    // Sack of gifts tilted in back
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#3b1d0a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(54, 34, 24, 16, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Frost patches
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(98, 43, 14, 4, -0.1, 0, Math.PI * 2);
    ctx.fill();
  });

  // Gift parcel collectible (40x38)
  makeCanvasTex(scene, 'xmas-gift', 40, 38, (ctx) => {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(5, 11, 30, 24, 3);
    ctx.fill();
    ctx.stroke();
    // Lid
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(3, 9, 34, 8);
    ctx.strokeRect(3, 9, 34, 8);
    // Gold ribbon
    ctx.fillStyle = '#facc15';
    ctx.fillRect(17, 9, 6, 26);
    ctx.fillRect(5, 20, 30, 5);
    // Bow
    ctx.beginPath();
    ctx.ellipse(14, 7, 6, 4, -0.4, 0, Math.PI * 2);
    ctx.ellipse(26, 7, 6, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Giant boot & claw footprints clue (88x26)
  makeCanvasTex(scene, 'xmas-footprints', 88, 26, (ctx) => {
    ctx.fillStyle = '#0f2952';
    ctx.beginPath();
    ctx.ellipse(20, 16, 12, 6, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(20, 14, 9, 4, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // Giant clawed print
    ctx.fillStyle = '#0f2952';
    ctx.beginPath();
    ctx.ellipse(62, 15, 14, 7, 0.08, 0, Math.PI * 2);
    ctx.fill();
    for (const dx of [72, 76, 74]) {
      ctx.beginPath();
      ctx.arc(dx, 9 + (dx % 3) * 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Broken harness / torn ribbon gear clue (52x40)
  makeCanvasTex(scene, 'xmas-gear', 52, 40, (ctx) => {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(6, 30);
    ctx.quadraticCurveTo(22, 10, 44, 24);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(18, 13, 16, 14);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(38, 14, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Festival / snowflake banner pole (64x130)
  makeCanvasTex(scene, 'xmas-banner', 64, 130, (ctx) => {
    ctx.fillStyle = '#5b3216';
    ctx.fillRect(10, 12, 8, 118);
    ctx.fillRect(8, 14, 48, 7);
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 22);
    ctx.lineTo(52, 22);
    ctx.lineTo(52, 86);
    ctx.lineTo(34, 72);
    ctx.lineTo(16, 86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White snowflake icon
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(34, 34);
    ctx.lineTo(34, 62);
    ctx.moveTo(22, 48);
    ctx.lineTo(46, 48);
    ctx.moveTo(25, 39);
    ctx.lineTo(43, 57);
    ctx.moveTo(43, 39);
    ctx.lineTo(25, 57);
    ctx.stroke();
  });

  // Spiked swinging iron mace (62x62)
  makeCanvasTex(scene, 'xmas-mace', 62, 62, (ctx) => {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    // Spikes
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(31 + Math.cos(a - 0.25) * 16, 31 + Math.sin(a - 0.25) * 16);
      ctx.lineTo(31 + Math.cos(a) * 29, 31 + Math.sin(a) * 29);
      ctx.lineTo(31 + Math.cos(a + 0.25) * 16, 31 + Math.sin(a + 0.25) * 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(31, 31, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(25, 25, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Bright cyan ice crystal cluster (68x86)
  makeCanvasTex(scene, 'xmas-crystal', 68, 86, (ctx) => {
    ctx.fillStyle = 'rgba(34,211,238,0.28)';
    ctx.beginPath();
    ctx.arc(34, 52, 30, 0, Math.PI * 2);
    ctx.fill();
    const shards = [
      [[20, 82], [10, 42], [22, 26], [30, 82]],
      [[28, 82], [24, 24], [36, 8], [46, 32], [44, 82]],
      [[42, 82], [46, 42], [58, 30], [56, 82]],
    ];
    for (const pts of shards) {
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  });

  // Fortress wall torch (40x74)
  makeCanvasTex(scene, 'xmas-torch', 40, 74, (ctx) => {
    const grad = ctx.createRadialGradient(20, 24, 2, 20, 24, 22);
    grad.addColorStop(0, 'rgba(253,224,71,0.9)');
    grad.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(20, 24, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(16, 34, 8, 34);
    ctx.fillRect(12, 32, 16, 6);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(20, 8);
    ctx.quadraticCurveTo(32, 22, 24, 34);
    ctx.lineTo(16, 34);
    ctx.quadraticCurveTo(8, 22, 20, 8);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(20, 16);
    ctx.quadraticCurveTo(26, 24, 22, 32);
    ctx.lineTo(18, 32);
    ctx.quadraticCurveTo(14, 24, 20, 16);
    ctx.fill();
  });

  // Hanging iron chain link strip (16x160)
  makeCanvasTex(scene, 'xmas-chain', 16, 160, (ctx) => {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    for (let y = 8; y < 160; y += 16) {
      ctx.beginPath();
      ctx.ellipse(8, y, 4.5, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  // Recognizable Santa Claus sprite (58x92)
  makeCanvasTex(scene, 'xmas-santa', 58, 92, (ctx) => {
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.5;
    // Black boots
    ctx.fillStyle = '#111827';
    ctx.fillRect(16, 78, 11, 10);
    ctx.fillRect(31, 78, 11, 10);
    // Red coat
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(12, 36, 34, 44, 10);
    ctx.fill();
    ctx.stroke();
    // White fur trim
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(12, 70, 34, 8);
    ctx.fillRect(26, 38, 6, 34);
    // Belt & gold buckle
    ctx.fillStyle = '#111827';
    ctx.fillRect(12, 56, 34, 7);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(23, 55, 12, 9);
    // Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(29, 26, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Fluffy white beard
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(17, 26);
    ctx.quadraticCurveTo(29, 52, 41, 26);
    ctx.closePath();
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(25, 24, 2, 0, Math.PI * 2);
    ctx.arc(33, 24, 2, 0, Math.PI * 2);
    ctx.fill();
    // Santa hat
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(17, 20);
    ctx.lineTo(31, 3);
    ctx.lineTo(42, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(16, 17, 26, 6);
    ctx.beginPath();
    ctx.arc(36, 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Strong metal cage for Santa (190x154)
  for (const open of [false, true]) {
    makeCanvasTex(scene, open ? 'xmas-cage-open' : 'xmas-cage-locked', 190, 154, (ctx) => {
      ctx.fillStyle = 'rgba(10, 18, 42, 0.35)';
      ctx.fillRect(8, 12, 174, 136);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 12, 174, 136);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#475569';
      if (!open) {
        for (let bx = 28; bx < 178; bx += 22) {
          ctx.beginPath();
          ctx.moveTo(bx, 12);
          ctx.lineTo(bx, 148);
          ctx.stroke();
        }
        // Heavy cross-bar & golden lock
        ctx.fillStyle = '#334155';
        ctx.fillRect(8, 86, 174, 8);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.5;
        ctx.fillRect(83, 82, 24, 22);
        ctx.strokeRect(83, 82, 24, 22);
      } else {
        // Open arched side bars
        for (const bx of [26, 164]) {
          ctx.beginPath();
          ctx.moveTo(bx, 12);
          ctx.lineTo(bx, 148);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(4, 6, 182, 10);
    });
  }

  // Holiday Villager (48x78)
  makeCanvasTex(scene, 'xmas-villager', 48, 78, (ctx) => {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(14, 62, 8, 12);
    ctx.fillRect(26, 62, 8, 12);
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.roundRect(11, 34, 26, 30, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(24, 23, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Red knit beanie
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(24, 18, 10, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(14, 16, 20, 4);
    ctx.beginPath();
    ctx.arc(24, 7, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(20, 23, 1.8, 0, Math.PI * 2);
    ctx.arc(28, 23, 1.8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Scroll clue icon (34x38)
  makeCanvasTex(scene, 'xmas-scroll', 34, 38, (ctx) => {
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(5, 5, 24, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(10, 12);
    ctx.lineTo(24, 12);
    ctx.moveTo(10, 19);
    ctx.lineTo(24, 19);
    ctx.moveTo(10, 26);
    ctx.lineTo(20, 26);
    ctx.stroke();
  });

  // Snowball projectile (22x22)
  makeCanvasTex(scene, 'xmas-snowball', 22, 22, (ctx) => {
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(11, 11, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8, 8, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Ice blast / breath projectile (30x30)
  makeCanvasTex(scene, 'xmas-ice-blast', 30, 30, (ctx) => {
    ctx.fillStyle = 'rgba(56,189,248,0.45)';
    ctx.beginPath();
    ctx.arc(15, 15, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(15, 15, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Low ground-slam shockwave (48x24)
  makeCanvasTex(scene, 'xmas-shockwave', 48, 24, (ctx) => {
    ctx.fillStyle = '#67e8f9';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 22);
    ctx.lineTo(14, 4);
    ctx.lineTo(24, 16);
    ctx.lineTo(34, 2);
    ctx.lineTo(44, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
}
