# Stagelight

A cinematic lyric visualiser. Search for a track, play it, and let the lyrics choreograph an editorial motion-typography sequence.

**Live app:** https://iamnoob1136.github.io/stagelight/

## Cinematic lyric engine

The player uses a GULAAB-inspired visual system rather than a repeating karaoke highlight. The renderer is frame-driven at **24fps** and changes visual treatments as the song progresses:

1. Ink-blot title reveal.
2. Horizontal tracking pan.
3. Cinematic letterbox strip.
4. 3D Z-depth word fly-through.
5. Tilted cover-art frame with script typography.
6. Diagonal vocal sweep.
7. Minimal word-by-word crimson glow.
8. Velvet curtain and gold-script reveal.
9. 90-degree typography pivot.
10. Door-opening image reveal.
11. White/crimson polarity inversion.
12. Nested scale zoom and silhouette stage.
13. Staggered editorial collage.
14. Slash particles and airy script.

Transitions use a frame-preserving crossfade, subtle camera drift, and word/line-triggered particle events. Repeated lyric lines are treated as refrain cues and can promote a verse visual section into chorus choreography.

### Cinema modes

- **Auto:** selects calmer verse treatments, curtain/pivot pre-chorus treatments, and larger chorus/bridge treatments based on song position and repeated lyric lines.
- **Minimal:** keeps the white editorial canvas and word-by-word glow.
- **Kinetic:** cycles through the full set of camera, perspective, collage, and polarity effects more aggressively.

The Y key (or the Cinema button in More controls) cycles these modes.

## Synchronisation

- The YouTube IFrame player supplies the playback clock.
- LRCLIB is queried using song title, artist, and duration. YouTube titles are parsed for common Artist - Track formats, and candidates are checked against artist/title and duration before being accepted.
- Lyricsfile word timestamps are used when supplied. LRC line timestamps animate words approximately inside each line. Plain lyrics use an estimated timeline and are not labelled as true word sync.
- Word reveals and transition accents follow the lyric event clock. With a local audio file, Web Audio adds a real bass-energy envelope.
- YouTube iframe audio cannot be sampled by this page because the embedded player is cross-origin. On YouTube playback, the visualizer follows the player's clock and lyric timestamps; it cannot claim true waveform/downbeat detection. Local audio enables bass-reactive effects.
- The small sync control lets you adjust lyric offset per track; use Sync lyric line to anchor an offset while a line begins.

The 24fps renderer draws the visual scene; playback time and lyric selection continue to update on each browser animation frame.

### Stage 1 foundations

The Player now loads its application source from this repository rather than a pinned CDN commit. The lyric pipeline uses a canonical document model with independent original, Hinglish, and Devanagari display representations. Alternative script text is optional and never overwrites the source lyric.

Timing quality is classified conservatively:
- **Word sync** is shown only when every displayed word has an explicit start timestamp.
- **Line sync** means every lyric line has an explicit start timestamp, while individual word positions may be estimated.
- **Partial timing** means some events have explicit timestamps and others are estimated.
- **Estimated** means the timeline is approximate.

The music playback clock is shared by YouTube, local audio, and demo playback. Lyric-file conversion retains untimed lines when a record contains a mixture of timed and untimed lines, and labels those interpolated events as estimates.

The existing Player and cinematic scene are retained. The Studio now edits source, Hinglish, and Devanagari text independently at the word level. The player script selector projects those alternatives onto the same word timeline; missing translations fall back to the source word. This keeps timestamps and styling aligned without pretending that an untranslated word has been translated.

### Studio and display scripts

Open **More controls → Studio** while a track is playing. Select a word to edit its source text, optional Hinglish spelling, or optional Devanagari spelling. Save the edits in this browser, then apply them to the current player. The player drawer's **Display lyrics** selector switches scripts; words without a saved alternative remain in the source script and are counted in the selector note.

Alternate script text is manual in this release. Stagelight does not silently machine-translate or transliterate lyrics, and it does not send lyrics to a translation provider. Per-word alternatives retain the source word's timing and style. The source lyric remains unchanged when switching display scripts.
### Zeher showcase

The Discover catalogue includes **Zeher** by Praagya (3:07), using the official video ID supplied in the track entry. It loads a dedicated `scenes/zeher.js` composition instead of the general preset cycle. The scene reads the current source lyric line and shifts between gaze/orbit, rose bloom, poison-goblet, separation/doorway, and scar/seam visual motifs. Its lyric text and timing still come from the normal lyric pipeline; the visual scene does not contain a copied lyric transcript.

Open **More controls → Zeher · Custom Look** while Zeher is playing. Choose Auto, Crimson Noir, Gilded Memory, or Moonlight, and adjust motion intensity. Auto follows the source lyric even when the display script is changed. Preferences are saved in this browser.

Timing remains as accurate as the available lyric record: explicit word timestamps are used when supplied; line-synced records estimate within-line word positions; plain lyrics use an estimated timeline. YouTube iframe audio is cross-origin, so this scene does not claim true waveform or downbeat detection from YouTube playback.


## Discover and library

- Search YouTube for public, embeddable music videos.
- Paste a YouTube, youtu.be, or YouTube Music URL.
- Save tracks and keep a recent-play list in this browser.
- Existing curated songs, search results, saved songs, and pasted links all use the same cinematic scene.

## Enable in-app YouTube search

GitHub Pages is static hosting, so it cannot safely keep a private API secret on a server. Stagelight uses the official YouTube Data API v3 from the browser.

1. Open [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials).
2. Create a project (or select one) and enable **YouTube Data API v3**.
3. Create an API key.
4. Restrict the key to **HTTP referrers** and add `https://iamnoob1136.github.io/*`.
5. Under API restrictions, allow **YouTube Data API v3** only.
6. In Stagelight, open **Search setup**, paste the key, and save.

The key is stored only in this browser's local storage; it is not committed to this repository. A browser key is visible to the browser, so referrer and API restrictions are important. Daily YouTube API quota limits still apply.

## Repository structure

- `index.html` — application shell, library, and player.
- `styles.css` — library, cinematic stage, responsive layout, and controls.
- `app.js` — local Player entry point, player lifecycle, and 24fps scene loop.
- `js/playback-clock.js` — single YouTube/local/demo playback-clock adapter.
- `js/lyric-model.js` — canonical lyric document, script representations, and timing-quality classification.
- `js/lyric-script.js` — non-destructive display-script projection with per-word source fallback.
- `js/lyric-timeline.js` — LRC, LRCLIB Lyricsfile, and plain-lyric timeline conversion.
- `js/lyricsfile.js` — LRCLIB Lyricsfile parser, retaining explicit timestamp flags.
- `js/lyricsmatch.js` — metadata-aware lyric candidate matching.
- `js/lyric-editor.js` — existing per-word lyric correction and styling overlay.
- `scenes/cinematic.js` — 14-preset GULAAB-inspired canvas choreography.
- `scenes/zeher.js` — lyric-motif-aware poison-bloom choreography for Praagya's Zeher.
- `data/songs.json` — curated starter tracks.

No build step or package install is required. GitHub Pages serves the static app.

## Privacy and storage

Saved tracks, recent plays, per-song sync offsets, player preferences, display-script selection, Studio edits, and the optional YouTube API key are stored in this browser's local storage. They are not synced to an account or another device. LRCLIB receives lyric lookup metadata; Google receives YouTube search requests when search is used.
