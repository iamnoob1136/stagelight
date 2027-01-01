function safeRead(read, fallback = 0) {
  try {
    const value = read();
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function createPlaybackClock(getContext, { monotonicNow = () => performance.now() } = {}) {
  if (typeof getContext !== "function") {
    throw new TypeError("createPlaybackClock requires a context reader.");
  }

  function context() {
    try { return getContext() || {}; } catch { return {}; }
  }

  function currentTime() {
    const state = context();
    if (state.mode === "yt" && state.yt && state.ytReady) {
      return Math.max(0, safeRead(() => state.yt.getCurrentTime()));
    }
    if (state.mode === "local" && state.audio) {
      return Math.max(0, safeRead(() => state.audio.currentTime));
    }
    if (state.mode === "demo") {
      const end = state.demoPaused ? state.demoPausedAt : monotonicNow();
      const duration = Number(state.duration) || 240;
      if (!(duration > 0)) return 0;
      return Math.max(0, ((end - state.demoStart) / 1000) % duration);
    }
    return 0;
  }

  function duration() {
    const state = context();
    if (state.mode === "yt" && state.yt && state.ytReady) {
      const actual = safeRead(() => state.yt.getDuration());
      return Math.max(0, actual > 0 ? actual : (Number(state.duration) || 0));
    }
    if (state.mode === "local" && state.audio) {
      const actual = safeRead(() => state.audio.duration);
      return Math.max(0, actual > 0 ? actual : (Number(state.duration) || 0));
    }
    if (state.mode === "demo") return Math.max(0, Number(state.duration) || 240);
    return Math.max(0, Number(state.duration) || 0);
  }

  function isPlaying() {
    const state = context();
    if (state.mode === "yt" && state.yt && state.ytReady) {
      return safeRead(() => state.yt.getPlayerState(), -1) === 1;
    }
    if (state.mode === "local" && state.audio) return !state.audio.paused;
    if (state.mode === "demo") return !state.demoPaused;
    return false;
  }

  function seekTo(target) {
    const state = context();
    let time = Number(target);
    if (!Number.isFinite(time)) time = 0;
    const total = duration();
    if (total > 0) time = Math.max(0, Math.min(Math.max(0, total - 0.15), time));
    else time = Math.max(0, time);

    if (state.mode === "yt" && state.yt && state.ytReady) {
      try { state.yt.seekTo(time, true); } catch {}
    } else if (state.mode === "local" && state.audio) {
      try { state.audio.currentTime = time; } catch {}
    } else if (state.mode === "demo") {
      const stamp = monotonicNow();
      state.demoStart = stamp - time * 1000;
      if (state.demoPaused) state.demoPausedAt = stamp;
    }
    return time;
  }

  return Object.freeze({ currentTime, duration, isPlaying, seekTo });
}
