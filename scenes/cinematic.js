// GULAAB-inspired cinematic lyric choreography.
// Draws at a fixed 24fps from the media clock. Every visual event is driven by
// the current lyric/word timestamp; local audio may add a real bass envelope.
const RED = '#ff1a1a';
const CRIMSON = '#f00016';
const WHITE = '#fafafa';
const GOLD = '#e5b84b';
const INK = '#0a0a0a';

let lastLine = -99;
let lastWord = -99;
let lastPreset = '';
let presetChangedAt = 0;
let lastWordAt = -99;
let motes = [];
let slashes = [];
let petals = [];
let transitionCanvas = null;
let transitionAt = -99;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const easeOut = (v) => 1 - Math.pow(1 - clamp(v), 3);
const fract = (v) => v - Math.floor(v);
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

function setBg(ctx, w, h, color = WHITE) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
}

function glowText(ctx, text, x, y, font, color = RED, blur = 26, alpha = 1, align = 'center') {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = Math.max(3, blur * 0.36);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function fitFont(ctx, text, maxWidth, start, family, weight = 500) {
  let size = start;
  while (size > 12) {
    ctx.font = weight + ' ' + size + 'px ' + family;
    if (ctx.measureText(text).width <= maxWidth) break;
    size *= 0.92;
  }
  return size;
}

function drawImageCrop(ctx, image, x, y, w, h, alpha = 1, filter = 'none') {
  if (!image || !image.complete || !image.naturalWidth) return false;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.filter = filter;
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sw = w / scale, sh = h / scale;
  const sx = (image.naturalWidth - sw) / 2;
  const sy = (image.naturalHeight - sh) / 2;
  try { ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h); } catch {}
  ctx.restore();
  return true;
}

function currentWords(s) {
  return Array.isArray(s.words) && s.words.length
    ? s.words
    : String(s.lineText || '').split(/\s+/).filter(Boolean).map(text => ({ text }));
}

function drawPhrase(ctx, s, w, h, options = {}) {
  const words = currentWords(s);
  if (!words.length) return;
  const family = options.family || 'Cormorant Garamond, Georgia, serif';
  const weight = options.weight || 500;
  const size = options.size || Math.min(h * 0.12, w * 0.105, 104);
  const maxWidth = options.maxWidth || w * 0.84;
  const gap = options.gap ?? size * 0.22;
  const letterSpacing = options.tracking || 0;
  ctx.save();
  ctx.font = weight + ' ' + size + 'px ' + family;
  const widths = words.map(word => ctx.measureText(word.text).width + Math.max(0, word.text.length - 1) * letterSpacing);
  const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, words.length - 1);
  const scale = Math.min(1, maxWidth / Math.max(1, total));
  const unitGap = gap * scale;
  let x = options.centerActive && s.wordIndex >= 0
    ? w * 0.5 - (widths.slice(0, s.wordIndex).reduce((a, b) => a + b, 0) + unitGap * s.wordIndex + widths[s.wordIndex] * 0.5) * scale
    : (w - total * scale) * 0.5;
  const y = options.y ?? h * 0.51;
  const active = s.wordIndex ?? -1;
  for (let i = 0; i < words.length; i++) {
    const word = words[i].text;
    const isActive = i === active;
    const isPast = active >= 0 && i < active;
    const alpha = isActive ? 1 : isPast ? (options.pastAlpha ?? 0.48) : (options.futureAlpha ?? 0.25);
    const wordWidth = widths[i] * scale;
    const wordSize = size * scale * (isActive ? (options.activeScale || 1.045) : 1);
    const cx = x + wordWidth * 0.5;
    const cy = y + (isActive ? -size * 0.035 : 0);
    const color = options.invert ? WHITE : (isActive ? (options.activeColor || RED) : (options.color || RED));
    const font = weight + ' ' + wordSize + 'px ' + family;
    glowText(ctx, word, cx, cy, font, color, isActive ? (options.glow ?? 28) : 0, alpha, 'center');
    x += wordWidth + unitGap;
  }
  ctx.restore();
}

function drawVocalRail(ctx, s, w, h) {
  const p = clamp(s.wordProgress || 0);
  ctx.save();
  ctx.fillStyle = 'rgba(255,26,26,.10)';
  ctx.fillRect(w * 0.12, h * 0.91, w * 0.76, 2);
  ctx.fillStyle = RED;
  ctx.shadowColor = RED;
  ctx.shadowBlur = 12;
  ctx.fillRect(w * 0.12, h * 0.91, w * 0.76 * p, 2);
  ctx.restore();
}

function burst(x, y, t, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash(i + t * 17) * 0.5;
    const speed = 0.18 + hash(i + t * 31) * 0.7;
    motes.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, born: t, life: 0.5 + hash(i + 4) * 0.7, size: 1 + hash(i + 8) * 3 });
  }
}

function drawMotes(ctx, w, h, t, color = RED) {
  motes = motes.filter(p => t - p.born < p.life);
  ctx.save();
  ctx.fillStyle = color;
  for (const p of motes) {
    const age = Math.max(0, t - p.born);
    const k = 1 - age / p.life;
    ctx.globalAlpha = k * 0.65;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * w, p.y + p.vy * age * h, p.size * (0.4 + k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawInk(ctx, s, w, h, phase) {
  setBg(ctx, w, h);
  const radius = Math.min(w, h) * (0.08 + 0.66 * easeOut(phase));
  ctx.save();
  ctx.translate(w * 0.5, h * 0.48);
  ctx.fillStyle = INK;
  ctx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const a = i / 100 * Math.PI * 2;
    const jag = 0.84 + hash(i * 5 + 8) * 0.28 + Math.sin(a * 7 + s.t * 1.7) * 0.035;
    const r = radius * jag;
    const x = Math.cos(a) * r * 1.08, y = Math.sin(a) * r * 0.76;
    if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  if (phase < 0.65) {
    const title = s.songTitle || 'STAGELIGHT';
    const size = fitFont(ctx, title.toUpperCase(), w * 0.76, h * 0.115, 'Montserrat, Arial, sans-serif', 900);
    glowText(ctx, title.toUpperCase(), w * 0.5, h * 0.45, '900 ' + size + 'px Montserrat, Arial, sans-serif', RED, 23);
    glowText(ctx, (s.artist || '').toUpperCase(), w * 0.5, h * 0.55, '600 ' + Math.max(13, h * 0.024) + 'px Montserrat, Arial, sans-serif', RED, 12, 0.9);
  } else drawPhrase(ctx, s, w, h, { y: h * 0.5, size: h * 0.11 });
}

function drawTracking(ctx, s, w, h) {
  setBg(ctx, w, h);
  const words = currentWords(s);
  if (!words.length) return;
  const idx = Math.max(0, s.wordIndex);
  const progress = clamp(s.wordProgress || 0);
  const size = Math.min(h * 0.16, w * 0.11, 126);
  ctx.font = '500 ' + size + 'px Cormorant Garamond, Georgia, serif';
  const width = words.reduce((sum, item) => sum + ctx.measureText(item.text).width + size * 0.55, 0);
  const before = words.slice(0, idx).reduce((sum, item) => sum + ctx.measureText(item.text).width + size * 0.55, 0);
  const currentWidth = ctx.measureText(words[idx]?.text || '').width;
  const x = w * 0.5 - before - currentWidth * (0.35 + progress * 0.15);
  ctx.save();
  ctx.translate(x, h * 0.5);
  for (let i = 0; i < words.length; i++) {
    const active = i === idx;
    glowText(ctx, words[i].text.toUpperCase(), 0, 0, '500 ' + size + 'px Cormorant Garamond, Georgia, serif', RED, active ? 24 : 0, active ? 1 : i < idx ? 0.48 : 0.25, 'left');
    const ww = ctx.measureText(words[i].text.toUpperCase()).width + size * 0.55;
    ctx.translate(ww, 0);
  }
  ctx.restore();
  const cutX = w * 0.82;
  ctx.save();
  ctx.beginPath(); ctx.arc(cutX, h * 0.5, h * 0.26, 0, Math.PI * 2); ctx.clip();
  if (!drawImageCrop(ctx, s.art, cutX - h * 0.26, h * 0.24, h * 0.52, h * 0.52, 0.95, 'saturate(.75) contrast(1.1)')) {
    ctx.fillStyle = '#eee'; ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = RED; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cutX, h * 0.5, h * 0.26, 0, Math.PI * 2); ctx.stroke();
  void width;
}

function drawLetterbox(ctx, s, w, h, phase) {
  setBg(ctx, w, h);
  const stripH = h * (0.04 + 0.30 * easeOut(phase));
  const y = (h - stripH) * 0.5;
  ctx.fillStyle = '#111'; ctx.fillRect(0, y, w, stripH);
  drawImageCrop(ctx, s.art, 0, y, w, stripH, 0.72, 'grayscale(1) contrast(1.12)');
  ctx.fillStyle = 'rgba(0,0,0,.24)'; ctx.fillRect(0, y, w, stripH);
  const line = String(s.lineText || '').toUpperCase();
  const size = fitFont(ctx, line, w * 0.88, h * 0.045, 'Montserrat, Arial, sans-serif', 300);
  glowText(ctx, line, w * 0.08, y - h * 0.07, '300 ' + size + 'px Montserrat, Arial, sans-serif', RED, 8, 0.9, 'left');
  glowText(ctx, String(s.nextLine || '').toUpperCase(), w * 0.92, y + stripH + h * 0.07, '300 ' + size + 'px Montserrat, Arial, sans-serif', RED, 8, 0.55, 'right');
}

function drawDepth(ctx, s, w, h) {
  setBg(ctx, w, h);
  const words = currentWords(s);
  const active = Math.max(0, s.wordIndex);
  for (let i = 0; i < words.length; i++) {
    const rel = i - active;
    const z = clamp(1 - Math.abs(rel) * 0.22, 0.28, 1);
    const x = w * 0.5 + rel * w * 0.17 + Math.sin(s.t * 1.4 + i) * 10;
    const y = h * 0.5 + Math.abs(rel) * h * 0.035;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rel * 0.035 + Math.sin(s.t * 0.45 + i) * 0.018);
    glowText(ctx, words[i].text.toUpperCase(), 0, 0,
      '500 ' + (h * 0.20 * z) + 'px Cormorant Garamond, Georgia, serif',
      RED, i === active ? 34 : 5, i === active ? 1 : 0.20 + z * 0.16);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = RED;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(w * (0.12 + i * 0.11), h * 0.08); ctx.lineTo(w * 0.5, h * 0.5); ctx.stroke();
  }
  ctx.restore();
}

function drawTilt(ctx, s, w, h, phase) {
  setBg(ctx, w, h, '#f2eee9');
  const cardW = w * 0.52, cardH = h * 0.62;
  const rot = -0.15 * (1 - easeOut(phase)) - 0.015;
  ctx.save();
  ctx.translate(w * 0.55, h * 0.48);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#fff'; ctx.fillRect(-cardW / 2, -cardH / 2, cardW, cardH);
  ctx.shadowColor = 'transparent';
  drawImageCrop(ctx, s.art, -cardW / 2 + 12, -cardH / 2 + 12, cardW - 24, cardH - 24, 0.92, 'sepia(.25) saturate(.8)');
  ctx.restore();
  const line = s.lineText || '';
  const size = fitFont(ctx, line, w * 0.82, h * 0.115, 'Great Vibes, cursive', 400);
  glowText(ctx, line, w * 0.5, h * 0.79, '400 ' + size + 'px "Great Vibes", cursive', RED, 24);
}

function drawDiagonal(ctx, s, w, h) {
  setBg(ctx, w, h);
  const word = currentWords(s)[Math.max(0, s.wordIndex)]?.text || s.lineText || '';
  const size = fitFont(ctx, word.toUpperCase(), w * 1.15, h * 0.30, '500 160px Cormorant Garamond, Georgia, serif', 500);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  ctx.rotate(-0.27);
  ctx.globalAlpha = 0.16; glowText(ctx, word.toUpperCase(), 0, -h * 0.08, '500 ' + size + 'px Cormorant Garamond, Georgia, serif', RED, 0);
  ctx.globalAlpha = 1; glowText(ctx, word.toUpperCase(), 0, 0, '500 ' + size + 'px Cormorant Garamond, Georgia, serif', RED, 32);
  ctx.restore();
  for (let i = 0; i < 5; i++) {
    const x = fract(s.t * 0.13 + i * 0.21) * w;
    ctx.strokeStyle = 'rgba(255,26,26,.22)'; ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath(); ctx.moveTo(x, h * (0.08 + i * 0.08)); ctx.lineTo(x - w * 0.15, h * (0.02 + i * 0.08)); ctx.stroke();
  }
}

function drawMinimal(ctx, s, w, h, pulse) {
  setBg(ctx, w, h);
  const breathe = 1 + Math.sin(s.t * 0.5) * 0.012 + pulse * 0.018;
  ctx.save(); ctx.translate(w * 0.5, h * 0.51); ctx.scale(breathe, breathe); ctx.translate(-w * 0.5, -h * 0.51);
  drawPhrase(ctx, s, w, h, { family: 'Cormorant Garamond, Georgia, serif', size: h * 0.16, y: h * 0.51, glow: 32, tracking: 1 });
  ctx.restore();
  if (s.nextLine) glowText(ctx, s.nextLine.toUpperCase(), w * 0.5, h * 0.67, '400 ' + h * 0.034 + 'px Cormorant Garamond, Georgia, serif', RED, 5, 0.20);
}

function drawCurtains(ctx, s, w, h, phase) {
  setBg(ctx, w, h, '#210609');
  const open = 1 - easeOut(phase);
  const curtainW = w * (0.10 + 0.43 * open);
  const gradL = ctx.createLinearGradient(0, 0, curtainW, 0);
  gradL.addColorStop(0, '#31070d'); gradL.addColorStop(.4, '#7a1111'); gradL.addColorStop(.8, '#4a090d'); gradL.addColorStop(1, '#170407');
  const gradR = ctx.createLinearGradient(w - curtainW, 0, w, 0);
  gradR.addColorStop(0, '#170407'); gradR.addColorStop(.3, '#7a1111'); gradR.addColorStop(1, '#31070d');
  ctx.fillStyle = gradL; ctx.fillRect(0, 0, curtainW, h);
  ctx.fillStyle = gradR; ctx.fillRect(w - curtainW, 0, curtainW, h);
  for (let i = 0; i < 18; i++) {
    const x = i / 18 * curtainW;
    ctx.fillStyle = 'rgba(255,180,140,' + (0.025 + hash(i) * 0.04) + ')';
    ctx.fillRect(x, 0, 3 + hash(i + 4) * 5, h);
    const rx = w - x;
    ctx.fillRect(rx, 0, -3 - hash(i + 4) * 5, h);
  }
  glowText(ctx, s.lineText || '', w * 0.5, h * 0.57, '400 ' + h * 0.10 + 'px "Great Vibes", cursive', GOLD, 28, 0.96);
  glowText(ctx, (s.artist || '').toUpperCase(), w * 0.5, h * 0.70, '300 ' + h * 0.022 + 'px Montserrat, Arial, sans-serif', '#f5d7a0', 8, 0.7);
}

function drawPivot(ctx, s, w, h, phase) {
  setBg(ctx, w, h);
  const line = (s.lineText || '').toUpperCase();
  const size = fitFont(ctx, line, w * 0.66, h * 0.13, '500 90px Cormorant Garamond, Georgia, serif', 500);
  glowText(ctx, line, w * 0.38, h * 0.52, '500 ' + size + 'px Cormorant Garamond, Georgia, serif', RED, 28, 0.9);
  ctx.save();
  ctx.translate(w * 0.82, h * 0.51);
  ctx.rotate(Math.PI * 0.5 * easeOut(phase));
  const activeWord = currentWords(s)[Math.max(0, s.wordIndex)]?.text || s.nextLine || '';
  const sideSize = fitFont(ctx, activeWord.toUpperCase(), h * 0.70, h * 0.08, '500 72px Cormorant Garamond, Georgia, serif', 500);
  glowText(ctx, activeWord.toUpperCase(), 0, 0, '500 ' + sideSize + 'px Cormorant Garamond, Georgia, serif', RED, 22, 1);
  ctx.restore();
}

function drawDoor(ctx, s, w, h, phase) {
  setBg(ctx, w, h, '#211713');
  drawImageCrop(ctx, s.art, w * 0.18, h * 0.08, w * 0.64, h * 0.84, 0.82, 'grayscale(1) sepia(.18) contrast(1.1)');
  ctx.fillStyle = 'rgba(0,0,0,.24)'; ctx.fillRect(w * 0.18, h * 0.08, w * 0.64, h * 0.84);
  const gap = easeOut(phase) * w * 0.49;
  const doorGrad = ctx.createLinearGradient(0, 0, w * 0.23, 0);
  doorGrad.addColorStop(0, '#20110c'); doorGrad.addColorStop(.35, '#69402a'); doorGrad.addColorStop(.7, '#321c13'); doorGrad.addColorStop(1, '#160b08');
  ctx.fillStyle = doorGrad;
  ctx.fillRect(0, 0, w * 0.5 - gap, h);
  ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.fillRect(0, 0, w * 0.5 - gap, h); ctx.restore();
  ctx.strokeStyle = 'rgba(221,173,111,.65)'; ctx.lineWidth = 2;
  const doorX = w * 0.5 - gap;
  ctx.strokeRect(doorX - 24, h * 0.08, Math.max(0, gap - 12), h * 0.84);
  if (phase > 0.45) drawPhrase(ctx, s, w, h, { family: 'Montserrat, Arial, sans-serif', weight: 300, size: h * 0.065, color: WHITE, activeColor: WHITE, invert: true, glow: 9 });
}

function drawInvert(ctx, s, w, h, pulse) {
  const flash = clamp(pulse * 0.9 + (s.refrain ? 0.10 : 0));
  setBg(ctx, w, h, flash > 0.55 ? '#f00016' : WHITE);
  drawPhrase(ctx, s, w, h, {
    family: 'Cormorant Garamond, Georgia, serif', size: h * 0.16,
    invert: flash > 0.55, color: RED, activeColor: flash > 0.55 ? WHITE : RED,
    glow: flash > 0.55 ? 28 : 22,
  });
}

function drawSilhouette(ctx, x, y, scale, type = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.fillStyle = INK;
  ctx.beginPath();
  if (type === 0) {
    ctx.arc(0, -46, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, -30); ctx.lineTo(15, -28); ctx.lineTo(24, 18); ctx.lineTo(11, 18);
    ctx.lineTo(8, -2); ctx.lineTo(5, 50); ctx.lineTo(-7, 50); ctx.lineTo(-11, 3); ctx.lineTo(-21, 35);
    ctx.lineTo(-31, 31); ctx.closePath(); ctx.fill();
  } else {
    ctx.ellipse(0, 0, 32, 12, -0.18, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, -13, 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawNested(ctx, s, w, h, phase, pulse) {
  const tint = clamp((s.progress - 0.78) / 0.16);
  const mix = tint * 0.72;
  const r = Math.round(250 * (1 - mix) + 240 * mix);
  const g = Math.round(250 * (1 - mix) + 0 * mix);
  const b = Math.round(250 * (1 - mix) + 22 * mix);
  setBg(ctx, w, h, 'rgb(' + r + ',' + g + ',' + b + ')');
  const words = currentWords(s);
  const big = words[Math.max(0, s.wordIndex)]?.text || s.lineText || 'FEEL';
  const size = Math.min(h * 0.38, w * 0.96, fitFont(ctx, big.toUpperCase(), w * 0.96, h * 0.38, 'Montserrat, Arial, sans-serif', 900));
  glowText(ctx, big.toUpperCase(), w * 0.5, h * 0.49, '900 ' + size + 'px Montserrat, Arial, sans-serif', mix > 0.55 ? WHITE : RED, 20, 0.9);
  const inset = w * (0.34 - 0.16 * easeOut(phase));
  ctx.save();
  ctx.strokeStyle = mix > 0.55 ? 'rgba(255,255,255,.55)' : 'rgba(255,26,26,.25)';
  for (let i = 0; i < 5; i++) ctx.strokeRect(w * 0.5 - inset * (1 + i * 0.35), h * 0.5 - h * 0.12 * (1 + i * 0.35), inset * 2 * (1 + i * 0.35), h * 0.24 * (1 + i * 0.35));
  ctx.restore();
  drawSilhouette(ctx, w * 0.17, h * 0.89, h / 330, 0);
  drawSilhouette(ctx, w * 0.80, h * 0.90, h / 350, 1);
  if (pulse > 0.82) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, 0, w, h); }
}

function drawCollage(ctx, s, w, h, phase) {
  setBg(ctx, w, h);
  const lines = Array.isArray(s.nearLines) ? s.nearLines : [];
  const labels = [lines[0] || '', s.lineText || '', lines[2] || s.nextLine || ''].filter(Boolean);
  const ys = [h * 0.27, h * 0.52, h * 0.77];
  const xOffsets = [0.34, 0.54, 0.42];
  labels.forEach((line, index) => {
    const size = fitFont(ctx, line.toUpperCase(), w * 0.76, h * (index === 1 ? 0.17 : 0.105), '500 80px Cormorant Garamond, Georgia, serif', 500);
    ctx.save();
    ctx.translate(w * xOffsets[index], ys[index] + Math.sin(s.t * 0.7 + index) * 6);
    ctx.rotate((index - 1) * 0.035);
    glowText(ctx, line.toUpperCase(), 0, 0, '500 ' + size + 'px Cormorant Garamond, Georgia, serif', RED, index === 1 ? 28 : 7, index === 1 ? 1 : 0.32, 'center');
    ctx.restore();
  });
  ctx.save(); ctx.translate(w * (0.8 + (1 - phase) * 0.1), h * 0.5); ctx.rotate(0.08);
  ctx.fillStyle = 'rgba(255,26,26,.06)'; ctx.fillRect(-w * 0.12, -h * 0.58, w * 0.24, h * 1.16); ctx.restore();
}

function drawSlashes(ctx, s, w, h) {
  setBg(ctx, w, h);
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const x = fract(hash(i + 3) + s.t * (0.11 + (i % 4) * 0.025)) * w;
    const y = fract(hash(i + 51) + s.t * (0.16 + (i % 3) * 0.03)) * h;
    const len = w * (0.02 + hash(i + 99) * 0.07);
    ctx.strokeStyle = 'rgba(255,26,26,' + (0.12 + hash(i + 11) * 0.35) + ')';
    ctx.lineWidth = 1 + hash(i + 19) * 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y - len * 0.18); ctx.stroke();
  }
  ctx.restore();
  glowText(ctx, s.lineText || '', w * 0.5, h * 0.54, '400 ' + h * 0.105 + 'px "Great Vibes", cursive', RED, 26, 0.74);
  if (s.wordIndex >= 0) drawPhrase(ctx, s, w, h, { size: h * 0.052, y: h * 0.78, family: 'Montserrat, Arial, sans-serif', weight: 300, glow: 12, futureAlpha: 0.18 });
}

const PRESET_SETS = {
  intro: ['ink', 'minimal'],
  verse: ['tracking', 'letterbox', 'depth', 'tilt', 'diagonal', 'minimal'],
  prechorus: ['curtains', 'pivot'],
  chorus: ['door', 'invert', 'collage', 'depth'],
  bridge: ['nested', 'slashes', 'depth'],
  outro: ['minimal', 'slashes', 'tilt'],
};

function choosePreset(s) {
  const mode = s.cinemaMode || 'auto';
  if (mode === 'minimal') return 'minimal';
  if (s.t < Math.min(5, s.duration * 0.045)) return 'ink';
  let section = s.section || 'verse';
  if (s.refrain && section === 'verse') section = 'chorus';
  const phrase = Math.max(0, Math.floor((s.lineIndex || 0) / (mode === 'kinetic' ? 1 : 2)));
  if (mode === 'kinetic') {
    const choices = ['tracking','letterbox','depth','tilt','diagonal','curtains','pivot','door','invert','nested','collage','slashes'];
    return choices[phrase % choices.length];
  }
  const choices = PRESET_SETS[section] || PRESET_SETS.verse;
  return choices[phrase % choices.length];
}

export default {
  name: 'GULAAB · Kinetic Cinema',
  init(w, h) {
    lastLine = -99; lastWord = -99; lastPreset = ''; presetChangedAt = 0; lastWordAt = -99;
    motes = []; slashes = []; petals = [];
    transitionCanvas = null; transitionAt = -99;
  },
  draw(ctx, w, h, s) {
    const t = Number(s.t) || 0;
    const dur = Math.max(1, Number(s.duration) || 240);
    const progress = clamp(t / dur);
    const frame = { ...s, t, duration: dur, progress };
    const preset = choosePreset(frame);
    if (preset !== lastPreset) {
      if (ctx.canvas) {
        if (!transitionCanvas) transitionCanvas = document.createElement('canvas');
        transitionCanvas.width = ctx.canvas.width;
        transitionCanvas.height = ctx.canvas.height;
        const previous = transitionCanvas.getContext('2d');
        try { previous.drawImage(ctx.canvas, 0, 0); transitionAt = t; } catch { transitionAt = -99; }
      }
      lastPreset = preset;
      presetChangedAt = t;
    }
    const phase = clamp((t - presetChangedAt) / (preset === 'ink' ? 1.5 : 2.0));
    const lineChanged = frame.lineIndex !== lastLine;
    const wordChanged = frame.wordIndex !== lastWord;
    if (lineChanged) {
      lastLine = frame.lineIndex;
      if (frame.lineIndex >= 0) burst(w * (0.32 + hash(frame.lineIndex) * 0.36), h * 0.5, t, 12);
    }
    if (wordChanged && frame.wordIndex >= 0) {
      lastWord = frame.wordIndex; lastWordAt = t;
      burst(w * (0.36 + hash(frame.wordIndex + frame.lineIndex * 3) * 0.28), h * 0.5, t, preset === 'chorus' ? 22 : 12);
      if (preset === 'chorus') petals.push({ x: w * (0.2 + hash(frame.wordIndex) * 0.6), y: h * 0.18, born: t, rot: hash(frame.wordIndex + 9) * 6 });
    }
    const vocalPulse = lastWordAt < 0 ? 0 : Math.max(0, 1 - (t - lastWordAt) / 0.34);
    const bass = clamp(Number(frame.bass) || 0);
    const pulse = clamp(Math.max(vocalPulse, bass * 1.2));

    const kineticScale = frame.cinemaMode === 'kinetic' ? 1.018 : 1.008;
    const cameraScale = kineticScale + Math.sin(t * 0.23) * 0.004 + pulse * 0.006;
    ctx.save();
    ctx.translate(w * (0.5 + Math.sin(t * 0.11) * 0.004), h * 0.5);
    ctx.scale(cameraScale, cameraScale);
    ctx.translate(-w * 0.5, -h * 0.5);
    switch (preset) {
      case 'ink': drawInk(ctx, frame, w, h, phase); break;
      case 'tracking': drawTracking(ctx, frame, w, h); break;
      case 'letterbox': drawLetterbox(ctx, frame, w, h, phase); break;
      case 'depth': drawDepth(ctx, frame, w, h); break;
      case 'tilt': drawTilt(ctx, frame, w, h, phase); break;
      case 'diagonal': drawDiagonal(ctx, frame, w, h); break;
      case 'minimal': drawMinimal(ctx, frame, w, h, pulse); break;
      case 'curtains': drawCurtains(ctx, frame, w, h, phase); break;
      case 'pivot': drawPivot(ctx, frame, w, h, phase); break;
      case 'door': drawDoor(ctx, frame, w, h, phase); break;
      case 'invert': drawInvert(ctx, frame, w, h, pulse); break;
      case 'nested': drawNested(ctx, frame, w, h, phase, pulse); break;
      case 'collage': drawCollage(ctx, frame, w, h, phase); break;
      case 'slashes': drawSlashes(ctx, frame, w, h); break;
      default: drawMinimal(ctx, frame, w, h, pulse);
    }
    ctx.restore();

    // A short frame-preserving crossfade connects distinct visual presets.
    // The current frame remains the base; the previous composition ghosts out.
    if (transitionCanvas && transitionAt >= 0) {
      const blend = clamp((t - transitionAt) / 0.72);
      if (blend < 1) {
        ctx.save();
        const dprX = ctx.canvas.width / Math.max(1, w);
        const dprY = ctx.canvas.height / Math.max(1, h);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = (1 - easeOut(blend)) * 0.44;
        ctx.filter = 'blur(' + (1 - blend) * 3.5 * dprX + 'px)';
        ctx.drawImage(transitionCanvas, 0, 0);
        ctx.restore();
      } else transitionAt = -99;
    }

    drawMotes(ctx, w, h, t, preset === 'curtains' ? GOLD : RED);
    if (preset === 'chorus' || preset === 'door' || preset === 'invert' || preset === 'collage') {
      petals = petals.filter(p => t - p.born < 3.5);
      ctx.save();
      for (const p of petals) {
        const age = t - p.born;
        const x = p.x + Math.sin(age * 1.8 + p.rot) * w * 0.04;
        const y = p.y + age * h * 0.18;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + age * 0.9);
        ctx.globalAlpha = (1 - age / 3.5) * 0.65;
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 12, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    drawVocalRail(ctx, frame, w, h);
  },
};
