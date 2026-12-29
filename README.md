# Stagelight

Hand-made lyric stages. Pick a song, press play: big word-by-word lyrics, a clock on top,
and an animated scene built for that track.

Static site — plain HTML + CSS + JS. No build step, no backend, no keys.

## How it works

| Piece | What it does |
|---|---|
| `index.html` | The app: library screen, stage, lyric engine, canvas loop |
| `data/songs.json` | The song database: id, title, artist, YouTube id, scene file, accent |
| `scenes/<id>.js` | One custom animated scene per song (canvas 2D) |

Flow: library reads `data/songs.json` → you pick a song → the page loads that song's scene
module, embeds the YouTube player (blurred into the background), fetches synced lyrics from
[LRCLIB](https://lrclib.net) and runs the word-by-word stage over the scene.

## What you get on the stage

- **Word-by-word lyrics** — the line is huge, each word lights and scales as it is sung.
  Word timing is real: LRCLIB's `lyricsfile` carries a start time per word when the record
  has word sync, and the line's `end_ms` bounds the estimate when it doesn't.
- **Right record, right length** — a song's `lrcId` pins the exact LRCLIB record; the picker
  prefers a word-timed record whose duration matches the video within 2.5 s.
- **Sync tools** — `←`/`→` nudge ±0.25 s (hold Shift for ±0.05 s), `Z` re-aligns the current
  line to now, and the offset is saved per song.
- **Five lyric styles** — **Word** (default: the sung word is huge at the bottom of a stack, the last two
  words shrink above it, unsung words stay hidden; sizes run on a real spring, not a CSS tween,
  in the rounded Nunito face), **Stars** (words scattered as a constellation: each word appears on its
  beat, thin lines link it to its nearest sung neighbours, the active word grows a ring and sparkle),
  Flow, Lens (words focus in from blur), Pulse.
- **A scene per song** — drawn on canvas behind the lyrics; it reacts to the beat and to
  each sung word (`wordIndex`, `wordProgress`).
- **Lock-screen clock** — date + 24 h time, top centre.
- **Progress bar** — click or drag along the bottom to seek.
- **Prev / Next / Shuffle** — auto-advances when a video ends.
- **Share** — copies a link that opens straight on this song (`#s=<id>`).
- **Local file** — swap YouTube audio for a file from your device; turns on the real bass pulse.
- **16:9 / 9:16** framing for reels, fullscreen, and a `?` key cheat-sheet.
- Remembers style, ratio, shuffle and the per-song lyric offset between visits.

## The interface

- **Library** — big headline, glass search (`⌘K` / `Ctrl+K` focuses it), filter chips
  (All / Word timing / Line timing / Shuffle), 3-up cards with a timing badge on the cover,
  the scene name, and a **dock** at the bottom that keeps playing while you browse.
- **Stage** — scene badge top-left, clock top-centre, one huge lyric line, song name
  bottom-left, time bottom-right, slim progress bar, and a compact HUD that appears on move.
- Mobile: single column, no keyboard hint, dock collapses to cover + transport.

## Controls

`Space` play/pause · `←` `→` lyric offset ±0.25 s · `N` / `P` next / previous song ·
`S` shuffle · `Y` lyric style · `T` 16:9 / 9:16 · `F` fullscreen · `?` help ·
`Esc` back to the library. **Preview** plays the scene on a fake clock (no audio).

## Add a song

Ask in chat: *"add <song> by <artist>"*. That is the whole process — the scene gets written,
the entry gets added to `data/songs.json`, and the site is updated.

The pipeline for one song:

1. **Find the YouTube video id** — the official video / audio upload (11-char id), and note its length.
2. **Pick the lyrics record** — `/api/v2/search?track_name=…&artist_name=…` lists `hasWordSync`
   and `duration`. Take a `hasWordSync: true` record whose duration matches the video; if none
   matches, take the record whose duration matches best. Put its `id` in `lrcId`.
3. **Write the scene** — `scenes/<id>.js`, one file, one idea. See the API below.
4. **Add the entry** to `data/songs.json`:

   ```json
   {
     "id": "attention",
     "title": "Attention",
     "artist": "Charlie Puth",
     "videoId": "nfs8NYg7yQM",
     "duration": 232,
     "lrcId": 8276851,
     "scene": "scenes/attention.js",
     "sceneName": "Crimson Haze",
     "accent": "#ff5a3c",
     "note": "slow red haze, vinyl rings, drifting embers"
   }
   ```
5. **Test** — open the site, press **Preview** on the card: the scene runs on a fake clock,
   no audio needed, so you can judge the animation in seconds.

## Scene API

A scene is an ES module with a default export:

```js
export default {
  name: 'Crimson Haze',
  init(w, h) {},          // optional — called on load and on resize; reset any state here
  draw(ctx, w, h, s) {},  // called every frame; draw onto a cleared canvas
};
```

`s` (the frame state) carries:

| Field | Meaning |
|---|---|
| `t` | song time in seconds |
| `dt` | seconds since the last frame |
| `bass` | 0–1 bass energy (local audio file mode only, else 0) |
| `lineIndex` | index of the current lyric line (−1 before the first) |
| `wordIndex` | index of the word being sung in that line |
| `wordProgress` | 0–1 through that word |
| `accent` | `[r, g, b]` — the song's colour |
| `playing` | whether playback is running |

Rules for a good scene: `ctx.clearRect(0, 0, w, h)` first; never draw over the middle too
heavily (the lyrics sit there); no network, no imports; keep it under ~120 lines.

## Deploy

GitHub Pages: repo → **Settings → Pages → Deploy from a branch → main / (root)**.
Live at `https://iamnoob1136.github.io/stagelight/`.

Note: the page needs to be served over http(s) (Pages does this). Opening `index.html`
straight from disk blocks the `data/songs.json` fetch.

## Limits

- A browser cannot read the audio stream out of a YouTube embed, so YouTube mode syncs
  from the player's clock — the bass pulse only works in **local file** mode.
- Some videos disallow embedding; the app reports the YouTube error code, and **Preview**
  still plays the scene.
- Lyrics are fetched from LRCLIB at runtime; this repo never stores lyric text.

v4.5 · 2026-12-29
