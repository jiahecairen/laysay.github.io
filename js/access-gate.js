// The password prompt (see scripts/access.js and the access block in _partial/head.pug).
// The head already decided, before drawing, what is locked in this browser:
//   html.lay-locked        the whole page is covered: ask now;
//   html.lay-site-locked   list entries under the site password are blurred;
//   html.lay-teaser-locked the moments are blurred: a click on them asks.
// Entries with their own password are blurred until that password is known (.lay-open lifts it).
(() => {
  const root = document.documentElement;
  const meta = document.getElementById('laysay-access');
  if (!meta || !window.__layOpen) return;
  const a = meta.dataset;
  const KEY = 'laysay-unlocked';
  const zh = () => root.lang === 'zh-CN';
  const text = () => zh()
    ? { title: '这里需要密码', hint: '输入密码后即可阅读，这台设备会记住它。', ph: '密码', go: '进入', bad: '密码不对，再试一次。',
        none: '全站密码还没有设置。用 ?unlock 链接即可解锁全站。', close: '关闭' }
    : { title: 'Password required', hint: 'Enter the password to read on. This device will remember it.', ph: 'Password', go: 'Enter',
        bad: 'That is not the password. Try again.', none: 'No site password is set yet. Open any page with ?unlock to unlock the site.', close: 'Close' };

  const hex = async value => {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('laysay:' + value));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  };
  const remember = hash => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (!list.includes(hash)) list.push(hash);
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch { /* still opens for this visit */ }
  };

  // Blur or show each listed entry by its own lock.
  function markEntries() {
    document.querySelectorAll('[data-lock]').forEach(el => el.classList.toggle('lay-open', window.__layOpen(el.dataset.lock)));
  }

  let open = null;
  // Ask for the password of `lock` ("own:<hash>", "site:<hash>" or "site:"). `dismissable`: a
  // prompt over a page that is still readable (the moments) can be closed again.
  function ask(lock, dismissable) {
    if (open) return;
    const t = text();
    const hash = lock.split(':')[1] || '';
    const gate = document.createElement('div');
    gate.className = 'lay-gate' + (dismissable ? ' is-overlay' : '');
    gate.innerHTML = `
      <form class="lay-gate-card" autocomplete="off">
        <div class="lay-gate-icon" aria-hidden="true"><i class="fa fa-lock"></i></div>
        <h1 class="lay-gate-title"></h1>
        <p class="lay-gate-hint"></p>
        <div class="lay-gate-row">
          <input type="password" class="lay-gate-input" required>
          <button type="submit" class="lay-gate-go"></button>
        </div>
        <p class="lay-gate-error" role="alert"></p>
      </form>`;
    gate.querySelector('.lay-gate-title').textContent = t.title;
    gate.querySelector('.lay-gate-hint').textContent = hash ? t.hint : t.none;
    const input = gate.querySelector('input');
    input.placeholder = t.ph;
    input.setAttribute('aria-label', t.ph);
    gate.querySelector('.lay-gate-go').textContent = t.go;
    const error = gate.querySelector('.lay-gate-error');
    const close = () => {
      open = null;
      gate.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).finished.then(() => gate.remove());
    };
    if (dismissable) {
      gate.addEventListener('click', event => { if (event.target === gate) close(); });
      gate.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    }
    gate.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      const tried = await hex(input.value);
      if (!hash || tried !== hash) {
        // The unlock key works in the box too.
        if (tried === a.master) {
          try { localStorage.setItem('laysay-master', '1'); localStorage.removeItem('laysay-force-lock'); } catch { /* this visit */ }
        } else {
          error.textContent = t.bad;
          input.select();
          gate.querySelector('.lay-gate-card').animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }],
            { duration: 300 });
          return;
        }
      } else {
        remember(hash);
      }
      window.__layEval();
      markEntries();
      root.classList.remove('lay-locked');
      close();
    });
    document.body.append(gate);
    open = gate;
    input.focus();
  }

  function start() {
    markEntries();
    if (root.classList.contains('lay-locked')) ask(a.lock, false);
    // No search while the site is locked (it would reveal the blurred titles).
    document.addEventListener('click', event => {
      if (root.classList.contains('lay-site-locked') && event.target.closest('#header-search-toggle, #header-search-popover')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    document.addEventListener('keydown', event => {
      if (root.classList.contains('lay-site-locked') && (event.key === '/' || (event.key === 'k' && (event.metaKey || event.ctrlKey))) && !/input|textarea/i.test(event.target.tagName)) {
        event.stopImmediatePropagation();
      }
    }, true);
    // The moments: no zooming or playing while locked; a click asks instead.
    document.addEventListener('click', event => {
      if (!root.classList.contains('lay-teaser-locked')) return;
      if (!event.target.closest('.moments-list .moment-main, .moments-list .moment-grid, .moments-list .moment-text-wrap')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      ask(a.teaser, true);
    }, true);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
