// Tolerant parser for the LRCLIB Lyricsfile 1.0 YAML subset.
// It reads line and word start/end times without pulling in a YAML dependency.

function unquote(value) {
  const s = String(value ?? '').trim();
  if (s.length > 1 && s[0] === "'" && s[s.length - 1] === "'") {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.length > 1 && s[0] === '"' && s[s.length - 1] === '"') {
    try { return JSON.parse(s); } catch { return s.slice(1, -1).replace(/\\"/g, '"'); }
  }
  return s;
}

export function parseLyricsfile(source) {
  if (!source || typeof source !== 'string') return [];
  const lines = [];
  let currentLine = null;
  let currentWord = null;
  let lineIndent = -1;
  let wordsIndent = -1;
  let inWords = false;

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '  ');
    let match = /^(\s*)-\s+text:\s*(.*)$/.exec(line);
    if (match) {
      const indent = match[1].length;
      if (!currentLine || !inWords || indent <= lineIndent) {
        currentLine = { text: unquote(match[2]), start: 0, end: 0, hasStart: false, hasEnd: false, words: [] };
        lines.push(currentLine);
        lineIndent = indent;
        wordsIndent = -1;
        inWords = false;
        currentWord = null;
      } else if (inWords && indent > wordsIndent) {
        currentWord = { text: unquote(match[2]), t: currentLine.start, hasStart: false, hasEnd: false };
        currentLine.words.push(currentWord);
      } else {
        currentLine = { text: unquote(match[2]), start: 0, end: 0, hasStart: false, hasEnd: false, words: [] };
        lines.push(currentLine);
        lineIndent = indent;
        wordsIndent = -1;
        inWords = false;
        currentWord = null;
      }
      continue;
    }

    if (!currentLine) continue;

    match = /^(\s*)words:\s*$/.exec(line);
    if (match && match[1].length > lineIndent) {
      inWords = true;
      wordsIndent = match[1].length;
      currentWord = null;
      continue;
    }

    match = /^(\s*)start_ms:\s*(\d+)\s*$/.exec(line);
    if (match) {
      const indent = match[1].length;
      const time = Number(match[2]) / 1000;
      if (inWords && currentWord && indent > wordsIndent) { currentWord.t = time; currentWord.hasStart = true; }
      else if (indent > lineIndent) { currentLine.start = time; currentLine.hasStart = true; }
      continue;
    }

    match = /^(\s*)end_ms:\s*(\d+)\s*$/.exec(line);
    if (match) {
      const indent = match[1].length;
      const time = Number(match[2]) / 1000;
      if (inWords && currentWord && indent > wordsIndent) { currentWord.end = time; currentWord.hasEnd = true; }
      else if (indent > lineIndent) { currentLine.end = time; currentLine.hasEnd = true; }
      continue;
    }

    // The next top-level section (for example "plain: |") ends the line list.
    if (/^\S/.test(line) && !/^(version|metadata|lines|plain):/.test(line)) {
      inWords = false;
      currentWord = null;
    }
  }

  for (const line of lines) {
    line.words = line.words.filter(word => word.text);
    if (!line.hasStart && line.words.length && line.words[0].hasStart) {
      line.start = line.words[0].t;
      line.hasStart = true;
    }
  }
  return lines.filter(line => line.text);
}
