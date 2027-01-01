// Shared minimal karaoke renderer for every Stagelight track.
// To reuse: set scene to "scenes/karaoke.js" and choose the song's accent colour.
// Current words fill from left to right; the next lyric line stays visible below.

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const FONT = '500 40px system-ui, -apple-system, "Segoe UI", sans-serif';

export function wrapWords(words, maxWidth, measureText, gap = 0) {
  const rows = [[]];
  let rowWidth = 0;

  for (let index = 0; index < words.length; index++) {
    const text = String(words[index]?.text ?? words[index] ?? "");
    const width = Math.max(0, Number(measureText(text)) || 0);
    const row = rows[rows.length - 1];
    const addition = row.length ? gap + width : width;

    // Keep the current lyric to at most two visual rows.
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

function accentColor(value) {
  if (Array.isArray(value) && value.length >= 3) {
    return `rgb(${value.slice(0, 3).map(n => clamp(Number(n) || 0, 0, 255)).join(",")})`;
  }
  if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) return value;
  return "#e8a0a9";
}

function rowWidth(ctx, row, gap) {
  return row.reduce((sum, item) => sum + ctx.measureText(item.text).width, 0) + gap * Math.max(0, row.length - 1);
}

function currentLayout(ctx, words, maxWidth, preferredSize) {
  let size = preferredSize;
  let gap = size * 0.24;
  let rows = [];

  for (let attempt = 0; attempt < 18; attempt++) {
    ctx.font = FONT.replace("40px", size + "px");
    gap = size * 0.24;
    rows = wrapWords(words, maxWidth, text => ctx.measureText(text).width, gap);
    const widest = Math.max(0, ...rows.map(row => rowWidth(ctx, row, gap)));
    if (widest <= maxWidth || size <= 12) break;
    size = Math.max(12, size * Math.min(0.92, maxWidth / widest * 0.94));
  }

  // Very long lines remain legible and never create a third row.
  ctx.font = FONT.replace("40px", size + "px");
  gap = size * 0.24;
  const widest = Math.max(0, ...rows.map(row => rowWidth(ctx, row, gap)));
  if (widest > maxWidth && widest > 0) {
    size = Math.max(10, size * maxWidth / widest * 0.98);
    ctx.font = FONT.replace("40px", size + "px");
    gap = size * 0.24;
    rows = wrapWords(words, maxWidth, text => ctx.measureText(text).width, gap);
  }

  return { rows, size, gap };
}

function drawCurrentRow(ctx, row, y, size, gap, activeIndex, progress, accent, pale) {
  ctx.font = FONT.replace("40px", size + "px");
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const width = rowWidth(ctx, row, gap);
  let x = (ctx.canvas.clientWidth || ctx.canvas.width) * 0.5 - width * 0.5;
  // The renderer uses CSS pixel coordinates, matching the app's canvas transform.
  for (const item of row) {
    const wordWidth = ctx.measureText(item.text).width;
    if (item.index < activeIndex) {
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = pale;
      ctx.fillText(item.text, x, y);
    } else if (item.index === activeIndex) {
      const amount = clamp(progress);
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = pale;
      ctx.fillText(item.text, x, y);
      if (amount > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 1, y - size * 0.7, wordWidth * amount + 2, size * 1.4);
        ctx.clip();
        ctx.globalAlpha = 1;
        ctx.fillStyle = accent;
        ctx.fillText(item.text, x, y);
        ctx.restore();
      }
    } else {
      ctx.globalAlpha = 0.58;
      ctx.fillStyle = pale;
      ctx.fillText(item.text, x, y);
    }
    x += wordWidth + gap;
  }
  ctx.globalAlpha = 1;
}

function drawPreview(ctx, text, x, y, maxWidth, size, pale) {
  const value = String(text || "").trim();
  if (!value) return;
  let fitted = size;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  while (fitted > 12) {
    ctx.font = FONT.replace("40px", fitted + "px").replace("500 ", "400 ");
    if (ctx.measureText(value).width <= maxWidth) break;
    fitted *= 0.9;
  }
  ctx.globalAlpha = 0.43;
  ctx.fillStyle = pale;
  ctx.fillText(value, x, y, maxWidth);
  ctx.globalAlpha = 1;
}

export default {
  name: "Karaoke · Minimal",
  minimal: true,

  init() {},

  draw(ctx, width, height, frame) {
    const accent = accentColor(frame.accent);
    const pale = "#f6f2ee";
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#08090d");
    background.addColorStop(0.55, "#101016");
    background.addColorStop(1, "#08090d");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    // One restrained halo keeps the text separate from the background.
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.53, 0, width * 0.5, height * 0.53, Math.max(width, height) * 0.62);
    const match = /^rgb\\((\\d+),(\\d+),(\\d+)\\)$/.exec(accent);
    const rgb = match ? match.slice(1).map(Number) : [232, 160, 169];
    glow.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.15)`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const words = Array.isArray(frame.words) ? frame.words.filter(word => String(word?.text ?? "").length) : [];
    if (!words.length) return;

    const maxWidth = width * 0.86;
    const preferredSize = Math.min(height * 0.082, width * 0.068, 76);
    const layout = currentLayout(ctx, words, maxWidth, Math.max(16, preferredSize));
    const lineGap = layout.size * 1.32;
    const previewSize = Math.max(13, layout.size * 0.66);
    const showPreview = layout.rows.length === 1 && String(frame.nextLine || "").trim().length > 0;
    const currentHeight = layout.size + (layout.rows.length - 1) * lineGap;
    const previewSpace = showPreview ? previewSize * 1.75 : 0;
    const blockHeight = currentHeight + previewSpace;
    const top = height * 0.52 - blockHeight * 0.5;

    layout.rows.forEach((row, index) => {
      const y = top + layout.size * 0.5 + index * lineGap;
      drawCurrentRow(
        ctx, row, y, layout.size, layout.gap,
        Number.isInteger(frame.wordIndex) ? frame.wordIndex : -1,
        Number(frame.wordProgress) || 0, accent, pale
      );
    });

    if (showPreview) {
      const previewY = top + currentHeight + previewSize * 1.12;
      drawPreview(ctx, frame.nextLine, width * 0.5, previewY, maxWidth, previewSize, pale);
    }
  },
};
