(() => {
  const form = document.getElementById('bilingual-search');
  if (!form) return;

  const input = form.elements.q;
  const results = document.getElementById('bilingual-search-results');
  const root = document.documentElement;
  const searchWidget = document.querySelector('.header-search');
  const searchToggle = document.getElementById('header-search-toggle');
  const searchPopover = document.getElementById('header-search-popover');
  let index;
  let pending;

  function setSearchOpen(open) {
    if (!searchWidget || !searchToggle || !searchPopover) return;
    searchWidget.classList.toggle('is-open', open);
    searchToggle.setAttribute('aria-expanded', String(open));
    searchPopover.setAttribute('aria-hidden', String(!open));
    if (open) {
      fitToView();
      requestAnimationFrame(() => input.focus());
    }
  }

  // On phones the keyboard covers the bottom of the page; keep the results above it.
  function fitToView() {
    if (window.visualViewport) root.style.setProperty('--search-view', `${Math.round(window.visualViewport.height)}px`);
  }
  window.visualViewport?.addEventListener('resize', fitToView);

  searchToggle?.addEventListener('click', () => {
    setSearchOpen(!searchWidget.classList.contains('is-open'));
  });

  document.addEventListener('click', event => {
    if (searchWidget?.classList.contains('is-open') && !searchWidget.contains(event.target)) {
      setSearchOpen(false);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && searchWidget?.classList.contains('is-open')) {
      setSearchOpen(false);
      searchToggle.focus();
    }
  });

  function loadIndex() {
    if (!pending) {
      pending = fetch(form.dataset.index).then(response => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json();
      }).then(posts => { index = posts; }).finally(() => { pending = null; });
    }
    return pending;
  }

  function excerpt(text, words) {
    const lower = text.toLowerCase();
    const at = words.map(word => lower.indexOf(word)).filter(i => i >= 0).sort((a, b) => a - b)[0];
    if (at === undefined) return text.slice(0, 80);
    const from = Math.max(0, at - 18);
    return `${from ? '…' : ''}${text.slice(from, from + 80)}`;
  }

  function highlight(text, words) {
    const lower = text.toLowerCase();
    const ranges = [];
    for (const word of words) {
      for (let i = lower.indexOf(word); i >= 0 && word; i = lower.indexOf(word, i + word.length)) ranges.push([i, i + word.length]);
    }
    ranges.sort((a, b) => a[0] - b[0]);
    const nodes = [];
    let cursor = 0;
    for (const [from, to] of ranges) {
      if (from < cursor) continue;
      if (from > cursor) nodes.push(text.slice(cursor, from));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(from, to);
      nodes.push(mark);
      cursor = to;
    }
    nodes.push(text.slice(cursor));
    return nodes;
  }

  async function render() {
    const query = input.value.trim().toLowerCase();
    results.replaceChildren();
    if (!query) return;
    const chinese = root.lang === 'zh-CN';
    const language = chinese ? 'zh' : 'en';
    try {
      if (!index) await loadIndex();
      if (query !== input.value.trim().toLowerCase() || chinese !== (root.lang === 'zh-CN')) return;
      const words = query.split(/\s+/);
      const matches = index.filter(({ en, zh, tags = [], categories = [] }) => {
        const text = `${en.title} ${en.text} ${zh.title} ${zh.text} ${tags.join(' ')} ${categories.join(' ')}`.toLowerCase();
        return words.every(word => text.includes(word));
      }).slice(0, 10);
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'search-empty';
        empty.textContent = chinese ? '没有找到相关文章' : 'No matching posts';
        results.replaceChildren(empty);
        return;
      }
      const status = document.createElement('p');
      status.className = 'search-status';
      status.textContent = chinese ? `找到 ${matches.length} 篇文章` : `${matches.length} post${matches.length > 1 ? 's' : ''}`;
      const list = document.createElement('ul');
      for (const item of matches) {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = new URL(item.path, new URL('.', new URL(form.dataset.index, location.href)));
        const title = document.createElement('span');
        title.className = 'search-hit-title';
        title.append(...highlight(item[language].title, words));
        link.append(title);
        const chips = [
          ...(item.categories || []).map(name => [name, 'is-category']),
          ...(item.tags || []).map(name => [`#${name}`, ''])
        ];
        if (chips.length) {
          const meta = document.createElement('span');
          meta.className = 'search-hit-meta';
          for (const [name, kind] of chips) {
            const chip = document.createElement('span');
            chip.className = `search-hit-chip ${kind}`.trim();
            chip.append(...highlight(name, words));
            meta.append(chip);
          }
          link.append(meta);
        }
        const other = language === 'zh' ? 'en' : 'zh';
        const source = [item[language].text, item[other].text].find(text => text && words.some(word => text.toLowerCase().includes(word))) || item[language].text || '';
        const snippet = excerpt(source, words);
        if (snippet) {
          const body = document.createElement('span');
          body.className = 'search-hit-excerpt';
          body.append(...highlight(snippet, words));
          link.append(body);
        }
        li.append(link);
        list.append(li);
      }
      results.replaceChildren(status, list);
    } catch {
      if (query === input.value.trim().toLowerCase()) {
        results.textContent = root.lang === 'zh-CN' ? '暂时无法加载搜索。' : 'Search is temporarily unavailable.';
      }
    }
  }

  input.addEventListener('input', render);
  form.addEventListener('submit', event => {
    event.preventDefault();
    render();
  });
  new MutationObserver(render).observe(root, { attributeFilter: ['lang'] });
})();
