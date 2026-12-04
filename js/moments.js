// Moments timeline: renders the first page that is embedded in the HTML, then fetches the
// next pages as the reader nears the bottom. Pictures open in the article gallery, one
// gallery per moment.
(() => {
  const box = document.getElementById('moments');
  if (!box) return;
  const list = box.querySelector('.moments-list');
  const status = box.querySelector('.moments-status');
  const sentinel = box.querySelector('.moments-sentinel');
  // One gallery for the whole timeline: swiping past the last picture of a moment goes on to
  // the next moment.
  list.dataset.gallery = '';
  const root = document.documentElement;
  const zh = () => root.lang === 'zh-CN';
  const t = (en, cn) => (zh() ? cn : en);

  const pages = Number(box.dataset.pages) || 1;
  const base = box.dataset.src;
  let next = 2;
  let loading = false;
  let failed = false;
  let lastDate = '';
  let lastYear = '';
  let yearList = list;
  const seen = new Set();

  const MORE_LINES = 6;
  const urlPattern = /(https?:\/\/[^\s<>"'，。！？、）)]+)/g;

  function linkify(parent, text) {
    text.split(urlPattern).forEach((part, i) => {
      if (i % 2 === 1) {
        const a = document.createElement('a');
        a.href = part;
        a.textContent = part;
        a.rel = 'noopener noreferrer nofollow';
        a.target = '_blank';
        parent.append(a);
      } else if (part) parent.append(document.createTextNode(part));
    });
  }

  function dateColumn(moment) {
    const [y, m, d] = moment.date.split('-').map(Number);
    const now = new Date();
    const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
    const cell = el('div', 'moment-date');
    if (diff === 0 || diff === 1) {
      cell.append(el('span', 'moment-date-word', diff === 0 ? t('Today', '今天') : t('Yesterday', '昨天')));
    } else {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      cell.append(el('span', 'moment-date-day', String(d).padStart(2, '0')), el('span', 'moment-date-month', zh() ? `${m}月` : months[m - 1]));
    }
    return cell;
  }

  // One collapsible section per year, like the year picker of a photo album.
  function yearSection(year) {
    const section = el('li', 'moments-year');
    const head = el('button', 'moments-year-head');
    head.type = 'button';
    head.append(el('span', 'moments-year-label', zh() ? `${year}年` : String(year)), el('span', 'moments-year-chevron'));
    head.setAttribute('aria-expanded', 'true');
    const inner = el('ol', 'moments-year-list');
    head.addEventListener('click', () => {
      const open = head.getAttribute('aria-expanded') !== 'true';
      head.setAttribute('aria-expanded', String(open));
      section.classList.toggle('is-collapsed', !open);
      inner.hidden = !open;
    });
    section.append(head, inner);
    section.dataset.year = year;
    list.append(section);
    return inner;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  // The picture grid. A video is the first cell (its poster with a play badge); like the pictures
  // it opens in the gallery, which plays it.
  function pictures(moment) {
    const items = [];
    const clips = moment.videos || [];
    clips.forEach(video => items.push({ src: video.poster, video }));
    moment.images.forEach(item => items.push(typeof item === 'string' ? { src: item } : item));
    const count = items.length;
    const grid = el('div', `moment-grid moment-grid-${count === 1 ? 'one' : count === 2 || count === 4 ? 'two' : 'three'}`);
    // A lone video keeps its own shape (within limits) instead of the portrait crop of a lone picture.
    const lone = count === 1 ? clips[0] : null;
    if (lone && lone.width && lone.height) {
      const ratio = Math.min(1.78, Math.max(0.56, lone.width / lone.height));
      grid.style.setProperty('--ratio', ratio.toFixed(4));
      grid.classList.add(ratio < 1 ? 'is-tall' : 'is-wide');
    }
    items.forEach((item, i) => {
      const cell = el('div', 'moment-cell');
      const img = new Image();
      img.src = item.src || '';
      img.alt = '';
      // The gallery shows the words of the moment over the picture.
      if (moment.text) img.dataset.caption = moment.text;
      if (item.video) {
        img.dataset.video = item.video.src;
        if (item.video.width && item.video.height) img.dataset.ratio = (item.video.width / item.video.height).toFixed(4);
        cell.classList.add('is-video');
        cell.append(el('span', 'moment-video-icon'));
      }
      // Crop the square thumbnail around the subject the author marked (left% top%).
      if (item.focus) img.style.objectPosition = item.focus;
      img.loading = i < 3 && !seen.size ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => cell.classList.add('is-loaded'), { once: true });
      img.addEventListener('error', () => { cell.classList.add('is-broken'); }, { once: true });
      if (img.complete && img.naturalWidth) cell.classList.add('is-loaded');
      cell.prepend(img);
      grid.append(cell);
    });
    return grid;
  }

  function body(moment) {
    const wrap = el('div', 'moment-text-wrap');
    const text = el('p', 'moment-text');
    linkify(text, moment.text);
    wrap.append(text);
    // Long text is folded; the button appears only if the text really is taller than the fold.
    requestAnimationFrame(() => {
      if (!wrap.isConnected) return;
      const lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 24;
      if (text.scrollHeight <= lineHeight * (MORE_LINES + 1)) { text.classList.add('is-open'); return; }
      const toggle = el('button', 'moment-more');
      toggle.type = 'button';
      const sync = open => {
        text.classList.toggle('is-open', open);
        toggle.textContent = open ? t('Show less', '收起') : t('Show more', '展开');
        toggle.setAttribute('aria-expanded', String(open));
      };
      toggle.addEventListener('click', () => sync(!text.classList.contains('is-open')));
      sync(false);
      wrap.append(toggle);
    });
    return wrap;
  }

  function render(moment) {
    if (seen.has(moment.id)) return;
    seen.add(moment.id);
    const year = moment.date.slice(0, 4);
    if (year !== lastYear) {
      lastYear = year;
      lastDate = '';
      yearList = yearSection(year);
    }
    const item = el('li', 'moment');
    item.dataset.date = moment.date;
    // The date shows once per day; later moments of the same day line up under it.
    const side = moment.date === lastDate ? el('div', 'moment-date is-repeat') : dateColumn(moment);
    lastDate = moment.date;
    const main = el('div', 'moment-main');
    const hasPictures = moment.images.length > 0 || (moment.videos || []).length > 0;
    if (moment.text) {
      const text = body(moment);
      text.classList.toggle('is-bare', !hasPictures);
      main.append(text);
    }
    if (hasPictures) main.append(pictures(moment));
    const meta = el('div', 'moment-meta');
    const time = el('time', 'moment-time', moment.clock);
    time.dateTime = `${moment.date}T${moment.clock}`;
    meta.append(time);
    if (moment.place) meta.append(el('span', 'moment-place', moment.place));
    main.append(meta);
    item.append(side, main);
    yearList.append(item);
  }

  function say(message, retry) {
    status.textContent = '';
    if (message) status.append(document.createTextNode(message));
    if (retry) {
      const button = el('button', 'moments-retry', t('Try again', '重试'));
      button.type = 'button';
      button.addEventListener('click', () => { failed = false; load(); });
      status.append(' ', button);
    }
    status.classList.toggle('is-loading', message === '…');
  }

  function finish() {
    observer.disconnect();
    say(t('That is everything.', '已经到底了'));
    status.classList.add('is-end');
  }

  async function load() {
    if (loading || failed) return;
    if (next > pages) { finish(); return; }
    loading = true;
    say('…');
    try {
      const response = await fetch(`${base}${next}.json`, { cache: 'no-cache' });
      if (!response.ok) throw new Error(response.status);
      const data = await response.json();
      data.items.forEach(render);
      next += 1;
      say('');
    } catch (error) {
      failed = true;
      say(t('Could not load more.', '加载失败'), true);
    } finally {
      loading = false;
    }
    if (next > pages) finish();
    else if (!failed && sentinel.getBoundingClientRect().top < window.innerHeight + 600) load();
  }

  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) load();
  }, { rootMargin: '0px 0px 700px 0px' });

  // Once a year heading has scrolled away, the bare year stays at the top left, turned a quarter.
  // It fades out while the next heading passes that spot and comes back with the new year.
  const pin = el('div', 'moments-pin');
  pin.setAttribute('aria-hidden', 'true');
  document.body.append(pin);
  const header = document.getElementById('header');
  let queued = false;

  function updatePin() {
    queued = false;
    const top = Math.max(0, header ? header.getBoundingClientRect().bottom : 0) + 12;
    pin.style.top = `${top}px`;
    // Right beside the timeline, not at the far edge of a wide window.
    pin.style.left = `${Math.max(3, box.getBoundingClientRect().left - pin.offsetWidth - 6)}px`;
    const bottom = top + pin.offsetHeight;
    let current = null;
    let meeting = false;
    for (const section of list.querySelectorAll('.moments-year')) {
      const head = section.firstElementChild.getBoundingClientRect();
      if (head.bottom <= top) current = section;
      else {
        meeting = head.top < bottom + 12;
        break;
      }
    }
    // The old number keeps its text while it fades out.
    const show = Boolean(current) && !meeting && current.getBoundingClientRect().bottom > bottom;
    if (show) pin.textContent = current.dataset.year;
    pin.classList.toggle('is-shown', show);
  }

  function queuePin() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(updatePin);
  }

  addEventListener('scroll', queuePin, { passive: true });
  addEventListener('resize', queuePin);
  // Loading more, folding a year or opening long text all change where the headings are.
  new ResizeObserver(queuePin).observe(box);
  // Give the empty label a height before the first measurement.
  pin.textContent = '0000';

  try {
    const first = JSON.parse(document.getElementById('moments-first').textContent);
    first.items.forEach(render);
  } catch (error) {
    say(t('Could not read the moments.', '无法读取内容'));
    return;
  }
  if (pages <= 1) finish();
  else observer.observe(sentinel);
})();
