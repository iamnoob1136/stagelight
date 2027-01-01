import assert from "node:assert/strict";
import { wrapWords } from "../scenes/karaoke.js";

const words = ["When", "you", "sing", "along", "the", "words", "should", "stay", "clear"]
  .map(text => ({ text }));
const rows = wrapWords(words, 105, text => text.length * 9, 6);

assert.equal(rows.length, 2, "A lyric should use no more than two display rows.");
assert.deepEqual(rows.flat().map(word => word.text), words.map(word => word.text),
  "Wrapping must preserve every word and its original order.");
assert.deepEqual(rows.flat().map(word => word.index), words.map((_, index) => index),
  "Word indices must remain stable for karaoke timing.");

const oneLine = wrapWords([{ text: "Sing" }, { text: "along" }], 200, text => text.length * 8, 8);
assert.equal(oneLine.length, 1, "Short lyrics should stay on one line.");

console.log("Minimal karaoke layout tests passed.");
