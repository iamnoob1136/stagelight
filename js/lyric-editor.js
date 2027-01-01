/**
 * Stagelight Lyric Editor
 * Edit line/word text and timings, per-word style, check vs LRCLIB, apply to player.
 */
(function () {
  'use strict';

  const STORE_KEY = 'ls_lyric_edits_v1';
  const STYLE_DEFAULT = { color: '', weight: '800', italic: false, scale: 1, glow: false };
  const COLORS = ['', '#ffffff', '#ff5a3c', '#ff3b75', '#ffe0aa', '#9bffd0', '#8e69ff', '#4f85ff', '#ffb347', '#c0c0c8'];

  const el = { root: null, lines: null, preview: null, check: null, wordText: null, hinglishText: null, devanagariText: null, wordTime: null, weight: null, scale: null, italic: null, glow: null, swatches: null, songLabel: null };
  let draft = null;
  let selected = { line: 0, word: 0 };
  let checkBusy = false;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]));
  }
  function fmt(sec) {
    sec = Math.max(0, Number(sec) || 0);
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    return m + ':' + s;
  }
  function parseTime(str) {
    const t = String(str || '').trim();
    if (!t) return 0;
    if (t.includes(':')) {
      const [a, b] = t.split(':');
      return (parseFloat(a) || 0) * 60 + (parseFloat(b) || 0);
    }
    return parseFloat(t) || 0;
  }
  function songKey(song) {
    if (!song) return null;
    return song.videoId || song.id || (song.title + '|' + song.artist);
  }
  function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveStore(all) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch {}
  }
  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._tm);
    toast._tm = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function stageState() { return window.__stage || null; }

  function cloneLinesFromState() {
    const st = stageState();
    const song = st && st.song;
    const lines = st && st.lyricDocument && Array.isArray(st.lyricDocument.lines)
      ? st.lyricDocument.lines
      : (st && Array.isArray(st.lines)) ? st.lines : [];
    return {
      songKey: songKey(song),
      title: song ? song.title : '',
      artist: song ? song.artist : '',
      videoId: song ? song.videoId : '',
      lines: lines.map((L) => ({
        time: L.time,
        end: L.end,
        text: L.text,
        originalText: L.originalText || L.text,
        displayText: L.displayText || L.text,
        representations: L.representations ? JSON.parse(JSON.stringify(L.representations)) : undefined,
        hasStart: L.hasStart === true,
        hasEnd: L.hasEnd === true,
        estimated: !!L.estimated,
        words: (L.words || []).map((w) => ({
          t: w.t,
          end: w.end,
          text: w.text,
          originalText: w.originalText || w.text,
          displayText: w.displayText || w.text,
          representations: w.representations ? JSON.parse(JSON.stringify(w.representations)) : undefined,
          hasStart: w.hasStart === true,
          hasEnd: w.hasEnd === true,
          estimated: !!w.estimated,
          style: Object.assign({}, STYLE_DEFAULT, w.style || {}),
        })),
      })),
    };
  }

  function mergeSavedStyles(draftObj) {
    if (!draftObj.songKey) return draftObj;
    const saved = loadStore()[draftObj.songKey];
    if (!saved || !Array.isArray(saved.lines)) return draftObj;
    saved.lines.forEach((SL, i) => {
      if (!draftObj.lines[i]) {
        draftObj.lines[i] = {
          time: SL.time, end: SL.end, text: SL.text,
          representations: SL.representations ? JSON.parse(JSON.stringify(SL.representations)) : undefined,
          words: (SL.words || []).map((w) => ({
            t: w.t, text: w.text, originalText: w.originalText || w.text,
            representations: w.representations ? JSON.parse(JSON.stringify(w.representations)) : undefined,
            style: Object.assign({}, STYLE_DEFAULT, w.style || {}),
          })),
        };
        return;
      }
      const L = draftObj.lines[i];
      if (typeof SL.time === 'number') L.time = SL.time;
      if (typeof SL.end === 'number') L.end = SL.end;
      if (SL.text) L.text = SL.text;
      if (SL.representations) L.representations = JSON.parse(JSON.stringify(SL.representations));
      (SL.words || []).forEach((sw, wi) => {
        if (!L.words[wi]) {
          L.words[wi] = { t: sw.t, text: sw.text, originalText: sw.originalText || sw.text,
            representations: sw.representations ? JSON.parse(JSON.stringify(sw.representations)) : undefined,
            style: Object.assign({}, STYLE_DEFAULT, sw.style || {}) };
        } else {
          if (sw.text != null) { L.words[wi].text = sw.text; L.words[wi].originalText = sw.originalText || sw.text; }
          if (sw.representations) L.words[wi].representations = JSON.parse(JSON.stringify(sw.representations));
          if (typeof sw.t === 'number') L.words[wi].t = sw.t;
          L.words[wi].style = Object.assign({}, STYLE_DEFAULT, L.words[wi].style || {}, sw.style || {});
        }
      });
    });
    return draftObj;
  }

  function ensureDom() {
    if (el.root) return;
    const root = document.createElement('div');
    root.id = 'lyricEditor';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML = `
      <div class="le-panel">
        <div class="le-head">
          <div>
            <div class="le-eyebrow">LYRIC EDITOR</div>
            <h2>Edit words & styles</h2>
            <p class="le-sub" id="leSongLabel">No track loaded</p>
          </div>
          <button type="button" class="le-close" id="leClose" aria-label="Close editor">×</button>
        </div>
        <div class="le-toolbar">
          <button type="button" class="primary" id="leApply">Apply to player</button>
          <button type="button" id="leSave">Save on this device</button>
          <button type="button" id="leCheck">Check vs LRCLIB</button>
          <button type="button" id="leReset">Reset edits</button>
          <button type="button" id="leAddLine">+ Line</button>
        </div>
        <div class="le-body">
          <div class="le-lines" id="leLines"><div class="le-empty">Open a song, then edit its lyrics here.</div></div>
          <div class="le-side">
            <div>
              <h3>Selected word</h3>
              <div class="le-field"><label>Original / source text</label><input id="leWordText" type="text" placeholder="source word"></div>
              <div class="le-field"><label>Hinglish · Latin script</label><input id="leHinglishText" type="text" placeholder="Optional Hinglish word"></div>
              <div class="le-field"><label>Devanagari</label><input id="leDevanagariText" type="text" placeholder="Optional देवनागरी word"></div>
              <p class="le-help">Alternate text is saved word-by-word, so the original timing and word order stay aligned.</p>
              <div class="le-row">
                <div class="le-field"><label>Time (s)</label><input id="leWordTime" type="text" placeholder="12.40"></div>
                <div class="le-field"><label>Scale</label><input id="leScale" type="number" min="0.5" max="2.5" step="0.05" value="1"></div>
              </div>
              <div class="le-field"><label>Weight</label>
                <select id="leWeight">
                  <option value="400">Regular</option>
                  <option value="600">Semi-bold</option>
                  <option value="800" selected>Bold</option>
                  <option value="900">Black</option>
                </select>
              </div>
              <div class="le-stylebar" id="leSwatches"></div>
              <div class="le-stylebar" style="margin-top:8px">
                <button type="button" id="leItalic">Italic</button>
                <button type="button" id="leGlow">Glow</button>
                <button type="button" id="leDeleteWord">Delete word</button>
              </div>
            </div>
            <div>
              <h3>Preview</h3>
              <div class="le-preview" id="lePreview"></div>
            </div>
            <div>
              <h3>Lyric check</h3>
              <div class="le-check" id="leCheckOut">Compare your edit with LRCLIB reference lyrics.</div>
            </div>
          </div>
        </div>
        <div class="le-foot">
          <button type="button" id="leCancel">Close</button>
          <button type="button" class="primary" id="leApplyFoot">Apply to player</button>
        </div>
      </div>`;
    document.body.appendChild(root);

    el.root = root;
    el.lines = $('#leLines', root);
    el.preview = $('#lePreview', root);
    el.check = $('#leCheckOut', root);
    el.wordText = $('#leWordText', root);
    el.hinglishText = $('#leHinglishText', root);
    el.devanagariText = $('#leDevanagariText', root);
    el.wordTime = $('#leWordTime', root);
    el.weight = $('#leWeight', root);
    el.scale = $('#leScale', root);
    el.italic = $('#leItalic', root);
    el.glow = $('#leGlow', root);
    el.swatches = $('#leSwatches', root);
    el.songLabel = $('#leSongLabel', root);

    COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'le-swatch';
      b.title = c || 'Default';
      b.style.background = c || 'linear-gradient(135deg,#fff,#666)';
      b.dataset.color = c;
      b.addEventListener('click', () => {
        const w = currentWord();
        if (!w) return;
        w.style.color = c;
        syncSide(); renderLines(); renderPreview();
      });
      el.swatches.appendChild(b);
    });

    $('#leClose', root).onclick = close;
    $('#leCancel', root).onclick = close;
    $('#leApply', root).onclick = applyToPlayer;
    $('#leApplyFoot', root).onclick = applyToPlayer;
    $('#leSave', root).onclick = saveEdits;
    $('#leCheck', root).onclick = checkLyrics;
    $('#leReset', root).onclick = resetEdits;
    $('#leAddLine', root).onclick = addLine;

    el.wordText.addEventListener('input', () => {
      const w = currentWord();
      if (!w) return;
      w.text = el.wordText.value;
      w.originalText = w.text;
      w.displayText = w.text;
      if (!w.representations) w.representations = {};
      w.representations.original = { text: w.text || null, script: 'source', origin: 'manual', available: !!w.text };
      const L = draft.lines[selected.line];
      if (L) {
        L.text = L.words.map((x) => x.text).join(' ');
        L.originalText = L.text;
        L.displayText = L.text;
      }
      renderLines(); renderPreview();
    });
    el.hinglishText.addEventListener('input', () => {
      const w = currentWord();
      if (!w) return;
      setWordRepresentation(w, 'hinglish', el.hinglishText.value);
      renderLines(); renderPreview();
    });
    el.devanagariText.addEventListener('input', () => {
      const w = currentWord();
      if (!w) return;
      setWordRepresentation(w, 'devanagari', el.devanagariText.value);
      renderLines(); renderPreview();
    });
    el.wordTime.addEventListener('change', () => {
      const w = currentWord();
      if (!w) return;
      w.t = parseTime(el.wordTime.value);
      w.hasStart = true;
      w.estimated = false;
      renderLines();
    });
    el.weight.addEventListener('change', () => {
      const w = currentWord();
      if (!w) return;
      w.style.weight = el.weight.value;
      renderPreview(); renderLines();
    });
    el.scale.addEventListener('input', () => {
      const w = currentWord();
      if (!w) return;
      w.style.scale = Math.max(0.5, Math.min(2.5, parseFloat(el.scale.value) || 1));
      renderPreview(); renderLines();
    });
    el.italic.onclick = () => {
      const w = currentWord();
      if (!w) return;
      w.style.italic = !w.style.italic;
      syncSide(); renderPreview(); renderLines();
    };
    el.glow.onclick = () => {
      const w = currentWord();
      if (!w) return;
      w.style.glow = !w.style.glow;
      syncSide(); renderPreview(); renderLines();
    };
    $('#leDeleteWord', root).onclick = () => {
      const L = draft && draft.lines[selected.line];
      if (!L || !L.words.length) return;
      L.words.splice(selected.word, 1);
      selected.word = Math.max(0, Math.min(selected.word, L.words.length - 1));
      L.text = L.words.map((x) => x.text).join(' ');
      renderLines(); syncSide(); renderPreview();
    };

    root.addEventListener('click', (e) => { if (e.target === root) close(); });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && root.classList.contains('open')) { e.preventDefault(); close(); }
    });
  }

  function currentDisplayScript() {
    const selector = document.getElementById('lyricScript');
    return selector && selector.value || (stageState() && stageState().displayScript) || 'original';
  }

  function displayWord(word, script) {
    const source = String(word?.originalText ?? word?.text ?? '');
    if (script === 'original') return source;
    const rep = word?.representations?.[script];
    return rep?.available === true && typeof rep.text === 'string' && rep.text.length
      ? rep.text : source;
  }

  function setWordRepresentation(word, script, value) {
    if (!word) return;
    if (!word.representations) word.representations = {};
    const text = String(value || '');
    word.representations[script] = {
      text: text || null,
      script: script === 'hinglish' ? 'latin' : 'devanagari',
      origin: text ? 'manual' : null,
      available: !!text,
    };
  }

  function currentWord() {
    if (!draft) return null;
    const L = draft.lines[selected.line];
    if (!L) return null;
    return L.words[selected.word] || null;
  }

  function wordStyleAttr(style) {
    const s = Object.assign({}, STYLE_DEFAULT, style || {});
    const parts = [];
    if (s.color) parts.push('color:' + s.color);
    if (s.weight) parts.push('font-weight:' + s.weight);
    if (s.italic) parts.push('font-style:italic');
    if (s.scale && s.scale !== 1) parts.push('transform:scale(' + s.scale + ')');
    if (s.glow) parts.push('text-shadow:0 0 .35em ' + (s.color || '#ff5a3c') + ',0 0 .8em ' + (s.color || '#ff5a3c'));
    return parts.join(';');
  }

  function renderLines() {
    if (!el.lines) return;
    if (!draft || !draft.lines.length) {
      el.lines.innerHTML = '<div class="le-empty">No lyric lines yet. Play a track with lyrics, or add a line.</div>';
      return;
    }
    el.lines.innerHTML = draft.lines.map((L, li) => {
      const words = (L.words || []).map((w, wi) => {
        const sel = li === selected.line && wi === selected.word ? ' selected' : '';
        const st = wordStyleAttr(w.style);
        return '<span class="le-word' + sel + '" data-l="' + li + '" data-w="' + wi + '" style="' + esc(st) + '">' + esc(displayWord(w, currentDisplayScript()) || '·') + '</span>';
      }).join('');
      return '<div class="le-line' + (li === selected.line ? ' active' : '') + '" data-line="' + li + '">' +
        '<div class="le-line-meta">' +
          '<span>#' + (li + 1) + '</span>' +
          '<label>start <input data-line-time="' + li + '" value="' + esc(fmt(L.time)) + '"></label>' +
          '<label>end <input data-line-end="' + li + '" value="' + esc(fmt(L.end)) + '"></label>' +
          '<button type="button" data-add-word="' + li + '" style="margin-left:auto;border:0;background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:4px 8px;cursor:pointer;font-size:11px">+ word</button>' +
        '</div>' +
        '<div class="le-words">' + (words || '<span class="le-empty">empty line</span>') + '</div></div>';
    }).join('');

    el.lines.querySelectorAll('.le-word').forEach((node) => {
      node.addEventListener('click', () => {
        selected.line = +node.dataset.l;
        selected.word = +node.dataset.w;
        renderLines(); syncSide(); renderPreview();
      });
    });
    el.lines.querySelectorAll('[data-line-time]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = +inp.dataset.lineTime;
        if (draft.lines[i]) {
          draft.lines[i].time = parseTime(inp.value);
          draft.lines[i].hasStart = true;
          draft.lines[i].estimated = false;
        }
      });
    });
    el.lines.querySelectorAll('[data-line-end]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = +inp.dataset.lineEnd;
        if (draft.lines[i]) {
          draft.lines[i].end = parseTime(inp.value);
          draft.lines[i].hasEnd = true;
        }
      });
    });
    el.lines.querySelectorAll('[data-add-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = +btn.dataset.addWord;
        const L = draft.lines[i];
        if (!L) return;
        const last = L.words[L.words.length - 1];
        L.words.push({ t: last ? last.t + 0.25 : L.time, text: 'word', hasStart: true, estimated: false, style: Object.assign({}, STYLE_DEFAULT) });
        selected.line = i;
        selected.word = L.words.length - 1;
        L.text = L.words.map((x) => x.text).join(' ');
        renderLines(); syncSide(); renderPreview();
      });
    });
  }

  function syncSide() {
    const w = currentWord();
    if (!w) { el.wordText.value = ''; el.wordTime.value = ''; return; }
    if (!w.style) w.style = Object.assign({}, STYLE_DEFAULT);
    el.wordText.value = w.originalText || w.text || '';
    el.hinglishText.value = w.representations?.hinglish?.available ? w.representations.hinglish.text : '';
    el.devanagariText.value = w.representations?.devanagari?.available ? w.representations.devanagari.text : '';
    el.wordTime.value = (Number(w.t) || 0).toFixed(2);
    el.weight.value = w.style.weight || '800';
    el.scale.value = w.style.scale || 1;
    el.italic.classList.toggle('on', !!w.style.italic);
    el.glow.classList.toggle('on', !!w.style.glow);
    el.swatches.querySelectorAll('.le-swatch').forEach((b) => {
      b.classList.toggle('on', (b.dataset.color || '') === (w.style.color || ''));
    });
  }

  function renderPreview() {
    if (!el.preview) return;
    const L = draft && draft.lines[selected.line];
    if (!L || !L.words.length) {
      el.preview.innerHTML = '<span style="opacity:.4;font-size:13px">Select a word</span>';
      return;
    }
    el.preview.innerHTML = L.words.map((w, wi) => {
      const st = wordStyleAttr(w.style);
      const sel = wi === selected.word ? 'opacity:1' : 'opacity:.45';
      return '<span class="pw" style="' + esc(st) + ';' + sel + '">' + esc(displayWord(w, currentDisplayScript()) || '') + '</span>';
    }).join(' ');
  }

  function addLine() {
    if (!draft) return;
    const last = draft.lines[draft.lines.length - 1];
    const t0 = last ? (last.end || last.time + 2) : 0;
    draft.lines.push({
      time: t0, end: t0 + 2, text: 'new line',
      originalText: 'new line', displayText: 'new line',
      hasStart: true, hasEnd: true, estimated: false,
      words: [
        { t: t0, text: 'new', hasStart: true, estimated: false, style: Object.assign({}, STYLE_DEFAULT) },
        { t: t0 + 0.3, text: 'line', hasStart: true, estimated: false, style: Object.assign({}, STYLE_DEFAULT) }
      ],
    });
    selected.line = draft.lines.length - 1;
    selected.word = 0;
    renderLines(); syncSide(); renderPreview();
  }

  function saveEdits() {
    if (!draft || !draft.songKey) { toast('Open a song first'); return; }
    const all = loadStore();
    all[draft.songKey] = {
      title: draft.title, artist: draft.artist, videoId: draft.videoId,
      updated: Date.now(), lines: draft.lines,
    };
    saveStore(all);
    toast('Lyric edits saved on this device');
  }

  function resetEdits() {
    if (!draft || !draft.songKey) return;
    const all = loadStore();
    delete all[draft.songKey];
    saveStore(all);
    draft = mergeSavedStyles(cloneLinesFromState());
    selected = { line: 0, word: 0 };
    renderLines(); syncSide(); renderPreview();
    el.check.innerHTML = 'Edits cleared for this track.';
    toast('Reset to live lyrics');
  }

  function applyToPlayer() {
    const st = stageState();
    if (!st || !draft) { toast('No active session'); return; }
    st.lines = draft.lines.map((L) => {
      const text = L.words.map((w) => w.originalText || w.text).join(' ');
      return {
        time: L.time,
        end: L.end,
        text,
        originalText: text,
        displayText: text,
        representations: L.representations ? JSON.parse(JSON.stringify(L.representations)) : undefined,
        hasStart: L.hasStart === true,
        hasEnd: L.hasEnd === true,
        words: L.words.map((w) => ({
          t: w.t, end: w.end, text: w.originalText || w.text,
          originalText: w.originalText || w.text, displayText: w.originalText || w.text,
          representations: w.representations ? JSON.parse(JSON.stringify(w.representations)) : undefined,
          hasStart: w.hasStart === true,
          hasEnd: w.hasEnd === true,
          estimated: w.hasStart !== true,
          style: Object.assign({}, STYLE_DEFAULT, w.style || {}),
        })),
        estimated: L.hasStart !== true,
      };
    });
    if (st.lyricDocument) {
      st.lyricDocument.lines = st.lines;
      const totalWords = st.lines.reduce((sum, line) => sum + line.words.length, 0);
      const timedWords = st.lines.reduce((sum, line) => sum + line.words.filter(word => word.hasStart).length, 0);
      const timedLines = st.lines.filter(line => line.hasStart).length;
      const quality = totalWords > 0 && timedWords === totalWords
        ? 'word'
        : st.lines.length > 0 && timedLines === st.lines.length
          ? 'line'
          : (timedLines > 0 || timedWords > 0) ? 'partial' : st.lines.length ? 'estimated' : 'none';
      st.lyricDocument.timing = {
        quality,
        totalLines: st.lines.length,
        timedLines,
        totalWords,
        timedWords,
      };
      st.lyricDocument.source = Object.assign({}, st.lyricDocument.source, { edited: true });
      if (st.song) st.song.timingQuality = quality;
      if (window.Stagelight && typeof window.Stagelight.setLyricScript === 'function') {
        window.Stagelight.setLyricScript(st.displayScript || 'original', false);
      }
    }
    st.cur = -2;
    saveEdits();
    applyLiveWordStyles();
    toast('Applied to player');
  }

  function applyLiveWordStyles() {
    const st = stageState();
    if (!st || !st.lines) return;
    const lineEl = document.getElementById('line');
    if (!lineEl) return;
    const L = st.lines[st.cur];
    if (!L) return;
    const spans = lineEl.querySelectorAll('.w');
    spans.forEach((span, i) => {
      const w = L.words[i];
      if (!w || !w.style) return;
      const s = w.style;
      if (s.color) span.style.color = s.color;
      if (s.weight) span.style.fontWeight = s.weight;
      span.style.fontStyle = s.italic ? 'italic' : '';
      if (s.scale && s.scale !== 1) span.style.transform = 'scale(' + s.scale + ')';
      if (s.glow) span.style.textShadow = '0 0 .4em ' + (s.color || '#ff5a3c');
    });
  }

  function watchPlayer() {
    const lineEl = document.getElementById('line');
    if (!lineEl || lineEl._leObserved) return;
    lineEl._leObserved = true;
    const obs = new MutationObserver(() => { requestAnimationFrame(applyLiveWordStyles); });
    obs.observe(lineEl, { childList: true, subtree: true, characterData: true });
  }

  function normText(s) {
    return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  async function fetchLrclib(song) {
    const title = encodeURIComponent(song.title || '');
    const artist = encodeURIComponent(song.artist || '');
    const duration = song.duration ? '&duration=' + Math.round(song.duration) : '';
    const url = 'https://lrclib.net/api/search?track_name=' + title + '&artist_name=' + artist + duration;
    const res = await fetch(url);
    if (!res.ok) throw new Error('LRCLIB request failed');
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) return null;
    const ranked = list.slice().sort((a, b) => {
      const sa = (a.syncedLyrics ? 2 : 0) + (a.plainLyrics ? 1 : 0);
      const sb = (b.syncedLyrics ? 2 : 0) + (b.plainLyrics ? 1 : 0);
      return sb - sa;
    });
    return ranked[0];
  }

  function plainFromSynced(synced) {
    return String(synced || '').split(/\r?\n/).map((row) => row.replace(/\[[^\]]+\]/g, '').trim()).filter(Boolean);
  }

  async function checkLyrics() {
    if (!draft || checkBusy) return;
    checkBusy = true;
    el.check.innerHTML = '<span class="warn">Checking LRCLIB…</span>';
    try {
      const song = {
        title: draft.title,
        artist: draft.artist,
        duration: (stageState() && stageState().song && stageState().song.duration) || undefined,
      };
      const rec = await fetchLrclib(song);
      if (!rec) {
        el.check.innerHTML = '<span class="bad">No LRCLIB match for this title/artist.</span>';
        return;
      }
      const refLines = rec.plainLyrics
        ? String(rec.plainLyrics).split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
        : plainFromSynced(rec.syncedLyrics);
      const ourLines = draft.lines.map((L) => L.words.map((w) => w.text).join(' ').trim()).filter(Boolean);
      let matches = 0;
      const max = Math.max(refLines.length, ourLines.length);
      const rows = [];
      for (let i = 0; i < max; i++) {
        const a = ourLines[i] || '';
        const b = refLines[i] || '';
        const same = normText(a) === normText(b);
        if (same && a) matches++;
        if (!a && !b) continue;
        rows.push('<div class="diff-line ' + (same ? 'match' : 'mismatch') + '">' +
          '<div><b>#' + (i + 1) + '</b> ' + (same ? '<span class="ok">match</span>' : '<span class="bad">different</span>') + '</div>' +
          '<div>Yours: ' + esc(a || '—') + '</div>' +
          '<div>Ref: ' + esc(b || '—') + '</div></div>');
      }
      const ratio = ourLines.length ? matches / Math.max(ourLines.length, 1) : 0;
      const summary = ratio > 0.85
        ? '<div class="ok"><b>Looks solid</b> — ' + matches + '/' + ourLines.length + ' lines match LRCLIB (' + esc(rec.artistName || '') + ' – ' + esc(rec.trackName || '') + ').</div>'
        : ratio > 0.5
          ? '<div class="warn"><b>Partial match</b> — ' + matches + '/' + ourLines.length + ' lines align. Check highlighted rows.</div>'
          : '<div class="bad"><b>Weak match</b> — only ' + matches + '/' + ourLines.length + ' lines align with LRCLIB. Lyrics may be wrong or ordered differently.</div>';
      el.check.innerHTML = summary + rows.slice(0, 40).join('') +
        (rows.length > 40 ? '<div class="warn">…and ' + (rows.length - 40) + ' more</div>' : '');
    } catch (err) {
      el.check.innerHTML = '<span class="bad">Check failed: ' + esc(err.message || err) + '</span>';
    } finally {
      checkBusy = false;
    }
  }

  function open() {
    ensureDom();
    watchPlayer();
    const st = stageState();
    if (!st || !st.song) { toast('Play a song first'); return; }
    draft = mergeSavedStyles(cloneLinesFromState());
    selected = { line: 0, word: 0 };
    el.songLabel.textContent = (draft.title || 'Unknown') + ' · ' + (draft.artist || '') + ' · ' + draft.lines.length + ' lines';
    el.check.innerHTML = 'Compare your edit with LRCLIB reference lyrics for this title/artist.';
    renderLines(); syncSide(); renderPreview();
    el.root.classList.add('open');
    const closeButton = $('#leClose', el.root);
    if (closeButton) closeButton.focus();
  }

  function close() {
    if (el.root) el.root.classList.remove('open');
  }

  function injectButton() {
    const drawer = document.getElementById('settingsDrawer');
    if (!drawer || document.getElementById('btnLyricEditor')) return;
    const grid = drawer.querySelector('.drawer-grid');
    if (!grid) return;
    const btn = document.createElement('button');
    btn.id = 'btnLyricEditor';
    btn.type = 'button';
    btn.textContent = 'Studio';
    btn.addEventListener('click', (e) => { e.preventDefault(); open(); });
    grid.appendChild(btn);
  }

  function boot() {
    if (!document.getElementById('lyricEditorCss')) {
      const link = document.createElement('link');
      link.id = 'lyricEditorCss';
      link.rel = 'stylesheet';
      link.href = './lyric-editor.css';
      document.head.appendChild(link);
    }
    injectButton();
    const scriptSelector = document.getElementById('lyricScript');
    if (scriptSelector) scriptSelector.addEventListener('change', () => {
      if (el.root && el.root.classList.contains('open')) { renderLines(); renderPreview(); }
    });
    const t = setInterval(injectButton, 1000);
    setTimeout(() => clearInterval(t), 8000);
    watchPlayer();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.StagelightLyricEditor = { open, close, applyToPlayer, checkLyrics };
})();
