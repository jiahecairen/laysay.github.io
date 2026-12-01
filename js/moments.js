// Moments timeline: renders the first page that is embedded in the HTML, then fetches the
// next pages as the reader nears the bottom. Pictures open in the article gallery, one
// gallery per moment.
(() => {
  const box = document.getElementById('moments');
  if (!box) return;
  const list = box.querySelector('.moments-list');
  const status = box.querySelector('.moments-status');
  const sentinel = box.querySelector('.moments-sentinel');
  const root = document.documentElement;
  const zh = () => root.lang === 'zh-CN';
  const t = (en, cn) => (zh() ? cn : en);

  const pages = Number(box.dataset.pages) || 1;
  const base = box.dataset.src;
  let next = 2;
  let loading = false;
  let failed = false;
  let lastMonth = '';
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

  function dayLabel(moment) {
    const [y, m, d] = moment.date.split('-').map(Number);
    const day = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((today - day) / 86400000);
    if (diff === 0) return t('Today', '今天');
    if (diff === 1) return t('Yesterday', '昨天');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return zh() ? `${m}月${d}日` : `${months[m - 1]} ${d}`;
  }

  function monthHeading(moment) {
    const [y, m] = moment.date.split('-').map(Number);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return zh() ? `${y}年${m}月` : `${months[m - 1]} ${y}`;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function pictures(moment) {
    const count = moment.images.length;
    const grid = el('div', `moment-grid moment-grid-${count === 1 ? 'one' : count === 2 || count === 4 ? 'two' : 'three'}`);
    grid.dataset.gallery = '';
    moment.images.forEach((src, i) => {
      const cell = el('div', 'moment-cell');
      const img = new Image();
      img.src = src;
      img.alt = '';
      img.loading = i < 3 && !seen.size ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => cell.classList.add('is-loaded'), { once: true });
      img.addEventListener('error', () => { cell.classList.add('is-broken'); }, { once: true });
      if (img.complete && img.naturalWidth) cell.classList.add('is-loaded');
      cell.append(img);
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
    const month = moment.date.slice(0, 7);
    if (month !== lastMonth) {
      lastMonth = month;
      const heading = el('li', 'moments-month', monthHeading(moment));
      heading.dataset.month = month;
      list.append(heading);
    }
    const item = el('li', 'moment');
    const meta = el('div', 'moment-meta');
    meta.append(el('span', 'moment-day', dayLabel(moment)), el('time', 'moment-time', moment.clock));
    meta.lastChild.dateTime = `${moment.date}T${moment.clock}`;
    if (moment.place) meta.append(el('span', 'moment-place', moment.place));
    item.dataset.date = moment.date;
    item.append(meta);
    if (moment.text) item.append(body(moment));
    if (moment.images.length) item.append(pictures(moment));
    list.append(item);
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
