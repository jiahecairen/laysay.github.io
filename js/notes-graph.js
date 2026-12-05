// Obsidian-style force graph for /notes/. Loads d3 on demand and renders every
// .notes-graph element: --full shows everything, --local shows one note and its neighbours.
(function () {
  'use strict';
  const D3 = 'https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js';
  const COLORS = { learning: '#f59e0b', passed: '#3b82f6', mastered: '#8b5cf6' };
  const LABELS = {
    en: { learning: 'Learning', passed: 'Passed', mastered: 'Mastered', ghost: 'Not learned', partly: ' (partly simulated)', unpublished: ' (not learned yet)' },
    zh: { learning: '学习中', passed: '已通过', mastered: '已掌握', ghost: '未学习', partly: '（部分模拟）', unpublished: '（还没学）' },
  };
  // Follow the article's language button if there is one, else the site language.
  const lang = () => {
    const box = document.querySelector('.article-title[data-show]') || document.querySelector('.article-lang');
    const shown = box && box.dataset.show;
    return (shown || document.documentElement.lang) === 'zh-CN' ? 'zh' : 'en';
  };
  const name = d => lang() === 'zh' ? d.title_zh || d.title : d.title;
  const relabelers = [];
  // Sidebar heading index: show the list for the language being read.
  const syncToc = () => {
    const tocs = document.querySelectorAll('[data-toc-lang]');
    if (tocs.length < 2) return;
    const want = lang() === 'zh' ? 'zh-CN' : 'en';
    tocs.forEach(t => { t.hidden = t.dataset.tocLang !== want; });
  };
  const relabel = () => { relabelers.forEach(f => f()); syncToc(); };

  function css() {
    if (document.getElementById('notes-graph-css')) return;
    const s = document.createElement('style');
    s.id = 'notes-graph-css';
    s.textContent = `
      .notes-graph{position:relative;width:100%;border:1px solid rgba(128,128,128,.25);border-radius:8px;margin:1.5em 0 .5em;overflow:hidden}
      .notes-graph--full{height:calc(100vh - 230px);min-height:480px;margin-top:0}
      .notes-graph--local{height:300px}
      .notes-graph svg{display:block;width:100%;height:100%;cursor:grab}
      .notes-graph text{fill:currentColor;font-size:12px;user-select:none}
      .notes-graph g.is-note text{cursor:pointer}
      .notes-graph g.is-note:hover text{text-decoration:underline}
      .notes-graph g.is-ghost text{pointer-events:none}
      .notes-graph line{stroke:rgba(128,128,128,.35);stroke-width:1}
      .notes-graph .dim{opacity:.15}
      .notes-graph-legend{position:absolute;left:8px;bottom:8px;font-size:12px;display:flex;flex-wrap:wrap;gap:2px}
      .notes-graph-legend button{border:0;background:none;color:inherit;font:inherit;padding:3px 6px;border-radius:6px;cursor:pointer;opacity:.8}
      .notes-graph-legend button:hover{background:rgba(128,128,128,.15)}
      .notes-graph-legend button.off{opacity:.35;text-decoration:line-through}
      .notes-graph-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:-1px}
      .notes-graph-bar{position:absolute;top:10px;right:10px;display:flex;gap:6px;align-items:center}
      .notes-graph-bar button{width:32px;height:32px;border:1px solid rgba(128,128,128,.3);border-radius:8px;background:rgba(255,255,255,.85);color:#444;cursor:pointer;font-size:14px}
      .notes-graph-bar button:hover{border-color:#3b82f6;color:#3b82f6}
      .notes-graph-bar button.on{color:#3b82f6}
      .ng-search{display:flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:1px solid rgba(128,128,128,.3);border-radius:8px;background:rgba(255,255,255,.85);color:#666}
      .ng-search input{border:0;outline:0;background:none;width:130px;font-size:13px;color:inherit}
      html.dark-mode .notes-graph-bar button,html.dark-mode .ng-search{background:rgba(30,30,30,.85);color:#ccc}
      .notes-graph .hit circle{stroke:#ef4444;stroke-width:3}
      @media (max-width:560px){.notes-graph-bar{left:8px;right:8px;top:8px;gap:5px}.notes-graph-bar button{flex:none;width:30px;height:30px;font-size:13px}.ng-search{flex:1 1 auto;min-width:0;height:30px;padding:0 8px}.ng-search input{width:100%;min-width:0}}
      .notes-graph:fullscreen{height:100vh!important;border-radius:0;margin:0}
      .notes-graph-more{text-align:right;font-size:.9em}
      .note-ghost{opacity:.6;border-bottom:1px dashed currentColor}
    `;
    document.head.appendChild(s);
  }

  function loadD3() {
    if (window.d3) return Promise.resolve(window.d3);
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = D3; s.onload = () => ok(window.d3); s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  function subgraph(data, focus) {
    const keep = new Set([focus]);
    data.links.forEach(l => {
      if (l.source === focus) keep.add(l.target);
      if (l.target === focus) keep.add(l.source);
    });
    return {
      nodes: data.nodes.filter(n => keep.has(n.id)),
      links: data.links.filter(l => keep.has(l.source) && keep.has(l.target)),
    };
  }

  function render(d3, el, all) {
    const focus = el.dataset.focus;
    const g0 = focus ? subgraph(all, focus) : all;
    const nodes = g0.nodes.map(n => Object.assign({}, n));
    const links = g0.links.map(l => Object.assign({}, l));
    const w = el.clientWidth, h = el.clientHeight;

    const adj = new Map(nodes.map(n => [n.id, new Set([n.id])]));
    links.forEach(l => { adj.get(l.source).add(l.target); adj.get(l.target).add(l.source); });

    const svg = d3.select(el).append('svg').attr('viewBox', [-w / 2, -h / 2, w, h]);
    const root = svg.append('g');
    // Plain wheel scrolls the page; pinch (ctrlKey) or ⌘/Ctrl+wheel zooms; drag pans.
    const zoom = d3.zoom().scaleExtent([0.2, 4])
      .filter(e => (e.type !== 'wheel' || e.ctrlKey || e.metaKey) && !e.button)
      .on('zoom', e => root.attr('transform', e.transform));
    svg.call(zoom).on('dblclick.zoom', null);

    const link = root.append('g').selectAll('line').data(links).join('line');
    const node = root.append('g').selectAll('g').data(nodes).join('g')
      .attr('class', d => d.ghost ? 'is-ghost' : 'is-note')
      .style('cursor', d => d.ghost ? 'default' : 'pointer');

    // Rough label width (CJK ≈ 12px, Latin ≈ 7px) so long titles don't overlap.
    const labelWidth = d => [...String(name(d) || '')].reduce((n, c) => n + (/[\u2e80-\uffff]/.test(c) ? 12 : 7), 0);
    const r = d => d.ghost ? 4 : d.id === focus ? 9 : 6 + Math.min(adj.get(d.id).size, 6);
    node.append('circle')
      .attr('r', r)
      .attr('fill', d => d.ghost ? 'transparent' : COLORS[d.status] || COLORS.learning)
      .attr('stroke', d => d.ghost ? 'rgba(150,150,150,.8)' : null)
      .attr('stroke-width', d => d.ghost ? 1.5 : null)
      ;
    const text = node.append('text').attr('text-anchor', 'middle').attr('dy', d => r(d) + 14);
    const tip = node.append('title');
    const label = () => {
      const L = LABELS[lang()];
      text.text(name);
      tip.text(d => d.ghost ? name(d) + L.unpublished : name(d) + ' · ' + (L[d.status] || d.status));
    };
    label();
    relabelers.push(label);

    node.on('click', (e, d) => { if (!d.ghost && d.id !== focus) location.href = d.url; })
      .on('mouseenter', (e, d) => {
        const near = adj.get(d.id);
        node.classed('dim', n => !near.has(n.id));
        link.classed('dim', l => l.source.id !== d.id && l.target.id !== d.id);
      })
      .on('mouseleave', () => restore());
    let restore = () => { node.classed('dim', false); link.classed('dim', false); };

    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(focus ? 90 : 130))
      .force('charge', d3.forceManyBody().strength(focus ? -260 : -420))
      .force('x', d3.forceX().strength(0.06))
      .force('y', d3.forceY().strength(0.06))
      .force('collide', d3.forceCollide().radius(d => Math.max(r(d) + 26, labelWidth(d) / 2 + 8)).strength(0.9));

    node.call(d3.drag().clickDistance(4)
      .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));

    const draw = () => {
      link.attr('x1', d => d.source.x).attr('y1', d => d.source.y).attr('x2', d => d.target.x).attr('y2', d => d.target.y);
      node.attr('transform', d => `translate(${d.x},${d.y})`);
    };
    // Settle the layout before showing it (no spinning start), then frame it once.
    sim.stop();
    for (let i = 0, n = Math.ceil(Math.log(sim.alphaMin()) / Math.log(1 - sim.alphaDecay())); i < n; i++) sim.tick();
    draw();
    sim.on('tick', draw);

    // view.visible / view.labelShown are replaced by the toolbar's filters on the full graph.
    const view = { visible: () => true, labelShown: () => true, top: focus ? 12 : 56, bottom: focus ? 12 : 40 };
    function fit(duration = 0) {
      const vis = nodes.filter(view.visible);
      if (!vis.length) return;
      const half = d => (view.labelShown(d) ? labelWidth(d) / 2 : 10) + 16;
      const x0 = d3.min(vis, d => d.x - half(d)), x1 = d3.max(vis, d => d.x + half(d));
      const y0 = d3.min(vis, d => d.y - r(d)) - 12, y1 = d3.max(vis, d => d.y + r(d)) + 26;
      const k = Math.min(1.6, w / (x1 - x0), (h - view.top - view.bottom) / (y1 - y0));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const t = d3.zoomIdentity.translate(-cx * k, -cy * k + (view.top - view.bottom) / 2).scale(k);
      (duration ? svg.transition().duration(duration) : svg).call(zoom.transform, t);
    }
    fit();

    if (!focus) toolbar(d3, el, { svg, zoom, node, link, text, nodes, fit, view, setRestore: f => { restore = f; } });
  }

  // Full graph controls: search, zoom, show all, labels, status filters (legend), fullscreen.
  const UI = {
    en: { search: 'Search notes…', zin: 'Zoom in', zout: 'Zoom out', all: 'Show all (reset view and filters)',
          labels: 'Show / hide labels', full: 'Full screen', filter: 'Click to show / hide' },
    zh: { search: '搜索笔记…', zin: '放大', zout: '缩小', all: '显示全部（重置视图和筛选）',
          labels: '显示 / 隐藏标签', full: '全屏', filter: '点击显示 / 隐藏' },
  };

  function toolbar(d3, el, g) {
    const { svg, zoom, node, link, text, nodes, fit } = g;
    const hidden = new Set();          // statuses (and 'ghost') filtered out via the legend
    let showLabels = true, query = '';
    const key = d => d.ghost ? 'ghost' : d.status || 'learning';
    const visible = d => !hidden.has(key(d));
    const matches = d => query && [d.title, d.title_zh].some(t => String(t || '').toLowerCase().includes(query));

    function apply() {
      node.style('display', d => visible(d) ? null : 'none');
      link.style('display', l => visible(l.source) && visible(l.target) ? null : 'none');
      text.style('display', d => showLabels || matches(d) ? null : 'none');
      highlight();
    }
    function highlight() {
      if (!query) { node.classed('dim', false); link.classed('dim', false); node.classed('hit', false); return; }
      node.classed('dim', d => !matches(d)).classed('hit', d => matches(d));
      link.classed('dim', true);
    }
    g.setRestore(highlight);
    g.view.visible = visible;
    g.view.labelShown = d => showLabels || matches(d);
    function focusOn(d) {
      const k = 1.6;
      svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity.translate(-d.x * k, -d.y * k).scale(k));
    }

    const bar = document.createElement('div');
    bar.className = 'notes-graph-bar';
    bar.innerHTML = `
      <label class="ng-search"><i class="fa fa-search" aria-hidden="true"></i><input type="search"></label>
      <button type="button" data-act="zin"><i class="fa fa-plus"></i></button>
      <button type="button" data-act="zout"><i class="fa fa-minus"></i></button>
      <button type="button" data-act="all"><i class="fa fa-arrows-alt"></i></button>
      <button type="button" data-act="labels" class="on"><i class="fa fa-font"></i></button>
      <button type="button" data-act="full"><i class="fa fa-expand"></i></button>`;
    el.appendChild(bar);
    const input = bar.querySelector('input');
    input.addEventListener('input', () => { query = input.value.trim().toLowerCase(); apply(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') { input.value = ''; query = ''; apply(); }
      if (e.key !== 'Enter') return;
      const hit = nodes.find(d => visible(d) && matches(d));
      if (hit) focusOn(hit);
    });
    bar.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'zin') svg.transition().duration(250).call(zoom.scaleBy, 1.4);
      if (act === 'zout') svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.4);
      if (act === 'all') {
        hidden.clear(); query = ''; input.value = ''; showLabels = true;
        bar.querySelector('[data-act=labels]').classList.add('on');
        apply(); fillLegend(); fit(500);
      }
      if (act === 'labels') { showLabels = !showLabels; b.classList.toggle('on', showLabels); apply(); }
      if (act === 'full') {
        if (document.fullscreenElement) document.exitFullscreen();
        else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      }
    });
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === el;
      el.style.background = on ? getComputedStyle(document.body).backgroundColor : '';
      bar.querySelector('[data-act=full] i').className = 'fa ' + (on ? 'fa-compress' : 'fa-expand');
      setTimeout(() => fit(300), 150);
    });

    // Legend doubles as the status filter.
    const legend = document.createElement('div');
    legend.className = 'notes-graph-legend';
    const keys = [...Object.keys(COLORS), 'ghost'];
    function fillLegend() {
      const L = LABELS[lang()];
      legend.innerHTML = keys.map(k => `<button type="button" data-key="${k}" class="${hidden.has(k) ? 'off' : ''}" title="${UI[lang()].filter}">` +
        `<i style="${k === 'ghost' ? 'box-sizing:border-box;border:1.5px solid rgba(150,150,150,.8);background:transparent' : 'background:' + COLORS[k]}"></i>${L[k]}</button>`).join('');
    }
    legend.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const k = b.dataset.key;
      hidden.has(k) ? hidden.delete(k) : hidden.add(k);
      fillLegend(); apply();
    });
    el.appendChild(legend);

    function labelUI() {
      const U = UI[lang()];
      input.placeholder = U.search;
      input.setAttribute('aria-label', U.search);
      bar.querySelectorAll('button').forEach(b => { b.title = U[b.dataset.act]; b.setAttribute('aria-label', U[b.dataset.act]); });
      fillLegend();
    }
    labelUI();
    relabelers.push(labelUI);
  }

  function init() {
    syncToc();
    document.querySelectorAll('.article-title').forEach(t =>
      new MutationObserver(relabel).observe(t, { attributes: true, attributeFilter: ['data-show'] }));
    const els = document.querySelectorAll('.notes-graph:not([data-ready])');
    if (!els.length) { new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); return; }
    css();
    els.forEach(el => el.setAttribute('data-ready', ''));
    Promise.all([loadD3(), fetch('/notes/graph.json').then(r => r.json())])
      .then(([d3, data]) => els.forEach(el => render(d3, el, data)))
      .catch(err => els.forEach(el => { el.textContent = 'Graph failed to load / 图谱加载失败: ' + err; }));
    new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.querySelectorAll('.article-lang').forEach(box =>
      new MutationObserver(relabel).observe(box, { attributes: true, attributeFilter: ['data-show'] }));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
