// Scene: Neon Horizon — for "Blinding Lights" by The Weeknd.
// A striped synthwave sun sinking into a perspective grid, with light streaks on the road.
// The sun swells a little with every word, and brightens on the beat.

let flare = 0;
let lastWord = -99;

export default {
  name: 'Neon Horizon',

  init() { flare = 0; lastWord = -99; },

  draw(ctx, w, h, s) {
    const t = s.t;
    const hy = h * 0.60;                 // horizon
    const cx = w * 0.5;
    ctx.clearRect(0, 0, w, h);

    if (s.wordIndex !== lastWord) { lastWord = s.wordIndex; flare = 1; }
    flare = Math.max(0, flare - (s.dt || 0) * 1.8);

    const swell = 1 + s.bass * 0.05 + (s.wordProgress || 0) * 0.02 + flare * 0.03;
    const r = Math.min(w, h) * 0.22 * swell;

    // sky glow
    let g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, 'rgba(20,8,40,0)');
    g.addColorStop(1, `rgba(255,60,140,${(0.16 + flare * 0.10).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, hy);

    // striped sun
    const bands = 28;
    for (let i = 0; i < bands; i++) {
      const y0 = hy - r + (i / bands) * r;
      const y1 = y0 + r / bands;
      const prog = i / bands;
      const gap = prog > 0.52 && (i % 2 === 0);
      if (gap) continue;
      const mid = (y0 + y1) / 2;
      const half = Math.sqrt(Math.max(0, r * r - (hy - mid) * (hy - mid)));
      const bright = Math.min(255, Math.round(205 + flare * 40 - 130 * prog));
      ctx.fillStyle = `rgba(255,${bright},${Math.round(120 - 70 * prog)},0.92)`;
      ctx.fillRect(cx - half, y0, half * 2, y1 - y0 + 0.6);
    }

    // horizon line
    ctx.fillStyle = 'rgba(255,120,190,0.30)';
    ctx.fillRect(0, hy - 1, w, 2);

    // perspective grid
    ctx.strokeStyle = 'rgba(255,90,170,0.20)';
    ctx.lineWidth = 1;
    for (let i = -14; i <= 14; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * (w * 0.018), hy);
      ctx.lineTo(cx + i * (w * 0.16), h);
      ctx.stroke();
    }
    for (let i = 0; i < 13; i++) {
      const p = ((i + ((t * 0.35) % 1)) / 13);
      const y = hy + (h - hy) * (p * p);
      ctx.globalAlpha = 0.25 + p * 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // light streaks along the road
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const p = ((i * 0.37 + t * (0.42 + flare * 0.2)) % 1);
      const y = hy + (h - hy) * (p * p);
      const len = 24 + p * 90;
      const x = cx + side * (w * 0.10 + p * w * 0.34);
      const a = 0.10 + p * 0.35;
      const grad = ctx.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, `rgba(255,120,200,${a.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,120,200,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }

    // stars above
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 97.13) % 1) * w;
      const sy = ((i * 57.71) % 1) * hy * 0.8;
      const a = 0.15 + 0.25 * Math.abs(Math.sin(t * 0.9 + i));
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }
  },
};
