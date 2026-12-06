// Animated lesson pages on a note: each iframe follows the site's language and dark mode,
// and grows to the height its page reports (so there is no inner scrollbar, on phones too).
(function () {
  'use strict';
  // Lesson story: take the page's real background and text colours (every moon palette), so the
  // paper and ink bubbles always match the page.
  const chats = [...document.querySelectorAll('.lesson-chat')];
  const paint = () => {
    const box = document.querySelector('.post-content') || document.body;
    let bg = getComputedStyle(document.body).backgroundColor;
    if (/rgba\(.*,\s*0\)$|transparent/.test(bg)) bg = getComputedStyle(document.documentElement).backgroundColor;
    const fg = getComputedStyle(box).color;
    chats.forEach(c => {
      if (!/rgba\(.*,\s*0\)$|transparent/.test(bg)) c.style.setProperty('--lc-bg', bg);
      c.style.setProperty('--lc-fg', fg);
    });
  };
  if (chats.length) {
    paint();
    new MutationObserver(() => requestAnimationFrame(paint)).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  }
  // Lesson story: messages and cards rise in as they come into view.
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Start a little before an item reaches the screen, so fast scrolling never shows a blank
    // stretch; anything already above the screen (after a jump from the contents) just shows.
    const seen = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting || e.boundingClientRect.bottom < 0) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
    }), { rootMargin: '0px 0px 20% 0px' });
    document.querySelectorAll('.lesson-chat').forEach(chat => {
      chat.classList.add('lc-animate');
      chat.querySelectorAll('.lc-msg, .lc-card, .lc-visual').forEach(el => seen.observe(el));
    });
  }
  const frames = [...document.querySelectorAll('.note-visual-frame')];
  if (!frames.length) return;
  const lang = () => {
    const box = document.querySelector('.article-title[data-show]') || document.querySelector('.article-lang');
    const shown = box && box.dataset.show;
    return (shown || document.documentElement.lang) === 'zh-CN' ? 'zh' : 'en';
  };
  const dark = () => document.documentElement.classList.contains('dark-mode');
  // The site's own colours (every palette, light or dark), so the frames blend into the page.
  const colours = () => {
    const box = document.querySelector('.post-content') || document.body;
    let bg = getComputedStyle(document.body).backgroundColor;
    if (/rgba\(.*,\s*0\)$|transparent/.test(bg)) bg = getComputedStyle(document.documentElement).backgroundColor;
    return { bg: /rgba\(.*,\s*0\)$|transparent/.test(bg) ? '' : bg, fg: getComputedStyle(box).color };
  };
  const send = f => f.contentWindow && f.contentWindow.postMessage({ type: 'tutor-visual-set', lang: lang(), dark: dark(), ...colours() }, '*');
  const sendAll = () => frames.forEach(send);
  frames.forEach(f => f.addEventListener('load', () => send(f)));
  window.addEventListener('message', e => {
    const f = frames.find(x => x.contentWindow === e.source);
    if (!f || !e.data) return;
    if (e.data.type === 'tutor-visual-ready') send(f);
    if (e.data.type === 'tutor-visual-height' && e.data.h > 0) f.style.height = Math.min(Math.ceil(e.data.h), 6000) + 'px';
  });
  new MutationObserver(sendAll).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'lang'] });
  document.querySelectorAll('.article-title, .article-lang').forEach(t =>
    new MutationObserver(sendAll).observe(t, { attributes: true, attributeFilter: ['data-show'] }));
})();
