import assert from "node:assert/strict";
import { wrapWords, classifyZeherCue, classifyWaspCue, flowEase, lyricWordMotion, drawReferenceLyrics } from "../scenes/karaoke.js";
import { classifyZeherCue as classifyDedicatedZeherCue } from "../scenes/zeher.js";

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


assert.equal(classifyZeherCue("Akhiyaan mili, jo panah mili"), "gaze");
assert.equal(classifyZeherCue("Tu pila, haath se jaam bana"), "poison");
assert.equal(classifyZeherCue("Meri jaan, door tu jaaye"), "distance");
assert.equal(classifyZeherCue("Zakhmon se hai likha"), "scars");

console.log("Minimal karaoke layout and Zeher theme tests passed.");

assert.equal(classifyWaspCue("I want to be somebody"), "identity");
assert.equal(classifyWaspCue("I see the fire and flame"), "flare");
assert.equal(classifyWaspCue("I rise up high"), "rise");
console.log("W.A.S.P. poster cue tests passed.");

assert.equal(classifyDedicatedZeherCue("Akhiyaan mili, jo panah mili"), "gaze");
assert.equal(classifyDedicatedZeherCue("Zakhmon se hai likha"), "scars");
console.log("Dedicated Zeher cue tests passed.");

assert.equal(flowEase(0), 0);
assert.equal(flowEase(1), 1);
assert.ok(flowEase(0.75) > flowEase(0.5), "Line entrances should ease smoothly.");
const enteringWord = lyricWordMotion(0.25);
const settledWord = lyricWordMotion(1);
assert.ok(enteringWord.opacity < settledWord.opacity, "A new word should ease into view.");
assert.ok(enteringWord.lift > settledWord.lift, "A new word should settle vertically.");
assert.equal(settledWord.scale, 1);
console.log("Fluid lyric motion tests passed.");

assert.equal(typeof drawReferenceLyrics, "function", "Reference-style lyric renderer must be available to custom scenes.");
console.log("Reference-style full-screen lyric renderer export passed.");
