import assert from "node:assert/strict";
import { projectLyricLines } from "../js/lyric-script.js";

const document = {
  lines: [{
    time: 1.25, end: 3.5, hasStart: true, estimated: false,
    text: "Hello world", originalText: "Hello world",
    words: [
      { t: 1.25, text: "Hello", originalText: "Hello", hasStart: true, representations: {
        hinglish: { text: "Hello", available: true },
        devanagari: { text: "हेलो", available: true },
      }},
      { t: 2.1, text: "world", originalText: "world", hasStart: true, representations: {
        hinglish: { text: "world", available: true },
      }},
    ],
  }],
};

const original = projectLyricLines(document, "original");
assert.equal(original.lines[0].text, "Hello world");
assert.deepEqual(original.lines[0].words.map(w => w.t), [1.25, 2.1]);
assert.equal(document.lines[0].words[0].text, "Hello", "projection must not mutate the source document");

const hinglish = projectLyricLines(document, "hinglish");
assert.equal(hinglish.lines[0].text, "Hello world");
assert.equal(hinglish.translatedWords, 2);
assert.equal(hinglish.fallbackWords, 0);
assert.deepEqual(hinglish.lines[0].words.map(w => w.t), [1.25, 2.1]);
assert.ok(hinglish.lines[0].words.every(w => w.hasStart), "word timing provenance must survive projection");

const devanagari = projectLyricLines(document, "devanagari");
assert.equal(devanagari.lines[0].text, "हेलो world", "missing translations should fall back per word");
assert.equal(devanagari.translatedWords, 1);
assert.equal(devanagari.fallbackWords, 1);

const lineOnly = projectLyricLines({
  lines: [{ text: "Original line", originalText: "Original line", words: [], representations: {
    devanagari: { text: "अनुवादित पंक्ति", available: true },
  }}],
}, "devanagari");
assert.equal(lineOnly.lines[0].text, "अनुवादित पंक्ति");

console.log("Lyric script projection tests passed.");
