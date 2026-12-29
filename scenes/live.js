// Shared generative scene for songs discovered at runtime.
// It reacts to lyric-word changes in every playback mode and to bass energy
// when the user supplies a local audio file.
let particles = [];
let rings = [];
let lastWord = -2;
let lastLine = -2;

export default {
  name: 'Live Visual',
  init(w, h) {
    particles = Array.from({ length: 76 }, (_, i) => ({
      seed: i * 17.17,
      x: ((i * 0.61803398875) % 1) * w,
      y: ((i * 0.754877666) % 1) * h,
      size: 0.6 + (i % 4) * 0.55,
      speed: 0.12 + (i % 7) * 0.035
    }));
    rings = [];
    lastWord = -2;
    lastLine = -2;
  },
  draw(ctx, w, h, s) {
    const t = s.t || 0;
    const a = s.accent || [255, 90, 60];
    const [r, g, b] = a;
    const cx = w * 0.5, cy = h * 0.51;
    const beat = Math.max(0, Math.min(1, (s.bass || 0) * 1.8));
    ctx.clearRect(0, 0, w, h);

    if (s.lineIndex !== lastLine || s.wordIndex !== lastWord) {
      if (s.wordIndex >= 0) rings.push({ at: t, strength: 0.55 + (s.wordProgress || 0) * 0.45 });
      lastLine = s.lineIndex;
      lastWord = s.wordIndex;
    }
    rings = rings.filter(x => t - x.at < 2.1);

    const glow = ctx.createRadialGradient(
      cx + Math.sin(t * 0.16) * w * 0.13, cy + Math.cos(t * 0.12) * h * 0.10, 0,
      cx, cy, Math.max(w, h) * 0.72
    );
    glow.addColorStop(0, `rgba(${r},${g},${b},${(0.17 + beat * 0.10).toFixed(3)})`);
    glow.addColorStop(0.48, `rgba(${r},${g},${b},0.055)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Wide, slow-moving light curtains.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const x = (0.14 + i * 0.25 + Math.sin(t * (0.09 + i * 0.012) + i) * 0.075) * w;
      const width = w * (0.10 + beat * 0.025);
      const grad = ctx.createLinearGradient(x - width, 0, x + width, h);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, `rgba(${r},${g},${b},0.065)`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.save();
      ctx.translate(x, h * 0.5);
      ctx.rotate(Math.sin(t * 0.05 + i) * 0.10);
      ctx.fillRect(-width, -h, width * 2, h * 2);
      ctx.restore();
    }
    ctx.restore();

    // A soft orbital grid, leaving the centre calm for the lyrics.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.018);
    for (let i = 0; i < 5; i++) {
      const radius = Math.min(w, h) * (0.17 + i * 0.085) * (1 + beat * 0.025);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.25, radius * 0.60, i * 0.16, 0.2, Math.PI * 1.85);
      ctx.strokeStyle = `rgba(${r},${g},${b},${(0.075 + (4 - i) * 0.012).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    for (const ring of rings) {
      const age = Math.max(0, t - ring.at);
      const p = age / 2.1;
      const radius = Math.min(w, h) * (0.06 + p * 0.58) * ring.strength;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${((1 - p) * 0.18).toFixed(3)})`;
      ctx.lineWidth = 1.2 + (1 - p) * 1.8;
      ctx.stroke();
    }

    for (const p of particles) {
      const drift = (t * p.speed + p.seed) % 1;
      const x = (p.x + Math.sin(t * 0.12 + p.seed) * 18 + w * 0.015 * Math.sin(t * 0.035 + p.seed)) % w;
      const y = (p.y - drift * h * 0.18 + h) % h;
      const alpha = 0.10 + 0.20 * (0.5 + 0.5 * Math.sin(t * 0.5 + p.seed)) + beat * 0.12;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Word progress sweeps a small highlight along the lower edge.
    const sweep = Math.max(0, Math.min(1, s.wordProgress || 0));
    const bar = ctx.createLinearGradient(0, h * 0.92, w, h * 0.92);
    bar.addColorStop(0, 'rgba(255,255,255,0)');
    bar.addColorStop(Math.max(0.001, sweep), `rgba(${r},${g},${b},0.36)`);
    bar.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, h * 0.915, w, 2);
  }
};
