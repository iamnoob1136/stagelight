// Shared cinematic karaoke scene.
// Reuse for any track: set scene to "scenes/karaoke.js" and give it an accent.
// Optional visualTheme: "zeher" activates its restrained, lyric-aware motifs.

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const fract = value => value - Math.floor(value);
const hash = value => fract(Math.sin(value * 127.1 + 311.7) * 43758.5453);
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = 'Montserrat, Arial, sans-serif';
const CUE_WORDS = {
  gaze: ["akhiyan", "akhiyaan", "ankhiyan", "aankh", "nazar", "panah", "mili"],
  rose: ["kadam", "dil", "jaan", "choom", "chum"],
  poison: ["zeher", "zahar", "jaam", "pila", "peela", "pilaya", "tapak", "labon", "gunaah", "gunah", "ungli", "pee"],
  distance: ["doori", "door", "bhatakti", "bhatak", "rula", "saanson", "saans", "bhula", "jaaye", "jaana"],
  scars: ["zakhmo", "zakhm", "zakhmon", "zakham", "likha"],
};

export function classifyZeherCue(value) {
  const tokens = String(value || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  if (CUE_WORDS.scars.some(word => tokens.includes(word))) return "scars";
  if (CUE_WORDS.distance.some(word => tokens.includes(word))) return "distance";
  for (const cue of ["gaze", "rose", "poison"]) {
    if (CUE_WORDS[cue].some(word => tokens.includes(word))) return cue;
  }
  return "rose";
}

export function wrapWords(words, maxWidth, measureText, gap = 0) {
  const rows = [[]];
  let rowWidth = 0;
  for (let index = 0; index < words.length; index++) {
    const text = String(words[index]?.text ?? words[index] ?? "");
    const width = Math.max(0, Number(measureText(text)) || 0);
    const row = rows[rows.length - 1];
    const addition = row.length ? gap + width : width;
    if (row.length && rowWidth + addition > maxWidth && rows.length < 2) {
      rows.push([]);
      rowWidth = 0;
    }
    const target = rows[rows.length - 1];
    if (target.length) rowWidth += gap;
    target.push({ text, index });
    rowWidth += width;
  }
  return rows.filter(row => row.length);
}

function accentRgb(value) {
  if (Array.isArray(value) && value.length >= 3) {
    return value.slice(0, 3).map(n => clamp(Number(n) || 0, 0, 255));
  }
  if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
    return [1, 3, 5].map(offset => parseInt(value.slice(offset, offset + 2), 16));
  }
  return [224, 91, 111];
}

function hex(rgb) {
  return "#" + rgb.map(value => Math.round(clamp(value / 255) * 255).toString(16).padStart(2, "0")).join("");
}

function paletteFor(accent, theme) {
  if (theme === "zeher") {
    return {
      bg: "#10070d", mid: "#39131f", ink: "#08070a",
      accent: "#b52d50", glow: "#e34b6b", gold: "#d8ad79", pale: "#f5e9df", cool: "#6c263c",
    };
  }
  if (theme === "wasp") {
    return {
      bg: "#171b16", mid: "#393322", ink: "#100f0d",
      accent: "#f05a19", glow: "#ff7b22", gold: "#f0d69b", pale: "#fff0c8", cool: "#6b3925",
    };
  }

  return {
    bg: "#090a0e", mid: "#18151c", ink: "#07080b",
    accent: hex(accent), glow: hex(accent.map(value => Math.min(255, value * 1.12))),
    gold: "#d8c2a0", pale: "#f2eee9", cool: "#36313c",
  };
}

let lastRenderedLine = -999;
let lineEnteredAt = 0;
export function resetFlowLyrics() { lastRenderedLine = -999; lineEnteredAt = 0; }

export function flowEase(value) {
  const x = clamp(value);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lyricWordMotion(progress) {
  const eased = flowEase(progress);
  return { opacity: eased, lift: (1 - eased) * 18, scale: 0.94 + eased * 0.06 };
}

function drawFlowField(ctx, w, h, t, p, energy = 0) {
  const min = Math.min(w, h);
  ctx.save();
  // Three slow silk-like ribbons drift behind the lyric plane.
  for (let i = 0; i < 3; i++) {
    const phase = t * (0.11 + i * 0.025) + i * 2.1;
    const y = h * (0.29 + i * 0.18);
    ctx.beginPath();
    ctx.moveTo(-w * 0.08, y + Math.sin(phase) * h * 0.035);
    ctx.bezierCurveTo(
      w * 0.22, y - h * (0.15 + 0.025 * Math.sin(phase * 0.8)),
      w * 0.68, y + h * (0.14 + 0.02 * Math.cos(phase)),
      w * 1.08, y - Math.sin(phase * 0.7) * h * 0.05
    );
    ctx.strokeStyle = i === 1 ? p.glow + "28" : p.accent + "20";
    ctx.lineWidth = min * (0.055 + energy * 0.012);
    ctx.lineCap = "round";
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = min * 0.075;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = p.pale + "16";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // A few connected points drift as a quiet visual score, never competing with lyrics.
  const points = [];
  for (let i = 0; i < 7; i++) {
    const x = w * (0.13 + i * 0.125) + Math.sin(t * 0.16 + i * 1.8) * w * 0.018;
    const y = h * (0.18 + (i % 3) * 0.13) + Math.cos(t * 0.13 + i) * h * 0.022;
    points.push([x, y]);
  }
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = p.gold + "65";
  ctx.lineWidth = 1;
  ctx.beginPath();
  points.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.stroke();
  points.forEach(([x, y], i) => {
    ctx.fillStyle = i % 2 ? p.glow : p.pale;
    ctx.beginPath(); ctx.arc(x, y, i === 3 ? 2.5 : 1.5, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

function drawAtmosphere(ctx, w, h, t, p, accent) {
  const bg = ctx.createLinearGradient(0, 0, w * 0.9, h);
  bg.addColorStop(0, p.bg); bg.addColorStop(0.5, p.mid); bg.addColorStop(1, p.ink);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

  const haze = ctx.createRadialGradient(
    w * (0.5 + Math.sin(t * 0.07) * 0.035), h * 0.45, 0,
    w * 0.5, h * 0.48, Math.max(w, h) * 0.72
  );
  haze.addColorStop(0, p.accent + "35");
  haze.addColorStop(0.5, p.cool + "20");
  haze.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = haze; ctx.fillRect(0, 0, w, h);

  // Restrained angled light beams bring back the cinematic atmosphere.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 3; i++) {
    const x = w * (0.16 + i * 0.34 + Math.sin(t * 0.1 + i) * 0.025);
    const beam = ctx.createLinearGradient(x - w * 0.04, 0, x + w * 0.09, h);
    beam.addColorStop(0, "rgba(255,255,255,0)");
    beam.addColorStop(0.5, p.glow + "16");
    beam.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.012, 0); ctx.lineTo(x + w * 0.012, 0);
    ctx.lineTo(x + w * 0.14, h); ctx.lineTo(x - w * 0.14, h);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Fine film grain and delicate corner marks, not extra UI elements.
  ctx.save();
  for (let i = 0; i < 110; i++) {
    const x = hash(i * 3.1) * w, y = hash(i * 7.7 + 9) * h;
    ctx.fillStyle = "rgba(255,238,218," + (0.018 + hash(i + 21) * 0.025) + ")";
    ctx.fillRect(x, y, 1, 1);
  }
  const pad = Math.min(w, h) * 0.045, cut = Math.min(w, h) * 0.025;
  ctx.strokeStyle = p.gold + "65"; ctx.lineWidth = Math.max(1, w / 1600);
  ctx.beginPath();
  ctx.moveTo(pad, pad + cut); ctx.lineTo(pad, pad); ctx.lineTo(pad + cut, pad);
  ctx.moveTo(w - pad - cut, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + cut);
  ctx.moveTo(pad, h - pad - cut); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + cut, h - pad);
  ctx.moveTo(w - pad - cut, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - cut);
  ctx.stroke(); ctx.restore();

  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(1, "rgba(0,0,0,.56)");
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, w, h);
}

function drawRose(ctx, w, h, t, p, strength = 1) {
  const cx = w * 0.5, cy = h * 0.405, bloom = Math.min(w, h) * 0.09 * strength;
  ctx.save(); ctx.translate(cx, cy); ctx.globalAlpha = 0.82;
  for (let i = 0; i < 12; i++) {
    ctx.save(); ctx.rotate(i / 12 * Math.PI * 2 + t * 0.012);
    ctx.fillStyle = i % 2 ? p.accent + "a8" : p.glow + "82";
    ctx.beginPath();
    ctx.ellipse(0, -bloom * 0.63, bloom * 0.26, bloom * (0.66 + 0.08 * Math.sin(t + i)), 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = p.gold; ctx.globalAlpha = 0.94;
  ctx.beginPath(); ctx.arc(0, 0, bloom * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  for (let i = 0; i < 5; i++) {
    const a = i * 1.31 + t * (0.08 + i * 0.003);
    const radius = bloom * (1.75 + 0.36 * Math.sin(t * 0.7 + i));
    ctx.save(); ctx.translate(cx + Math.cos(a) * radius * 1.55, cy + Math.sin(a) * radius * 0.72);
    ctx.rotate(a + Math.PI * 0.2); ctx.globalAlpha = 0.5; ctx.fillStyle = p.accent;
    ctx.beginPath(); ctx.ellipse(0, 0, bloom * 0.085, bloom * 0.20, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

function drawAmbientHalo(ctx, w, h, t, p) {
  const cx = w * 0.5, cy = h * 0.405, radius = Math.min(w, h) * 0.115;
  const pulse = 1 + Math.sin(t * 0.24) * 0.025;
  ctx.save();
  ctx.globalAlpha = 0.62;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius * 2.8);
  glow.addColorStop(0, p.accent + "42");
  glow.addColorStop(0.55, p.cool + "25");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - radius * 3, cy - radius * 3, radius * 6, radius * 6);
  ctx.strokeStyle = p.gold + "78";
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * pulse * (1 + i * 0.34), radius * pulse * (0.72 + i * 0.24), t * 0.018, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGaze(ctx, w, h, t, p) {
  const cx = w * 0.5, cy = h * 0.405, r = Math.min(w, h) * 0.11;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 0.18) * 0.02);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.ellipse(0, 0, r * (1 + i * 0.34), r * (0.42 + i * 0.16), 0, 0, Math.PI * 2);
    ctx.strokeStyle = p.gold + (i === 0 ? "b5" : "38"); ctx.lineWidth = i === 0 ? 1.7 : 1; ctx.stroke();
  }
  const iris = ctx.createRadialGradient(-r * 0.12, -r * 0.12, 1, 0, 0, r);
  iris.addColorStop(0, p.pale); iris.addColorStop(0.18, p.accent); iris.addColorStop(0.55, p.cool); iris.addColorStop(1, p.ink);
  ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(0, 0, r * 0.53, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.ink; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawGoblet(ctx, w, h, t, p, progress) {
  const cx = w * 0.5, top = h * 0.22, bottom = h * 0.59, half = Math.min(w * 0.12, h * 0.15);
  const fill = clamp(0.14 + progress * 0.55);
  ctx.save(); ctx.globalAlpha = 0.86; ctx.strokeStyle = p.gold;
  ctx.lineWidth = Math.max(1.4, w * 0.0018); ctx.shadowColor = p.glow; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.moveTo(cx - half, top);
  ctx.bezierCurveTo(cx - half * 1.2, top + h * 0.18, cx - half * 0.62, bottom - h * 0.04, cx, bottom);
  ctx.bezierCurveTo(cx + half * 0.62, bottom - h * 0.04, cx + half * 1.2, top + h * 0.18, cx + half, top); ctx.stroke();
  const liquidY = bottom - (bottom - top) * fill;
  ctx.beginPath(); ctx.moveTo(cx - half * 0.84, liquidY);
  ctx.bezierCurveTo(cx - half * 0.4, liquidY - h * 0.009 * Math.sin(t * 2), cx + half * 0.4, liquidY + h * 0.009 * Math.sin(t * 2), cx + half * 0.84, liquidY);
  ctx.lineTo(cx + half * 0.52, bottom - h * 0.05); ctx.lineTo(cx - half * 0.52, bottom - h * 0.05); ctx.closePath();
  const liquid = ctx.createLinearGradient(0, liquidY, 0, bottom);
  liquid.addColorStop(0, p.glow + "d0"); liquid.addColorStop(1, p.accent + "60");
  ctx.fillStyle = liquid; ctx.fill();
  ctx.strokeStyle = p.gold + "c0"; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(cx, bottom); ctx.lineTo(cx, bottom + h * 0.09); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - half * 0.38, bottom + h * 0.09);
  ctx.quadraticCurveTo(cx, bottom + h * 0.11, cx + half * 0.38, bottom + h * 0.09); ctx.stroke();
  ctx.restore();
}

function drawDistance(ctx, w, h, t, p) {
  const spread = w * 0.18;
  ctx.save(); ctx.globalAlpha = 0.68; ctx.strokeStyle = p.gold + "a0"; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - spread, h * 0.16); ctx.lineTo(w * 0.5 - spread, h * 0.83);
  ctx.moveTo(w * 0.5 + spread, h * 0.16); ctx.lineTo(w * 0.5 + spread, h * 0.83); ctx.stroke();
  const threadY = h * (0.43 + Math.sin(t * 0.45) * 0.018);
  ctx.strokeStyle = p.glow; ctx.shadowColor = p.glow; ctx.shadowBlur = 13;
  ctx.beginPath(); ctx.moveTo(w * 0.5 - spread, threadY);
  ctx.bezierCurveTo(w * 0.5 - spread * 0.3, threadY - h * 0.12, w * 0.5 + spread * 0.3, threadY + h * 0.12, w * 0.5 + spread, threadY);
  ctx.stroke(); ctx.restore();
}

function drawScars(ctx, w, h, t, p) {
  const cx = w * 0.5, cy = h * 0.405, spread = Math.min(w, h) * 0.20;
  ctx.save(); ctx.globalAlpha = 0.64; ctx.shadowColor = p.glow; ctx.shadowBlur = 7;
  ctx.strokeStyle = p.accent + "d0"; ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + 0.08 * Math.sin(t * 0.16 + i);
    ctx.beginPath();
    for (let k = 0; k <= 5; k++) {
      const r = spread * k / 5, x = cx + Math.cos(a + (k % 2 ? 0.06 : -0.04)) * r;
      const y = cy + Math.sin(a + (k % 2 ? 0.06 : -0.04)) * r * 0.6;
      if (!k) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}


const WASP_CUES = {
  flare: ["fire", "burn", "flame", "light", "heat", "glow"],
  rise: ["rise", "high", "fly", "break", "free", "run"],
  identity: ["somebody", "name", "know", "see", "dream", "want"],
};

export function classifyWaspCue(value) {
  const tokens = String(value || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  for (const cue of ["flare", "rise", "identity"]) {
    if (WASP_CUES[cue].some(word => tokens.includes(word))) return cue;
  }
  return "flare";
}

function drawWaspPoster(ctx, w, h, t, p, cue) {
  // Olive-black printed stock, burnt orange glow, and a warm paper edge.
  const edge = ctx.createLinearGradient(0, 0, w, h);
  edge.addColorStop(0, "#c6a56b"); edge.addColorStop(0.08, "#353426");
  edge.addColorStop(0.9, "#27231d"); edge.addColorStop(1, "#b78b54");
  ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#171b16"; ctx.fillRect(w * 0.025, h * 0.012, w * 0.95, h * 0.976);

  const cx = w * 0.69, cy = h * 0.34;
  const pulse = 1 + Math.sin(t * 2.2) * 0.045;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.48 * pulse);
  glow.addColorStop(0, "rgba(255,82,8,.64)");
  glow.addColorStop(0.28, "rgba(235,72,12,.28)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

  // Fan of fine rays converges at the flare.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 0.18) * 0.025);
  ctx.strokeStyle = "#f5d58f"; ctx.globalAlpha = 0.82; ctx.lineWidth = Math.max(1, w * 0.002);
  for (let i = 0; i < 11; i++) {
    const a = -1.16 + i * 0.232;
    const length = Math.min(w, h) * (0.28 + 0.045 * Math.sin(t * 0.7 + i));
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * length, Math.sin(a) * length); ctx.stroke();
  }
  ctx.restore();

  // Abstract flame-hand gesture: three flowing, tapered orange strokes.
  ctx.save(); ctx.globalCompositeOperation = "screen";
  const flicker = Math.sin(t * 4.1) * Math.min(w, h) * 0.009;
  for (let i = 0; i < 3; i++) {
    const offset = i * Math.min(w, h) * 0.035;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.29 + offset, cy + h * 0.16);
    ctx.bezierCurveTo(cx - w * 0.17 + flicker, cy - h * 0.02 - offset, cx - w * 0.11, cy - h * 0.12, cx - w * 0.02, cy - h * 0.20 + offset);
    ctx.bezierCurveTo(cx - w * 0.10, cy - h * 0.04, cx - w * 0.16, cy + h * 0.02, cx - w * 0.06, cy + h * 0.05);
    ctx.bezierCurveTo(cx + w * 0.02, cy + h * 0.07, cx + w * 0.04, cy - h * 0.04, cx + w * 0.11, cy - h * 0.02);
    ctx.strokeStyle = i === 1 ? "#ffd36c" : "#f04b0b";
    ctx.lineWidth = Math.max(3, Math.min(w, h) * (0.014 - i * 0.002));
    ctx.lineCap = "round"; ctx.shadowColor = "#ff4b08"; ctx.shadowBlur = 20;
    ctx.stroke();
  }
  ctx.restore();

  // Second reference: expressive cream editorial type, magenta ink bloom.
  ctx.save(); ctx.globalAlpha = cue === "identity" ? 0.22 : 0.12;
  ctx.fillStyle = "#a91e4d";
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.76, w * 0.31, h * 0.16, -0.35 + Math.sin(t * 0.15) * 0.025, 0, Math.PI * 2);
  ctx.fill(); ctx.restore();

  // Analog grain and worn paper flecks.
  ctx.save();
  for (let i = 0; i < 260; i++) {
    const x = w * 0.03 + hash(i * 2.7) * w * 0.94;
    const y = h * 0.02 + hash(i * 8.3 + 5) * h * 0.96;
    ctx.fillStyle = i % 3 ? "rgba(244,219,163,.055)" : "rgba(0,0,0,.12)";
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.strokeStyle = "#f0d69b99"; ctx.lineWidth = Math.max(1, w * 0.0014);
  ctx.strokeRect(w * 0.035, h * 0.022, w * 0.93, h * 0.956);
  ctx.restore();
}
function drawHeader(ctx, w, h, frame, p) {
  const artist = String(frame.artist || "").toUpperCase(), title = String(frame.songTitle || "").toUpperCase();
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = p.gold + "dc"; ctx.font = '600 ' + Math.max(9, h * 0.017) + 'px ' + SANS;
  ctx.fillText(artist, w * 0.5, h * 0.085, w * 0.82);
  ctx.fillStyle = p.pale; ctx.shadowColor = p.glow; ctx.shadowBlur = 10;
  ctx.font = '500 ' + Math.min(h * 0.045, w * 0.04, 48) + 'px ' + SERIF;
  ctx.fillText(title, w * 0.5, h * 0.145, w * 0.82);
  ctx.restore();
}

function rowWidth(ctx, row, gap) {
  return row.reduce((sum, item) => sum + ctx.measureText(item.text).width, 0) + gap * Math.max(0, row.length - 1);
}

function currentLayout(ctx, words, maxWidth, preferredSize) {
  let size = preferredSize, gap = size * 0.22, rows = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    ctx.font = '500 ' + size + 'px ' + SANS; gap = size * 0.22;
    rows = wrapWords(words, maxWidth, text => ctx.measureText(text).width, gap);
    const widest = Math.max(0, ...rows.map(row => rowWidth(ctx, row, gap)));
    if (widest <= maxWidth || size <= 14) break;
    size = Math.max(14, size * Math.min(0.92, maxWidth / widest * 0.94));
  }
  ctx.font = '500 ' + size + 'px ' + SANS; gap = size * 0.22;
  return { rows, size, gap };
}

function drawCurrentRow(ctx, row, canvasWidth, y, size, gap, activeIndex, progress, accent, pale) {
  ctx.font = '500 ' + size + 'px ' + SANS; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const width = rowWidth(ctx, row, gap);
  let x = canvasWidth * 0.5 - width * 0.5;
  for (const item of row) {
    const wordWidth = ctx.measureText(item.text).width;
    if (item.index < activeIndex) {
      ctx.globalAlpha = 0.95; ctx.fillStyle = pale; ctx.fillText(item.text, x, y);
    } else if (item.index === activeIndex) {
      ctx.globalAlpha = 0.37; ctx.fillStyle = pale; ctx.fillText(item.text, x, y);
      const amount = clamp(progress);
      if (amount > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(x - 1, y - size * 0.72, wordWidth * amount + 2, size * 1.44); ctx.clip();
        ctx.globalAlpha = 1; ctx.fillStyle = accent; ctx.shadowColor = accent; ctx.shadowBlur = 12;
        ctx.fillText(item.text, x, y); ctx.restore();
      }
    } else {
      ctx.globalAlpha = 0.52; ctx.fillStyle = pale; ctx.fillText(item.text, x, y);
    }
    x += wordWidth + gap;
  }
  ctx.globalAlpha = 1;
}

export function drawFlowLyrics(ctx, w, h, frame, p) {
  const words = Array.isArray(frame.words) ? frame.words.filter(word => String(word?.text ?? "").length) : [];
  const next = String(frame.nextLine || "").trim();
  if (!words.length) {
    drawPreview(ctx, String(frame.lineText || " "), w * 0.5, h * 0.69, w * 0.82, Math.min(h * 0.055, 44), p.pale);
    if (next) drawPreview(ctx, next, w * 0.5, h * 0.79, w * 0.82, Math.min(h * 0.028, 22), p.gold);
    return;
  }

  const lineIndex = Number.isInteger(frame.lineIndex) ? frame.lineIndex : 0;
  if (lineIndex !== lastRenderedLine) {
    lastRenderedLine = lineIndex;
    lineEnteredAt = Number(frame.t) || 0;
  }
  const transition = flowEase(clamp(((Number(frame.t) || 0) - lineEnteredAt) / 0.34));
  const maxWidth = w * 0.84;
  const preferred = Math.max(18, Math.min(h * 0.066, w * 0.055, 70));
  const layout = currentLayout(ctx, words, maxWidth, preferred);
  const lineGap = layout.size * 1.2;
  const currentHeight = layout.size + (layout.rows.length - 1) * lineGap;
  const previewSize = Math.max(14, Math.min(h * 0.03, layout.size * 0.46));
  const previewSpace = next ? previewSize * 1.7 : 0;
  const blockHeight = currentHeight + previewSpace;
  const top = h * 0.69 - blockHeight * 0.5;
  const active = Number.isInteger(frame.wordIndex) ? frame.wordIndex : -1;
  const wordProgress = clamp(Number(frame.wordProgress) || 0);

  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  layout.rows.forEach((row, rowIndex) => {
    const total = rowWidth(ctx, row, layout.gap);
    let x = w * 0.5 - total * 0.5;
    const y = top + layout.size * 0.5 + rowIndex * lineGap + (1 - transition) * 12;
    for (const item of row) {
      const width = ctx.measureText(item.text).width;
      const isActive = item.index === active;
      const isPast = active >= 0 && item.index < active;
      const entrance = isActive ? flowEase(wordProgress) : isPast ? 1 : 0.9;
      const opacity = transition * (isPast ? 0.94 : isActive ? 0.72 + entrance * 0.28 : 0.52);
      ctx.globalAlpha = opacity;
      ctx.font = (isActive ? "600 " : "500 ") + layout.size + "px " + SANS;
      ctx.fillStyle = p.pale;
      ctx.shadowColor = isActive ? p.glow : "transparent";
      ctx.shadowBlur = isActive ? 10 + 10 * entrance : 0;
      const lift = isActive ? (1 - entrance) * 4 : 0;
      ctx.fillText(item.text, x, y + lift);
      if (isActive) {
        const sweep = clamp(wordProgress);
        const gradient = ctx.createLinearGradient(x, y, x + width, y);
        gradient.addColorStop(0, p.glow);
        gradient.addColorStop(Math.max(0.01, sweep), p.glow);
        gradient.addColorStop(Math.min(1, sweep + 0.01), p.pale);
        gradient.addColorStop(1, p.pale);
        ctx.save(); ctx.beginPath(); ctx.rect(x, y - layout.size * 0.72, width, layout.size * 1.44); ctx.clip();
        ctx.globalAlpha = transition; ctx.fillStyle = gradient; ctx.shadowColor = p.glow; ctx.shadowBlur = 13;
        ctx.fillText(item.text, x, y + lift); ctx.restore();
        ctx.save(); ctx.globalAlpha = 0.72; ctx.strokeStyle = p.glow; ctx.lineWidth = Math.max(1, layout.size * 0.025);
        ctx.beginPath(); ctx.moveTo(x, y + layout.size * 0.58); ctx.lineTo(x + width * sweep, y + layout.size * 0.58); ctx.stroke(); ctx.restore();
      }
      x += width + layout.gap;
    }
  });
  ctx.restore();

  if (next) {
    const nextY = top + currentHeight + previewSize;
    ctx.save(); ctx.globalAlpha = 0.48 * transition; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = p.gold; ctx.font = '400 ' + previewSize + 'px ' + SERIF;
    ctx.fillText(next, w * 0.5, nextY, maxWidth);
    ctx.restore();
  }
}


/**
 * Full-screen lyric composition inspired by the supplied reference:
 * artwork is atmospheric, while timed lyrics remain the unmistakable focus.
 * Reusable for any track with the standard frame contract.
 */
export function drawReferenceLyrics(ctx, w, h, frame, p) {
  const useSingAlongWindow = Array.isArray(frame.singAlongWords) && frame.singAlongWords.length > 0;
  const words = (useSingAlongWindow ? frame.singAlongWords : frame.words || [])
    .filter(word => String(word?.text ?? "").trim());
  const active = useSingAlongWindow
    ? (Number.isInteger(frame.singAlongActiveIndex) ? frame.singAlongActiveIndex : -1)
    : (Number.isInteger(frame.wordIndex) ? frame.wordIndex : -1);
  const progress = clamp(Number(frame.wordProgress) || 0);
  const next = useSingAlongWindow ? "" : String(frame.nextLine || "").trim();
  const previous = useSingAlongWindow ? "" : String(frame.nearLines?.[0] || "").trim();

  // A restrained portrait-like colour field: no laptop mock-up or decorative UI.
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#08090d");
  bg.addColorStop(0.48, p.bg);
  bg.addColorStop(1, "#08090d");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

  const t = Number(frame.t) || 0;
  const cx = w * (0.49 + Math.sin(t * 0.075) * 0.018);
  const cy = h * 0.43;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.56);
  glow.addColorStop(0, p.accent + "88");
  glow.addColorStop(0.36, p.cool + "58");
  glow.addColorStop(0.72, p.bg + "22");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

  // Abstract portrait silhouette, split by a warm key light. It stays behind type.
  ctx.save();
  ctx.globalAlpha = 0.20;
  ctx.fillStyle = p.ink;
  ctx.beginPath(); ctx.ellipse(cx, h * 0.43, w * 0.19, h * 0.29, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.accent;
  ctx.beginPath(); ctx.ellipse(cx - w * 0.025, h * 0.40, w * 0.105, h * 0.18, 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.gold;
  ctx.globalAlpha = 0.09;
  ctx.beginPath(); ctx.ellipse(cx + w * 0.045, h * 0.40, w * 0.045, h * 0.16, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.ink;
  ctx.globalAlpha = 0.30;
  ctx.beginPath(); ctx.ellipse(cx, h * 0.76, w * 0.30, h * 0.22, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Soft vertical edge lights echo the illuminated display in the reference.
  ctx.save();
  const edge = ctx.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, p.pale + "00"); edge.addColorStop(0.035, p.pale + "44");
  edge.addColorStop(0.10, p.pale + "00"); edge.addColorStop(0.90, p.pale + "00");
  edge.addColorStop(0.965, p.pale + "44"); edge.addColorStop(1, p.pale + "00");
  ctx.fillStyle = edge; ctx.fillRect(0, h * 0.12, w, h * 0.70);
  ctx.restore();

  // A tiny label is the only chrome; the artwork and lyric do the work.
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = '600 ' + Math.max(10, h * 0.014) + 'px ' + SANS;
  ctx.fillStyle = p.gold + "c0";
  ctx.fillText((String(frame.songTitle || "") + "  /  " + String(frame.artist || "")).toUpperCase(), w * 0.5, h * 0.105, w * 0.8);
  ctx.restore();

  if (!words.length) {
    const fallback = String(frame.lineText || "").trim();
    if (fallback) drawPreview(ctx, fallback, w * 0.5, h * 0.54, w * 0.84, Math.min(h * 0.06, w * 0.085, 64), p.pale);
    if (next) drawPreview(ctx, next, w * 0.5, h * 0.64, w * 0.82, Math.min(h * 0.028, 25), p.gold);
    return;
  }

  const preferred = Math.max(23, Math.min(h * 0.067, w * 0.085, 82));
  const layout = currentLayout(ctx, words, w * 0.86, preferred);
  const lineGap = layout.size * 1.24;
  const blockHeight = layout.size + (layout.rows.length - 1) * lineGap;
  const top = h * 0.535 - blockHeight * 0.5;
  const lineEase = flowEase(clamp((Number(frame.dt) || 0) / 0.25));
  for (let rowIndex = 0; rowIndex < layout.rows.length; rowIndex++) {
    const row = layout.rows[rowIndex];
    const total = rowWidth(ctx, row, layout.gap);
    let x = (w - total) * 0.5;
    const y = top + layout.size * 0.5 + rowIndex * lineGap;
    for (const item of row) {
      const ww = ctx.measureText(item.text).width;
      const isActive = item.index === active;
      const isPast = active >= 0 && item.index < active;
      const isFuture = active >= 0 && item.index > active;
      const reveal = isActive ? flowEase(progress) : isPast ? 1 : 0.82;
      const alpha = isActive ? 0.78 + reveal * 0.22 : isPast ? 0.92 : isFuture ? 0.40 : 0.68;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = (isActive ? "700 " : "500 ") + layout.size + "px " + SANS;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillStyle = p.pale;
      ctx.shadowColor = isActive ? p.glow : "transparent";
      ctx.shadowBlur = isActive ? 12 + 12 * reveal : 0;
      const lift = isActive ? (1 - reveal) * 5 : 0;
      ctx.fillText(item.text, x, y + lift);
      if (isActive) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y - layout.size * 0.72, ww * progress, layout.size * 1.44); ctx.clip();
        ctx.fillStyle = p.glow; ctx.shadowColor = p.glow; ctx.shadowBlur = 16;
        ctx.fillText(item.text, x, y + lift);
        ctx.restore();
        ctx.globalAlpha = 0.88;
        ctx.strokeStyle = p.gold; ctx.lineWidth = Math.max(1.5, layout.size * 0.025);
        ctx.beginPath(); ctx.moveTo(x, y + layout.size * 0.60);
        ctx.lineTo(x + ww * progress, y + layout.size * 0.60); ctx.stroke();
      }
      ctx.restore();
      x += ww + layout.gap;
    }
  }

  // Keep the next lyric line readable for singing ahead; previous line is a soft echo.
  if (previous && previous !== String(frame.lineText || "").trim()) {
    drawPreview(ctx, previous, w * 0.5, top - layout.size * 0.72, w * 0.84,
      Math.max(13, Math.min(h * 0.022, layout.size * 0.34)), p.pale + "aa");
  }
  if (next) {
    drawPreview(ctx, next, w * 0.5, top + blockHeight + layout.size * 0.72, w * 0.86,
      Math.max(15, Math.min(h * 0.032, layout.size * 0.43)), p.gold);
  }
}

function drawWaspLyrics(ctx, w, h, frame, p) {
  const words = Array.isArray(frame.words) ? frame.words.filter(word => String(word?.text ?? "").length) : [];
  if (!words.length) return;
  const maxWidth = w * 0.86;
  const size = Math.max(16, Math.min(h * 0.052, w * 0.052, 62));
  const layout = currentLayout(ctx, words, maxWidth, size);
  const lineGap = layout.size * 1.2;
  const currentHeight = layout.size + (layout.rows.length - 1) * lineGap;
  const next = String(frame.nextLine || "").trim();
  const previewSize = Math.max(12, Math.min(23, layout.size * 0.46));
  const blockHeight = currentHeight + (next ? previewSize * 1.55 : 0);
  const top = h * 0.73 - blockHeight * 0.5;

  layout.rows.forEach((row, index) => {
    drawCurrentRow(ctx, row, w, top + layout.size * 0.5 + index * lineGap,
      layout.size, layout.gap, Number.isInteger(frame.wordIndex) ? frame.wordIndex : -1,
      Number(frame.wordProgress) || 0, p.glow, p.pale);
  });
  if (next) drawPreview(ctx, next, w * 0.5, top + currentHeight + previewSize * 0.9,
    maxWidth, previewSize, p.pale);

  // Album-title typography stays large, but lyrics always remain the readable foreground.
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "bottom";
  ctx.globalAlpha = 0.12; ctx.fillStyle = p.pale;
  ctx.font = 'italic 700 ' + Math.min(h * 0.12, w * 0.14, 150) + 'px Georgia, serif';
  ctx.fillText("SOMEBODY", w * 0.045, h * 0.91, w * 0.9);
  ctx.restore();

  ctx.save(); ctx.fillStyle = p.gold + "70"; ctx.fillRect(w * 0.12, h * 0.95, w * 0.76, 1.5);
  ctx.fillStyle = p.glow; ctx.shadowColor = p.glow; ctx.shadowBlur = 8;
  ctx.fillRect(w * 0.12, h * 0.95, w * 0.76 * clamp(frame.progress || 0), 1.5);
  ctx.restore();
}

function drawPreview(ctx, text, x, y, maxWidth, size, color) {
  const value = String(text || "").trim();
  if (!value) return;
  let fitted = size; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  while (fitted > 11) {
    ctx.font = '400 ' + fitted + 'px ' + SERIF;
    if (ctx.measureText(value).width <= maxWidth) break;
    fitted *= 0.9;
  }
  ctx.globalAlpha = 0.48; ctx.fillStyle = color; ctx.font = '400 ' + fitted + 'px ' + SERIF;
  ctx.fillText(value, x, y, maxWidth); ctx.globalAlpha = 1;
}

export default {
  name: "Karaoke · Cinematic",
  minimal: true,
  init() { resetFlowLyrics(); },

  draw(ctx, width, height, frame) {
    const theme = frame.visualTheme === "zeher" ? "zeher" : frame.visualTheme === "wasp" ? "wasp" : "ambient";
    const accent = accentRgb(frame.accent), palette = paletteFor(accent, theme);
    const t = Number(frame.t) || 0;
    if (theme === "wasp") {
      const waspCue = classifyWaspCue(frame.sourceLineText || frame.lineText);
      drawWaspPoster(ctx, width, height, t, palette, waspCue);
      drawHeader(ctx, width, height, frame, palette);
      drawFlowLyrics(ctx, width, height, frame, palette);
      return;
    }
    drawAtmosphere(ctx, width, height, t, palette, accent);
    if (theme !== "zeher") drawFlowField(ctx, width, height, t, palette, Number(frame.bass) || 0);

    const cue = theme === "zeher" ? classifyZeherCue(frame.sourceLineText || frame.lineText) : "ambient";
    if (cue === "gaze") drawGaze(ctx, width, height, t, palette);
    else if (cue === "poison") drawGoblet(ctx, width, height, t, palette, frame.wordProgress || 0);
    else if (cue === "distance") drawDistance(ctx, width, height, t, palette);
    else if (cue === "scars") drawScars(ctx, width, height, t, palette);
    else if (theme === "zeher") drawRose(ctx, width, height, t, palette, 1);
    else drawAmbientHalo(ctx, width, height, t, palette);

    drawHeader(ctx, width, height, frame, palette);
    drawFlowLyrics(ctx, width, height, frame, palette);

    const words = Array.isArray(frame.words) ? frame.words.filter(word => String(word?.text ?? "").length) : [];
    if (!words.length) return;

    ctx.save();
    ctx.fillStyle = palette.gold + "5b";
    ctx.fillRect(width * 0.12, height * 0.94, width * 0.76, 1.5);
    ctx.fillStyle = palette.glow; ctx.shadowColor = palette.glow; ctx.shadowBlur = 8;
    ctx.fillRect(width * 0.12, height * 0.94, width * 0.76 * clamp(frame.progress || 0), 1.5);
    ctx.restore();
  },
};
