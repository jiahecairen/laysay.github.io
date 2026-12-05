// Obsidian-style force graph for /notes/. Loads d3 on demand and renders every
// .notes-graph element: --full shows everything, --local shows one note and its neighbours.
(function () {
  'use strict';
  const D3 = 'https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js';
  const COLORS = { learning: '#9ca3af', passed: '#3b82f6', mastered: '#8b5cf6' };
  const LABELS = {
    en: { learning: 'Learning', passed: 'Passed', mastered: 'Mastered', ghost: 'Not published', partly: ' (partly simulated)', unpublished: ' (not published yet)' },
    zh: { learning: '学习中', passed: '已通过', mastered: '已掌握', ghost: '未发布', partly: '（部分模拟）', unpublished: '（尚未发布）' },
  };
  // Follow the article's language button if there is one, else the site language.
  const lang = () => {
    const box = document.querySelector('.article-lang');
    const shown = box && box.dataset.show;
    return (shown || document.documentElement.lang) === 'zh-CN' ? 'zh' : 'en';
  };
  const name = d => lang() === 'zh' ? d.title_zh || d.title : d.title;
  const relabelers = [];
  const relabel = () => relabelers.forEach(f => f());

  function css() {
    if (document.getElementById('notes-graph-css')) return;
    const s = document.createElement('style');
    s.id = 'notes-graph-css';
    s.textContent = `
      .notes-graph{position:relative;width:100%;border:1px solid rgba(128,128,128,.25);border-radius:8px;margin:1.5em 0 .5em;overflow:hidden}
      .notes-graph--full{height:70vh;min-height:420px}
      .notes-graph--local{height:300px}
      .notes-graph svg{display:block;width:100%;height:100%;cursor:grab}
      .notes-graph text{fill:currentColor;font-size:12px;pointer-events:none;user-select:none}
      .notes-graph line{stroke:rgba(128,128,128,.35);stroke-width:1}
      .notes-graph .dim{opacity:.15}
      .notes-graph-legend{position:absolute;left:10px;bottom:8px;font-size:12px;opacity:.75}
      .notes-graph-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 4px 0 10px;vertical-align:-1px}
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
    svg.call(d3.zoom().scaleExtent([0.3, 4])
      .filter(e => (e.type !== 'wheel' || e.ctrlKey || e.metaKey) && !e.button)
      .on('zoom', e => root.attr('transform', e.transform)));

    const link = root.append('g').selectAll('line').data(links).join('line');
    const node = root.append('g').selectAll('g').data(nodes).join('g')
      .style('cursor', d => d.ghost ? 'default' : 'pointer');

    const r = d => d.ghost ? 4 : d.id === focus ? 9 : 6 + Math.min(adj.get(d.id).size, 6);
    node.append('circle')
      .attr('r', r)
      .attr('fill', d => d.ghost ? 'rgba(160,160,160,.5)' : COLORS[d.status] || COLORS.learning)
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
      .on('mouseleave', () => { node.classed('dim', false); link.classed('dim', false); });

    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(focus ? 80 : 90))
      .force('charge', d3.forceManyBody().strength(-260))
      .force('x', d3.forceX().strength(0.06))
      .force('y', d3.forceY().strength(0.06))
      .force('collide', d3.forceCollide().radius(d => r(d) + 18));

    node.call(d3.drag()
      .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));

    sim.on('tick', () => {
      link.attr('x1', d => d.source.x).attr('y1', d => d.source.y).attr('x2', d => d.target.x).attr('y2', d => d.target.y);
      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    if (!focus) {
      const legend = document.createElement('div');
      legend.className = 'notes-graph-legend';
      const fill = () => {
        const L = LABELS[lang()];
        legend.innerHTML = Object.keys(COLORS).map(k => `<i style="background:${COLORS[k]}"></i>${L[k]}`).join('') +
          `<i style="background:rgba(160,160,160,.5)"></i>${L.ghost}`;
      };
      fill();
      relabelers.push(fill);
      el.appendChild(legend);
    }
  }

  function init() {
    const els = document.querySelectorAll('.notes-graph:not([data-ready])');
    if (!els.length) return;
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
