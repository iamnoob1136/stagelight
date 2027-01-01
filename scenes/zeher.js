import { drawReferenceLyrics, resetFlowLyrics } from "./karaoke.js";
// Original, lyric-aware motion-design scene for Praagya's "Zeher".
// All displayed lyrics and their timing come from Stagelight's live lyric document.
// This file contains visual cues only; it does not embed or rewrite the song lyrics.

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };
const fract = v => v - Math.floor(v);
const hash = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

const CUE_WORDS = [
  { cue: "gaze", words: ["akhiyan", "akhiyaan", "ankhiyan", "aankh", "nazar", "panah", "mili"] },
  { cue: "rose", words: ["kadam", "dil", "jaan", "choom", "chum"] },
  { cue: "poison", words: ["zeher", "zahar", "jaam", "pila", "peela", "pilaya", "tapak", "labon", "labon", "gunaah", "gunah", "ungli", "pee"] },
  { cue: "distance", words: ["doori", "door", "bhatakti", "bhatak", "rula", "saanson", "saans", "bhula", "jaaye", "jaana"] },
  { cue: "scars", words: ["zakhmo", "zakhm", "zakham", "likha", "miljana", "mil"] },
];

export function classifyZeherCue(value) {
  const text = String(value || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const tokens = text.split(" ").filter(Boolean);
  const hasAny = words => words.some(word => tokens.includes(word));
  // Separation and wound imagery dominate romantic address terms like "jaan".
  if (hasAny(["zakhmo", "zakhm", "zakhmon", "zakham", "likha"])) return "scars";
  if (hasAny(["doori", "door", "bhatakti", "bhatak", "rula", "saanson", "saans", "bhula", "jaaye", "jaana"])) return "distance";

  let winner = { cue: "verse", index: Infinity };
  for (const group of CUE_WORDS) {
    for (const word of group.words) {
      const index = tokens.indexOf(word);
      if (index >= 0 && index < winner.index) winner = { cue: group.cue, index };
    }
  }
  return winner.cue;
}

const PALETTES = {
  crimson: { bg: "#12070d", mid: "#351019", ink: "#09070b", accent: "#f04a62", glow: "#ff3458", gold: "#d8ad79", pale: "#f5e9df", cool: "#6c263c" },
  gold: { bg: "#140d0a", mid: "#39251a", ink: "#090706", accent: "#dcb77a", glow: "#f2cf91", gold: "#f0d6a4", pale: "#fff0d5", cool: "#79543b" },
  moonlight: { bg: "#080b12", mid: "#1b2636", ink: "#06080e", accent: "#a9bbd2", glow: "#d6e6ff", gold: "#8194ac", pale: "#edf3fb", cool: "#354d68" },
};

let particles = [];
let lastLine = -99;
let lastWord = -99;
let lastCue = "verse";
let cueChangedAt = 0;

function paletteFor(look, cue) {
  if (look !== "auto" && PALETTES[look]) return PALETTES[look];
  if (cue === "gaze" || cue === "rose") return PALETTES.gold;
  if (cue === "distance") return PALETTES.moonlight;
  return PALETTES.crimson;
}

function addBurst(x, y, t, count, color) {
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + hash(i + t * 13) * 0.6;
    const speed = 0.08 + hash(i + 32) * 0.34;
    particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      born: t, life: 0.8 + hash(i + 77) * 1.7,
      size: 1 + hash(i + 101) * 3.5, color,
    });
  }
}

function drawAtmosphere(ctx, w, h, t, p, power, bass) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, p.bg);
  g.addColorStop(0.54, p.mid);
  g.addColorStop(1, p.ink);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const haze = ctx.createRadialGradient(
    w * (0.49 + Math.sin(t * 0.09) * 0.07), h * 0.48, 0,
    w * 0.5, h * 0.5, Math.max(w, h) * 0.7
  );
  haze.addColorStop(0, p.accent + "2a");
  haze.addColorStop(0.45, p.cool + "28");
  haze.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 4; i++) {
    const x = w * (0.12 + i * 0.25 + Math.sin(t * 0.13 + i * 1.7) * 0.045);
    const beam = ctx.createLinearGradient(x - w * 0.07, 0, x + w * 0.1, h);
    beam.addColorStop(0, "rgba(255,255,255,0)");
    beam.addColorStop(0.48, p.glow + Math.round((0.025 + bass * 0.045) * 255).toString(16).padStart(2, "0"));
    beam.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.012, 0);
    ctx.lineTo(x + w * 0.012, 0);
    ctx.lineTo(x + w * (0.15 + power * 0.025), h);
    ctx.lineTo(x - w * (0.12 + power * 0.02), h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Fine film grain and a restrained editorial frame.
  ctx.save();
  for (let i = 0; i < 180; i++) {
    const x = hash(i * 3.1) * w;
    const y = hash(i * 7.7 + 9) * h;
    ctx.fillStyle = "rgba(255,238,218," + (0.025 + hash(i + 21) * 0.035) + ")";
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.strokeStyle = p.gold + "70";
  ctx.lineWidth = Math.max(1, w / 1500);
  const pad = Math.min(w, h) * 0.045;
  const cut = Math.min(w, h) * 0.035;
  ctx.beginPath();
  ctx.moveTo(pad, pad + cut); ctx.lineTo(pad, pad); ctx.lineTo(pad + cut, pad);
  ctx.moveTo(w - pad - cut, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + cut);
  ctx.moveTo(pad, h - pad - cut); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + cut, h - pad);
  ctx.moveTo(w - pad - cut, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - cut);
  ctx.stroke();
  ctx.restore();

  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.16, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function drawGaze(ctx, w, h, t, p, power, phase) {
  const cx = w * 0.5, cy = h * 0.405;
  const r = Math.min(w, h) * (0.105 + ease(phase) * 0.025 + power * 0.012);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 0.22) * 0.025);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (1 + i * 0.34), r * (0.42 + i * 0.16), 0, 0, Math.PI * 2);
    ctx.strokeStyle = p.gold + (i === 0 ? "c0" : "40");
    ctx.lineWidth = i === 0 ? 2.2 : 1;
    ctx.stroke();
  }
  const iris = ctx.createRadialGradient(-r * 0.12, -r * 0.12, 1, 0, 0, r);
  iris.addColorStop(0, p.pale);
  iris.addColorStop(0.12, p.accent);
  iris.addColorStop(0.48, p.cool);
  iris.addColorStop(1, p.ink);
  ctx.fillStyle = iris;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.ink;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff5e7";
  ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.arc(-r * 0.18, -r * 0.19, r * 0.075, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = p.gold + "70";
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 12]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.25, t * 0.12, t * 0.12 + Math.PI * (0.78 + 0.12 * power));
  ctx.stroke();
  ctx.restore();
}

function drawRose(ctx, w, h, t, p, power, phase) {
  const cx = w * 0.5, cy = h * 0.42;
  const bloom = Math.min(w, h) * (0.052 + ease(phase) * 0.035 + power * 0.01);
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + t * 0.018;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 ? p.accent + "ad" : p.glow + "92";
    ctx.beginPath();
    ctx.ellipse(0, -bloom * 0.7, bloom * 0.28, bloom * (0.7 + 0.12 * Math.sin(t + i)), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = p.gold;
  ctx.beginPath(); ctx.arc(0, 0, bloom * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  for (let i = 0; i < 7; i++) {
    const a = i * 1.31 + t * (0.1 + i * 0.004);
    const radius = bloom * (1.9 + 0.5 * Math.sin(t * 0.8 + i));
    const x = cx + Math.cos(a) * radius * 1.55;
    const y = cy + Math.sin(a) * radius * 0.74;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a + Math.PI * 0.2);
    ctx.fillStyle = p.accent + "80";
    ctx.beginPath(); ctx.ellipse(0, 0, bloom * 0.11, bloom * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawGoblet(ctx, w, h, t, p, power, progress) {
  const cx = w * 0.5;
  const top = h * 0.22, bottom = h * 0.60;
  const half = Math.min(w * 0.12, h * 0.15);
  const fill = clamp(0.12 + progress * 0.58 + power * 0.08);
  ctx.save();
  ctx.shadowColor = p.glow;
  ctx.shadowBlur = 16 * power;
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = Math.max(1.5, w * 0.002);
  ctx.beginPath();
  ctx.moveTo(cx - half, top);
  ctx.bezierCurveTo(cx - half * 1.2, top + h * 0.19, cx - half * 0.62, bottom - h * 0.04, cx, bottom);
  ctx.bezierCurveTo(cx + half * 0.62, bottom - h * 0.04, cx + half * 1.2, top + h * 0.19, cx + half, top);
  ctx.stroke();

  const liquidY = bottom - (bottom - top) * fill;
  ctx.beginPath();
  ctx.moveTo(cx - half * 0.84, liquidY);
  ctx.bezierCurveTo(cx - half * 0.40, liquidY - h * 0.012 * Math.sin(t * 2.2), cx + half * 0.42, liquidY + h * 0.012 * Math.sin(t * 2.2), cx + half * 0.84, liquidY);
  ctx.lineTo(cx + half * 0.52, bottom - h * 0.05);
  ctx.lineTo(cx - half * 0.52, bottom - h * 0.05);
  ctx.closePath();
  const liquid = ctx.createLinearGradient(0, liquidY, 0, bottom);
  liquid.addColorStop(0, p.glow + "dd");
  liquid.addColorStop(1, p.accent + "55");
  ctx.fillStyle = liquid;
  ctx.fill();

  ctx.strokeStyle = p.gold + "d0";
  ctx.lineWidth = Math.max(1.2, w * 0.0014);
  ctx.beginPath(); ctx.moveTo(cx, bottom); ctx.lineTo(cx, bottom + h * 0.10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - half * 0.38, bottom + h * 0.10); ctx.quadraticCurveTo(cx, bottom + h * 0.12, cx + half * 0.38, bottom + h * 0.10); ctx.stroke();
  ctx.restore();

  // A suspended droplet and a fine pour-stream form the lyric-triggered reveal.
  const dropY = top - h * (0.08 + 0.08 * (0.5 + 0.5 * Math.sin(t * 1.3)));
  ctx.save();
  ctx.strokeStyle = p.glow + "99";
  ctx.lineWidth = 2 + power;
  ctx.beginPath(); ctx.moveTo(cx, h * 0.105); ctx.quadraticCurveTo(cx + Math.sin(t) * w * 0.015, h * 0.15, cx, top - h * 0.025); ctx.stroke();
  ctx.fillStyle = p.glow;
  ctx.beginPath(); ctx.ellipse(cx, dropY, w * 0.0045, h * 0.010, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  for (let i = 0; i < 9; i++) {
    const a = t * 0.25 + i * Math.PI * 2 / 9;
    const r = half * (0.9 + hash(i + 3) * 0.6);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, top + h * (0.05 + hash(i + 8) * 0.14), 1.2 + hash(i) * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = p.gold + "95";
    ctx.fill();
  }
}

function drawDistance(ctx, w, h, t, p, power, phase) {
  const spread = w * (0.18 + ease(phase) * 0.10);
  ctx.save();
  const left = ctx.createLinearGradient(0, 0, w * 0.48, 0);
  left.addColorStop(0, p.ink); left.addColorStop(1, p.cool + "99");
  const right = ctx.createLinearGradient(w * 0.52, 0, w, 0);
  right.addColorStop(0, p.cool + "99"); right.addColorStop(1, p.ink);
  ctx.fillStyle = left; ctx.fillRect(0, 0, w * 0.5 - spread * 0.22, h);
  ctx.fillStyle = right; ctx.fillRect(w * 0.5 + spread * 0.22, 0, w * 0.5, h);
  ctx.strokeStyle = p.gold + "9a";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - spread, h * 0.13);
  ctx.lineTo(w * 0.5 - spread, h * 0.89);
  ctx.moveTo(w * 0.5 + spread, h * 0.13);
  ctx.lineTo(w * 0.5 + spread, h * 0.89);
  ctx.stroke();

  const threadY = h * (0.47 + Math.sin(t * 0.55) * 0.025);
  ctx.strokeStyle = p.glow;
  ctx.shadowColor = p.glow; ctx.shadowBlur = 14 * power;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - spread, threadY);
  ctx.bezierCurveTo(w * 0.5 - spread * 0.35, threadY - h * 0.16, w * 0.5 + spread * 0.35, threadY + h * 0.16, w * 0.5 + spread, threadY);
  ctx.stroke();
  for (const side of [-1, 1]) {
    const x = w * 0.5 + side * (spread + w * 0.045);
    ctx.fillStyle = p.pale + "c0";
    ctx.beginPath(); ctx.arc(x, threadY, h * 0.009, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawScars(ctx, w, h, t, p, power, phase) {
  const cx = w * 0.5, cy = h * 0.43;
  const spread = Math.min(w, h) * (0.10 + ease(phase) * 0.12);
  ctx.save();
  ctx.shadowColor = p.glow; ctx.shadowBlur = 8 * power;
  ctx.strokeStyle = p.accent + "c0";
  ctx.lineWidth = 1.1 + power * 0.5;
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9 + 0.12 * Math.sin(t * 0.22 + i);
    ctx.beginPath();
    let x = cx, y = cy;
    ctx.moveTo(x, y);
    for (let k = 1; k <= 5; k++) {
      const r = spread * k / 5;
      x = cx + Math.cos(a + (k % 2 ? 0.06 : -0.04)) * r;
      y = cy + Math.sin(a + (k % 2 ? 0.06 : -0.04)) * r * 0.62;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = p.gold + "c0";
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    const x = cx + Math.cos(a) * spread * 0.54;
    const y = cy + Math.sin(a) * spread * 0.31;
    ctx.beginPath(); ctx.moveTo(x - 5, y - 4); ctx.lineTo(x + 5, y + 4); ctx.stroke();
  }
  ctx.restore();
}

function drawLyrics(ctx, w, h, s, p, power) {
  const words = Array.isArray(s.singAlongWords) && s.singAlongWords.length
    ? s.singAlongWords
    : (Array.isArray(s.words) && s.words.length
      ? s.words
      : String(s.lineText || "").split(/\\s+/).filter(Boolean).map(text => ({ text })));
  if (!words.length) return;

  const family = '"Cormorant Garamond", Georgia, serif';
  const active = Number.isInteger(s.singAlongActiveIndex) && s.singAlongActiveIndex >= 0
    ? s.singAlongActiveIndex
    : (Number.isInteger(s.wordIndex) ? s.wordIndex : -1);
  const progress = clamp(Number(s.wordProgress) || 0);
  const maxWidth = w * 0.86;
  let size = Math.min(h * 0.078, w * 0.055, 66);
  let gap = size * 0.28;

  // Build two balanced phrase rows around the active word. The whole thought
  // remains visible; only the active word gets a modest typographic lift.
  const measureWord = (word, index, fontSize) => {
    ctx.font = (index === active ? "600 " : "400 ") + fontSize + "px " + family;
    return ctx.measureText(String(word.text || "")).width;
  };
  let rows = [];
  const layout = () => {
    const widths = words.map((word, index) => measureWord(word, index, size * (index === active ? 1.10 : 1)));
    const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, words.length - 1);
    const target = total / 2;
    let bestSplit = Math.max(1, Math.min(words.length - 1, Math.round(words.length / 2)));
    let bestScore = Infinity;
    for (let split = 1; split < words.length; split++) {
      const left = widths.slice(0, split).reduce((a,b)=>a+b,0) + gap * (split - 1);
      const right = widths.slice(split).reduce((a,b)=>a+b,0) + gap * (words.length - split - 1);
      const overflow = Math.max(0, left-maxWidth) + Math.max(0, right-maxWidth);
      const score = overflow * 100 + Math.abs(left-right);
      if (score < bestScore) { bestScore = score; bestSplit = split; }
    }
    rows = [words.slice(0,bestSplit), words.slice(bestSplit)];
    return Math.max(...rows.map(row => {
      const first = words.indexOf(row[0]);
      return row.reduce((sum,word,index)=>sum+widths[first+index],0) + gap*Math.max(0,row.length-1);
    }));
  };
  let widest = layout();
  while (widest > maxWidth && size > 20) {
    size *= 0.92; gap = size * 0.28; widest = layout();
  }

  const rowGap = size * 1.48;
  const centerY = h * 0.735;
  const firstY = centerY - (rows.length > 1 ? rowGap * 0.5 : 0);
  const anchors = [];
  rows.forEach((row,rowIndex) => {
    const startIndex = words.indexOf(row[0]);
    const rowWidths = row.map((word,i)=>measureWord(word,startIndex+i,size*(startIndex+i===active?1.10:1)));
    const rowWidth = rowWidths.reduce((a,b)=>a+b,0)+gap*Math.max(0,row.length-1);
    let x = (w-rowWidth)*0.5;
    const y = firstY + rowIndex*rowGap;
    row.forEach((word,i) => {
      const index = startIndex+i;
      const text = String(word.text||"");
      const isActive = index===active;
      const isPast = active>=0 && index<active;
      const wordSize = size*(isActive?1.10:1);
      const width = rowWidths[i];
      anchors.push({x:x+width*.5,y:y+wordSize*.54,index});
      x += width+gap;
    });
  });

  // Fine constellation connections tie the phrase together without competing
  // with the letterforms. Each word remains part of one connected thought.
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = Math.max(1,w/1800);
  ctx.beginPath();
  anchors.forEach((point,index)=>{
    if(index===0) ctx.moveTo(point.x,point.y+size*.58);
    else ctx.lineTo(point.x,point.y+size*.58);
  });
  ctx.stroke();
  anchors.forEach((point,index)=>{
    ctx.beginPath();
    ctx.arc(point.x,point.y+size*.58,index===active?Math.max(2,size*.045):Math.max(1.3,size*.022),0,Math.PI*2);
    ctx.fillStyle=index===active?p.glow:p.gold;
    ctx.fill();
  });
  ctx.restore();

  ctx.save();
  ctx.textAlign="left"; ctx.textBaseline="middle";
  rows.forEach((row,rowIndex)=>{
    const startIndex=words.indexOf(row[0]);
    const rowWidths=row.map((word,i)=>measureWord(word,startIndex+i,size*(startIndex+i===active?1.10:1)));
    const rowWidth=rowWidths.reduce((a,b)=>a+b,0)+gap*Math.max(0,row.length-1);
    let x=(w-rowWidth)*.5;
    const y=firstY+rowIndex*rowGap;
    row.forEach((word,i)=>{
      const index=startIndex+i;
      const text=String(word.text||"");
      const isActive=index===active;
      const isPast=active>=0&&index<active;
      const wordSize=size*(isActive?1.10:1);
      ctx.font=(isActive?"600 ":"400 ")+wordSize+"px "+family;
      ctx.fillStyle=p.pale;
      ctx.globalAlpha=isActive?1:isPast?.84:.58;
      ctx.shadowColor=isActive?p.glow:"transparent";
      ctx.shadowBlur=isActive?10*power:0;
      ctx.fillText(text,x,y);
      if(isActive){
        const width=rowWidths[i];
        ctx.save();
        ctx.globalAlpha=.95;
        ctx.strokeStyle=p.glow;
        ctx.lineWidth=Math.max(2,wordSize*.035);
        ctx.beginPath();
        ctx.moveTo(x,y+wordSize*.64);
        ctx.lineTo(x+width*progress,y+wordSize*.64);
        ctx.stroke();
        ctx.restore();
      }
      x+=rowWidths[i]+gap;
    });
  });
  ctx.restore();
}

function drawWordParticles(ctx, w, h, t, p, power) {
  particles = particles.filter(part => t - part.born < part.life);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const part of particles) {
    const age = Math.max(0, t - part.born);
    const fade = 1 - age / part.life;
    ctx.globalAlpha = fade * 0.75 * power;
    ctx.fillStyle = part.color || p.glow;
    ctx.beginPath();
    ctx.arc(part.x + part.vx * age * w, part.y + part.vy * age * h, part.size * (0.5 + fade), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTopline(ctx, w, h, p, cue, s, power) {
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = p.gold + "df";
  ctx.font = '600 ' + Math.max(10, h * 0.019) + 'px Montserrat, Arial, sans-serif';
  ctx.fillText("P R A A G Y A   /   M A S H O O R I Y A", w * 0.5, h * 0.085);
  ctx.fillStyle = p.pale;
  ctx.shadowColor = p.glow; ctx.shadowBlur = 16 * power;
  ctx.font = '500 ' + Math.min(h * 0.065, w * 0.055) + 'px "Cormorant Garamond", Georgia, serif';
  ctx.fillText("Z E H E R", w * 0.5, h * 0.145);
  ctx.shadowBlur = 0;
  ctx.fillStyle = p.gold + "c0";
  ctx.font = '500 ' + Math.max(9, h * 0.014) + 'px Montserrat, Arial, sans-serif';
  ctx.fillText(cue.toUpperCase() + "  /  " + (s.section || "VERSE").toUpperCase(), w * 0.5, h * 0.19);
  ctx.restore();
}

export default {
  name: "ZEHER · Lyric Cinema",
  init() {
    resetFlowLyrics();
    lastLine = -99;
    lastWord = -99;
    lastCue = "verse";
    cueChangedAt = 0;
  },
  draw(ctx, w, h, frame) {
    const t = Number(frame.t) || 0;
    const look = ["auto", "crimson", "gold", "moonlight"].includes(frame.zeherLook) ? frame.zeherLook : "auto";
    const cue = classifyZeherCue(frame.sourceLineText || frame.lineText);
    const palette = paletteFor(look, cue);
    if (cue !== lastCue) {
      cueChangedAt = t;
      lastCue = cue;
    }
    if (frame.lineIndex !== lastLine) {
      lastLine = frame.lineIndex;
      lastWord = -99;
    }
    if (frame.wordIndex !== lastWord) lastWord = frame.wordIndex;
    const intensity = clamp((Number(frame.zeherIntensity) || 78) / 100, 0.4, 1.2);
    const power = intensity * (0.72 + (Number(frame.bass) || 0) * 0.55);
    const phase = cueChangedAt ? clamp((t - cueChangedAt) / 1.2) : 1;
    drawAtmosphere(ctx, w, h, t, palette, power, Number(frame.bass) || 0);
    // Bring back the original Zeher motifs as quiet, lyric-responsive artwork.
    ctx.save(); ctx.globalAlpha = 0.24;
    if (cue === "gaze") drawGaze(ctx, w, h, t, palette, power, phase);
    else if (cue === "rose") drawRose(ctx, w, h, t, palette, power, phase);
    else if (cue === "poison") drawGoblet(ctx, w, h, t, palette, power, phase);
    else if (cue === "distance") drawDistance(ctx, w, h, t, palette, power, phase);
    else if (cue === "scars") drawScars(ctx, w, h, t, palette, power, phase);
    ctx.restore();
    drawReferenceLyrics(ctx, w, h, { ...frame, preserveBackground: true }, palette);
    drawTopline(ctx, w, h, palette, cue, frame, power);
  },
};
