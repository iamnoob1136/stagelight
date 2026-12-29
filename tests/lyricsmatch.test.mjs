import assert from 'node:assert/strict';
import { hasTimedLyrics, lyricSearchCandidates, pickLyricsCandidate } from '../js/lyricsmatch.js';

const parsed = lyricSearchCandidates({
  title: 'Charlie Puth - Attention (Official Music Video)',
  artist: 'Charlie Puth - Topic',
});
assert.deepEqual(parsed[0], { title: 'Attention', artist: 'Charlie Puth' });

const goodWordTimed = {
  trackName: 'Attention', artistName: 'Charlie Puth', duration: 232,
  hasWordSync: true,
  lyricsfile: "lines:\n  - text: 'Hey'\n    start_ms: 0\n    words:\n      - text: 'Hey'\n        start_ms: 0",
};
const badCover = {
  trackName: 'Attention', artistName: 'Random Cover Artist', duration: 232,
  hasWordSync: true, lyricsfile: goodWordTimed.lyricsfile,
};
const wrongVersion = {
  trackName: 'Attention', artistName: 'Charlie Puth', duration: 190,
  hasWordSync: true, lyricsfile: goodWordTimed.lyricsfile,
};
const lineTimed = {
  trackName: 'Attention', artistName: 'Charlie Puth', duration: 232,
  syncedLyrics: '[00:10.00]Hey there\n[00:12.00]You know',
};
const plain = {
  trackName: 'Attention', artistName: 'Charlie Puth', duration: 232,
  plainLyrics: 'Hey there',
};

assert.equal(hasTimedLyrics(goodWordTimed), true);
assert.equal(hasTimedLyrics(plain), false);
assert.equal(pickLyricsCandidate([badCover, wrongVersion, goodWordTimed, lineTimed], {
  title: 'Charlie Puth - Attention (Official Music Video)',
  artist: 'Charlie Puth - Topic', duration: 232,
}), goodWordTimed);
assert.equal(pickLyricsCandidate([badCover, wrongVersion], {
  title: 'Charlie Puth - Attention (Official Music Video)',
  artist: 'Charlie Puth - Topic', duration: 232,
}), null);
assert.equal(pickLyricsCandidate([plain, lineTimed], {
  title: 'Attention', artist: 'Charlie Puth', duration: 232,
}), lineTimed);
console.log('Lyrics match tests passed.');
