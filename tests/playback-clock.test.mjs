import assert from "node:assert/strict";
import { createPlaybackClock } from "../js/playback-clock.js";

let stamp = 5000;
const demo = { mode: "demo", duration: 100, demoStart: 1000, demoPausedAt: 0, demoPaused: false };
const demoClock = createPlaybackClock(() => demo, { monotonicNow: () => stamp });
assert.equal(demoClock.currentTime(), 4);
assert.equal(demoClock.duration(), 100);
assert.equal(demoClock.isPlaying(), true);
assert.equal(demoClock.seekTo(12.5), 12.5);
assert.equal(demo.demoStart, -7500);
assert.equal(demoClock.currentTime(), 12.5);

demo.demoPaused = true;
demo.demoPausedAt = stamp;
stamp = 9000;
assert.equal(demoClock.currentTime(), 12.5);
demoClock.seekTo(20);
assert.equal(demo.demoPausedAt, stamp);
assert.equal(demoClock.currentTime(), 20);

let youtubeSeek = null;
const youtube = {
  mode: "yt",
  ytReady: true,
  duration: 50,
  yt: {
    getCurrentTime: () => 8.25,
    getDuration: () => 50,
    getPlayerState: () => 1,
    seekTo: (value, allowSeekAhead) => { youtubeSeek = { value, allowSeekAhead }; },
  },
};
const ytClock = createPlaybackClock(() => youtube, { monotonicNow: () => stamp });
assert.equal(ytClock.currentTime(), 8.25);
assert.equal(ytClock.isPlaying(), true);
assert.equal(ytClock.seekTo(80), 49.85);
assert.deepEqual(youtubeSeek, { value: 49.85, allowSeekAhead: true });

let localTime = 3;
const local = { mode: "local", audio: { get currentTime() { return localTime; }, set currentTime(value) { localTime = value; }, duration: 40, paused: false } };
const localClock = createPlaybackClock(() => local);
assert.equal(localClock.currentTime(), 3);
assert.equal(localClock.isPlaying(), true);
assert.equal(localClock.seekTo(10), 10);
assert.equal(localTime, 10);

console.log("Playback clock tests passed.");
