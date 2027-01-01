import assert from "node:assert/strict";
import {
  linesFromLRC,
  linesFromLyricsfile,
  linesFromPlain,
  linesFromRecord,
  buildSingAlongWindow,
} from "../js/lyric-timeline.js";
import { createLyricDocument } from "../js/lyric-model.js";

const fullyWordTimed = linesFromLRC(
  "[00:01.00]<00:01.10>Hello <00:01.45>there",
  10
);
assert.equal(fullyWordTimed.length, 1);
assert.equal(fullyWordTimed[0].hasStart, true);
assert.equal(fullyWordTimed[0].words.every(word => word.hasStart), true);
assert.equal(createLyricDocument({ lines: fullyWordTimed }).timing.quality, "word");

const lineTimed = linesFromLRC("[00:01.00]Hello there\n[00:03.00]How are you", 10);
assert.equal(lineTimed.length, 2);
assert.equal(lineTimed.every(line => line.hasStart), true);
assert.equal(lineTimed.every(line => line.words.every(word => !word.hasStart)), true);
assert.equal(createLyricDocument({ lines: lineTimed }).timing.quality, "line");

const partialWordTimed = linesFromLRC("[00:01.00]<00:01.10>Hello there", 10);
assert.equal(partialWordTimed[0].words.filter(word => word.hasStart).length, 1);
assert.equal(createLyricDocument({ lines: partialWordTimed }).timing.quality, "partial");

const mixedFile = [
  'version: "1.0"',
  "lines:",
  '  - text: "First timed line"',
  "    start_ms: 10000",
  "    end_ms: 11500",
  '    words:',
  '      - text: "First"',
  "        start_ms: 10000",
  '      - text: "timed"',
  "        start_ms: 10500",
  '      - text: "line"',
  "        start_ms: 11000",
  '  - text: "This untimed line must remain"',
  '  - text: "Third timed line"',
  "    start_ms: 14000",
  'plain: |',
  "  First timed line",
  "  This untimed line must remain",
  "  Third timed line",
].join("\n");

const partialRecord = {
  duration: 30,
  lyricsfile: mixedFile,
  plainLyrics: "First timed line\nThis untimed line must remain\nThird timed line",
};
const mixedLines = linesFromRecord(partialRecord, 30);
assert.equal(mixedLines.length, 3);
assert.equal(mixedLines[1].text, "This untimed line must remain");
assert.equal(mixedLines[0].hasStart, true);
assert.equal(mixedLines[1].hasStart, false);
assert.equal(mixedLines[2].hasStart, true);
assert.ok(mixedLines[1].time > mixedLines[0].time);
assert.ok(mixedLines[1].time < mixedLines[2].time);
assert.equal(createLyricDocument({ lines: mixedLines }).timing.quality, "partial");

const plainLines = linesFromPlain("One line\nAnother line", 20);
assert.equal(plainLines.every(line => line.estimated && !line.hasStart), true);
assert.equal(createLyricDocument({ lines: plainLines }).timing.quality, "estimated");

const noTimingFallback = linesFromRecord({
  lyricsfile: 'version: "1.0"\nlines:\n  - text: "No timestamps"',
  plainLyrics: "No timestamps",
}, 20);
assert.equal(noTimingFallback.length, 1);
assert.equal(noTimingFallback[0].hasStart, false);


const oneWordLines = [
  { text: "naam", words: [{ text: "naam", t: 1 }] },
  { text: "ka", words: [{ text: "ka", t: 1.4 }] },
  { text: "tha", words: [{ text: "tha", t: 1.8 }] },
  { text: "utarne", words: [{ text: "utarne", t: 2.2 }] },
  { text: "se", words: [{ text: "se", t: 2.5 }] },
  { text: "pehle", words: [{ text: "pehle", t: 2.8 }] },
  { text: "chadhe", words: [{ text: "chadhe", t: 3.1 }] },
  { text: "utarne", words: [{ text: "utarne", t: 3.5 }] },
];
const phrase = buildSingAlongWindow(oneWordLines, 1, 0, 3, 7);
assert.equal(phrase.words.map(word => word.text).join(" "), "naam ka tha utarne se pehle chadhe utarne");
assert.equal(phrase.activeIndex, 1);
assert.equal(phrase.words.length, 8);

console.log("Lyric timeline tests passed.");
