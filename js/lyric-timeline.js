import { parseLyricsfile } from "./lyricsfile.js";

const TIME_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const secOf = match => Number(match[1]) * 60 + Number(match[2])
  + (match[3] ? Number(match[3].padEnd(3, "0")) / 1000 : 0);

export function parseLRC(text) {
  const output = [];
  let offset = 0;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;
    const offsetMatch = row.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetMatch) {
      offset = Number.parseInt(offsetMatch[1], 10) / 1000;
      continue;
    }
    const stamps = [...row.matchAll(TIME_RE)].map(secOf);
    if (!stamps.length) continue;
    const body = row.replace(TIME_RE, "").trim();
    for (const time of stamps) output.push({ time: time - offset, body });
  }
  output.sort((a, b) => a.time - b.time);
  return output;
}

export function wordsFromPlain(plain, start, end) {
  const words = String(plain || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const span = Math.max(0.25, end - start);
  const total = words.reduce((sum, word) => sum + word.length + 1, 0);
  let consumed = 0;
  return words.map(word => {
    const t = start + span * (consumed / total);
    consumed += word.length + 1;
    return { t, text: word, hasStart: false, hasEnd: false, estimated: true };
  });
}

function buildLine(body, start, end) {
  const marks = [];
  let match;
  TAG_RE.lastIndex = 0;
  while ((match = TAG_RE.exec(body))) {
    marks.push({ t: secOf(match), start: match.index, end: match.index + match[0].length });
  }
  const text = body.replace(TAG_RE, " ").replace(/\s+/g, " ").trim();
  if (!marks.length) {
    return { text, words: wordsFromPlain(text, start, end), hasStart: true, hasEnd: false };
  }

  const words = [];
  for (let i = 0; i < marks.length; i++) {
    const from = marks[i].end;
    const to = i + 1 < marks.length ? marks[i + 1].start : body.length;
    const segment = body.slice(from, to).trim();
    if (!segment) continue;
    const nextTime = i + 1 < marks.length ? marks[i + 1].t : Math.max(end, marks[i].t + 0.4);
    const segmentWords = wordsFromPlain(segment, marks[i].t, Math.max(nextTime, marks[i].t + 0.25));
    if (segmentWords.length) {
      segmentWords[0].t = marks[i].t;
      segmentWords[0].hasStart = true;
      segmentWords[0].estimated = false;
    }
    words.push(...segmentWords);
  }

  return {
    text,
    words: words.length ? words : wordsFromPlain(text, start, end),
    hasStart: true,
    hasEnd: false,
  };
}

export function linesFromLRC(lrcText, duration = 0) {
  const raw = parseLRC(lrcText);
  const lines = [];
  for (let i = 0; i < raw.length; i++) {
    const start = raw[i].time;
    let end = i + 1 < raw.length ? raw[i + 1].time : (duration || start + 5);
    if (!(end > start)) end = start + 0.6;
    const built = buildLine(raw[i].body, start, end);
    if (!built.text) continue;
    lines.push({
      time: start,
      end,
      text: built.text,
      words: built.words,
      hasStart: true,
      hasEnd: false,
      estimated: false,
    });
  }
  return lines;
}

function lineWeight(entry) {
  return Math.max(1, entry.words.length || entry.text.split(/\s+/).filter(Boolean).length);
}

function distributeWordTimes(words, start, end) {
  if (!words.length) return [];
  const weight = word => Math.max(1, String(word.text || "").length);
  const sumWeights = (from, to) => {
    let sum = 0;
    for (let i = Math.max(0, from); i <= Math.min(words.length - 1, to); i++) sum += weight(words[i]);
    return sum;
  };
  const total = sumWeights(0, words.length - 1);

  return words.map((word, index) => {
    if (word.hasStart && Number.isFinite(word.t)) return { ...word, estimated: false };

    let previous = index - 1;
    while (previous >= 0 && !(words[previous].hasStart && Number.isFinite(words[previous].t))) previous--;
    let next = index + 1;
    while (next < words.length && !(words[next].hasStart && Number.isFinite(words[next].t))) next++;

    let time;
    if (previous >= 0 && next < words.length) {
      const intervalWeight = sumWeights(previous + 1, next);
      const elapsedWeight = sumWeights(previous + 1, index);
      time = words[previous].t + (words[next].t - words[previous].t)
        * (elapsedWeight / Math.max(1, intervalWeight));
    } else if (previous >= 0) {
      const intervalWeight = sumWeights(previous + 1, words.length - 1) + 1;
      const elapsedWeight = sumWeights(previous + 1, index);
      time = words[previous].t + Math.max(0, end - words[previous].t)
        * (elapsedWeight / Math.max(1, intervalWeight));
    } else if (next < words.length) {
      const intervalWeight = sumWeights(0, next) ;
      const elapsedWeight = sumWeights(0, index);
      time = start + Math.max(0, words[next].t - start)
        * (elapsedWeight / Math.max(1, intervalWeight));
    } else {
      const elapsedWeight = index > 0 ? sumWeights(0, index - 1) : 0;
      time = start + Math.max(0, end - start)
        * (elapsedWeight / Math.max(1, total + 1));
    }
    return { ...word, t: time, hasStart: false, estimated: true };
  });
}

export function linesFromLyricsfile(parsedLines, duration = 0) {
  const source = (Array.isArray(parsedLines) ? parsedLines : [])
    .filter(line => String(line.text || "").trim());
  if (!source.length) return [];

  const entries = source.map(line => {
    const words = (line.words || [])
      .filter(word => String(word.text || "").trim())
      .map(word => ({
        t: word.t,
        end: word.end,
        text: String(word.text || "").trim(),
        hasStart: word.hasStart === true,
        hasEnd: word.hasEnd === true,
        estimated: word.hasStart !== true,
      }));
    const firstTimedWord = words.find(word => word.hasStart);
    const hasStart = line.hasStart === true || !!firstTimedWord;
    const time = line.hasStart === true ? line.start : firstTimedWord?.t;
    return {
      text: String(line.text || "").trim(),
      words,
      time: Number.isFinite(time) ? time : null,
      end: line.hasEnd === true && Number.isFinite(line.end) ? line.end : null,
      hasStart,
      hasEnd: line.hasEnd === true,
    };
  });

  const totalWeight = entries.reduce((sum, entry) => sum + lineWeight(entry), 0);
  const fallbackSpan = duration > 0 ? Math.max(0.5, duration * 0.88) : Math.max(2, totalWeight * 0.42);
  const secondsPerWeight = fallbackSpan / Math.max(1, totalWeight);
  const baseStart = Math.min(5, Math.max(0, duration * 0.04));

  // Preserve every lyric line. Fill gaps only as estimates around source anchors.
  for (let i = 0; i < entries.length; i++) {
    if (Number.isFinite(entries[i].time)) continue;
    let previous = i - 1;
    while (previous >= 0 && !Number.isFinite(entries[previous].time)) previous--;
    let next = i + 1;
    while (next < entries.length && !Number.isFinite(entries[next].time)) next++;

    if (previous >= 0 && next < entries.length) {
      let total = 0;
      let elapsed = 0;
      for (let j = previous + 1; j <= next; j++) {
        total += lineWeight(entries[j]);
        if (j <= i) elapsed += lineWeight(entries[j]);
      }
      const span = Math.max(0, entries[next].time - entries[previous].time);
      entries[i].time = entries[previous].time + span * (elapsed / Math.max(1, total));
    } else if (previous >= 0) {
      let weight = 0;
      for (let j = previous + 1; j <= i; j++) weight += lineWeight(entries[j]);
      entries[i].time = entries[previous].time + secondsPerWeight * weight;
    } else if (next < entries.length) {
      let weight = 0;
      for (let j = i; j < next; j++) weight += lineWeight(entries[j]);
      entries[i].time = Math.max(0, entries[next].time - secondsPerWeight * weight);
    } else {
      let weight = 0;
      for (let j = 0; j < i; j++) weight += lineWeight(entries[j]);
      entries[i].time = baseStart + secondsPerWeight * weight;
    }
  }

  for (let i = 1; i < entries.length; i++) {
    if (!entries[i].hasStart && entries[i].time < entries[i - 1].time) {
      entries[i].time = entries[i - 1].time;
    }
  }

  return entries.map((entry, index) => {
    const next = entries[index + 1];
    const end = Number.isFinite(entry.end) && entry.end > entry.time
      ? entry.end
      : next && next.time > entry.time
        ? next.time
        : entry.time + Math.max(0.6, secondsPerWeight * lineWeight(entry));

    let words = entry.words;
    if (words.length) {
      const glued = [];
      for (const word of words) {
        const previous = glued[glued.length - 1];
        if (previous && /[-–—]$/.test(previous.text)) {
          previous.text += word.text;
          if (word.hasEnd) { previous.end = word.end; previous.hasEnd = true; }
        } else glued.push({ ...word });
      }
      words = distributeWordTimes(glued, entry.time, end);
    } else {
      words = wordsFromPlain(entry.text, entry.time, end);
    }

    return {
      time: entry.time,
      end,
      text: entry.text,
      words,
      hasStart: entry.hasStart,
      hasEnd: entry.hasEnd,
      estimated: !entry.hasStart,
    };
  });
}

export function linesFromPlain(plain, duration = 0) {
  const source = String(plain || "").replace(/\r/g, "").split("\n")
    .map(line => line.trim()).filter(line => line && !/^\[.*\]$/.test(line));
  if (!source.length) return [];
  const total = source.reduce((sum, line) => sum + Math.max(1, line.split(/\s+/).length), 0);
  const start = Math.min(5, duration * 0.04);
  const end = Math.max(start + source.length * 0.45, duration > start ? duration * 0.94 : start + total * 0.42);
  let cursor = start;
  return source.map((text, index) => {
    const weight = Math.max(1, text.split(/\s+/).length);
    const lineStart = cursor;
    const lineEnd = index === source.length - 1 ? end : cursor + (end - start) * (weight / total);
    cursor = lineEnd;
    return {
      time: lineStart,
      end: lineEnd,
      text,
      words: wordsFromPlain(text, lineStart, lineEnd),
      hasStart: false,
      hasEnd: false,
      estimated: true,
    };
  });
}

export function linesFromRecord(record, duration = 0) {
  if (!record) return [];
  if (record.lyricsfile) {
    try {
      const parsed = parseLyricsfile(record.lyricsfile);
      const hasExplicitTiming = parsed.some(line =>
        line.hasStart || (line.words || []).some(word => word.hasStart)
      );
      if (hasExplicitTiming) {
        const lines = linesFromLyricsfile(parsed, duration || record.duration || 0);
        if (lines.length) return lines;
      }
    } catch {
      // Fall through to the next supported lyric format.
    }
  }
  if (record.syncedLyrics) return linesFromLRC(record.syncedLyrics, duration || record.duration || 0);
  if (record.plainLyrics) return linesFromPlain(record.plainLyrics, duration || record.duration || 0);
  return [];
}

/**
 * Build a phrase window across source lines. Some providers split every
 * word into a separate line; flattening first prevents a one-word "current
 * line" from collapsing the sing-along display.
 */
/**
 * Group timed words into readable musical/linguistic phrases.
 * Punctuation, long silences and a hard word limit form boundaries. Provider
 * line breaks alone do not: LRCLIB sometimes emits one word per source line.
 */
export function groupLyricPhrases(lines, { pause = 1.15, maxWords = 12 } = {}) {
  const flat = [];
  (Array.isArray(lines) ? lines : []).forEach((line, lineIndex) => {
    (Array.isArray(line?.words) ? line.words : []).forEach((word, wordIndex) => {
      const text = String(word?.text || "").trim();
      if (text) flat.push({ ...word, text, lineIndex, wordIndex });
    });
  });
  const phrases = [];
  let current = [];
  const finish = () => {
    if (!current.length) return;
    phrases.push({ index: phrases.length, words: current, start: current[0].t, end: current[current.length - 1].end ?? current[current.length - 1].t });
    current = [];
  };
  for (const word of flat) {
    const previous = current[current.length - 1];
    const gap = previous && Number.isFinite(previous.t) && Number.isFinite(word.t)
      ? word.t - (Number.isFinite(previous.end) ? previous.end : previous.t) : 0;
    if (previous && (/[.!?…]["')\]]?$/.test(previous.text) || gap > pause || current.length >= Math.max(2, maxWords))) finish();
    current.push(word);
  }
  finish();
  return phrases;
}

export function buildSingAlongWindow(lines, lineIndex, wordIndex) {
  const phrases = groupLyricPhrases(lines);
  const flat = phrases.flatMap(phrase => phrase.words.map(word => ({ ...word, phraseIndex: phrase.index })));
  if (!flat.length) return { words: [], activeIndex: -1, start: 0, end: 0, phraseIndex: -1 };
  let activeGlobal = flat.findIndex(word => word.lineIndex === lineIndex && word.wordIndex === wordIndex);
  if (activeGlobal < 0) {
    const time = Number.isFinite(lines?.[lineIndex]?.time) ? lines[lineIndex].time : 0;
    activeGlobal = flat.findIndex(word => Number.isFinite(word.t) && word.t >= time);
    if (activeGlobal < 0) activeGlobal = flat.length - 1;
  }
  const active = flat[activeGlobal];
  const phrase = phrases[active.phraseIndex];
  const start = flat.findIndex(word => word.phraseIndex === phrase.index);
  const end = start + phrase.words.length;
  return {
    words: flat.slice(start, end),
    activeIndex: activeGlobal - start,
    start,
    end,
    phraseIndex: phrase.index,
    phraseStart: phrase.start,
    phraseEnd: phrase.end,
  };
}
