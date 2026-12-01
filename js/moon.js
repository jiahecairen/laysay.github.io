(() => {
  const moonToggle = document.getElementById('darkToggle');
  const footerMoon = document.getElementById('footerMoon');
  const moons = [moonToggle, footerMoon].filter(Boolean);
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const palettes = JSON.parse(document.getElementById('moon-palettes').textContent);
  const ids = ['waxing-gibbous', 'full', 'waning-gibbous', 'last-quarter',
    'waning-crescent', 'new', 'waxing-crescent', 'first-quarter'];
  const status = document.getElementById('moon-theme-status');
  // Pick up where the last page left off (see the head script), else start from the theme.
  const carried = window.laysayMoonPhase;
  let phaseIndex = carried ? carried.index : Math.max(0, ids.indexOf(root.dataset.moonTheme));
  let phaseStarted = carried ? Date.now() - (1500 - carried.wait) : Date.now();
  let holding = false;
  let holdTimer;
  let longPressed = false;
  let heldKey = null;

  // Light reaching the title letters on each side of the moon, [left (Y), right (S)].
  // A waxing moon is lit on its right, a waning one on its left. The dark side gets nothing,
  // except that a quarter spills a trace round to it and a gibbous rather more.
  const moonlight = {
    new: [0, 0],
    'waxing-crescent': [0, 0.4], 'first-quarter': [0.08, 0.65], 'waxing-gibbous': [0.28, 0.88],
    full: [1, 1],
    'waning-gibbous': [0.88, 0.28], 'last-quarter': [0.65, 0.08], 'waning-crescent': [0.4, 0]
  };

  function renderPhase() {
    const palette = palettes[ids[phaseIndex]];
    // The CSS eases between these, so the letters glide while the moon itself steps.
    const [left, right] = moonlight[ids[phaseIndex]] ?? [0.5, 0.5];
    root.style.setProperty('--moonlight-left', String(left));
    root.style.setProperty('--moonlight-right', String(right));
    for (const moon of moons) moon.textContent = palette.emoji;
    document.title = document.title.replace(/(Lay)[🌑🌒🌓🌔🌕🌖🌗🌘](Say)/u, '$1' + palette.emoji + '$2');
    if (moonToggle) {
      const name = root.lang === 'zh-CN' ? palette.nameZh : palette.name;
      moonToggle.title = root.lang === 'zh-CN'
        ? '点击切换日夜 · 长按3秒选择「' + name + '」'
        : 'Click for day/night · Hold 3s for ' + name;
      moonToggle.setAttribute('aria-label', moonToggle.title);
    }
  }

  function cookie(key, value) {
    document.cookie = key + '=' + value + '; Max-Age=31536000; Path=/; SameSite=Lax';
  }

  function updatePressed() {
    if (moonToggle) moonToggle.setAttribute('aria-pressed', String(root.classList.contains('dark-mode')));
  }

  // Switch colours with the moon at the centre: night closes in from the edges of the page
  // down into the moon, and day spreads out from the moon. `change` does the actual switch.
  const SWEEP_MS = 700; // matches the CSS animation
  const SWEEP_RIM = 70; // and its soft edge
  let themeShift = null;
  let eyeTimer;

  // When, as a fraction of the sweep, the eased progress cubic-bezier(.6, 0, .3, 1) hits `value`.
  function sweepTime(value) {
    const curve = (u, a, b) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (curve(mid, 0, 1) < value) low = mid;
      else high = mid;
    }
    return curve(low, 0.6, 0.3);
  }

  // Announce the moment the rim of the circle arrives at the sidebar cat's eyes.
  function watchEyes(toDark, x, y, reach) {
    const eye = document.querySelector('.cat-variant:not([hidden]) .cat-pupil');
    const box = eye?.getBoundingClientRect();
    if (!box || !box.width) return;
    const distance = Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y);
    const share = Math.min(distance / (Math.ceil(reach) + SWEEP_RIM), 1);
    // Day grows out to the eyes; at dusk the daylight shrinks in to them.
    const at = sweepTime(toDark ? 1 - share : share) * SWEEP_MS;
    clearTimeout(eyeTimer);
    eyeTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('themeedge')), at);
  }

  function shiftTheme(toDark, change) {
    const wasDark = root.classList.contains('dark-mode');
    if (!document.startViewTransition || reducedMotion.matches || !moonToggle || toDark === wasDark) {
      change();
      return;
    }
    themeShift?.skipTransition();
    const moon = moonToggle.getBoundingClientRect();
    const x = moon.left + moon.width / 2;
    const y = moon.top + moon.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty('--moon-x', x + 'px');
    root.style.setProperty('--moon-y', y + 'px');
    root.style.setProperty('--moon-reach', Math.ceil(reach) + 'px');
    root.dataset.themeShift = toDark ? 'dusk' : 'dawn';
    const transition = document.startViewTransition(change);
    themeShift = transition;
    // `ready` is when the circle starts moving.
    transition.ready.then(() => {
      if (themeShift === transition) watchEyes(toDark, x, y, reach);
    }).catch(() => {});
    transition.finished.finally(() => {
      if (themeShift !== transition) return;
      themeShift = null;
      delete root.dataset.themeShift;
    });
  }

  function applyPalette(id) {
    shiftTheme(Boolean(palettes[id].dark), () => setPalette(id));
  }

  function setPalette(id) {
    root.dataset.moonTheme = id;
    root.classList.remove('twilight-mode');
    root.classList.toggle('dark-mode', palettes[id].dark);
    cookie('moon-theme', id);
    cookie('twilight', 'disabled');
    cookie('dark', palettes[id].dark ? 'enabled' : 'disabled');
    updatePressed();
    if (status) status.textContent = root.lang === 'zh-CN'
      ? '已切换为' + palettes[id].nameZh + '配色'
      : palettes[id].name + ' theme selected';
  }

  function finishHold() {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    holding = false;
    moonToggle?.classList.remove('holding', 'hold-complete');
  }

  function cancelHold() {
    finishHold();
    heldKey = null;
  }

  function beginHold() {
    if (holding) return;
    holding = true;
    longPressed = false;
    // Capture the phase at press-down and keep all moons still until release.
    const id = ids[phaseIndex];
    moonToggle.classList.add('holding');
    holdTimer = setTimeout(() => {
      holdTimer = undefined;
      longPressed = true;
      applyPalette(id);
      moonToggle.classList.add('hold-complete');
    }, 3000);
  }

  renderPhase();
  updatePressed();
  // The moons step through the eight phases. Normally one step every 1.5 s; after a trip back
  // to the top they race through the phases and then slow down to the usual pace.
  const PHASE_MS = 1500;
  let phaseTimer;
  let rushStart = -1;
  const RUSH_MS = 3800;

  // Remember the phase and when it began, so the next page carries on from here.
  function savePhase() {
    try {
      localStorage.setItem('laysay-moon-phase', JSON.stringify({ index: phaseIndex, at: phaseStarted }));
    } catch {
      // Without storage the moons simply start fresh on each page.
    }
  }

  function nextPhaseDelay() {
    if (rushStart < 0) return PHASE_MS;
    const t = (performance.now() - rushStart) / RUSH_MS;
    if (t >= 1) {
      rushStart = -1;
      return PHASE_MS;
    }
    // A new phase almost every frame at first (about twenty in the first half second),
    // easing out to the normal step.
    return 16 + (PHASE_MS - 16) * t ** 2.2;
  }

  function stepPhase() {
    const delay = nextPhaseDelay();
    // The title letters ease to each new light within the time the phase lasts, so they keep
    // pace when the moon races and glide along their curve at the usual speed.
    root.style.setProperty('--light-time', Math.min(1200, delay * 0.9).toFixed(0) + 'ms');
    if (!holding && !document.hidden && !reducedMotion.matches) {
      phaseIndex = (phaseIndex + 1) % ids.length;
      phaseStarted = Date.now();
      renderPhase();
      savePhase();
    }
    phaseTimer = setTimeout(stepPhase, delay);
  }

  function raceMoon() {
    rushStart = performance.now();
    clearTimeout(phaseTimer);
    stepPhase();
  }

  if (moons.length) {
    savePhase();
    phaseTimer = setTimeout(stepPhase, carried ? carried.wait : PHASE_MS);
  }

  if (moonToggle) {
    moonToggle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      moonToggle.setPointerCapture(event.pointerId);
      beginHold();
    });
    moonToggle.addEventListener('pointerup', finishHold);
    moonToggle.addEventListener('pointercancel', cancelHold);
    moonToggle.addEventListener('lostpointercapture', finishHold);
    moonToggle.addEventListener('contextmenu', event => event.preventDefault());
    moonToggle.addEventListener('keydown', event => {
      if (![' ', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) {
        heldKey = event.key;
        beginHold();
      }
    });
    moonToggle.addEventListener('keyup', event => {
      if (event.key !== heldKey) return;
      event.preventDefault();
      heldKey = null;
      finishHold();
      moonToggle.click();
    });
    moonToggle.addEventListener('blur', cancelHold);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelHold();
    });
    moonToggle.addEventListener('click', () => {
      if (longPressed) {
        longPressed = false;
        return;
      }
      const toDark = !root.classList.contains('dark-mode');
      shiftTheme(toDark, () => {
        delete root.dataset.moonTheme;
        root.classList.remove('twilight-mode');
        root.classList.toggle('dark-mode', toDark);
        cookie('moon-theme', '');
        cookie('twilight', 'disabled');
        cookie('dark', toDark ? 'enabled' : 'disabled');
        updatePressed();
      });
    });
  }

  if (footerMoon) {
    footerMoon.addEventListener('click', () => {
      // Tell the sidebar cat the page is about to whoosh back up.
      window.dispatchEvent(new CustomEvent('backtotop'));
      // A real trip back from down the page sends the moons racing through their phases.
      if (moons.length && !reducedMotion.matches && window.scrollY > window.innerHeight * 0.8) raceMoon();
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
  }
})();
