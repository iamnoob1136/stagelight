/* Stage UI discoverability — loaded after app.js */
(function () {
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  let stageInteracted = false;
  let hintTimer = 0;

  function hideHint() {
    const hint = document.getElementById('controlHint');
    if (hint) hint.classList.remove('show');
    clearTimeout(hintTimer);
  }

  function showHintOnce() {
    if (LS.get('ls_control_hint_seen', false)) return;
    const stage = document.getElementById('stage');
    const hint = document.getElementById('controlHint');
    if (!hint || !stage || stage.hidden) return;
    hint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      hideHint();
      LS.set('ls_control_hint_seen', true);
    }, 4500);
  }

  function onInteract() {
    const stage = document.getElementById('stage');
    if (!stage || stage.hidden) return;
    if (!stageInteracted) {
      stageInteracted = true;
      stage.classList.add('immersive');
      hideHint();
      LS.set('ls_control_hint_seen', true);
    }
  }

  ['pointerdown', 'touchstart', 'keydown', 'mousemove'].forEach((ev) => {
    window.addEventListener(ev, onInteract, { passive: true });
  });

  // When stage becomes visible, show the first-run hint
  const stage = document.getElementById('stage');
  if (stage) {
    const obs = new MutationObserver(() => {
      if (!stage.hidden) showHintOnce();
    });
    obs.observe(stage, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
