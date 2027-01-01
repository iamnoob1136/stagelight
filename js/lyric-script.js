export const LYRIC_SCRIPTS = Object.freeze(["original", "hinglish", "devanagari"]);

export function projectLyricLines(document, requestedScript = "original") {
  const script = LYRIC_SCRIPTS.includes(requestedScript) ? requestedScript : "original";
  const sourceLines = Array.isArray(document?.lines) ? document.lines : [];
  let translatedWords = 0;
  let totalWords = 0;

  const lines = sourceLines.map(line => {
    const sourceWords = Array.isArray(line.words) ? line.words : [];
    const words = sourceWords.map(word => {
      const originalText = String(word.originalText ?? word.text ?? "");
      const representation = word.representations?.[script];
      const hasAlternate = script !== "original"
        && representation?.available === true
        && typeof representation.text === "string"
        && representation.text.length > 0;
      if (script !== "original") totalWords++;
      if (hasAlternate) translatedWords++;
      const text = hasAlternate ? representation.text : originalText;
      return { ...word, text, displayText: text, originalText };
    });

    const lineRepresentation = line.representations?.[script];
    const hasLineAlternate = !words.length && script !== "original"
      && lineRepresentation?.available === true
      && typeof lineRepresentation.text === "string"
      && lineRepresentation.text.length > 0;
    const text = words.length
      ? words.map(word => word.text).join(" ")
      : hasLineAlternate ? lineRepresentation.text : String(line.originalText ?? line.text ?? "");
    return { ...line, text, displayText: text, words };
  });

  return {
    script,
    lines,
    translatedWords,
    totalWords,
    fallbackWords: Math.max(0, totalWords - translatedWords),
  };
}
