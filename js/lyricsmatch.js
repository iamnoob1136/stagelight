const DECORATION = /\b(?:official\s+(?:music\s+)?(?:video|audio)|music\s+video|lyric\s+video|lyrics?\s+video|visuali[sz]er|audio|lyrics?|4k|uhd|hd|mv|hq)\b/gi;

function clean(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\[\](){}]/g, ' ')
    .replace(DECORATION, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtist(value) {
  return clean(value)
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*\|\s*vevo$/i, '')
    .replace(/\bvevo\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(value) {
  return clean(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function similarity(left, right) {
  const a = norm(left);
  const b = norm(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return Math.max(0.72, Math.min(a.length, b.length) / Math.max(a.length, b.length));
  const aa = new Set(a.split(/\s+/));
  const bb = new Set(b.split(/\s+/));
  let overlap = 0;
  for (const token of aa) if (bb.has(token)) overlap++;
  return (2 * overlap) / (aa.size + bb.size);
}

function splitTitle(title) {
  const parts = String(title || '').split(/\s+(?:-|–|—|\|)\s+/).map(clean).filter(Boolean);
  if (parts.length === 2 && parts.every(part => part.length > 1)) return parts;
  return [];
}

export function lyricSearchCandidates(song) {
  const rawTitle = String(song?.title || '').trim();
  const channelArtist = cleanArtist(song?.artist || '');
  const candidates = [];
  const add = (title, artist) => {
    const t = clean(title);
    const a = cleanArtist(artist);
    if (!t) return;
    const key = norm(t) + '|' + norm(a);
    if (!candidates.some(item => item.key === key)) candidates.push({ title: t, artist: a, key });
  };

  // Many YouTube uploads use "Artist - Track (Official Video)".
  const parts = splitTitle(rawTitle);
  if (parts.length) {
    add(parts[1], parts[0]);
    add(parts[0], parts[1]);
  }

  // Music channels frequently put the actual song title inside quotes.
  const quoted = [...rawTitle.matchAll(/["'“”‘’]([^"'“”‘’]{2,})["'“”‘’]/g)];
  for (const match of quoted) add(match[1], channelArtist);

  add(rawTitle, channelArtist);
  add(rawTitle, ''); // Last-resort title-only search when the channel is a label.
  return candidates.slice(0, 5).map(({ title, artist }) => ({ title, artist }));
}

function isTimed(record) {
  if (record?.syncedLyrics && /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(record.syncedLyrics)) return true;
  const file = String(record?.lyricsfile || '');
  return /^\s*lines:\s*$/m.test(file) && /^\s*start_ms:\s*\d+/m.test(file);
}

function isWordTimed(record) {
  if (record?.hasWordSync) return true;
  const file = String(record?.lyricsfile || '');
  return /^\s*words:\s*$/m.test(file) && /^\s*start_ms:\s*\d+/m.test(file);
}

export function pickLyricsCandidate(records, song) {
  const list = Array.isArray(records) ? records : [];
  if (!list.length) return null;
  const candidates = lyricSearchCandidates(song);
  const targetDuration = Number(song?.duration) || 0;
  const ranked = [];

  for (const record of list) {
    if (!record || !(record.lyricsfile || record.syncedLyrics || record.plainLyrics)) continue;
    const recordTitle = record.trackName || record.name || '';
    const recordArtist = record.artistName || '';
    let best = null;

    for (const candidate of candidates) {
      const titleScore = similarity(recordTitle, candidate.title);
      const artistScore = candidate.artist ? similarity(recordArtist, candidate.artist) : 0.5;
      const duration = Number(record.duration) || 0;
      const durationDiff = targetDuration && duration ? Math.abs(targetDuration - duration) : 0;
      const maxDurationDiff = targetDuration ? Math.max(10, targetDuration * 0.05) : Infinity;

      // Reject unrelated versions rather than showing plausible-looking but
      // completely wrong lyrics. A small intro/outro difference is tolerated.
      if (titleScore < 0.52) continue;
      if (candidate.artist && artistScore < 0.30) continue;
      if (durationDiff > maxDurationDiff) continue;

      const score = (1 - titleScore) * 12 + (1 - artistScore) * 7
        + (targetDuration && duration ? durationDiff / Math.max(1, targetDuration) * 10 : 0)
        - (isTimed(record) ? 2 : 0)
        - (isWordTimed(record) ? 1.5 : 0);
      if (!best || score < best.score) best = { score, durationDiff };
    }

    if (best) ranked.push({ record, ...best });
  }

  ranked.sort((a, b) => a.score - b.score);
  // Prefer real timestamped records whenever there is a plausible match.
  const timed = ranked.find(item => isTimed(item.record));
  return (timed || ranked[0] || {}).record || null;
}

export function hasTimedLyrics(record) {
  return isTimed(record);
}
