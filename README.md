# Stagelight

A lyric-led music visualiser. Search for a track, play it, and let its lyrics animate over a custom scene.

**Live app:** https://iamnoob1136.github.io/stagelight/

## What is in v5

- **Discover:** search YouTube for public, embeddable music videos from inside the app.
- **Paste a link:** use a YouTube, youtu.be, or YouTube Music URL. Without a search key, enter the title and artist with the link.
- **Lyrics:** look up a matching LRCLIB record using title, artist, and track duration.
- **Real word sync:** use LRCLIB word timestamps when the selected record contains them.
- **Honest fallbacks:** line-synced lyrics use estimated movement between words; plain lyrics receive an approximate timeline. The stage never labels these fallbacks as true word sync.
- **Live scene:** discovered songs get a shared generative scene that pulses on lyric-word changes. The three hand-made starter songs keep their custom scenes.
- **Your library / Recent:** save tracks and retain recent plays in this browser using local storage.
- **Minimal player:** three large playback buttons; sync, style, ratio, shuffle, local audio, share, fullscreen, and help are in the secondary drawer.
- **Fine sync:** adjust lyrics in 0.10-second steps, or 0.02-second steps with Shift + arrow keys. Sync offset is stored per track.

## Enable in-app YouTube search

GitHub Pages is static hosting, so it cannot safely keep a private API secret on a server. Stagelight uses the official YouTube Data API v3 from the browser.

1. Open [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials).
2. Create a project (or select one) and enable **YouTube Data API v3**.
3. Create an API key.
4. Restrict the key to **HTTP referrers** and add `https://iamnoob1136.github.io/*`.
5. Under API restrictions, allow **YouTube Data API v3** only.
6. In Stagelight, open **Search setup**, paste the key, and save.

Google's current default quota is 100 `search.list` calls per day per Cloud project. Search is submitted only on Enter or the Search button, and recent exact queries are cached for 12 hours in this browser. See Google's [quota calculator](https://developers.google.com/youtube/data/determine_quota_cost).

The key is stored only in this browser's local storage; it is not committed to this repository. A browser key is visible to the browser, so referrer and API restrictions are important. Daily YouTube API quota limits still apply.

Without a key, the three starter songs still work and you can paste a YouTube link. Enter its song title and artist so LRCLIB can find the correct lyrics.

## How timing works

1. The YouTube IFrame player supplies the current playback position.
2. Stagelight requests the matching LRCLIB record using song title, artist, and duration.
3. If a Lyricsfile contains per-word start times, those are used as-is.
4. If only synced LRC lines exist, the line start times are real, while the movement between words is estimated from word length.
5. If only plain lyrics exist, a rough timeline is distributed across the track and identified as approximate.

The app cannot read audio samples from a YouTube iframe because it is cross-origin. Therefore YouTube mode follows the player's clock and can animate on lyric events, but cannot calculate true bass energy from the embedded audio. Selecting a local audio file enables Web Audio analysis and bass-reactive effects. This is a browser security boundary, not a missing API key.

Some YouTube uploads disable embedding, disappear, or have age/region restrictions. Search filters for embeddable uploads, but availability can still change between search and playback.

## Repository structure

- `index.html` — app shell and library/stage markup.
- `styles.css` — library, stage, responsive layout, and controls.
- `app.js` — player lifecycle, lyric parser, animation loop, library state.
- `js/youtube.js` — YouTube Data API search, link parsing, video metadata.
- `js/lyricsfile.js` — tested parser for LRCLIB line/word timestamps.
- `data/songs.json` — three curated starter tracks.
- `scenes/*.js` — hand-made song scenes and the shared live scene.

No build step or package install is required. GitHub Pages serves the static app.

## Scene API

A scene is an ES module with a default export:

```js
export default {
  name: 'Example',
  init(w, h) {},
  draw(ctx, w, h, frame) {}
};
```

The frame contains `t` (song time), `dt`, `bass` (0–1; local file mode only), `lineIndex`, `wordIndex`, `wordProgress`, `accent`, and `playing`.

## Keyboard controls

- Space: play / pause
- Left / Right: adjust lyric offset by 0.10 seconds
- Shift + Left / Right: adjust lyric offset by 0.02 seconds
- Z: sync the current lyric line to the playhead (best pressed as a line begins)
- N / P: next / previous
- S: shuffle
- Y: cycle lyric style
- T: switch 16:9 / 9:16
- F: fullscreen
- ?: help
- Escape: close an overlay, or return to the library

## Privacy and storage

Saved tracks, recent plays, per-song sync offsets, player preferences, and the optional YouTube API key are stored in this browser's local storage. They are not synced to an account and do not follow you to another device. LRCLIB receives song title/artist lookup requests; Google receives YouTube search requests when search is used.
