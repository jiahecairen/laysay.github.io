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
  let phaseIndex = Math.max(0, ids.indexOf(root.dataset.moonTheme));
  let holding = false;
  let holdTimer;
  let longPressed = false;
  let heldKey = null;

  function renderPhase() {
    const palette = palettes[ids[phaseIndex]];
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

  function applyPalette(id) {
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
  if (moons.length) {
    window.setInterval(() => {
      if (holding || document.hidden || reducedMotion.matches) return;
      phaseIndex = (phaseIndex + 1) % ids.length;
      renderPhase();
    }, 1500);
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
      delete root.dataset.moonTheme;
      root.classList.remove('twilight-mode');
      root.classList.toggle('dark-mode');
      cookie('moon-theme', '');
      cookie('twilight', 'disabled');
      cookie('dark', root.classList.contains('dark-mode') ? 'enabled' : 'disabled');
      updatePressed();
    });
  }

  // The footer moon flies back up to the moon in the logo while the page scrolls home.
  // It arcs past the sidebar cat, and each frame is announced as a `moonflight` event.
  function flyHome() {
    const start = footerMoon.getBoundingClientRect();
    const from = { x: start.left + start.width / 2, y: start.top + start.height / 2 };
    const ghost = document.createElement('span');
    ghost.className = 'moon-flight';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.textContent = footerMoon.textContent;
    ghost.style.fontSize = getComputedStyle(footerMoon).fontSize;
    document.body.append(ghost);
    footerMoon.style.visibility = 'hidden';

    const cat = document.querySelector('.info-avatar');
    const duration = 1400;
    const began = performance.now();
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const announce = detail => window.dispatchEvent(new CustomEvent('moonflight', { detail }));

    function frame(now) {
      const t = Math.min((now - began) / duration, 1);
      const home = moonToggle.getBoundingClientRect();
      const to = { x: home.left + home.width / 2, y: home.top + home.height / 2 };
      // Bend the path so its middle passes just beside the cat when the cat is on screen.
      let bend = { x: Math.max(from.x, to.x) + innerWidth * 0.15, y: (from.y + to.y) / 2 };
      const seat = cat?.getBoundingClientRect();
      if (seat && seat.width && seat.bottom > 0 && seat.top < innerHeight) {
        const pass = { x: seat.left - seat.width * 0.35, y: seat.top + seat.height / 2 };
        bend = { x: 2 * pass.x - (from.x + to.x) / 2, y: 2 * pass.y - (from.y + to.y) / 2 };
      }
      bend.x = Math.min(Math.max(bend.x, 20), innerWidth - 20);
      const k = ease(t);
      const x = (1 - k) ** 2 * from.x + 2 * (1 - k) * k * bend.x + k * k * to.x;
      const y = (1 - k) ** 2 * from.y + 2 * (1 - k) * k * bend.y + k * k * to.y;
      const grow = 1 + Math.sin(Math.PI * t) * 0.9;
      ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${k * 540}deg) scale(${grow})`;
      if (t < 1) {
        announce({ x, y, progress: t });
        requestAnimationFrame(frame);
        return;
      }
      ghost.remove();
      footerMoon.style.visibility = '';
      moonToggle.classList.remove('moon-landed');
      void moonToggle.offsetWidth;
      moonToggle.classList.add('moon-landed');
      announce({ done: true });
    }
    requestAnimationFrame(frame);
  }

  if (footerMoon) {
    footerMoon.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      if (!reducedMotion.matches && moonToggle && !document.querySelector('.moon-flight')) flyHome();
    });
  }
})();
