// Scene: Crimson Haze — for "Attention" by Charlie Puth.
// Slow red haze that breathes, a record spinning in thin arcs, embers drifting outward.
// Every sung word sends a soft ring out from the centre.

const BLOBS = [
  { x: 0.30, y: 0.42, r: 0.62, c: [255, 90, 60], ph: 0.0 },
  { x: 0.72, y: 0.56, r: 0.52, c: [255, 180, 90], ph: 1.7 },
  { x: 0.50, y: 0.80, r: 0.46, c: [130, 40, 80], ph: 3.1 },
];

let embers = [];
let pings = [];
let lastWord = -99;
let lastLine = -99;

export default {
  name: 'Crimson Haze',

  init(w, h) {
    embers = Array.from({ length: 110 }, (_, i) => ({
      a: (i * 137.508) % 360,
      r: (i * 0.618033) % 1,
      sp: 0.010 + (i % 7) * 0.004,
      sz: 0.8 + (i % 3) * 0.9,
    }));
    pings = [];
    lastWord = -99;
    lastLine = -99;
  },

  draw(ctx, w, h, s) {
    const t = s.t;
    const cx = w * 0.5, cy = h * 0.5;
    const m = Math.max(w, h);
    const base = Math.min(w, h);
    ctx.clearRect(0, 0, w, h);

    // a word was just sung → ring out
    if (s.wordIndex !== lastWord || s.lineIndex !== lastLine) {
      lastWord = s.wordIndex;
      lastLine = s.lineIndex;
      if (s.wordIndex >= 0) pings.push(s.t);
      if (pings.length > 6) pings.shift();
    }

    // drifting colour haze
    for (const b of BLOBS) {
      const bx = (b.x + Math.sin(t * 0.10 + b.ph) * 0.07) * w;
      const by = (b.y + Math.cos(t * 0.08 + b.ph) * 0.06) * h;
      const br = b.r * m * (0.92 + 0.10 * Math.sin(t * 0.33 + b.ph) + s.bass * 0.16);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0.42)`);
      g.addColorStop(0.55, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0.16)`);
      g.addColorStop(1, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // record rings, slowly turning
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.06);
    for (let i = 0; i < 5; i++) {
      const rad = base * (0.15 + i * 0.075) * (1 + s.bass * 0.05);
      ctx.beginPath();
      ctx.arc(0, 0, rad, i * 0.9, i * 0.9 + Math.PI * 1.25);
      ctx.strokeStyle = `rgba(255,255,255,${0.045 + i * 0.012})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();

    // word pings
    for (const p of pings) {
      const age = t - p;
      if (age < 0 || age > 1.3) continue;
      const k = age / 1.3;
      const rad = base * (0.12 + k * 0.52);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, 6.2832);
      ctx.strokeStyle = `rgba(255,190,150,${((1 - k) * 0.22).toFixed(3)})`;
      ctx.lineWidth = 2 - k * 1.4;
      ctx.stroke();
    }

    // embers drifting out
    for (const d of embers) {
      const p = (d.r + t * d.sp) % 1;
      const rr = p * m * 0.62;
      const x = cx + Math.cos(d.a * Math.PI / 180) * rr;
      const y = cy + Math.sin(d.a * Math.PI / 180) * rr;
      const alpha = (1 - p) * 0.5 * (0.7 + 0.3 * Math.sin(t * 2 + d.a));
      ctx.fillStyle = `rgba(255,220,190,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, d.sz, 0, 6.2832);
      ctx.fill();
    }
  },
};
