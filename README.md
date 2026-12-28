# Lyric Stage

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

## Add a song

Ask in chat: *"add <song> by <artist>"*. That is the whole process — the scene gets written,
the entry gets added to `data/songs.json`, and the site is updated.

The pipeline for one song:

1. **Find the YouTube video id** — the official video / audio upload (11-char id).
2. **Check lyrics** — LRCLIB has a synced record for it (`/api/search?track_name=…&artist_name=…`).
3. **Write the scene** — `scenes/<id>.js`, one file, one idea. See the API below.
4. **Add the entry** to `data/songs.json`:

   ```json
   {
     "id": "attention",
     "title": "Attention",
     "artist": "Charlie Puth",
     "videoId": "nfs8NYg7yQM",
     "duration": 232,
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
  init(w, h) {},          // optional — called on load and on resize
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

## Controls

`Space` play/pause · `←` `→` lyric offset ±0.25 s · `T` 16:9 / 9:16 · `Y` lyric style
(Flow / Lens / Pulse) · `F` fullscreen · `Esc` back to the library.
**Preview** plays the scene on a fake clock (no audio). **Local file** swaps the YouTube
audio for a file from your device and turns on the real bass pulse.

## Deploy

GitHub Pages: repo → **Settings → Pages → Deploy from a branch → main / (root)**.
Live at `https://<user>.github.io/lyric-stage/`.

Note: the page needs to be served over http(s) (Pages does this). Opening `index.html`
straight from disk blocks the `data/songs.json` fetch.

## Limits

- A browser cannot read the audio stream out of a YouTube embed, so YouTube mode syncs
  from the player's clock — the bass pulse only works in **local file** mode.
- Some videos disallow embedding; the app reports the YouTube error code, and **Preview**
  still plays the scene.
- Lyrics are fetched from LRCLIB at runtime; this repo never stores lyric text.

v2.0 · 2026-12-28
