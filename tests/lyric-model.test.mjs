import assert from "node:assert/strict";
import {
  classifyLyricTiming,
  createLyricDocument,
  detectLyricScript,
  getLyricDisplayText,
  setLyricRepresentation,
} from "../js/lyric-model.js";

assert.equal(detectLyricScript("दिल से"), "devanagari");
assert.equal(detectLyricScript("Dil se"), "latin");
assert.equal(detectLyricScript("दिल se"), "mixed");

const sourceLines = [
  {
    time: 0,
    end: 2,
    hasStart: true,
    hasEnd: true,
    text: "दिल से",
    words: [
      { t: 0, end: 0.8, hasStart: true, hasEnd: true, text: "दिल" },
      { t: 0.8, end: 2, hasStart: true, hasEnd: true, text: "से" },
    ],
  },
];
const sourceCopy = structuredClone(sourceLines);
const wordDocument = createLyricDocument({
  song: { id: "sample", title: "Sample", artist: "Artist" },
  source: { provider: "test", recordId: "123" },
  duration: 10,
  lines: sourceLines,
});
assert.equal(wordDocument.schemaVersion, 1);
assert.equal(wordDocument.timing.quality, "word");
assert.equal(wordDocument.timing.timedWords, 2);
assert.equal(wordDocument.lines[0].representations.original.text, "दिल से");
assert.equal(wordDocument.lines[0].representations.hinglish.available, false);
assert.equal(getLyricDisplayText(wordDocument.lines[0], "hinglish"), "दिल से");
assert.deepEqual(sourceLines, sourceCopy);

setLyricRepresentation(wordDocument.lines[0], "hinglish", "Dil se");
assert.equal(getLyricDisplayText(wordDocument.lines[0], "hinglish"), "Dil se");
assert.equal(getLyricDisplayText(wordDocument.lines[0], "original"), "दिल से");

const lineDocument = createLyricDocument({
  lines: [
    { time: 0, end: 2, hasStart: true, text: "Line one", words: [{ t: 0, text: "Line" }, { t: 1, text: "one" }] },
    { time: 2, end: 4, hasStart: true, text: "Line two", words: [{ t: 2, text: "Line" }, { t: 3, text: "two" }] },
  ],
});
assert.equal(lineDocument.timing.quality, "line");

const partial = classifyLyricTiming([
  { hasStart: true, words: [{ hasStart: true }, { hasStart: false }] },
  { hasStart: false, words: [{ hasStart: false }] },
]);
assert.equal(partial.quality, "partial");
assert.equal(partial.timedWords, 1);

const estimated = createLyricDocument({
  lines: [{ time: 1, end: 3, text: "Estimated", estimated: true, words: [{ t: 1, text: "Estimated" }] }],
});
assert.equal(estimated.timing.quality, "estimated");

console.log("Lyric model tests passed.");
