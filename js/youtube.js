const API = 'https://www.googleapis.com/youtube/v3';

const SEARCH_CACHE_KEY = 'stagelight.youtubeSearchCache.v1';
const SEARCH_CACHE_TTL = 12 * 60 * 60 * 1000;
const SEARCH_CACHE_LIMIT = 20;

function normalizedQuery(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function readSearchCache(query) {
  try {
    const entries = JSON.parse(localStorage.getItem(SEARCH_CACHE_KEY) || '[]');
    const key = normalizedQuery(query);
    const entry = Array.isArray(entries) ? entries.find(x => x.key === key && Date.now() - x.at < SEARCH_CACHE_TTL) : null;
    return entry ? entry.items : null;
  } catch { return null; }
}

function writeSearchCache(query, items) {
  try {
    const key = normalizedQuery(query);
    const entries = JSON.parse(localStorage.getItem(SEARCH_CACHE_KEY) || '[]');
    const next = [{ key, at: Date.now(), items }, ...(Array.isArray(entries) ? entries.filter(x => x.key !== key) : [])]
      .slice(0, SEARCH_CACHE_LIMIT);
    localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify(next));
  } catch {}
}


const STORAGE_KEY = 'stagelight.youtubeApiKey.v1';

export function getYouTubeApiKey() {
  try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
}

export function saveYouTubeApiKey(value) {
  try {
    const clean = String(value || '').trim();
    if (clean) localStorage.setItem(STORAGE_KEY, clean);
    else localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch { return false; }
}

function secondsFromISO(value) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value || '');
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function apiMessage(payload, response) {
  const reason = payload?.error?.errors?.[0]?.reason;
  const message = payload?.error?.message;
  if (reason === 'keyInvalid' || reason === 'accessNotConfigured') return 'That API key is invalid or YouTube Data API v3 is not enabled for its Google Cloud project.';
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return 'YouTube search quota is exhausted for today. Try again tomorrow or use a pasted YouTube link.';
  if (response?.status === 403) return message || 'Google denied the request. Check the key restrictions and API access.';
  return message || 'YouTube search failed (HTTP ' + (response?.status || '?') + ').';
}

async function request(endpoint, params) {
  const key = getYouTubeApiKey();
  if (!key) {
    const error = new Error('Add a YouTube Data API key in Settings to search inside Stagelight.');
    error.code = 'MISSING_KEY';
    throw error;
  }
  const url = new URL(API + endpoint);
  for (const [k, v] of Object.entries({ ...params, key })) url.searchParams.set(k, String(v));
  const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  let payload = {};
  try { payload = await response.json(); } catch {}
  if (!response.ok) {
    const error = new Error(apiMessage(payload, response));
    error.code = payload?.error?.errors?.[0]?.reason || 'YOUTUBE_API_ERROR';
    throw error;
  }
  return payload;
}

export async function searchYouTube(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const cached = readSearchCache(q);
  if (cached) return cached;
  const search = await request('/search', {
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: 18,
    order: 'relevance',
    safeSearch: 'moderate',
    regionCode: 'IN',
    q
  });
  const items = (search.items || []).filter(x => x?.id?.videoId);
  if (!items.length) { writeSearchCache(q, []); return []; }
  const ids = items.map(x => x.id.videoId).join(',');
  const details = await request('/videos', { part: 'contentDetails,status', id: ids });
  const byId = new Map((details.items || []).map(x => [x.id, x]));
  const results = items.map(item => {
    const id = item.id.videoId;
    const detail = byId.get(id);
    if (detail?.status?.embeddable === false) return null;
    const snippet = item.snippet || {};
    return {
      id: 'yt-' + id,
      videoId: id,
      title: snippet.title || 'Unknown track',
      artist: snippet.channelTitle || 'YouTube',
      duration: secondsFromISO(detail?.contentDetails?.duration),
      thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || '',
      publishedAt: snippet.publishedAt || '',
      scene: 'scenes/cinematic.js',
      sceneName: 'Kinetic Cinema',
      accent: null,
      wordSync: null,
      source: 'youtube'
    };
  }).filter(x => x && x.duration > 0);
  writeSearchCache(q, results);
  return results;
}

export function parseYouTubeId(input) {
  const raw = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] || null;
    if (host.endsWith('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const marker = parts.findIndex(x => ['embed', 'shorts', 'live', 'v'].includes(x));
      if (marker >= 0 && parts[marker + 1]) return parts[marker + 1];
    }
  } catch {}
  return null;
}

export async function getYouTubeVideo(videoId) {
  const payload = await request('/videos', { part: 'snippet,contentDetails,status', id: videoId });
  const item = payload.items?.[0];
  if (!item) throw new Error('YouTube could not find that video.');
  if (item.status?.embeddable === false) throw new Error('This video does not allow embedded playback. Try another upload.');
  return {
    id: 'yt-' + item.id,
    videoId: item.id,
    title: item.snippet?.title || 'Unknown track',
    artist: item.snippet?.channelTitle || 'YouTube',
    duration: secondsFromISO(item.contentDetails?.duration),
    thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '',
    scene: 'scenes/cinematic.js',
    sceneName: 'Kinetic Cinema',
    accent: null,
    wordSync: null,
    source: 'youtube'
  };
}
