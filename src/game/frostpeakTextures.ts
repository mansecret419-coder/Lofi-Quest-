import Phaser from 'phaser';

function makeTex(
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

export function generateFrostpeakExpeditionTextures(scene: Phaser.Scene) {
  // Landslide ice boulder pile (110x148)
  makeTex(scene, 'fp-landslide-blocked', 110, 148, (ctx) => {
    ctx.strokeStyle = '#0c1e38';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#385f8c';
    ctx.beginPath();
    ctx.moveTo(6, 144);
    ctx.lineTo(18, 56);
    ctx.lineTo(52, 16);
    ctx.lineTo(86, 48);
    ctx.lineTo(104, 144);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(22, 138);
    ctx.lineTo(44, 72);
    ctx.lineTo(74, 86);
    ctx.lineTo(88, 138);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(30, 38);
    ctx.lineTo(52, 16);
    ctx.lineTo(76, 40);
    ctx.quadraticCurveTo(54, 52, 30, 38);
    ctx.fill();
  });

  // Cleared landslide rubble base (110x44)
  makeTex(scene, 'fp-landslide-cleared', 110, 44, (ctx) => {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    for (const [rx, ry, rw, rh] of [
      [8, 22, 24, 18],
      [74, 24, 28, 16],
      [38, 30, 30, 12],
    ]) {
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 6);
      ctx.fill();
      ctx.stroke();
    }
  });

  // Hoist Gate Locked (48x188)
  makeTex(scene, 'fp-hoist-locked', 48, 188, (ctx) => {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.fillRect(4, 4, 40, 180);
    ctx.strokeRect(4, 4, 40, 180);

    ctx.fillStyle = '#64748b';
    for (const bx of [11, 22, 33]) {
      ctx.fillRect(bx, 10, 5, 168);
    }
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(14, 82, 20, 22);
    ctx.strokeRect(14, 82, 20, 22);
  });

  // Hoist Gate Raised (48x52)
  makeTex(scene, 'fp-hoist-open', 48, 52, (ctx) => {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(4, 4, 40, 26);
    ctx.strokeRect(4, 4, 40, 26);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(14, 34, 20, 10);
  });

  // Dark Tunnel Barrier / Lantern Post (72x112)
  for (const lit of [false, true]) {
    makeTex(scene, lit ? 'fp-tunnel-lit' : 'fp-tunnel-dark', 72, 112, (ctx) => {
      if (lit) {
        const glow = ctx.createRadialGradient(36, 44, 6, 36, 44, 36);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.85)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 72, 92);
      }
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.fillRect(31, 46, 10, 62);
      ctx.strokeRect(31, 46, 10, 62);

      ctx.fillStyle = lit ? '#fde047' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(22, 20, 28, 30, 6);
      ctx.fill();
      ctx.stroke();
    });
  }

  // Crystalline Snare Cage (76x92)
  for (const open of [false, true]) {
    makeTex(scene, open ? 'fp-snare-open' : 'fp-snare-locked', 76, 92, (ctx) => {
      ctx.strokeStyle = open ? '#34d399' : '#22d3ee';
      ctx.fillStyle = open ? 'rgba(16, 185, 129, 0.14)' : 'rgba(14, 165, 233, 0.25)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(6, 8, 64, 80, 10);
      ctx.fill();
      ctx.stroke();

      if (!open) {
        ctx.strokeStyle = '#67e8f9';
        for (const bx of [18, 32, 46, 58]) {
          ctx.beginPath();
          ctx.moveTo(bx, 12);
          ctx.lineTo(bx, 84);
          ctx.stroke();
        }
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(28, 42, 20, 16);
      }
    });
  }

  // Safe Shelter Tent / Beacon (132x112)
  makeTex(scene, 'fp-shelter-tent', 132, 112, (ctx) => {
    const glow = ctx.createRadialGradient(66, 68, 8, 66, 68, 62);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.4)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 8, 132, 104);

    ctx.fillStyle = '#0f294a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(12, 106);
    ctx.lineTo(66, 22);
    ctx.lineTo(120, 106);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(46, 106);
    ctx.lineTo(66, 54);
    ctx.lineTo(86, 106);
    ctx.closePath();
    ctx.fill();
  });

  // World Inspectable Object (Supply Crate / Clue Pillar)
  makeTex(scene, 'fp-object-supply', 44, 44, (ctx) => {
    ctx.fillStyle = '#0c4a6e';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 6, 36, 34, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(14, 18, 16, 8);
  });

  makeTex(scene, 'fp-object-clue', 40, 54, (ctx) => {
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(35, 22);
    ctx.lineTo(29, 50);
    ctx.lineTo(11, 50);
    ctx.lineTo(5, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  makeTex(scene, 'fp-dropped-pack', 36, 34, (ctx) => {
    ctx.fillStyle = '#065f46';
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(3, 5, 30, 25, 6);
    ctx.fill();
    ctx.stroke();
  });

  makeTex(scene, 'fp-climber-post', 64, 80, (ctx) => {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(28, 22, 8, 54);
    ctx.strokeRect(28, 22, 8, 54);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(32, 18, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}
