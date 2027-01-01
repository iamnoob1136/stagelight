export const LYRIC_DOCUMENT_VERSION = 1;

export const TIMING_QUALITY = Object.freeze({
  WORD: "word",
  LINE: "line",
  PARTIAL: "partial",
  ESTIMATED: "estimated",
  NONE: "none",
});

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function detectLyricScript(value) {
  const text = String(value ?? "");
  const hasDevanagari = /[\u0900-\u097F]/u.test(text);
  const hasLatin = /[A-Za-z]/u.test(text);
  if (hasDevanagari && hasLatin) return "mixed";
  if (hasDevanagari) return "devanagari";
  if (hasLatin) return "latin";
  return "unknown";
}

function representation(text, script, origin) {
  const available = typeof text === "string" && text.length > 0;
  return { text: available ? text : null, script, origin: available ? origin : null, available };
}

function normalizeWord(word, lineIndex, wordIndex) {
  const originalText = String(word?.originalText ?? word?.text ?? "");
  const displayText = String(word?.displayText ?? originalText);
  const hasStart = word?.hasStart === true;
  const hasEnd = word?.hasEnd === true;
  const t = finite(word?.t) ? word.t : null;
  const end = finite(word?.end) ? word.end : null;
  const supplied = word?.representations || {};

  return {
    id: String(word?.id || `line-${lineIndex + 1}-word-${wordIndex + 1}`),
    text: displayText,
    originalText,
    displayText,
    representations: {
      original: representation(originalText, detectLyricScript(originalText), "source"),
      hinglish: representation(supplied.hinglish?.text ?? word?.hinglish ?? null, "latin", supplied.hinglish?.origin || "manual"),
      devanagari: representation(supplied.devanagari?.text ?? word?.devanagari ?? null, "devanagari", supplied.devanagari?.origin || "manual"),
    },
    t,
    end,
    hasStart,
    hasEnd,
    estimated: !hasStart,
    timingQuality: hasStart ? "explicit" : "estimated",
    style: word?.style && typeof word.style === "object" ? { ...word.style } : undefined,
  };
}

function normalizeLine(line, index) {
  const originalText = String(line?.originalText ?? line?.text ?? "");
  const displayText = String(line?.displayText ?? originalText);
  const hasStart = line?.hasStart === true;
  const hasEnd = line?.hasEnd === true;
  const time = finite(line?.time) ? line.time : null;
  const end = finite(line?.end) ? line.end : null;
  const supplied = line?.representations || {};
  const words = (Array.isArray(line?.words) ? line.words : [])
    .map((word, wordIndex) => normalizeWord(word, index, wordIndex))
    .filter(word => word.originalText.trim());

  return {
    id: String(line?.id || `line-${index + 1}`),
    index,
    text: displayText,
    originalText,
    displayText,
    representations: {
      original: representation(originalText, detectLyricScript(originalText), "source"),
      hinglish: representation(supplied.hinglish?.text ?? line?.hinglish ?? null, "latin", supplied.hinglish?.origin || "manual"),
      devanagari: representation(supplied.devanagari?.text ?? line?.devanagari ?? null, "devanagari", supplied.devanagari?.origin || "manual"),
    },
    time,
    end,
    hasStart,
    hasEnd,
    estimated: !hasStart || line?.estimated === true,
    timingQuality: hasStart ? "explicit" : "estimated",
    words,
  };
}

export function classifyLyricTiming(lines) {
  const items = Array.isArray(lines) ? lines : [];
  if (!items.length) return { quality: TIMING_QUALITY.NONE, totalLines: 0, timedLines: 0, totalWords: 0, timedWords: 0 };

  const totalLines = items.length;
  const timedLines = items.filter(line => line.hasStart === true).length;
  const allWords = items.flatMap(line => Array.isArray(line.words) ? line.words : []);
  const totalWords = allWords.length;
  const timedWords = allWords.filter(word => word.hasStart === true).length;

  let quality = TIMING_QUALITY.ESTIMATED;
  if (totalWords > 0 && timedWords === totalWords) quality = TIMING_QUALITY.WORD;
  else if (timedWords > 0) quality = TIMING_QUALITY.PARTIAL;
  else if (timedLines === totalLines) quality = TIMING_QUALITY.LINE;
  else if (timedLines > 0) quality = TIMING_QUALITY.PARTIAL;

  return { quality, totalLines, timedLines, totalWords, timedWords };
}

export function createLyricDocument({ song = {}, lines = [], source = {}, duration = 0, displayScript = "original" } = {}) {
  const normalizedLines = (Array.isArray(lines) ? lines : [])
    .map((line, index) => normalizeLine(line, index))
    .filter(line => line.originalText.trim());

  return {
    schemaVersion: LYRIC_DOCUMENT_VERSION,
    song: {
      id: String(song.id || song.videoId || ""),
      title: String(song.title || ""),
      artist: String(song.artist || ""),
      videoId: String(song.videoId || ""),
    },
    source: source && typeof source === "object" ? { ...source } : { provider: String(source || "") },
    duration: finite(duration) && duration > 0 ? duration : null,
    displayScript: ["original", "hinglish", "devanagari"].includes(displayScript) ? displayScript : "original",
    timing: classifyLyricTiming(normalizedLines),
    lines: normalizedLines,
  };
}

export function getLyricDisplayText(item, script = "original") {
  const representations = item?.representations || {};
  const selected = representations[script];
  if (selected?.available && typeof selected.text === "string") return selected.text;
  return String(item?.originalText ?? item?.text ?? "");
}

export function setLyricRepresentation(item, script, text, origin = "manual") {
  if (!item || !["original", "hinglish", "devanagari"].includes(script)) {
    throw new TypeError("A lyric item and supported script are required.");
  }
  const value = String(text ?? "");
  if (!item.representations) item.representations = {};
  const scriptName = script === "original" ? detectLyricScript(value) : script === "hinglish" ? "latin" : "devanagari";
  item.representations[script] = representation(value, scriptName, origin);
  if (script === "original") {
    item.originalText = value;
    if (item.displayScript === "original" || !item.displayScript) item.text = value;
  }
  return item;
}
