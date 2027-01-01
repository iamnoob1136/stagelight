
  'use strict';
import { getYouTubeApiKey, saveYouTubeApiKey, searchYouTube, getYouTubeVideo, parseYouTubeId } from './js/youtube.js';
import { parseLyricsfile } from './js/lyricsfile.js';
import { lyricSearchCandidates, pickLyricsCandidate, hasTimedLyrics } from './js/lyricsmatch.js';
import { createPlaybackClock } from './js/playback-clock.js';
import { createLyricDocument } from './js/lyric-model.js';

  const $ = (s) => document.querySelector(s);
  const el = {
    library: $('#library'), stage: $('#stage'), frame: $('#frame'),
    grid: $('#grid'), search: $('#search'), libmsg: $('#libmsg'), count: $('#count'),
    art: $('#art'), canvas: $('#scene'), syncQuality: $('#syncQuality'),
    clockDate: $('#clockDate'), clockTime: $('#clockTime'),
    line: $('#line'), nextline: $('#nextline'), status: $('#status'),
    hud: $('#hud'), hudTime: $('#hudTime'), nowplaying: $('#nowplaying'),
    progress: $('#progress'), progressFill: $('#progressFill'),
    starweb: $('#starweb'), toast: $('#toast'), help: $('#help'),
    file: $('#file'),
    dock: $('#dock'), dockThumb: $('#dockThumb'), dockTitle: $('#dockTitle'), dockSub: $('#dockSub'),
    dockInfo: $('#dockInfo'), dockBar: $('#dockBar'), dockFill: $('#dockFill'), dockTime: $('#dockTime'),
    dockPrev: $('#dockPrev'), dockPlay: $('#dockPlay'), dockNext: $('#dockNext'),
    settingsPanel: $('#settingsPanel'), settingsDrawer: $('#settingsDrawer'),
    ytApiKey: $('#ytApiKey'), apiKeyStatus: $('#apiKeyStatus'),
    sourceUrl: $('#sourceUrl'), sourceTitle: $('#sourceTitle'), sourceArtist: $('#sourceArtist'),
    linkStatus: $('#linkStatus'),
  };

  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (sec) => { sec = Math.max(0, Math.floor(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    songs: [], starterSongs: [], savedSongs: [], recentSongs: [], searchResults: [],
    view: 'discover', song: null, scene: null, ctx: null, cw: 0, ch: 0,
    mode: 'none',            // 'yt' | 'local' | 'demo'
    yt: null, ytReady: false,
    audio: null, audioCtx: null, analyser: null, freqData: null,
    lines: [], lyricDocument: null, cur: -2, offset: 0,
    demoStart: 0, demoPausedAt: 0, demoPaused: false, duration: 240,
    started: false, style: 'flow', shuffle: false, bass: 0, filter: 'all',
    accent: [255, 90, 60], refrainLineKeys: new Set(), cinemaMode: 'auto',
  };

  /* ================================================================== *
   *  LRC parsing
   * ================================================================== */
  const TIME_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const TAG_RE  = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
  const secOf = (m) => (+m[1]) * 60 + (+m[2]) + (m[3] ? (+m[3].padEnd(3, '0')) / 1000 : 0);

  function parseLRC(text) {
    const out = [];
    let offset = 0;
    for (const raw of String(text).split(/\r?\n/)) {
      const row = raw.trim();
      if (!row) continue;
      const om = row.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
      if (om) { offset = parseInt(om[1], 10) / 1000; continue; }
      const stamps = [...row.matchAll(TIME_RE)].map(secOf);
      if (!stamps.length) continue;
      const body = row.replace(TIME_RE, '').trim();
      for (const t of stamps) out.push({ time: t - offset, body });
    }
    out.sort((a, b) => a.time - b.time);
    return out;
  }

  function wordsFromPlain(plain, t0, t1) {
    const words = plain.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const span = Math.max(0.25, t1 - t0);
    const total = words.reduce((a, w) => a + w.length + 1, 0);
    let acc = 0;
    return words.map((w) => {
      const t = t0 + span * (acc / total);
      acc += w.length + 1;
      return { t, text: w, hasStart: false, hasEnd: false, estimated: true };
    });
  }

  function buildLine(body, t0, t1) {
    const marks = [];
    let m;
    TAG_RE.lastIndex = 0;
    while ((m = TAG_RE.exec(body))) marks.push({ t: secOf(m), s: m.index, e: m.index + m[0].length });
    const plain = body.replace(TAG_RE, ' ').replace(/\s+/g, ' ').trim();
    if (!marks.length) {
      return { text: plain, words: wordsFromPlain(plain, t0, t1), hasStart: true, hasEnd: false };
    }
    const words = [];
    for (let i = 0; i < marks.length; i++) {
      const from = marks[i].e;
      const to = i + 1 < marks.length ? marks[i + 1].s : body.length;
      const seg = body.slice(from, to).trim();
      if (!seg) continue;
      const nextT = i + 1 < marks.length ? marks[i + 1].t : Math.max(t1, marks[i].t + 0.4);
      const segmentWords = wordsFromPlain(seg, marks[i].t, Math.max(nextT, marks[i].t + 0.25));
      if (segmentWords.length) {
        // A tag anchors the segment's first word only. Any additional words
        // in that segment retain approximate timing and cannot claim word sync.
        segmentWords[0].t = marks[i].t;
        segmentWords[0].hasStart = true;
        segmentWords[0].estimated = false;
      }
      words.push(...segmentWords);
    }
    if (!words.length) {
      return { text: plain, words: wordsFromPlain(plain, t0, t1), hasStart: true, hasEnd: false };
    }
    return { text: plain, words, hasStart: true, hasEnd: false };
  }

  function buildLines(lrcText, duration) {
    const raw = parseLRC(lrcText);
    const lines = [];
    for (let i = 0; i < raw.length; i++) {
      const t0 = raw[i].time;
      let t1 = i + 1 < raw.length ? raw[i + 1].time : (duration || t0 + 5);
      if (!(t1 > t0)) t1 = t0 + 0.6;
      const { text, words } = buildLine(raw[i].body, t0, t1);
      if (!text) continue;
      lines.push({ time: t0, end: t1, text, words, hasStart: true, hasEnd: false, estimated: false });
    }
    return lines;
  }

  /* --- LRCLIB Lyricsfile (YAML) — retain both timed and untimed source lines --- */
  function linesFromLyricsfile(lf, duration) {
    const source = (Array.isArray(lf) ? lf : []).filter(line => String(line.text || '').trim());
    if (!source.length) return [];

    const entries = source.map((L) => {
      const rawWords = (L.words || [])
        .filter(word => String(word.text || '').trim())
        .map(word => ({
          t: word.t,
          end: word.end,
          text: String(word.text || '').trim(),
          hasStart: word.hasStart === true,
          hasEnd: word.hasEnd === true,
          estimated: word.hasStart !== true,
        }));
      const firstTimedWord = rawWords.find(word => word.hasStart);
      const hasStart = L.hasStart === true || !!firstTimedWord;
      const start = L.hasStart === true ? L.start : firstTimedWord?.t;
      return {
        text: String(L.text || '').trim(),
        words: rawWords,
        time: Number.isFinite(start) ? start : null,
        end: L.hasEnd === true && Number.isFinite(L.end) ? L.end : null,
        hasStart,
        hasEnd: L.hasEnd === true,
      };
    });

    const weightOfLine = entry => Math.max(1, entry.words.length || entry.text.split(/\s+/).filter(Boolean).length);
    const totalWeight = entries.reduce((sum, entry) => sum + weightOfLine(entry), 0);
    const fallbackSpan = duration > 0 ? Math.max(0.5, duration * 0.88) : Math.max(2, totalWeight * 0.42);
    const secondsPerWeight = fallbackSpan / Math.max(1, totalWeight);
    const baseStart = Math.min(5, Math.max(0, duration * 0.04));

    // Keep every source line. Missing timestamps are interpolated between
    // known anchors or estimated around the nearest known anchor.
    for (let i = 0; i < entries.length; i++) {
      if (Number.isFinite(entries[i].time)) continue;
      let prev = i - 1;
      while (prev >= 0 && !Number.isFinite(entries[prev].time)) prev--;
      let next = i + 1;
      while (next < entries.length && !Number.isFinite(entries[next].time)) next++;

      if (prev >= 0 && next < entries.length) {
        let total = 0, part = 0;
        for (let j = prev + 1; j <= next; j++) {
          total += weightOfLine(entries[j]);
          if (j <= i) part += weightOfLine(entries[j]);
        }
        const span = Math.max(0, entries[next].time - entries[prev].time);
        entries[i].time = entries[prev].time + span * (part / Math.max(1, total));
      } else if (prev >= 0) {
        let weight = 0;
        for (let j = prev + 1; j <= i; j++) weight += weightOfLine(entries[j]);
        entries[i].time = entries[prev].time + secondsPerWeight * weight;
      } else if (next < entries.length) {
        let weight = 0;
        for (let j = i; j < next; j++) weight += weightOfLine(entries[j]);
        entries[i].time = Math.max(0, entries[next].time - secondsPerWeight * weight);
      } else {
        let weight = 0;
        for (let j = 0; j < i; j++) weight += weightOfLine(entries[j]);
        entries[i].time = baseStart + secondsPerWeight * weight;
      }
    }

    // Lyric files should be ordered. Keep explicit source timing intact while
    // ensuring estimated entries do not make the lookup timeline unsortable.
    for (let i = 1; i < entries.length; i++) {
      if (!entries[i].hasStart && entries[i].time < entries[i - 1].time) {
        entries[i].time = entries[i - 1].time;
      }
    }

    function distributeWordTimes(words, start, end) {
      if (!words.length) return wordsFromPlain("", start, end);
      const weight = word => Math.max(1, String(word.text || "").length);
      const sumWeights = (from, to) => {
        let sum = 0;
        for (let k = from; k <= to; k++) sum += weight(words[k]);
        return sum;
      };
      const total = sumWeights(0, words.length - 1);
      return words.map((word, index) => {
        if (word.hasStart && Number.isFinite(word.t)) return { ...word, estimated: false };
        let prev = index - 1;
        while (prev >= 0 && !(words[prev].hasStart && Number.isFinite(words[prev].t))) prev--;
        let next = index + 1;
        while (next < words.length && !(words[next].hasStart && Number.isFinite(words[next].t))) next++;
        let t;
        if (prev >= 0 && next < words.length) {
          const between = sumWeights(prev + 1, next);
          const before = sumWeights(prev + 1, index);
          t = words[prev].t + (words[next].t - words[prev].t) * (before / Math.max(1, between));
        } else if (prev >= 0) {
          const span = Math.max(0, end - words[prev].t);
          const totalAfter = sumWeights(prev + 1, words.length - 1);
          const before = sumWeights(prev + 1, index);
          t = words[prev].t + span * (before / Math.max(1, totalAfter + weight(word)));
        } else if (next < words.length) {
          const span = Math.max(0, words[next].t - start);
          const totalBefore = sumWeights(0, next - 1);
          const through = sumWeights(0, index);
          t = start + span * (through / Math.max(1, totalBefore + weight(word)));
        } else {
          const before = sumWeights(0, index - 1);
          t = start + Math.max(0, end - start) * (before / Math.max(1, total));
        }
        return { ...word, t, hasStart: false, estimated: true };
      });
    }

    return entries.map((entry, index) => {
      const next = entries[index + 1];
      const end = Number.isFinite(entry.end) && entry.end > entry.time
        ? entry.end
        : next && next.time > entry.time
          ? next.time
          : entry.time + Math.max(0.6, secondsPerWeight * weightOfLine(entry));
      let words = entry.words;
      if (words.length) {
        // Rejoin word fragments split around hyphenated timing boundaries.
        const glued = [];
        for (const word of words) {
          const previous = glued[glued.length - 1];
          if (previous && /[-–—]$/.test(previous.text)) {
            previous.text += word.text;
            if (word.hasEnd) { previous.end = word.end; previous.hasEnd = true; }
          } else glued.push({ ...word });
        }
        words = distributeWordTimes(glued, entry.time, end);
      } else {
        words = wordsFromPlain(entry.text, entry.time, end);
      }
      return {
        time: entry.time,
        end,
        text: entry.text,
        words,
        hasStart: entry.hasStart,
        hasEnd: entry.hasEnd,
        estimated: !entry.hasStart,
      };
    });
  }

  function linesFromRecord(rec, duration) {
    if (!rec) return [];
    if (rec.lyricsfile) {
      try {
        const lf = parseLyricsfile(rec.lyricsfile);
        const hasExplicitTiming = lf.some(line =>
          line.hasStart || (line.words || []).some(word => word.hasStart)
        );
        if (hasExplicitTiming) {
          const lines = linesFromLyricsfile(lf, duration || rec.duration || 0);
          if (lines.length) return lines;
        }
      } catch (e) { /* fall through to other lyric formats */ }
    }
    if (rec.syncedLyrics) return buildLines(rec.syncedLyrics, duration || rec.duration || 0);
    if (rec.plainLyrics) return linesFromPlain(rec.plainLyrics, duration || rec.duration || 0);
    return [];
  }

  // Fallback only: plain lyrics receive a rough timeline, never presented as exact sync.
  function linesFromPlain(plain, duration) {
    const source = String(plain || '').replace(/\r/g, '').split('\n')
      .map(x => x.trim()).filter(x => x && !/^\[.*\]$/.test(x));
    if (!source.length) return [];
    const total = source.reduce((n, line) => n + Math.max(1, line.split(/\s+/).length), 0);
    const start = Math.min(5, duration * 0.04);
    const end = Math.max(start + source.length * 0.45, duration > start ? duration * 0.94 : start + total * 0.42);
    let cursor = start;
    return source.map((text, i) => {
      const weight = Math.max(1, text.split(/\s+/).length);
      const t0 = cursor;
      const t1 = i === source.length - 1 ? end : cursor + (end - start) * (weight / total);
      cursor = t1;
      return { time: t0, end: t1, text, words: wordsFromPlain(text, t0, t1), hasStart: false, hasEnd: false, estimated: true };
    });
  }

  /* ================================================================== *
   *  Shared playback clock — the single authority for all lyric timing.
   * ================================================================== */
  const playbackClock = createPlaybackClock(() => state);
  const now = () => playbackClock.currentTime();
  const duration = () => playbackClock.duration();
  const isPlaying = () => playbackClock.isPlaying();
  const seekTo = (time) => playbackClock.seekTo(time);

  /* ================================================================== *
   *  Lyric rendering
   * ================================================================== */
  let spans = [];

  function findLine(t) {
    const L = state.lines;
    let lo = 0, hi = L.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (L[mid].time <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function renderLine(i) {
    spans = [];
    lastActive = -99;
    if (i < 0) {
      el.line.innerHTML = '';
      el.nextline.textContent = state.lines[0] ? state.lines[0].text : '';
      return;
    }
    const L = state.lines[i];
    el.line.innerHTML = '';
    let fit;
    if (state.style === 'word') {
      // the big word has to fit the frame on its own
      const longest = L.words.reduce((a, w) => Math.max(a, w.text.length), 1);
      fit = Math.min(1, 8 / longest);
    } else {
      fit = Math.max(0.42, Math.min(1, Math.pow(22 / Math.max(6, L.text.length), 0.55)));
    }
    el.line.style.setProperty('--fit', fit.toFixed(3));
    for (const w of L.words) {
      const s = document.createElement('span');
      s.className = 'w up';
      s.textContent = w.text;
      s.style.animationDelay = (spans.length * 35) + 'ms';
      el.line.appendChild(s);
      spans.push(s);
    }
    el.line.classList.remove('in');
    void el.line.offsetWidth;
    el.line.classList.add('in');
    el.nextline.textContent = state.lines[i + 1] ? state.lines[i + 1].text : '';

    // stars: scatter the words once, deterministically, and clear the web
    starDrawn = [];
    el.starweb.innerHTML = '';
    if (state.style === 'stars') {
      starPos = starLayout(L.words.length, i);
      for (let k = 0; k < spans.length; k++) {
        spans[k].style.left = starPos[k].x + '%';
        spans[k].style.top = starPos[k].y + '%';
      }
    }
  }

  /* ---- stars: deterministic scatter + constellation edges ---- */
  let starPos = [];
  let starDrawn = [];

  function starLayout(n, lineIndex) {
    const cols = Math.max(2, Math.round(Math.sqrt(n * 1.6)));
    const rows = Math.ceil(n / cols);
    const pos = [];
    const rnd = (k, salt) => {
      const v = Math.sin((lineIndex + 1) * 31.7 + k * 12.9898 + salt * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let k = 0; k < n; k++) {
      const c = k % cols, r = Math.floor(k / cols);
      const x = 12 + ((c + 0.5 + (rnd(k, 1) - 0.5) * 0.75) / cols) * 76;
      const y = 27 + ((r + 0.5 + (rnd(k, 2) - 0.5) * 0.75) / rows) * 52;
      pos.push({ x: Math.max(8, Math.min(92, x)), y: Math.max(22, Math.min(82, y)) });
    }
    return pos;
  }

  function addStarEdge(a, b) {
    const ns = 'http://www.w3.org/2000/svg';
    const ln = document.createElementNS(ns, 'line');
    ln.setAttribute('x1', starPos[a].x); ln.setAttribute('y1', starPos[a].y);
    ln.setAttribute('x2', starPos[b].x); ln.setAttribute('y2', starPos[b].y);
    el.starweb.appendChild(ln);
    requestAnimationFrame(() => ln.classList.add('on'));
  }

  function ensureStarEdges(active) {
    if (!starPos.length) return;
    const W = state.cw || 1, H = state.ch || 1;
    for (let k = 0; k <= active && k < starPos.length; k++) {
      if (starDrawn[k]) continue;
      starDrawn[k] = true;
      const cands = [];
      for (let j = 0; j < k; j++) {
        const dx = (starPos[k].x - starPos[j].x) / 100 * W;
        const dy = (starPos[k].y - starPos[j].y) / 100 * H;
        cands.push({ j, d: Math.hypot(dx, dy) });
      }
      cands.sort((p, q) => p.d - q.d);
      for (const c of cands.slice(0, 2)) addStarEdge(c.j, k);
    }
  }

  let lastActive = -99;

  function updateWords(t) {
    const L = state.lines[state.cur];
    if (!L) return -1;
    let active = -1;
    for (let k = 0; k < L.words.length; k++) { if (t >= L.words[k].t) active = k; else break; }
    for (let k = 0; k < spans.length; k++) {
      const dist = active - k;
      // the "word" style keeps only the last 3 sung words on the stack
      let cls = k === active ? 'now' : (k < active ? 'past' : 'up');
      if (state.style === 'word' && dist >= 3) cls = 'gone';
      const s = spans[k];
      if (s._c !== cls) { s._c = cls; s.className = 'w ' + cls; }
      // flow / lens / pulse use a fixed size step; "word" is spring-driven (see stepWordSprings)
      if (state.style !== 'word') {
        const kk = dist > 0 ? Math.max(0.26, 0.56 - (dist - 1) * 0.2) : (dist === 0 ? 1 : 0.26);
        s.style.setProperty('--k', kk.toFixed(2));
      }
      s.style.setProperty('--o', (dist === 0 ? 1 : dist === 1 ? 0.95 : dist === 2 ? 0.85 : dist === 3 ? 0.7 : 0.5).toFixed(2));
    }
    if (state.style === 'stars' && active >= 0) ensureStarEdges(active);
    if (active !== lastActive) {
      lastActive = active;
      if (active >= 0 && spans[active]) { spans[active]._kick = true; }
    }
    return active;
  }

  /* real spring per word: value + velocity, integrated each frame (sub-stepped so 60/120 Hz match) */
  function wordTarget(dist) {
    if (dist === 0) return 1;
    if (dist === 1) return 0.58;
    if (dist === 2) return 0.38;
    if (dist === 3) return 0.24;
    return 0.14;
  }

  function stepWordSprings(active, dt) {
    for (let k = 0; k < spans.length; k++) {
      const s = spans[k];
      const dist = active - k;
      if (dist < 0) { s._v = 0.3; s._vel = 0; s.style.setProperty('--k', '0.30'); continue; }
      const target = wordTarget(dist);
      if (s._v === undefined) { s._v = target; s._vel = 0; }
      if (s._kick && dist === 0) { s._vel += 9; s._kick = false; }   // pop in, overshoot, settle
      let v = s._v, vel = s._vel;
      const steps = Math.max(1, Math.min(8, Math.ceil(dt / 0.006)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const a = -260 * (v - target) - 24 * vel;
        vel += a * h;
        v += vel * h;
      }
      s._v = v; s._vel = vel;
      s.style.setProperty('--k', Math.max(0.05, v).toFixed(3));
    }
  }

  function tickClock() {
    const d = new Date();
    el.clockDate.textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    el.clockTime.textContent = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ================================================================== *
   *  Canvas + scene loop
   * ================================================================== */
  function resizeCanvas() {
    const r = el.frame.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.canvas.width = Math.round(w * dpr);
    el.canvas.height = Math.round(h * dpr);
    state.ctx = el.canvas.getContext('2d');
    state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.cw = w; state.ch = h;
    if (state.scene && state.scene.init) state.scene.init(w, h);
  }
  window.addEventListener('resize', () => { if (!el.stage.hidden) resizeCanvas(); });

  let lastT = 0;
  let lastSceneDraw = 0;
  const SCENE_FRAME_MS = 1000 / 24;
  let scrubbing = false;

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!state.started) { lastT = ts; return; }
    const dt = Math.min(0.1, Math.max(0, (ts - lastT) / 1000)); lastT = ts;
    const t = now() + state.offset;

    const idx = findLine(t);
    if (idx !== state.cur) { state.cur = idx; renderLine(idx); }
    const activeWord = updateWords(t);
    if (state.style === 'word') stepWordSprings(activeWord, dt);

    const dur = duration();
    el.hudTime.textContent = dur ? (fmt(now()) + ' / ' + fmt(dur)) : fmt(now());
    if (!scrubbing) el.progressFill.style.width = (dur ? Math.min(100, Math.max(0, (now() / dur) * 100)) : 0) + '%';

    if (state.mode === 'yt' && state.ytReady) {
      const ap = $('#autoplay');
      if (ap.classList.contains('show')) {
        let st = -1; try { st = state.yt.getPlayerState(); } catch (e) {}
        if (st === 1) ap.classList.remove('show');
      }
    }

    if (state.analyser && state.freqData) {
      state.analyser.getByteFrequencyData(state.freqData);
      let sum = 0; const n = Math.min(10, state.freqData.length);
      for (let i = 0; i < n; i++) sum += state.freqData[i];
      state.bass = (sum / n) / 255;
      el.frame.style.setProperty('--pulse', state.bass.toFixed(3));
    }

    // Scene choreography is intentionally rendered at the reference's 24fps.
    // The player/lyric clock still updates every animation frame.
    if (state.ctx && ts - lastSceneDraw >= SCENE_FRAME_MS) {
      lastSceneDraw = ts;
      const L = state.lines[state.cur];
      const D = duration();
      let wordIndex = -1, wordProgress = 0;
      if (L) {
        for (let k = 0; k < L.words.length; k++) if (t >= L.words[k].t) wordIndex = k;
        if (wordIndex >= 0) {
          const t0 = L.words[wordIndex].t;
          const t1 = wordIndex + 1 < L.words.length ? L.words[wordIndex + 1].t : L.end;
          wordProgress = Math.min(1, Math.max(0, (t - t0) / Math.max(0.05, t1 - t0)));
        }
      }
      const p = D ? Math.max(0, Math.min(1, now() / D)) : 0;
      const section = p < 0.055 ? 'intro'
        : p < 0.275 ? 'verse'
        : p < 0.40 ? 'prechorus'
        : p < 0.62 ? 'chorus'
        : p < 0.74 ? 'verse'
        : p < 0.90 ? 'bridge'
        : p < 0.96 ? 'chorus' : 'outro';
      const normLine = (value) => String(value || '').toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ').trim();
      const currentKey = normLine(L && L.text);
      const repeated = !!currentKey && state.refrainLineKeys.has(currentKey);
      const near = [
        state.lines[state.cur - 1]?.text || '',
        L?.text || '',
        state.lines[state.cur + 1]?.text || ''
      ];
      const frozen = REDUCED && REDUCED.matches;
      const frame = {
        t: frozen ? 0 : t, dt: frozen ? 0 : dt,
        bass: frozen ? 0 : state.bass,
        lineIndex: state.cur, wordIndex, wordProgress,
        lineText: L?.text || '', nextLine: state.lines[state.cur + 1]?.text || '',
        words: L?.words || [], nearLines: near,
        section, refrain: repeated, progress: p, duration: D,
        songTitle: state.song?.title || '', artist: state.song?.artist || '',
        art: el.art, accent: state.accent, cinemaMode: state.cinemaMode, playing: isPlaying(),
      };
      if (state.scene) state.scene.draw(state.ctx, state.cw, state.ch, frame);
      else state.ctx.clearRect(0, 0, state.cw, state.ch);
      if (!state.scene || state.scene.name !== 'GULAAB · Kinetic Cinema') drawStageLight(state.ctx, state.cw, state.ch, frame);
    }
  }
  requestAnimationFrame(loop);

  /* ================================================================== *
   *  Stage light — the shared light layer every song gets
   * ================================================================== */
  function drawStageLight(ctx, w, h, s) {
    const t = s.t;
    const flare = Math.min(1, s.bass * 0.6 + (s.wordProgress || 0) * 0.35);
    const a = s.accent || [255, 90, 60];
    // light is the accent lifted toward warm white
    const cr = Math.round(a[0] * 0.45 + 255 * 0.55);
    const cg = Math.round(a[1] * 0.45 + 240 * 0.55);
    const cb = Math.round(a[2] * 0.45 + 220 * 0.55);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const beams = [
      { x: 0.10, ph: 0.0, dir: 1 },
      { x: 0.90, ph: 2.1, dir: -1 },
      { x: 0.50, ph: 4.0, dir: 0.55 },
    ];
    for (const b of beams) {
      const sway = Math.sin(t * 0.22 + b.ph) * 0.10 + Math.sin(t * 0.07 + b.ph) * 0.05;
      const topX = (b.x + sway) * w;
      const spread = w * (0.075 + 0.02 * Math.sin(t * 0.3 + b.ph));
      const targetX = topX + b.dir * w * (0.16 + 0.05 * Math.sin(t * 0.16 + b.ph));
      const alpha = 0.055 + flare * 0.085 + 0.025 * Math.sin(t * 0.5 + b.ph);
      const g = ctx.createLinearGradient(topX, 0, targetX, h);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.max(0, alpha).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(${cr},${cg},${cb},${(Math.max(0, alpha) * 0.45).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(topX - spread * 0.4, 0);
      ctx.lineTo(topX + spread * 0.4, 0);
      ctx.lineTo(targetX + spread * 2.4, h);
      ctx.lineTo(targetX - spread * 2.4, h);
      ctx.closePath();
      ctx.fill();
    }

    // warm floor glow that rises with the beat
    const fg = ctx.createLinearGradient(0, h * 0.74, 0, h);
    fg.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
    fg.addColorStop(1, `rgba(${cr},${cg},${cb},${(0.045 + flare * 0.055).toFixed(3)})`);
    ctx.fillStyle = fg;
    ctx.fillRect(0, h * 0.74, w, h * 0.26);

    ctx.restore();
  }

  /* ================================================================== *
   *  Palette from cover art
   * ================================================================== */
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function applyPaletteFromImage(img) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 32, 32);
      const data = ctx.getImageData(0, 0, 32, 32).data;
      let best = null, bestScore = -1;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const [h, s, l] = rgbToHsl(r, g, b);
        const score = s * (1 - Math.abs(l - 0.5) * 1.6);
        if (score > bestScore) { bestScore = score; best = [r, g, b]; }
      }
      if (best && bestScore > 0.12) {
        state.accent = best;
        el.frame.style.setProperty('--c1', `rgb(${best[0]},${best[1]},${best[2]})`);
      }
    } catch (e) { /* cross-origin taint — keep the song's own accent */ }
  }

  function setArt(url) {
    if (!url) { el.art.style.display = 'none'; return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { el.art.src = url; el.art.style.display = 'block'; applyPaletteFromImage(img); };
    img.onerror = () => { el.art.style.display = 'none'; };
    img.src = url;
  }

  /* ================================================================== *
   *  YouTube player
   * ================================================================== */
  let ytApiPromise = null;
  function loadYTAPI() {
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve();
      window.onYouTubeIframeAPIReady = () => resolve();
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { ytApiPromise = null; reject(new Error('Could not load the YouTube player script — check your connection.')); };
      document.head.appendChild(s);
      setTimeout(() => {
        if (!(window.YT && window.YT.Player)) { ytApiPromise = null; reject(new Error('YouTube player timed out.')); }
      }, 12000);
    });
    return ytApiPromise;
  }

  const YT_ERR = {
    2: 'That video id is invalid.',
    5: 'YouTube cannot play this video in an embedded player.',
    100: 'That video is private or has been removed.',
    101: 'The owner does not allow this video to be embedded — try Preview instead.',
    150: 'The owner does not allow this video to be embedded — try Preview instead.',
  };

  function createYTPlayer(videoId) {
    return loadYTAPI().then(() => new Promise((resolve, reject) => {
      // remove whatever is left of the previous player (div or iframe)
      const old = document.getElementById('ytplayer');
      if (old) old.remove();
      const host = document.createElement('div');
      host.id = 'ytplayer';
      el.frame.querySelector('.bg').appendChild(host);

      const player = new window.YT.Player(host, {
        videoId, width: '1280', height: '720',
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, modestbranding: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0 },
        events: {
          onReady: () => { state.yt = player; state.ytReady = true; state.duration = player.getDuration() || state.duration; resolve(player); },
          onStateChange: (e) => { if (e.data === 0) stepSong(1); },   // ended → next song
          onError: (e) => reject(new Error(YT_ERR[e.data] || ('YouTube player error (code ' + e.data + ').'))),
        },
      });
      state.yt = player;
    }));
  }

  /* ================================================================== *
   *  LRCLIB lookup (cached)
   * ================================================================== */
  const LSCACHE_KEY = 'ls_lrc_cache_v3';
  function cacheGet(k) { try { const m = JSON.parse(localStorage.getItem(LSCACHE_KEY) || '{}'); return m[k] || null; } catch (e) { return null; } }
  function cacheSet(k, v) {
    try {
      const m = JSON.parse(localStorage.getItem(LSCACHE_KEY) || '{}');
      m[k] = v;
      const keys = Object.keys(m);
      if (keys.length > 12) delete m[keys[0]];
      localStorage.setItem(LSCACHE_KEY, JSON.stringify(m));
    } catch (e) {}
  }

  async function lrcFetch(url) {
    try {
      const r = await fetch(url, { headers: { 'X-User-Agent': 'LyricStage v3.0 (https://github.com)' } });
      if (r.ok || r.status === 404) return r;
    } catch (e) { /* CORS preflight may reject the custom header — retry plain */ }
    return fetch(url);
  }

  async function searchLyrics(title, artist) {
    const key = (title + '|' + artist).toLowerCase().trim();
    const cached = cacheGet(key);
    if (cached) return cached;
    const p = new URLSearchParams();
    if (title) p.set('track_name', title);
    if (artist) p.set('artist_name', artist);
    if (!title) p.set('q', (title + ' ' + artist).trim());
    let r = await lrcFetch('https://lrclib.net/api/search?' + p.toString());
    if (r.status === 429) throw new Error('LRCLIB rate limit — retry in ' + (r.headers.get('Retry-After') || 'a few') + 's');
    let arr = r.ok ? await r.json() : [];
    if (!arr.length) {
      const q = new URLSearchParams({ q: (title + ' ' + artist).trim() });
      r = await lrcFetch('https://lrclib.net/api/search?' + q.toString());
      arr = r.ok ? await r.json() : [];
    }
    arr = arr || [];
    if (arr.length) {
      // keep the cache small: 6 records, only the fields the app reads
      cacheSet(key, arr.slice(0, 6).map((r) => ({
        id: r.id, trackName: r.trackName, artistName: r.artistName, duration: r.duration,
        hasWordSync: r.hasWordSync, syncedLyrics: r.syncedLyrics, lyricsfile: r.lyricsfile,
        plainLyrics: r.plainLyrics, instrumental: r.instrumental,
      })));
    }
    return arr;
  }




  /* One call → the lyrics record we should use for this song.
     songs.json can pin an exact LRCLIB record id (lrcId); otherwise we search. */
  async function fetchLyricsRecord(song) {
    const candidates = lyricSearchCandidates(song);
    let plainFallback = null;

    // A curated ID is the strongest hint, but still verify that it belongs to
    // this song before trusting its timing.
    if (song.lrcId) {
      try {
        const r = await lrcFetch('https://lrclib.net/api/get/' + song.lrcId);
        if (r.ok) {
          const rec = await r.json();
          const match = pickLyricsCandidate([rec], song);
          if (match && hasTimedLyrics(match)) return match;
          if (match) plainFallback = match;
        }
      } catch (e) { /* continue with the track's actual metadata */ }
    }

    // Prefer the parsed "Artist - Track" title pair over YouTube's channel
    // name. Some uploads are posted by labels, distributors, or lyric pages.
    for (const candidate of candidates.slice(0, 3)) {
      if (!candidate.artist) continue; // The signature endpoint requires an artist.
      try {
        const p = new URLSearchParams({
          track_name: candidate.title,
          artist_name: candidate.artist
        });
        if (song.duration > 0) p.set('duration', String(Math.round(song.duration)));
        const r = await lrcFetch('https://lrclib.net/api/get?' + p.toString());
        if (r.ok) {
          const rec = await r.json();
          const match = pickLyricsCandidate([rec], song);
          if (match && hasTimedLyrics(match)) return match;
          if (match && !plainFallback) plainFallback = match;
        }
      } catch (e) { /* continue to search */ }
    }

    // Search once per distinct metadata candidate. Candidate ranking rejects
    // wrong covers, alternate edits, and recordings with a different duration.
    const collected = [];
    for (const candidate of candidates.slice(0, 3)) {
      const list = await searchLyrics(candidate.title, candidate.artist);
      collected.push(...list);
      const match = pickLyricsCandidate(collected, song);
      if (match && hasTimedLyrics(match)) return match;
      if (match && !plainFallback) plainFallback = match;
    }

    return plainFallback || pickLyricsCandidate(collected, song);
  }

  /* ================================================================== *
   *  Library
   * ================================================================== */

  const SAVED_KEY = 'stagelight.saved.v1';
  const RECENT_KEY = 'stagelight.recent.v1';
  let searchToken = 0;

  function readTrackStore(key) {
    try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  function trackIdentity(song) { return song && (song.videoId || song.id); }
  function uniqueTracks(items) {
    const seen = new Set();
    return (items || []).filter(song => {
      const key = trackIdentity(song);
      if (!key || seen.has(key)) return false;
      seen.add(key); return true;
    });
  }
  function saveRecent(song) {
    if (!song || !song.videoId) return;
    state.recentSongs = uniqueTracks([song, ...state.recentSongs]).slice(0, 30);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(state.recentSongs)); } catch (e) {}
  }
  function isSaved(song) {
    const id = trackIdentity(song);
    return !!id && state.savedSongs.some(x => trackIdentity(x) === id);
  }
  function toggleSaved(song) {
    const id = trackIdentity(song);
    if (isSaved(song)) state.savedSongs = state.savedSongs.filter(x => trackIdentity(x) !== id);
    else state.savedSongs = uniqueTracks([song, ...state.savedSongs]);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedSongs)); } catch (e) {}
    renderGrid();
    toast(isSaved(song) ? 'Saved to your library' : 'Removed from your library');
  }
  function updateNavigation() {
    for (const [view, id] of [['discover','navDiscover'],['library','navLibrary'],['recent','navRecent']]) {
      const button = document.getElementById(id);
      if (button) button.classList.toggle('on', state.view === view);
    }
    const note = document.getElementById('collectionNote');
    if (note) note.textContent = state.view === 'discover'
      ? 'Search the catalogue, or start with these hand-made stages.'
      : state.view === 'library' ? 'Your saved tracks live here on this device.' : 'Pick up where you left off.';
  }
  function setView(view) {
    state.view = view;
    if (view !== 'discover') { el.search.value = ''; state.searchResults = []; searchToken++; }
    updateNavigation();
    renderGrid();
  }
  function renderGrid() {
    const query = (el.search.value || '').trim();
    let list = [];
    if (state.view === 'library') list = state.savedSongs;
    else if (state.view === 'recent') list = state.recentSongs;
    else if (query) list = state.searchResults;
    else list = state.starterSongs;
    list = uniqueTracks(list);
    state.songs = list;
    el.grid.innerHTML = '';
    el.count.textContent = String(list.length);

    for (const s of list) {
      const saved = isSaved(s);
      const pill = s.wordSync === true ? 'WORD SYNC' : s.wordSync === false ? 'LINE SYNC' : 'LYRICS ON PLAY';
      const pillClass = s.wordSync === true ? 'word' : 'timing-pending';
      const thumb = s.thumbnail || ('https://i.ytimg.com/vi/' + encodeURIComponent(s.videoId) + '/mqdefault.jpg');
      const card = document.createElement('article');
      card.className = 'card';
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', 'Play ' + s.title + ' by ' + s.artist);
      card.innerHTML =
        `<div class="thumb" style="background-image:url('${esc(thumb)}')">
           <span class="pill ${pillClass}">${pill}</span>
           <button class="playbtn play" type="button" aria-label="Play ${esc(s.title)}">▶</button>
         </div>
         <div class="cmeta">
           <div><h3>${esc(s.title)}</h3><p>${esc(s.artist)}${s.duration ? ' · ' + fmt(s.duration) : ''}</p></div>
           <div class="right">
             <span class="scene">${esc(s.sceneName || 'Live Visual')}</span>
             <button class="save-toggle ${saved ? 'saved' : ''}" type="button" aria-label="${saved ? 'Remove from' : 'Save to'} your library" title="${saved ? 'Saved' : 'Save track'}">${saved ? '♥' : '♡'}</button>
           </div>
         </div>`;
      const play = () => openSong(s, { preview: false });
      card.querySelector('.play').onclick = (e) => { e.stopPropagation(); play(); };
      card.querySelector('.save-toggle').onclick = (e) => { e.stopPropagation(); toggleSaved(s); };
      card.onclick = play;
      card.onkeydown = (e) => { if (e.target !== card) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } };
      el.grid.appendChild(card);
    }

    if (!list.length) {
      if (state.view === 'library') el.libmsg.textContent = 'Your library is empty. Tap ♡ on any track to save it here.';
      else if (state.view === 'recent') el.libmsg.textContent = 'No recently played tracks yet.';
      else if (query) el.libmsg.textContent = 'No results yet. Search needs a YouTube API key; open Search setup or paste a YouTube link.';
      else el.libmsg.textContent = 'No starter tracks found.';
    } else el.libmsg.textContent = '';
    updateNavigation();
  }

  async function runSearch(query) {
    const q = String(query || '').trim();
    const token = ++searchToken;
    if (q.length < 2) { state.searchResults = []; renderGrid(); return; }
    if (!getYouTubeApiKey()) {
      state.searchResults = [];
      renderGrid();
      el.libmsg.textContent = 'Add a browser-restricted YouTube API key to search. The setup panel is open.';
      setSettingsPanel(true);
      return;
    }
    el.libmsg.textContent = 'Searching YouTube…';
    try {
      const found = await searchYouTube(q);
      if (token !== searchToken) return;
      state.searchResults = found.map(song => ({ ...song, accent: accentFor(song.title + '|' + song.artist) }));
      renderGrid();
      if (!found.length) el.libmsg.textContent = 'No embeddable tracks found. Try a different search.';
    } catch (err) {
      if (token !== searchToken) return;
      state.searchResults = [];
      renderGrid();
      el.libmsg.textContent = err.message || 'Search failed. Check your connection and API key.';
      if (err.code === 'MISSING_KEY') setSettingsPanel(true);
    }
  }
  function accentFor(seed) {
    const palette = ['#ff5a3c','#ff3b75','#8e69ff','#28b8bd','#e8a23b','#4f85ff','#c05bdb'];
    let h = 0;
    for (const c of String(seed || 'stagelight')) h = ((h << 5) - h + c.charCodeAt(0)) | 0;
    return palette[Math.abs(h) % palette.length];
  }
  function setSettingsPanel(show) {
    el.settingsPanel.hidden = !show;
    if (show) {
      el.ytApiKey.value = getYouTubeApiKey();
      el.apiKeyStatus.textContent = getYouTubeApiKey() ? 'A search key is saved in this browser.' : 'No search key saved.';
    }
  }
  function setStageDrawer(show) {
    el.settingsDrawer.hidden = !show;
    if (show) { el.stage.classList.add('ui'); clearTimeout(hudTimer); }
    else pokeHud();
  }

  document.querySelectorAll('.navlink').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
  el.search.addEventListener('input', () => {
    const q = el.search.value.trim();
    state.view = 'discover';
    state.searchResults = [];
    searchToken++; // Ignore a previous response if the query has changed.
    updateNavigation();
    renderGrid();
    if (q.length >= 2) el.libmsg.textContent = 'Press Enter or tap Search to look up this track.';
  });
  el.search.addEventListener('keydown', e => {
    if (e.key === 'Enter') runSearch(el.search.value);
  });
  document.getElementById('searchSubmit').onclick = () => runSearch(el.search.value);

  document.getElementById('navSettings').onclick = () => setSettingsPanel(true);
  document.getElementById('openSettingsInline').onclick = () => setSettingsPanel(true);
  document.getElementById('openLinkPanel').onclick = () => { setSettingsPanel(true); setTimeout(() => el.sourceUrl.focus(), 0); };
  document.getElementById('closeSettings').onclick = () => setSettingsPanel(false);
  el.settingsPanel.addEventListener('click', e => { if (e.target === el.settingsPanel) setSettingsPanel(false); });
  document.getElementById('saveApiKey').onclick = () => {
    const ok = saveYouTubeApiKey(el.ytApiKey.value);
    el.apiKeyStatus.textContent = ok ? 'Saved in this browser.' : 'Could not save the key in this browser.';
    if (ok) {
      const query = el.search.value.trim();
      setSettingsPanel(false);
      if (query) runSearch(query);
    }
  };
  document.getElementById('clearApiKey').onclick = () => {
    saveYouTubeApiKey('');
    el.ytApiKey.value = '';
    el.apiKeyStatus.textContent = 'Search key cleared.';
  };
  document.getElementById('useSourceUrl').onclick = async () => {
    const videoId = parseYouTubeId(el.sourceUrl.value);
    if (!videoId) { el.linkStatus.textContent = 'That does not look like a YouTube or YouTube Music link.'; return; }
    el.linkStatus.textContent = 'Checking the video…';
    try {
      let song;
      if (getYouTubeApiKey()) song = await getYouTubeVideo(videoId);
      else {
        const title = el.sourceTitle.value.trim(), artist = el.sourceArtist.value.trim();
        if (!title || !artist) {
          el.linkStatus.textContent = 'Enter the song title and artist too, or save a YouTube API key above.';
          return;
        }
        song = {
          id: 'yt-' + videoId, videoId, title, artist, duration: 0,
          scene: 'scenes/live.js', sceneName: 'Live Visual', accent: accentFor(title + artist),
          wordSync: null, source: 'youtube'
        };
      }
      song.accent = song.accent || accentFor(song.title + song.artist);
      state.songs = [song];
      state.searchResults = [song];
      setSettingsPanel(false);
      el.search.value = '';
      openSong(song, { preview: false });
    } catch (err) { el.linkStatus.textContent = err.message || 'Could not open that video.'; }
  };

  /* ---- the dock: keeps playing while you browse ---- */
  function updateDock() {
    if (!state.song) { el.dock.hidden = true; return; }
    el.dock.hidden = el.library.hidden;
    el.dockTitle.textContent = state.song.title;
    el.dockSub.textContent = state.song.artist + ' · ' + (state.song.sceneName || '');
    el.dockThumb.style.backgroundImage = `url(https://i.ytimg.com/vi/${encodeURIComponent(state.song.videoId)}/mqdefault.jpg)`;
    const d = duration() || state.song.duration || 0;
    const t = now();
    el.dockFill.style.width = d ? Math.min(100, Math.max(0, (t / d) * 100)) + '%' : '0%';
    el.dockTime.textContent = fmt(t) + ' / ' + fmt(d);
    el.dockPlay.textContent = isPlaying() ? '⏸' : '▶';
  }
  setInterval(() => { if (!el.library.hidden && state.song) updateDock(); }, 500);

  function reopenStage() {
    if (!state.song) return;
    el.library.hidden = true;
    el.stage.hidden = false;
    state.started = true;
    resizeCanvas();
    el.stage.classList.add('ui');
    pokeHud();
  }
  el.dockInfo.onclick = reopenStage;
  el.dockPlay.onclick = togglePlay;
  el.dockPrev.onclick = () => stepSong(-1);
  el.dockNext.onclick = () => stepSong(1);
  el.dockBar.onclick = (e) => {
    const r = el.dockBar.getBoundingClientRect();
    const d = duration();
    if (d) seekTo(((e.clientX - r.left) / r.width) * d);
  };
  

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (!el.library.hidden) { el.search.focus(); el.search.select(); }
    }
  });

  async function loadSongs() {
    try {
      const r = await fetch('data/songs.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      state.starterSongs = data.songs || [];
      state.savedSongs = readTrackStore(SAVED_KEY);
      state.recentSongs = readTrackStore(RECENT_KEY);
      state.view = 'discover';
      state.songs = state.starterSongs.slice();
      renderGrid();
    } catch (e) {
      el.libmsg.textContent = 'Could not load the song list: ' + (e.message || e) +
        '. (If you opened this file directly, serve it over http instead — GitHub Pages does that.)';
    }
  }

  /* ================================================================== *
   *  Stage control
   * ================================================================== */
  function setStatus(text, retry) {
    el.status.textContent = text || '';
    el.status.classList.toggle('retry', !!retry);
  }

  function toast(text) {
    el.toast.textContent = text;
    // sit just above whatever bar is on screen (HUD on the stage, dock in the library)
    const ref = !el.stage.hidden ? el.hud : el.dock;
    let bottom = 20;
    if (ref && !ref.hidden) {
      const r = ref.getBoundingClientRect();
      bottom = Math.max(16, window.innerHeight - r.top + 14);
    }
    el.toast.style.bottom = bottom + 'px';
    el.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.toast.classList.remove('show'), 1600);
  }

  function startPlayback() {
    state.started = true;
    el.stage.classList.add('ui');
    pokeHud();
    if (state.mode === 'yt' && state.yt && state.ytReady) {
      try { state.yt.playVideo(); } catch (e) {}
      setTimeout(checkAutoplay, 1400);
    }
    if (state.mode === 'local' && state.audio) { state.audio.play().catch(() => {}); if (state.audioCtx) state.audioCtx.resume(); }
    if (state.mode === 'demo') { state.demoStart = performance.now(); state.demoPaused = false; }
  }

  function checkAutoplay() {
    if (state.mode !== 'yt' || !state.yt || !state.ytReady) return;
    let st = -1;
    try { st = state.yt.getPlayerState(); } catch (e) {}
    $('#autoplay').classList.toggle('show', st !== 1 && st !== 3);
  }
  $('#btnAutoplay').onclick = () => {
    $('#autoplay').classList.remove('show');
    try { state.yt.playVideo(); } catch (e) {}
  };

  let hudTimer = 0;
  function pokeHud() {
    el.stage.classList.add('ui');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      if (el.stage.hidden || (!el.help.classList.contains('show') && el.settingsDrawer.hidden)) el.stage.classList.remove('ui');
    }, 3200);
  }
  ['mousemove', 'pointerdown', 'touchstart', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, pokeHud, { passive: true }));

  function togglePlay() {
    if (state.mode === 'yt' && state.yt && state.ytReady) {
      if (state.yt.getPlayerState() === 1) state.yt.pauseVideo(); else state.yt.playVideo();
    } else if (state.mode === 'local' && state.audio) {
      if (state.audio.paused) { state.audio.play().catch(() => {}); if (state.audioCtx) state.audioCtx.resume(); }
      else state.audio.pause();
    } else if (state.mode === 'demo') {
      if (state.demoPaused) {
        state.demoStart = performance.now() - (state.demoPausedAt - state.demoStart);
        state.demoPaused = false;
      } else {
        state.demoPausedAt = performance.now();
        state.demoPaused = true;
      }
    }
    setTimeout(syncPlayLabel, 120);
  }
  function syncPlayLabel() {
    if (el.stage.hidden) return;
    $('#btnPlay').textContent = isPlaying() ? '⏸' : '▶';
  }
  setInterval(syncPlayLabel, 400);

  function toggleRatio() {
    const v = el.stage.classList.toggle('ratio-916');
    el.stage.classList.toggle('ratio-16', !v);
    $('#btnRatio').textContent = v ? '9:16' : '16:9';
    LS.set('ls_ratio', v ? '916' : '16');
    setTimeout(resizeCanvas, 60);
  }

  const STYLES = ['word', 'stars', 'flow', 'lens', 'pulse'];
  function setStyle(s, save) {
    if (STYLES.indexOf(s) < 0) s = 'word';
    state.style = s;
    el.frame.dataset.style = s;
    $('#btnStyle').textContent = 'Style: ' + s[0].toUpperCase() + s.slice(1);
    if (save !== false) LS.set('ls_style', s);
  }
  function cycleStyle() {
    const modes = ['auto', 'minimal', 'kinetic'];
    const i = modes.indexOf(state.cinemaMode);
    state.cinemaMode = modes[(i + 1) % modes.length];
    LS.set('ls_cinema_mode', state.cinemaMode);
    $('#btnStyle').textContent = 'Cinema: ' + state.cinemaMode[0].toUpperCase() + state.cinemaMode.slice(1);
    toast('Cinema mode · ' + state.cinemaMode);
  }

  function toggleShuffle() {
    state.shuffle = !state.shuffle;
    $('#btnShuffle').classList.toggle('on', state.shuffle);
    LS.set('ls_shuffle', state.shuffle);
    toast(state.shuffle ? 'Shuffle on' : 'Shuffle off');
  }

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else el.stage.requestFullscreen && el.stage.requestFullscreen().catch(() => {});
  }

  function toggleHelp(v) {
    const show = v === undefined ? !el.help.classList.contains('show') : v;
    el.help.classList.toggle('show', show);
    if (show) el.stage.classList.add('ui');
  }
  el.help.addEventListener('click', () => toggleHelp(false));

  function backToLibrary() {
    el.stage.hidden = true;
    el.library.hidden = false;
    el.settingsDrawer.hidden = true;
    state.started = false;
    document.title = 'Stagelight — word-by-word lyric stages';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    updateDock();
  }

  function songIndex() { return state.songs.findIndex((s) => s.id === (state.song && state.song.id)); }

  function stepSong(dir) {
    const n = state.songs.length;
    if (!n) return;
    const i = songIndex();
    let j;
    if (state.shuffle) { do { j = Math.floor(Math.random() * n); } while (n > 1 && j === i); }
    else j = ((i < 0 ? 0 : i) + dir + n) % n;
    openSong(state.songs[j], { preview: state.mode === 'demo' });
  }

  function offsetBy(d) {
    state.offset += d;
    if (state.song) LS.set('ls_off_' + state.song.id, state.offset);
    toast((state.offset >= 0 ? '+' : '') + state.offset.toFixed(2) + ' s');
  }

  /* Press the moment a new line starts → pull that line to now. */
  function tapSync() {
    const i = findLine(now() + state.offset);
    if (i < 0 || !state.lines[i]) { toast('No line to sync to'); return; }
    state.offset = state.lines[i].time - now();
    if (state.song) LS.set('ls_off_' + state.song.id, state.offset);
    toast('Synced · ' + (state.offset >= 0 ? '+' : '') + state.offset.toFixed(2) + ' s');
  }

  $('#btnPlay').onclick = togglePlay;
  $('#btnPrev').onclick = () => stepSong(-1);
  $('#btnNext').onclick = () => stepSong(1);
  $('#btnSettings').onclick = () => setStageDrawer(el.settingsDrawer.hidden);
  $('#btnCloseSettings').onclick = () => setStageDrawer(false);
  $('#btnBack').onclick = () => offsetBy(-0.10);
  $('#btnFwd').onclick = () => offsetBy(0.10);
  $('#btnResetSync').onclick = () => {
    state.offset = 0;
    if (state.song) LS.set('ls_off_' + state.song.id, 0);
    toast('Lyric offset reset');
  };
  $('#btnSync').onclick = tapSync;
  $('#btnStyle').onclick = cycleStyle;
  $('#btnRatio').onclick = toggleRatio;
  $('#btnShuffle').onclick = toggleShuffle;
  $('#btnFull').onclick = toggleFull;
  $('#btnLibrary').onclick = backToLibrary;
  $('#btnHelp').onclick = () => toggleHelp();
  $('#btnShare').onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Link copied'); }
    catch (e) { toast(location.href); }
  };

  $('#btnLocal').onclick = () => el.file.click();
  el.file.addEventListener('change', () => {
    const f = el.file.files && el.file.files[0];
    if (!f) return;
    if (state.audio) state.audio.pause();
    state.mode = 'local';
    const audio = new Audio(URL.createObjectURL(f));
    state.audio = audio;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(audio);
      const an = ctx.createAnalyser();
      an.fftSize = 512; an.smoothingTimeConstant = 0.82;
      src.connect(an); an.connect(ctx.destination);
      state.audioCtx = ctx; state.analyser = an; state.freqData = new Uint8Array(an.frequencyBinCount);
    } catch (e) { /* no analyser — visuals still run, just no bass pulse */ }
    audio.play().catch(() => {});
    if (state.audioCtx) state.audioCtx.resume();
    state.started = true;
    state.demoPaused = false;
    setStatus('');
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (el.stage.hidden) return;
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); toggleHelp(); return; }
    if (e.key === 'Escape') {
      if (el.help.classList.contains('show')) toggleHelp(false);
      else if (!el.settingsDrawer.hidden) setStageDrawer(false);
      else backToLibrary();
      return;
    }
    if (el.help.classList.contains('show')) { toggleHelp(false); return; }
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'ArrowLeft') offsetBy(e.shiftKey ? -0.02 : -0.10);
    else if (e.code === 'ArrowRight') offsetBy(e.shiftKey ? 0.02 : 0.10);
    else if (e.key === 'z' || e.key === 'Z') tapSync();
    else if (e.key === 'f' || e.key === 'F') toggleFull();
    else if (e.key === 't' || e.key === 'T') toggleRatio();
    else if (e.key === 'y' || e.key === 'Y') cycleStyle();
    else if (e.key === 's' || e.key === 'S') toggleShuffle();
    else if (e.key === 'n' || e.key === 'N') stepSong(1);
    else if (e.key === 'p' || e.key === 'P') stepSong(-1);
  });

  /* progress bar scrubbing */
  function fracOfEvent(e) {
    const r = el.progress.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  }
  el.progress.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    try { el.progress.setPointerCapture(e.pointerId); } catch (err) {}
    el.progressFill.style.width = (fracOfEvent(e) * 100) + '%';
  });
  el.progress.addEventListener('pointermove', (e) => {
    if (!scrubbing) return;
    el.progressFill.style.width = (fracOfEvent(e) * 100) + '%';
  });
  el.progress.addEventListener('pointerup', (e) => {
    if (!scrubbing) return;
    scrubbing = false;
    const d = duration();
    if (d) seekTo(fracOfEvent(e) * d);
  });
  el.progress.addEventListener('pointercancel', () => { scrubbing = false; });

  /* ================================================================== *
   *  Open a song
   * ================================================================== */
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  let loadToken = 0;

  async function openSong(song, opts = {}) {
    const preview = !!opts.preview;
    const token = ++loadToken;

    // stop whatever was playing
    try { if (state.yt && state.yt.pauseVideo) state.yt.pauseVideo(); } catch (e) {}
    if (state.audio) { try { state.audio.pause(); } catch (e) {} }
    state.audio = null; state.analyser = null; state.freqData = null;
    state.yt = null; state.ytReady = false;
    state.bass = 0; state.demoPaused = false;
    el.frame.style.setProperty('--pulse', '0');

    state.song = song;
    if (!preview) saveRecent(song);
    el.settingsDrawer.hidden = true;
    state.lines = []; state.cur = -2;
    state.offset = LS.get('ls_off_' + song.id, 0) || 0;
    state.started = false;
    state.accent = hexToRgb(song.accent) || [255, 90, 60];

    el.library.hidden = true;
    el.stage.hidden = false;
    el.frame.style.setProperty('--c1', song.accent || '#ff5a3c');
    el.nowplaying.textContent = song.title + ' · ' + song.artist;
    document.getElementById('scenename').textContent = song.sceneName || '';
    updateDock();
    document.title = song.title + ' — Stagelight';
    if (location.hash !== '#s=' + song.id) history.replaceState(null, '', '#s=' + song.id);
    el.line.innerHTML = ''; el.nextline.textContent = '';
    el.frame.dataset.cinematic = 'true';
    el.syncQuality.textContent = 'CHECKING SYNC…';
    el.syncQuality.dataset.quality = 'pending';
    el.canvas.classList.remove('on');
    setStatus('');

    resizeCanvas();
    setArt('https://i.ytimg.com/vi/' + encodeURIComponent(song.videoId) + '/hqdefault.jpg');

    // Use the same cinematic choreography for every track, whether it came
    // from the starter catalogue, search, a saved item, or a pasted link.
    state.scene = null;
    try {
      const mod = await import('./scenes/cinematic.js');
      if (token !== loadToken) return;
      state.scene = mod.default;
      document.getElementById('scenename').textContent = state.scene.name || 'Kinetic Cinema';
      if (state.scene && state.scene.init) state.scene.init(state.cw, state.ch);
      el.canvas.classList.add('on');
    } catch (err) {
      el.frame.dataset.cinematic = 'false';
      console.warn('cinematic scene failed to load:', err);
    }

    // lyrics (async, non-blocking, retryable)
    const loadLyrics = () => {
      setStatus('Finding lyrics…');
      fetchLyricsRecord(song)
        .then((rec) => {
          if (token !== loadToken) return;
          if (!rec) {
            state.lyricDocument = null;
            state.lines = [];
            el.syncQuality.textContent = 'NO LYRICS';
            el.syncQuality.dataset.quality = 'none';
            setStatus('No lyrics found — the scene still plays. Tap to retry.', true);
            return;
          }
          const lyricDuration = rec.duration || song.duration || 0;
          const parsedLines = linesFromRecord(rec, lyricDuration);
          const lyricDocument = createLyricDocument({
            song,
            lines: parsedLines,
            source: {
              provider: 'lrclib',
              recordId: rec.id || null,
              format: rec.lyricsfile ? 'lyricsfile' : rec.syncedLyrics ? 'lrc' : 'plain',
            },
            duration: lyricDuration,
          });
          state.lyricDocument = lyricDocument;
          state.lines = lyricDocument.lines;
          const repeatCounts = new Map();
          for (const line of state.lines) {
            const key = String(line.text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (key.length >= 8) repeatCounts.set(key, (repeatCounts.get(key) || 0) + 1);
          }
          state.refrainLineKeys = new Set([...repeatCounts].filter(([, count]) => count > 1).map(([key]) => key));
          state.cur = -2;
          const quality = lyricDocument.timing.quality;
          const wordSync = quality === 'word';
          const qualityLabels = {
            word: 'WORD SYNC',
            line: 'LINE SYNC · WORDS ESTIMATED',
            partial: 'PARTIAL TIMING · ESTIMATES USED',
            estimated: 'ESTIMATED',
            none: 'NO TIMING',
          };
          state.song.wordSync = wordSync;
          state.song.timingQuality = quality;
          el.syncQuality.textContent = qualityLabels[quality] || 'ESTIMATED';
          el.syncQuality.dataset.quality = quality;
          const currentId = trackIdentity(state.song);
          state.savedSongs = state.savedSongs.map(x => trackIdentity(x) === currentId ? { ...x, wordSync, timingQuality: quality } : x);
          state.recentSongs = state.recentSongs.map(x => trackIdentity(x) === currentId ? { ...x, wordSync, timingQuality: quality } : x);
          try {
            localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedSongs));
            localStorage.setItem(RECENT_KEY, JSON.stringify(state.recentSongs));
          } catch (e) {}
          setStatus(state.lines.length ? '' : 'No lyrics available for this track — the scene still plays.');
          if (state.lines.length) {
            const messages = {
              word: 'Word-level sync ✓',
              line: 'Line sync · word timing estimated',
              partial: 'Partial timing · some events are estimated',
              estimated: 'Approximate lyric timing',
            };
            toast(messages[quality] || 'Lyrics loaded');
          }
        })
        .catch((e) => {
          if (token === loadToken) {
            el.syncQuality.textContent = 'LOOKUP FAILED';
            el.syncQuality.dataset.quality = 'none';
            setStatus('Lyrics lookup failed: ' + (e.message || e) + ' — tap to retry.', true);
          }
        });
    };
    el.status.onclick = () => { if (el.status.classList.contains('retry')) loadLyrics(); };
    loadLyrics();

    if (preview) {
      state.mode = 'demo';
      state.duration = song.duration || 240;
      state.demoStart = performance.now();
      state.started = true;
      el.stage.classList.add('ui');
      pokeHud();
      return;
    }

    state.mode = 'yt';
    setStatus('Loading player…');
    try {
      await createYTPlayer(song.videoId);
      if (token !== loadToken) return;
      startPlayback();
    } catch (e) {
      if (token === loadToken) setStatus(e.message || String(e), false);
    }
  }

  /* ================================================================== *
   *  Boot
   * ================================================================== */
  // one-time: everyone gets the new "word" style once, then their own choice sticks
  if (!LS.get('ls_style_v2', false)) { LS.set('ls_style', 'word'); LS.set('ls_style_v2', true); }
  setStyle(LS.get('ls_style', 'word'), false);
  state.shuffle = !!LS.get('ls_shuffle', false);
  state.cinemaMode = LS.get('ls_cinema_mode', 'auto');
  if (!['auto','minimal','kinetic'].includes(state.cinemaMode)) state.cinemaMode = 'auto';
  $('#btnStyle').textContent = 'Cinema: ' + state.cinemaMode[0].toUpperCase() + state.cinemaMode.slice(1);
  $('#btnShuffle').classList.toggle('on', state.shuffle);
  if (LS.get('ls_ratio') === '916') {
    el.stage.classList.add('ratio-916');
    el.stage.classList.remove('ratio-16');
    $('#btnRatio').textContent = '9:16';
  }

  loadSongs().then(() => {
    const m = /^#s=(.+)$/.exec(location.hash);
    if (m) {
      const song = state.songs.find((s) => s.id === decodeURIComponent(m[1]));
      if (song) openSong(song, { preview: false });
    }
  });

  window.__stage = state;   // debug hook
