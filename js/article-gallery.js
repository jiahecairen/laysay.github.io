// Click any picture in an article to open a gallery of all the pictures in that article: one
// large framed picture above, a strip of thumbnails below. Works with the keyboard, with the
// mouse and with touch (swipe sideways to change picture, swipe down to close, double-tap to
// zoom). Only the pictures of the language on show are included.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SCOPE = '.post-content, [data-gallery]';
  const SKIP = '.nofancybox, .emoji, pre, code, .article-lang-switch, .music-player';
  const root = document.documentElement;

  const text = {
    close: ['Close', '关闭'],
    previous: ['Previous picture', '上一张'],
    next: ['Next picture', '下一张'],
    open: ['View picture', '查看图片'],
    gallery: ['Picture gallery', '图片相册'],
    pictures: ['Pictures', '图片列表'],
    mute: ['Mute', '静音'],
    unmute: ['Sound on', '开启声音'],
    play: ['Play', '播放'],
    seek: ['Seek', '播放进度']
  };
  const say = key => text[key][root.lang === 'zh-CN' ? 1 : 0];

  // ---- Pictures in an article, and the one that was clicked.
  const isPicture = img => img instanceof HTMLImageElement && img.closest(SCOPE) && !img.closest(SKIP);
  const showing = el => el.getClientRects().length > 0;

  function picturesAround(img) {
    const scope = img.closest(SCOPE);
    return [...scope.querySelectorAll('img')].filter(item => isPicture(item) && showing(item)
      && (!item.complete || item.naturalWidth === 0 || item.naturalWidth >= 48));
  }

  const sourceOf = img => img.dataset.src || img.currentSrc || img.src;

  // Give every article picture a caption from its alt text (as the old viewer did) and make
  // it reachable from the keyboard.
  function prepare() {
    for (const img of document.querySelectorAll('.post-content img, [data-gallery] img')) {
      if (!isPicture(img) || img.dataset.galleryReady) continue;
      img.dataset.galleryReady = '1';
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      if (!img.getAttribute('aria-label')) img.setAttribute('aria-label', (img.alt ? img.alt + ' · ' : '') + say('open'));
      const link = img.closest('a');
      const wrapped = link && link.children.length === 1 && link.firstElementChild === img;
      const anchor = wrapped ? link : img;
      if (img.alt && !(anchor.nextElementSibling && anchor.nextElementSibling.classList.contains('caption'))) {
        const caption = document.createElement('span');
        caption.className = 'caption';
        caption.textContent = img.alt;
        anchor.after(caption);
      }
    }
  }

  // ---- The gallery.
  let gallery = null;

  function build(pictures, start) {
    const el = document.createElement('div');
    el.className = 'lb';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', say('gallery'));
    el.innerHTML = `
      <div class="lb-top">
        <span class="lb-count" aria-live="polite"></span>
        <button type="button" class="lb-close" aria-label="${say('close')}"><span aria-hidden="true">&times;</span></button>
      </div>
      <div class="lb-stage">
        <button type="button" class="lb-nav lb-prev" aria-label="${say('previous')}"><span aria-hidden="true">&#8249;</span></button>
        <figure class="lb-frame">
          <div class="lb-photo">
            <img class="lb-image" alt="" draggable="false">
            <video class="lb-video" playsinline webkit-playsinline preload="metadata" loop disablepictureinpicture hidden></video>
            <span class="lb-bigplay" aria-hidden="true"></span>
            <div class="lb-progress" aria-hidden="true"><div class="lb-progress-fill"></div></div>
            <div class="lb-controls">
              <button type="button" class="lb-mute" aria-label="${say('mute')}">
                <svg class="lb-ico-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                <svg class="lb-ico-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              </button>
              <span class="lb-time">0:00</span>
              <div class="lb-seek" role="slider" aria-label="${say('seek')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="lb-seek-fill"></div><div class="lb-seek-knob"></div></div>
              <span class="lb-length">0:00</span>
            </div>
          </div>
        </figure>
        <figcaption class="lb-caption" hidden></figcaption>
        <button type="button" class="lb-nav lb-next" aria-label="${say('next')}"><span aria-hidden="true">&#8250;</span></button>
      </div>
      <div class="lb-strip" role="list" aria-label="${say('pictures')}"></div>`;
    const strip = el.querySelector('.lb-strip');
    const thumbs = pictures.map((picture, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lb-thumb' + (picture.dataset.video ? ' is-video' : '');
      button.setAttribute('role', 'listitem');
      button.setAttribute('aria-label', (picture.alt || '') + ' ' + (index + 1) + '/' + pictures.length);
      const image = document.createElement('img');
      image.src = sourceOf(picture);
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.draggable = false;
      button.append(image);
      strip.append(button);
      return button;
    });
    return {
      el, pictures, thumbs, index: start,
      frame: el.querySelector('.lb-frame'),
      photo: el.querySelector('.lb-photo'),
      image: el.querySelector('.lb-image'),
      video: el.querySelector('.lb-video'),
      controls: el.querySelector('.lb-controls'),
      mute: el.querySelector('.lb-mute'),
      time: el.querySelector('.lb-time'),
      length: el.querySelector('.lb-length'),
      seek: el.querySelector('.lb-seek'),
      seekFill: el.querySelector('.lb-seek-fill'),
      seekKnob: el.querySelector('.lb-seek-knob'),
      progressFill: el.querySelector('.lb-progress-fill'),
      muted: false,
      hideTimer: 0,
      caption: el.querySelector('.lb-caption'),
      count: el.querySelector('.lb-count'),
      strip,
      zoom: { scale: 1, x: 0, y: 0 },
      opener: document.activeElement,
      source: null,
      pushed: false,
      busy: false
    };
  }

  const preload = src => { const image = new Image(); image.decoding = 'async'; image.src = src; };

  function applyZoom(view) {
    const { scale, x, y } = view.zoom;
    view.image.style.transform = scale === 1 ? '' : `translate(${x}px, ${y}px) scale(${scale})`;
    view.photo.classList.toggle('is-zoomed', scale > 1);
    view.el.classList.toggle('is-zoomed', scale > 1);
  }

  function resetZoom(view) {
    view.zoom = { scale: 1, x: 0, y: 0 };
    applyZoom(view);
  }

  // Show picture `index`. `way` is -1/1 for the direction travelled, 0 for the first picture.
  // The newest request always wins, however quickly pictures are flicked through.
  function show(view, index, way = 0, from = 0) {
    const count = view.pictures.length;
    const next = (index + count) % count;
    const ticket = (view.ticket = (view.ticket || 0) + 1);
    view.index = next;
    const picture = view.pictures[next];
    const src = sourceOf(picture);
    const videoSrc = picture.dataset.video || '';
    view.video.pause();
    view.count.textContent = count > 1 ? `${next + 1} / ${count}` : '';
    const words = picture.dataset.caption || picture.alt || '';
    view.caption.textContent = words;
    view.caption.hidden = !words;
    view.el.classList.toggle('has-words', !!words);
    view.thumbs.forEach((thumb, i) => {
      thumb.classList.toggle('is-current', i === next);
      thumb.setAttribute('aria-current', i === next ? 'true' : 'false');
    });
    const current = view.thumbs[next];
    view.strip.scrollTo({ left: current.offsetLeft - (view.strip.clientWidth - current.offsetWidth) / 2, behavior: reduceMotion.matches || way === 0 ? 'auto' : 'smooth' });
    preload(sourceOf(view.pictures[(next + 1) % count]));
    preload(sourceOf(view.pictures[(next - 1 + count) % count]));

    const animated = way !== 0 && !reduceMotion.matches && !!view.frame.animate;
    let loaded = false;
    let placed = false;
    const place = () => {
      // Wait for the picture itself, and for the old one to be out of the way. Once it is on
      // screen this request is done: the 6 s fallback below must not play the slide again.
      if (placed || ticket !== view.ticket || !loaded || view.leaving) return;
      placed = true;
      clearTimeout(slow);
      clearTimeout(fallback);
      view.frame.getAnimations().forEach(a => a.cancel());
      view.frame.style.transform = '';
      view.image.src = src;
      view.image.alt = picture.alt || picture.dataset.caption || '';
      resetZoom(view);
      view.photo.classList.toggle('is-video', !!videoSrc);
      view.el.classList.toggle('has-video', !!videoSrc);
      view.image.hidden = !!videoSrc;
      view.video.hidden = !videoSrc;
      if (videoSrc) {
        view.video.style.setProperty('--vr', picture.dataset.ratio || '1.7778');
        view.video.poster = src;
        view.video.loop = true;
        view.video.muted = view.muted;
        if (view.video.getAttribute('src') !== videoSrc) view.video.src = videoSrc;
        view.photo.classList.remove('show-controls');
        startVideo(view);
      } else {
        view.photo.classList.remove('show-controls');
        if (view.video.getAttribute('src')) {
          view.video.removeAttribute('src');
          view.video.load();
        }
      }
      view.frame.classList.remove('is-loading');
      if (way === 0) enter(view);
      else if (animated) {
        // The new picture glides in from the side it was swiped towards: a plain horizontal
        // pan, no fading or scaling.
        view.frame.animate([
          { transform: `translateX(${way * window.innerWidth}px)` },
          { transform: 'translateX(0)' }
        ], { duration: 300, easing: 'cubic-bezier(.22, .8, .25, 1)' });
      }
    };
    view.place = place;
    const slow = setTimeout(() => { if (ticket === view.ticket) view.frame.classList.add('is-loading'); }, 160);
    // The picture on screen leaves once, from wherever it is right now (mid-way in, or under
    // the finger). Further requests while it is leaving only change which picture comes next,
    // so pressing an arrow key quickly lands on the latest picture instead of replaying the exit.
    if (animated && !view.leaving) {
      const x = new DOMMatrix(getComputedStyle(view.frame).transform).m41 || from;
      view.leaving = true;
      view.frame.getAnimations().forEach(a => a.cancel());
      view.frame.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${-way * window.innerWidth}px)` }],
        { duration: 190, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
      view.frame.style.transform = '';
      setTimeout(() => { view.leaving = false; if (view.place) view.place(); }, 190);
    }
    const load = new Image();
    load.decoding = 'async';
    const ready = () => { loaded = true; place(); };
    // Decode first, so a big picture never shows up half painted.
    load.onload = () => (load.decode ? load.decode().then(ready, ready) : ready());
    load.onerror = ready;
    load.src = src;
    // A picture that never arrives should not leave the gallery stuck.
    const fallback = setTimeout(() => { loaded = true; view.leaving = false; place(); }, 6000);
  }

  // ---- The video player: our own controls instead of the phone's, so nothing sits over the
  // picture until it is tapped. Tap = play/pause, the bar seeks, the speaker mutes.
  const clock = seconds => {
    const whole = Math.max(0, Math.floor(seconds || 0));
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  };

  function syncPlayer(view) {
    const video = view.video;
    const length = Number.isFinite(video.duration) ? video.duration : 0;
    const ratio = length ? Math.min(1, video.currentTime / length) : 0;
    view.time.textContent = clock(video.currentTime);
    view.length.textContent = clock(length);
    view.seekFill.style.width = (ratio * 100) + '%';
    view.progressFill.style.width = (ratio * 100) + '%';
    view.seekKnob.style.left = (ratio * 100) + '%';
    view.seek.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    view.photo.classList.toggle('is-paused', video.paused);
    const silent = video.muted || video.volume === 0;
    view.mute.classList.toggle('is-muted', silent);
    view.mute.setAttribute('aria-label', say(silent ? 'unmute' : 'mute'));
  }

  // Show the controls; while the video plays they fade away again after a moment.
  function revealControls(view) {
    clearTimeout(view.hideTimer);
    view.photo.classList.add('show-controls');
    if (!view.video.paused && !view.seeking) {
      view.hideTimer = setTimeout(() => view.photo.classList.remove('show-controls'), 2400);
    }
  }

  function togglePlayback(view) {
    const video = view.video;
    if (video.hidden) return;
    if (video.paused) {
      const started = video.play();
      if (started && started.catch) started.catch(() => {});
    } else {
      video.pause();
    }
    syncPlayer(view);
    revealControls(view);
  }

  // Autoplay. Where the browser refuses sound without a tap, it plays muted and the speaker shows.
  function startVideo(view) {
    const video = view.video;
    syncPlayer(view);
    const attempt = video.play();
    if (attempt && attempt.catch) {
      attempt.catch(() => {
        if (video.muted) return;
        video.muted = true;
        view.muted = true;
        const again = video.play();
        if (again && again.catch) again.catch(() => {});
        syncPlayer(view);
        revealControls(view);
      });
    }
  }

  function wirePlayer(view) {
    const { video, seek } = view;
    ['timeupdate', 'durationchange', 'loadedmetadata', 'play', 'pause', 'volumechange'].forEach(name =>
      video.addEventListener(name, () => syncPlayer(view)));
    video.addEventListener('pause', () => { if (!video.hidden) revealControls(view); });
    view.mute.addEventListener('click', () => {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) video.volume = 1;
      view.muted = video.muted;
      syncPlayer(view);
      revealControls(view);
    });
    const seekTo = event => {
      const box = seek.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      if (Number.isFinite(video.duration)) video.currentTime = ratio * video.duration;
      syncPlayer(view);
    };
    seek.addEventListener('pointerdown', event => {
      event.stopPropagation();
      seek.setPointerCapture?.(event.pointerId);
      view.seeking = true;
      clearTimeout(view.hideTimer);
      seekTo(event);
    });
    seek.addEventListener('pointermove', event => { if (view.seeking) seekTo(event); });
    const done = event => {
      if (!view.seeking) return;
      view.seeking = false;
      seek.releasePointerCapture?.(event.pointerId);
      revealControls(view);
    };
    seek.addEventListener('pointerup', done);
    seek.addEventListener('pointercancel', done);
    seek.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      event.stopPropagation();
      video.currentTime = Math.max(0, video.currentTime + (event.key === 'ArrowUp' ? 5 : -5));
    });
  }

  // The first picture grows out of the one that was clicked.
  function enter(view) {
    if (reduceMotion.matches || !view.frame.animate || !view.source) return;
    requestAnimationFrame(() => {
      const from = view.source.getBoundingClientRect();
      const to = view.frame.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const scale = Math.max(0.2, Math.min(from.width / to.width, 1.2));
      view.frame.animate([
        { opacity: 0.2, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        { opacity: 1, transform: 'none' }
      ], { duration: 340, easing: 'cubic-bezier(.2, .85, .25, 1)' });
    });
  }

  function open(img) {
    if (gallery) return;
    const pictures = picturesAround(img);
    if (!pictures.length) return;
    const start = Math.max(0, pictures.indexOf(img));
    const view = build(pictures, start);
    view.source = img;
    gallery = view;
    document.body.append(view.el);
    // Keep the page behind still and out of reach of the keyboard and screen readers.
    const scrollbar = window.innerWidth - root.clientWidth;
    root.classList.add('lb-open');
    if (scrollbar > 0) document.body.style.paddingRight = scrollbar + 'px';
    document.querySelectorAll('.body_container').forEach(node => { node.inert = true; });
    view.el.classList.toggle('lb-single', pictures.length === 1);
    wire(view);
    wirePlayer(view);
    show(view, start, 0);
    requestAnimationFrame(() => view.el.classList.add('is-open'));
    view.el.querySelector('.lb-close').focus({ preventScroll: true });
    // On a phone the Back button closes the gallery rather than leaving the article.
    view.id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try {
      history.pushState({ gallery: view.id }, '', location.href);
      view.pushed = history.state && history.state.gallery === view.id;
    } catch {
      view.pushed = false;
    }
  }

  function close(fromHistory = false) {
    const view = gallery;
    if (!view) return;
    gallery = null;
    view.video.pause();
    view.el.classList.remove('is-open');
    const done = () => {
      view.el.remove();
      root.classList.remove('lb-open');
      document.body.style.paddingRight = '';
      document.querySelectorAll('.body_container').forEach(node => { node.inert = false; });
      const back = view.pictures[view.index];
      // Land on the picture last looked at, so reading carries on from there.
      if (back && back.isConnected) {
        const box = back.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) back.scrollIntoView({ block: 'center', behavior: 'auto' });
        back.focus({ preventScroll: true });
      } else if (view.opener && view.opener.focus) {
        view.opener.focus({ preventScroll: true });
      }
    };
    if (reduceMotion.matches) done();
    else setTimeout(done, 220);
    // Take back the entry this gallery added, and only that one.
    if (view.pushed && !fromHistory && history.state && history.state.gallery === view.id) history.back();
  }

  // ---- Controls: buttons, keys, thumbnails, swiping, zoom.
  function wire(view) {
    const { el, frame } = view;
    el.querySelector('.lb-close').addEventListener('click', () => close());
    el.querySelector('.lb-prev').addEventListener('click', () => show(view, view.index - 1, -1));
    el.querySelector('.lb-next').addEventListener('click', () => show(view, view.index + 1, 1));
    view.thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => {
      if (i !== view.index) show(view, i, i > view.index ? 1 : -1);
    }));
    // Tapping the dim area (not the picture) closes it.
    el.querySelector('.lb-stage').addEventListener('click', event => {
      if (event.target.closest('.lb-frame, .lb-nav')) return;
      close();
    });

    // Pointer gestures on the picture: drag to swipe or pan, double-tap to zoom.
    const photo = view.photo;
    const pointers = new Map();
    let drag = null;
    let lastTap = 0;
    let lastTapAt = null;

    const zoomAt = (clientX, clientY, scale) => {
      const box = photo.getBoundingClientRect();
      const ox = clientX - (box.left + box.width / 2);
      const oy = clientY - (box.top + box.height / 2);
      const k = scale / view.zoom.scale;
      view.zoom = { scale, x: ox - (ox - view.zoom.x) * k, y: oy - (oy - view.zoom.y) * k };
      if (scale === 1) view.zoom = { scale: 1, x: 0, y: 0 };
      view.image.style.transition = reduceMotion.matches ? 'none' : 'transform .28s cubic-bezier(.2,.8,.25,1)';
      applyZoom(view);
      clampPan();
      setTimeout(() => { view.image.style.transition = ''; }, 320);
    };

    const clampPan = () => {
      // A zoomed picture may use the whole stage, not just the box the small picture occupied.
      const stage = view.el.querySelector('.lb-stage');
      const natural = view.image.offsetWidth * view.zoom.scale;
      const naturalHeight = view.image.offsetHeight * view.zoom.scale;
      const limitX = Math.max(0, (natural - stage.clientWidth) / 2);
      const limitY = Math.max(0, (naturalHeight - stage.clientHeight) / 2);
      view.zoom.x = Math.min(limitX, Math.max(-limitX, view.zoom.x));
      view.zoom.y = Math.min(limitY, Math.max(-limitY, view.zoom.y));
      applyZoom(view);
    };

    el.addEventListener('pointerdown', event => {
      // Anywhere on the dark stage works, not only on the picture itself.
      if (!event.target.closest('.lb-stage') || event.target.closest('.lb-nav')) return;
      if (event.target.closest('.lb-controls')) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) drag = { x: event.clientX, y: event.clientY, start: performance.now(), mode: null, startZoom: { ...view.zoom } };
      else drag = null;
    });
    el.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      const previous = pointers.get(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) {
        // Two fingers: pinch to zoom.
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (view.pinch) {
          const scale = Math.min(5, Math.max(1, view.zoom.scale * (distance / view.pinch)));
          zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, scale);
        }
        view.pinch = distance;
        return;
      }
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (view.zoom.scale > 1) {
        view.zoom.x += event.clientX - previous.x;
        view.zoom.y += event.clientY - previous.y;
        clampPan();
        drag.mode = 'pan';
        return;
      }
      if (!drag.mode && Math.hypot(dx, dy) > 8) {
        drag.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'dismiss';
        // Only a real swipe takes over the pointer, so a plain tap still reaches its button.
        el.setPointerCapture?.(event.pointerId);
        // A picture still gliding in or out is not dragged; the swipe just counts when released.
        drag.follow = frame.getAnimations().length === 0;
      }
      if (drag.mode === 'swipe' && drag.follow) frame.style.transform = `translateX(${dx}px)`;
      if (drag.mode === 'dismiss' && drag.follow) {
        frame.style.transform = `translateY(${Math.max(dy, 0)}px) scale(${1 - Math.min(Math.abs(dy) / 900, .15)})`;
        el.style.setProperty('--lb-fade', String(1 - Math.min(Math.max(dy, 0) / 380, 0.7)));
      }
    });
    const release = event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      view.pinch = 0;
      if (!drag || pointers.size) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      const quick = performance.now() - drag.start < 260;
      const mode = drag.mode;
      const followed = drag.follow;
      drag = null;
      el.style.removeProperty('--lb-fade');
      const swipeAway = mode === 'swipe' && (Math.abs(dx) > 70 || (quick && Math.abs(dx) > 28));
      // A committed swipe keeps the picture where the finger left it; show() slides it on from there.
      if (!swipeAway) frame.style.transform = '';
      if (mode === 'swipe') {
        if (swipeAway) show(view, view.index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1, followed ? dx : 0);
        else if (followed && !reduceMotion.matches && frame.animate) frame.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      } else if (mode === 'dismiss') {
        if (dy > 110 || (quick && dy > 50)) close();
        else if (followed && !reduceMotion.matches && frame.animate) frame.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      } else if (!mode && event.type === 'pointerup') {
        // A tap: twice in quick succession toggles zoom around the tapped spot.
        const now = performance.now();
        if (!view.video.hidden) {
          lastTap = 0;
          togglePlayback(view);
        } else if (now - lastTap < 320 && lastTapAt && Math.hypot(event.clientX - lastTapAt.x, event.clientY - lastTapAt.y) < 30) {
          zoomAt(event.clientX, event.clientY, view.zoom.scale > 1 ? 1 : 2.4);
          lastTap = 0;
        } else {
          lastTap = now;
          lastTapAt = { x: event.clientX, y: event.clientY };
        }
      }
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    // A mouse wheel over the picture zooms it; anywhere else it is ignored.
    photo.addEventListener('wheel', event => {
      if (!view.video.hidden) return;
      event.preventDefault();
      const scale = Math.min(5, Math.max(1, view.zoom.scale * (event.deltaY < 0 ? 1.18 : 1 / 1.18)));
      zoomAt(event.clientX, event.clientY, scale);
    }, { passive: false });
    view.pinch = 0;
  }

  document.addEventListener('keydown', event => {
    if (!gallery) return;
    if (event.key === ' ' && !gallery.video.hidden && !event.target.closest('button, .lb-seek')) {
      event.preventDefault();
      togglePlayback(gallery);
      return;
    }
    const keys = { Escape: () => close(), ArrowLeft: () => show(gallery, gallery.index - 1, -1), ArrowRight: () => show(gallery, gallery.index + 1, 1),
      Home: () => show(gallery, 0, -1), End: () => show(gallery, gallery.pictures.length - 1, 1) };
    if (!keys[event.key]) return;
    event.preventDefault();
    keys[event.key]();
  });
  window.addEventListener('popstate', () => { if (gallery) close(true); });
  // The picture on screen should always be the one that fits the window.
  window.addEventListener('resize', () => { if (gallery) resetZoom(gallery); });

  // Clicking (or pressing Enter on) an article picture opens the gallery.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const img = event.target instanceof Element ? event.target.closest('img') : null;
    if (!img || !isPicture(img)) return;
    const link = img.closest('a');
    // A picture that links to some other page keeps doing that.
    if (link && link.href && !/\.(jpe?g|png|gif|webp|avif|svg)(\?.*)?$/i.test(link.href)) return;
    event.preventDefault();
    open(img);
  });
  document.addEventListener('keydown', event => {
    if (gallery || (event.key !== 'Enter' && event.key !== ' ')) return;
    const img = event.target instanceof HTMLImageElement && isPicture(event.target) ? event.target : null;
    if (!img) return;
    event.preventDefault();
    open(img);
  });

  prepare();
  // Pictures that arrive later (a language switch, lazy content) get prepared too.
  new MutationObserver(() => prepare()).observe(document.body, { childList: true, subtree: true });
})();
