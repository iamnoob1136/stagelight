# Stagelight

A simple sing-along lyric visualiser. Play a track and follow the words as they fill in time with the song.

**Live app:** https://iamnoob1136.github.io/stagelight/

## The lyric stage

- The current lyric is shown clearly, with the next lyric line underneath as a quiet preview.
- The active word fills from left to right so you can follow where to sing.
- Long current lines wrap to a maximum of two rows; the screen stays free of extra visual effects and widgets.
- The shared renderer uses flowing editorial motion: slow silk-like light ribbons, a quiet constellation line, eased lyric entrances, and a word-by-word light sweep. It keeps one or two lyric lines together for sing-along reading.
- The Zeher scene reuses the same fluid lyric choreography over its lyric-reactive poison-bloom visuals.
- Zeher restores the rose, gaze, poison-glass, distance, and scar motifs. W.A.S.P.'s I Wanna Be Somebody uses a retro olive-and-amber flame poster treatment with radial light rays, distressed print grain, oversized cream display type, and lyric-reactive cues. Other songs use a subtle accent-colour halo by default.
- Each track uses the same renderer. Its accent colour is taken from the song entry, and an optional visual theme enables a track-specific motif.

## Reuse the scene for another song

No song-specific JavaScript is needed. Add a song entry in `data/songs.json` and use the shared scene:

```json
{
  "id": "my-song",
  "title": "My Song",
  "artist": "Artist",
  "videoId": "YOUTUBE_VIDEO_ID",
  "duration": 210,
  "scene": "scenes/karaoke.js",
  "sceneName": "Karaoke · Cinematic",
  "accent": "#d65c75",
  "visualTheme": "zeher"
}
```

For most songs, change only the song details and `accent`. Use `visualTheme: "zeher"` only when you want the Zeher lyric motifs; the default scene is the neutral cinematic halo. Search results and pasted YouTube links use this scene automatically.

## Synchronisation

- YouTube playback time is the lyric clock.
- When LRCLIB provides word timestamps, the word fill follows those timestamps.
- LRC files provide line timestamps, so word positions inside each line are estimated.
- Plain lyrics use an approximate timeline.
- YouTube's embedded player is cross-origin, so the app cannot read its audio waveform or detect true beats. The karaoke guide follows the available lyric timing instead.

Use **Sync lyric line** or the small timing adjustments in Player Settings to correct a track's lyric offset. Timing quality is kept in the lyric model rather than silently presented as exact.

## Lyric scripts and Studio

The player supports original, Hinglish, and Devanagari display scripts. Studio lets you add alternate text per word while keeping the source lyric and timestamps unchanged. Missing alternate words fall back to the source text; translations are not generated automatically.

## Search setup

For in-app YouTube search, add a YouTube Data API v3 key in **Search setup**. It is stored in this browser, not in the repository. Restrict it to the Stagelight Pages URL and to YouTube Data API v3.

## Main files

- `index.html` — library and player interface.
- `styles.css` — layout and responsive styling.
- `app.js` — song loading, lyric timing, playback, and scene loop.
- `data/songs.json` — starter tracks and their accent colours.
- `scenes/karaoke.js` — shared two-line sing-along renderer.
- `js/lyric-model.js`, `js/lyric-timeline.js`, `js/lyric-script.js` — lyric data and timing.
