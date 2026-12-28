// Scene: Marquee Grid — for "APT." by ROSÉ & Bruno Mars.
// A game-show wall of tiles that flashes on the beat; every sung word relights a new
// column, and a bright scan bar sweeps the wall as the word is held.

let flash = 0;
let lastWord = -99;

export default {
  name: 'Marquee Grid',

  init() { flash = 0; lastWord = -99; },

  draw(ctx, w, h, s) {
    const t = s.t;
    ctx.clearRect(0, 0, w, h);

    if (s.wordIndex !== lastWord) { lastWord = s.wordIndex; flash = 1; }
    flash = Math.max(0, flash - (s.dt || 0) * 2.2);

    const cols = Math.max(12, Math.round(w / 64));
    const rows = Math.max(8, Math.round(h / 64));
    const cw = w / cols, ch = h / rows;
    const pad = Math.min(cw, ch) * 0.08;
    const wordCol = s.wordIndex >= 0 ? (s.wordIndex * 3) % cols : -1;
    const scanX = (s.wordProgress || 0) * w;

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const seed = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
        const rnd = seed - Math.floor(seed);
        const v = 0.5 + 0.5 * Math.sin(t * 2.4 + rnd * 12.566 + s.wordIndex * 1.3);
        const sweep = 0.5 + 0.5 * Math.sin((i + j) * 0.55 - t * 2.2);
        const onWord = i === wordCol;
        const nearScan = Math.abs((i + 0.5) * cw - scanX) < cw * 1.1;
        const lit = v > 0.72 - s.bass * 0.2 || onWord || nearScan;
        const x = i * cw + pad, y = j * ch + pad;
        const ww = cw - pad * 2, hh = ch - pad * 2;

        if (lit) {
          const boost = (onWord ? 0.18 : 0) + (nearScan ? 0.10 : 0) + flash * 0.08;
          const a = 0.08 + v * 0.20 + sweep * 0.10 + boost;
          ctx.fillStyle = `rgba(255,70,120,${Math.min(0.7, a).toFixed(3)})`;
          ctx.fillRect(x, y, ww, hh);
          ctx.strokeStyle = `rgba(255,150,180,${(0.16 + sweep * 0.26 + boost * 0.6).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
        } else {
          ctx.fillStyle = `rgba(255,255,255,${(0.015 + rnd * 0.02).toFixed(3)})`;
          ctx.fillRect(x, y, ww, hh);
        }
      }
    }

    // a soft vignette band so the middle stays readable
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.6);
    g.addColorStop(0, 'rgba(0,0,0,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },
};
