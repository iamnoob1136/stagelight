import assert from 'node:assert/strict';
import { parseLyricsfile } from '../js/lyricsfile.js';

const wordSynced = [
  "version: '1.0'",
  "metadata:",
  "  title: 'Example'",
  "  artist: 'Singer'",
  "lines:",
  "  - text: 'This is synced'",
  "    start_ms: 0",
  "    end_ms: 2400",
  "    words:",
  "      - text: 'This '",
  "        start_ms: 0",
  "        end_ms: 400",
  "      - text: 'is '",
  "        start_ms: 400",
  "        end_ms: 700",
  "      - text: 'synced'",
  "        start_ms: 700",
  "        end_ms: 2400",
  "plain: |",
  "  This is synced"
].join("\n");

const parsed = parseLyricsfile(wordSynced);
assert.equal(parsed.length, 1);
assert.equal(parsed[0].text, 'This is synced');
assert.equal(parsed[0].start, 0);
assert.equal(parsed[0].end, 2.4);
assert.equal(parsed[0].words.length, 3);
assert.deepEqual(parsed[0].words.map(word => word.t), [0, 0.4, 0.7]);
assert.equal(parsed[0].words[0].end, 0.4);
assert.equal(parsed[0].hasStart, true);
assert.equal(parsed[0].words[0].hasStart, true);

const lineSynced = [
  'version: "1.0"',
  'lines:',
  '  - text: "Line one"',
  '    start_ms: 1250',
  '    end_ms: 4500',
  '  - text: "Line two"',
  '    start_ms: 4600',
  '    end_ms: 6200'
].join("\n");
const lineResult = parseLyricsfile(lineSynced);
assert.equal(lineResult.length, 2);
assert.equal(lineResult[0].start, 1.25);
assert.equal(lineResult[0].end, 4.5);
assert.equal(lineResult[1].start, 4.6);
assert.equal(lineResult[1].words.length, 0);

const untimedLines = [
  'version: "1.0"',
  'lines:',
  '  - text: "This line has no timestamp"',
  '  - text: "Neither does this one"',
  'plain: |',
  '  This line has no timestamp',
  '  Neither does this one'
].join("\\n");
const untimedResult = parseLyricsfile(untimedLines);
assert.equal(untimedResult.length, 2);
assert.equal(untimedResult.every(line => line.hasStart === false), true);
assert.equal(untimedResult.every(line => line.words.every(word => word.hasStart === false)), true);

assert.deepEqual(parseLyricsfile("version: '1.0'\nplain: |\n  Unsynced text"), []);
console.log('Lyricsfile parser tests passed.');
