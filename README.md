# StageLight

A cinematic lyric player prototype. The full lyric line stays in place while the currently sung word is highlighted.

## Run locally

```bash
npm install
npm run dev
```

## Current prototype

- Dark editorial player interface with lavender word highlighting.
- Full-line lyric rendering; no one-word-at-a-time replacement.
- Demo word timestamps to demonstrate the interaction.
- Local audio file selection and standard playback controls.
- Seek, volume, fullscreen, constellation visibility and visual settings.

## Important limitation

The included Zeher-style lyric text and timestamps are demonstration data, not a licensed or verified transcript. Uploading an audio file enables playback, but does not automatically align those demo lyrics to the uploaded song. Accurate synchronization requires timestamped lyrics for the selected track or a separately integrated alignment service.

## Next engineering step

Replace the demo lyric data with an editor/import flow for LRC/word-timestamp JSON, then bind the active word to the audio element's currentTime.
