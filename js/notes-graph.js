// Obsidian-style force graph for /notes/. Loads d3 on demand and renders every
// .notes-graph element: --full shows everything, --local shows one note and its neighbours.
(function () {
  'use strict';
  const D3 = 'https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js';
  const LABELS = {
    en: { learned: 'Learned', learning: 'Learning', ghost: 'Not learned', notes: ' notes', unpublished: ' (not learned yet)',
          details: 'Graph details', basics: 'Overview', notesN: 'Notes', subjects: 'Subjects', links: 'Links', updated: 'Last updated', states: 'Status' },
    zh: { learned: '学过', learning: '学习中', ghost: '未学习', notes: ' 篇', unpublished: '（还没学）',
          details: '图谱详情', basics: '基础信息', notesN: '笔记', subjects: '门类', links: '关联', updated: '最近更新', states: '状态' },
  };
  // Follow the article's language button if there is one, else the site language.
  const lang = () => {
    const box = document.querySelector('.article-title[data-show]') || document.querySelector('.article-lang');
    const shown = box && box.dataset.show;
    return (shown || document.documentElement.lang) === 'zh-CN' ? 'zh' : 'en';
  };
  // Labels show only the skill; the subject is written once on its region.
  const name = d => lang() === 'zh' ? d.short_zh || d.title_zh || d.title : d.short || d.title;
  const full = d => lang() === 'zh' ? d.title_zh || d.title : d.title;
  const subjectName = s => lang() === 'zh' ? s.zh : s.en;
  const REGION = ['#14b8a6', '#ec4899', '#22c55e', '#0ea5e9', '#f97316', '#64748b'];
  // Subjects in a fixed order (most notes first) so a subject keeps its colour on every page.
  function subjects(data) {
    const m = new Map();
    data.nodes.forEach(n => {
      if (!n.subject) return;
      const s = m.get(n.subject) || { zh: n.subject, en: n.subject_en || n.subject, n: 0 };
      if (!n.ghost) s.n++;
      m.set(n.subject, s);
    });
    const list = [...m.values()].sort((a, b) => b.n - a.n || a.zh.localeCompare(b.zh, 'zh-CN'));
    list.forEach((s, i) => { s.color = REGION[i % REGION.length]; });
    return new Map(list.map(s => [s.zh, s]));
  }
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
      .notes-graph .ng-title{position:absolute;top:14px;left:20px;margin:0;padding:0;border:0;z-index:1;font-size:26px;font-weight:200;letter-spacing:.42em;line-height:1.2;font-family:"PingFang SC","Noto Sans SC","Helvetica Neue",sans-serif;opacity:.3;pointer-events:none;user-select:none;-webkit-user-select:none}
      .notes-graph{container-type:inline-size}
      html:not(:lang(zh)) .notes-graph .ng-title{font-size:24px;line-height:1.12;letter-spacing:.2em;font-weight:200;text-transform:uppercase;width:min-content}
      .notes-graph .ng-title *{font:inherit;letter-spacing:inherit;text-transform:inherit}
      .notes-graph .ng-title{transition:opacity .6s ease}
      .notes-graph.is-covered .ng-title{opacity:0;transition:none}
      .notes-graph,.notes-graph input,.notes-graph button{font-family:"PingFang SC","Noto Sans SC","Helvetica Neue",Helvetica,Arial,sans-serif}
      .notes-graph.is-busy .ng-title{opacity:0}
      .notes-graph .ng-title::after{content:"";display:block;width:34px;height:2px;margin-top:8px;background:currentColor;opacity:.6}
      .notes-graph g.is-hub text{font-size:13px;font-weight:600;letter-spacing:.03em}
      .notes-graph g.is-focus text{font-weight:700}
      .notes-graph line.spoke{stroke-opacity:.45}
      .notes-graph line.cross{stroke-dasharray:4 3}
      .ng-panel{position:absolute;top:52px;right:10px;width:230px;max-height:calc(100% - 100px);overflow:auto;box-sizing:border-box;padding:12px 14px;border:1px solid rgba(128,128,128,.25);border-radius:10px;background:rgba(255,255,255,.92);backdrop-filter:blur(6px);font-size:13px;line-height:1.5;box-shadow:0 4px 18px rgba(0,0,0,.06)}
      .ng-panel[hidden]{display:none}
      html.dark-mode .ng-panel{background:rgba(30,30,30,.92)}
      .ng-panel-head{display:flex;justify-content:space-between;align-items:center;font-size:15px}
      .ng-panel-head button{border:0;background:none;color:inherit;font-size:18px;line-height:1;cursor:pointer;opacity:.55;padding:0 2px}
      .ng-panel h4{margin:12px 0 6px;padding:0;border:0;font-size:13px;font-weight:600}
      .ng-panel h4 span{opacity:.5;font-weight:normal}
      .ng-panel dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;margin:0}
      .ng-panel dt{opacity:.55;font-weight:normal;margin:0}
      .ng-panel dd{margin:0}
      .ng-chips{display:flex;flex-wrap:wrap;gap:6px}
      .ng-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--c,rgba(128,128,128,.35));border-radius:999px;background:none;color:inherit;font:inherit;font-size:12px;padding:2px 9px;cursor:pointer}
      .ng-chip i{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--c)}
      .ng-chip span{opacity:.6}
      .ng-chip.on{background:var(--c);border-color:var(--c);color:#fff}
      .ng-chip.on i{background:#fff}
      .ng-chip.on span{opacity:.85}
      .ng-chip.off{opacity:.4;text-decoration:line-through}
      @media (max-width:560px){.ng-panel{top:auto;bottom:36px;left:8px;right:8px;width:auto;max-height:45%}.notes-graph-bar [data-act=zin],.notes-graph-bar [data-act=zout]{display:none}}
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

  // ---- Subjects start as one big node; clicking one opens its skills around it. ----
  // Colour = subject. Solid = learned (passed or mastered), coloured ring = learning,
  // grey ring = not learned yet.
  const learned = d => d.status === 'passed' || d.status === 'mastered';
  const stateOf = d => d.ghost ? 'ghost' : learned(d) ? 'learned' : 'learning';
  const STATES = ['learned', 'learning', 'ghost'];
  const GREY = 'rgba(150,150,150,.85)';
  const cjkWidth = s => [...String(s || '')].reduce((n, c) => n + (/[⺀-￿]/.test(c) ? 12 : 7), 0);

  function model(all) {
    const SUBJ = subjects(all);
    const notes = all.nodes.map(n => Object.assign({}, n));
    const byId = new Map(notes.map(n => [n.id, n]));
    // A ghost without a subject joins the subject of a note that links to it.
    notes.forEach(n => {
      if (n.subject) return;
      const l = all.links.find(l => l.source === n.id || l.target === n.id);
      const other = l && byId.get(l.source === n.id ? l.target : l.source);
      if (other && other.subject) n.subject = other.subject;
    });
    const deg = new Map();
    all.links.forEach(l => [l.source, l.target].forEach(id => deg.set(id, (deg.get(id) || 0) + 1)));
    const hubs = new Map([...SUBJ.values()].map(s => [s.zh, { id: 'subject:' + s.zh, hub: true, subject: s.zh, s }]));
    return { SUBJ, notes, byId, hubs, deg, links: all.links };
  }

  function render(d3, el, all) {
    const focus = el.dataset.focus;
    const M = model(all);
    const mine = focus && M.byId.get(focus);
    const only = mine && mine.subject;              // a note's mini graph: just its subject, opened
    const open = new Set(only ? [only] : []);
    if (only) { const hub = M.hubs.get(only); hub.x = hub.fx = 0; hub.y = hub.fy = 0; }   // skills spread around it
    if (!focus) {
      const want = decodeURIComponent(location.hash.slice(1));
      M.SUBJ.forEach(s => { if (want && (want === s.zh || want === s.en)) open.add(s.zh); });
    }
    const hidden = new Set();                       // states filtered out
    let showLabels = true, query = '', panelOpen = () => false, refresh = () => {};
    const W = el.clientWidth, H = el.clientHeight;
    const top = focus ? 12 : 56, bottom = focus ? 12 : 40;

    const svg = d3.select(el).append('svg').attr('viewBox', [-W / 2, -H / 2, W, H]);
    const root = svg.append('g');
    const linkG = root.append('g'), nodeG = root.append('g');
    let fitK = 1;
    // Plain wheel scrolls the page; pinch (ctrlKey) or ⌘/Ctrl+wheel zooms; drag pans.
    const zoom = d3.zoom().scaleExtent([0.15, 4])
      .filter(e => (e.type !== 'wheel' || e.ctrlKey || e.metaKey) && !e.button)
      .on('zoom', e => {
        root.attr('transform', e.transform);
        // Zooming well out by hand folds every subject back into its big node.
        if (e.sourceEvent && !only && open.size && e.transform.k < fitK * 0.55) { open.clear(); update({ fit: false }); }
      });
    svg.call(zoom).on('dblclick.zoom', null);

    const color = d => (M.SUBJ.get(d.subject) || { color: '#888' }).color;
    const tag = d => d.hub ? subjectName(d.s) + (open.has(d.subject) ? '' : ' · ' + d.s.n) : name(d);
    const labelWidth = d => cjkWidth(tag(d));
    const r = d => d.hub ? 16 + 5 * Math.sqrt(d.s.n || 1) : d.ghost ? 5 : d.id === focus ? 10 : 6 + Math.min(M.deg.get(d.id) || 0, 5);
    const matches = d => !!query && !d.hub && [d.title, d.title_zh].some(t => String(t || '').toLowerCase().includes(query));
    const labelShown = d => d.hub || showLabels || matches(d);

    // Visible nodes and links for the current open/hidden state.
    function build() {
      const nodes = [], links = [], seen = new Map();
      M.hubs.forEach((hub, s) => { if (!only || s === only) nodes.push(hub); });
      M.notes.forEach(n => {
        if (n.subject ? open.has(n.subject) && !hidden.has(stateOf(n)) : !only) nodes.push(n);
      });
      const vis = new Set(nodes);
      nodes.forEach(n => { if (!n.hub && n.subject) links.push({ key: 'spoke:' + n.id, source: M.hubs.get(n.subject), target: n, spoke: true }); });
      // A link to a note that isn't shown goes to its subject's node instead (merged, thicker).
      const rep = n => {
        if (!n) return null;
        if (vis.has(n)) return n;
        const hub = n.subject && M.hubs.get(n.subject);
        return hub && vis.has(hub) ? hub : null;
      };
      M.links.forEach(l => {
        const a = rep(M.byId.get(l.source)), b = rep(M.byId.get(l.target));
        if (!a || !b || a === b) return;
        if ((a.hub && a.subject === b.subject) || (b.hub && b.subject === a.subject)) return;
        const key = [a.id, b.id].sort().join('|');
        const e = seen.get(key);
        if (e) e.weight++;
        else { const x = { key, source: a, target: b, weight: 1, cross: a.subject !== b.subject }; seen.set(key, x); links.push(x); }
      });
      return { nodes, links };
    }

    const sim = d3.forceSimulation().stop()
      .force('link', d3.forceLink().distance(l => l.spoke ? 60 + r(l.source) + r(l.target) : l.cross ? 150 + r(l.source) + r(l.target) : 80)
        .strength(l => l.spoke ? 0.8 : l.cross ? 0.08 : 0.04))
      .force('charge', d3.forceManyBody().strength(d => d.hub ? -700 : -220))
      .force('x', d3.forceX().strength(0.05))
      .force('y', d3.forceY().strength(0.05))
      .force('collide', d3.forceCollide().radius(d => Math.max(r(d) + 16, labelWidth(d) / 2 + 6)).strength(0.9));

    let nodeSel = nodeG.selectAll('g'), linkSel = linkG.selectAll('line'), cur = [], adj = new Map();
    function draw() {
      linkSel.each(function (l) {
        // Stop at the circle's edge so hollow rings stay clean inside.
        const s = l.source, t = l.target, dx = t.x - s.x, dy = t.y - s.y, len = Math.hypot(dx, dy) || 1;
        const a = r(s) + 1, b = r(t) + 1;
        this.setAttribute('x1', s.x + dx / len * a); this.setAttribute('y1', s.y + dy / len * a);
        this.setAttribute('x2', t.x - dx / len * b); this.setAttribute('y2', t.y - dy / len * b);
      });
      nodeSel.attr('transform', d => `translate(${d.x},${d.y})`);
    }
    sim.on('tick', draw);

    const drag = d3.drag().clickDistance(4)
      .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; });

    function toggle(subject) {
      if (open.has(subject)) { open.delete(subject); update(); }
      else { open.add(subject); update({ focus: subject }); }
    }

    function update(o = {}) {
      sim.stop();
      d3.select(el).interrupt('lay');
      const { nodes, links } = build();
      const was = new Set(cur), hubList = [...M.hubs.keys()];
      nodes.forEach(n => {
        const hub = !n.hub && M.hubs.get(n.subject);
        if (!was.has(n) && hub && hub.x != null) {      // newly shown: grows out of its subject
          n.x = hub.x + (Math.random() - 0.5) * 10; n.y = hub.y + (Math.random() - 0.5) * 10;
        } else if (n.x == null) {
          const i = Math.max(0, hubList.indexOf(n.subject)), a = 2 * Math.PI * i / hubList.length - Math.PI / 2;
          const R = n.hub && hubList.length > 1 && !only ? 150 : 0;
          n.x = R * Math.cos(a) + (n.hub ? 0 : Math.random() * 20 - 10); n.y = R * Math.sin(a) + (n.hub ? 0 : Math.random() * 20 - 10);
        }
        n.vx = n.vy = 0;
      });
      const start = new Map(nodes.map(n => [n, [n.x, n.y]]));
      // Settle the new layout first (no wobbling), then animate from the old positions to it.
      sim.nodes(nodes); sim.force('link').links(links);
      sim.alpha(cur.length ? 0.8 : 1);
      for (let i = 0; i < 180; i++) sim.tick();
      sim.alpha(0);
      const end = new Map(nodes.map(n => [n, [n.x, n.y]]));
      adj = new Map(nodes.map(n => [n.id, new Set([n.id])]));
      links.forEach(l => { adj.get(l.source.id).add(l.target.id); adj.get(l.target.id).add(l.source.id); });

      const DUR = o.animate === false ? 0 : 450;
      linkSel = linkG.selectAll('line').data(links, l => l.key)
        .join(en => en.append('line').style('opacity', 0), up => up, ex => ex.remove())
        .attr('class', l => l.spoke ? 'spoke' : l.cross ? 'cross' : null)
        .style('stroke', l => l.spoke ? color(l.source) : null)
        .style('stroke-width', l => l.weight > 1 ? Math.min(1 + l.weight * 0.7, 5) : null);
      nodeSel = nodeG.selectAll('g.ng-node').data(nodes, d => d.id).join(
        en => {
          const g = en.append('g').attr('class', 'ng-node').style('opacity', 0);
          g.append('circle'); g.append('text').attr('text-anchor', 'middle'); g.append('title');
          g.call(drag)
            .on('click', (e, d) => {
              if (d.hub) { if (only) location.href = '/notes/#' + encodeURIComponent(d.subject); else toggle(d.subject); return; }
              if (!d.ghost && d.id !== focus) location.href = d.url;
            })
            .on('mouseenter', (e, d) => {
              const near = adj.get(d.id) || new Set([d.id]);
              nodeSel.classed('dim', n => !near.has(n.id));
              linkSel.classed('dim', l => l.source !== d && l.target !== d);
            })
            .on('mouseleave', () => highlight());
          return g;
        },
        up => up,
        ex => ex.transition().duration(DUR || 1).style('opacity', 0)
          .attr('transform', d => { const hub = M.hubs.get(d.subject); return hub ? `translate(${hub.x},${hub.y})` : null; })
          .remove());
      nodeSel
        .classed('is-hub', d => d.hub).classed('is-ghost', d => !d.hub && d.ghost).classed('is-note', d => !d.hub && !d.ghost)
        .classed('is-focus', d => d.id === focus)
        .style('cursor', d => d.ghost ? 'default' : 'pointer');
      nodeSel.select('circle')
        .attr('r', r)
        .attr('fill', d => d.hub || stateOf(d) === 'learned' ? color(d) : 'transparent')
        .attr('stroke', d => d.hub ? null : stateOf(d) === 'ghost' ? GREY : stateOf(d) === 'learning' ? color(d) : d.id === focus ? 'currentColor' : null)
        .attr('stroke-width', d => d.hub ? null : stateOf(d) === 'ghost' ? 1.5 : 2.5);
      nodeSel.select('text').style('fill', d => d.hub ? color(d) : null);

      cur = nodes;
      label();
      if (DUR) {
        nodes.forEach(n => { [n.x, n.y] = start.get(n); });
        draw();
        // Fade in, then drop the inline opacity so the .dim class (hover, search) works.
        nodeSel.transition().duration(DUR).style('opacity', 1).on('end', function () { this.style.opacity = ''; });
        linkSel.transition().duration(DUR).style('opacity', 1).on('end', function () { this.style.opacity = ''; });
        d3.select(el).transition('lay').duration(DUR).ease(d3.easeCubicOut).tween('lay', () => t => {
          nodes.forEach(n => { const a = start.get(n), b = end.get(n); n.x = a[0] + (b[0] - a[0]) * t; n.y = a[1] + (b[1] - a[1]) * t; });
          draw();
        });
      } else {
        nodeSel.style('opacity', null); linkSel.style('opacity', null);
        draw();
      }
      if (o.fit !== false) fit(DUR, o, n => end.get(n) || [n.x, n.y]);
      refresh();
    }

    // Frame the whole graph, one subject (o.focus) or one note (o.onto); the details panel
    // covers the right side, so centre in what is left.
    function fit(dur = 0, o = {}, P = n => [n.x, n.y]) {
      const right = panelOpen() && W > 560 ? 252 : 0;
      const box = list => {
        const half = d => Math.max(labelShown(d) ? labelWidth(d) / 2 : 10, r(d)) + 14;
        const x0 = d3.min(list, d => P(d)[0] - half(d)), x1 = d3.max(list, d => P(d)[0] + half(d));
        const y0 = d3.min(list, d => P(d)[1] - r(d)) - 12, y1 = d3.max(list, d => P(d)[1] + r(d)) + 30;
        const k = Math.min(focus ? 1.4 : 1.6, (W - right) / (x1 - x0), (H - top - bottom) / (y1 - y0));
        return { k, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
      };
      if (!cur.length) return;
      fitK = box(cur).k;
      let b;
      if (o.onto) { const p = P(o.onto); b = { k: 1.6, cx: p[0], cy: p[1] }; }
      else {
        const part = o.focus ? cur.filter(n => n.subject === o.focus) : [];
        b = box(part.length ? part : cur);
      }
      const t = d3.zoomIdentity.translate(-b.cx * b.k - right / 2, -b.cy * b.k + (top - bottom) / 2).scale(b.k);
      (dur ? svg.transition().duration(dur) : svg).call(zoom.transform, t);
    }

    function highlight() {
      if (!query) { nodeSel.classed('dim', false).classed('hit', false); linkSel.classed('dim', false); return; }
      const hitSubj = new Set(M.notes.filter(matches).map(n => n.subject));
      const isHit = d => d.hub ? !open.has(d.subject) && hitSubj.has(d.subject) : matches(d);
      nodeSel.classed('dim', d => !isHit(d)).classed('hit', isHit);
      linkSel.classed('dim', true);
    }

    function label() {
      const L = LABELS[lang()];
      nodeSel.select('text').text(tag)
        .attr('dy', d => r(d) + (d.hub ? 17 : 14))
        .style('display', d => labelShown(d) ? null : 'none');
      nodeSel.select('title').text(d => d.hub
        ? subjectName(d.s) + ' · ' + d.s.n + L.notes
        : full(d) + ' · ' + L[stateOf(d)]);
      highlight();
    }
    relabelers.push(() => { label(); refresh(); });

    const api = {
      M, open, hidden, toggle, update, fit, highlight, label, svg, zoom, d3,
      get cur() { return cur; },
      setQuery: q => { query = q; label(); },
      matches,
      setLabels: v => { showLabels = v; label(); },
      setPanel: f => { panelOpen = f; },
      setRefresh: f => { refresh = f; },
    };
    if (!focus) toolbar(el, api);
    if (!focus) {
      // If the toolbar or panel would cover the title, it disappears at once.
      const title = el.querySelector('.ng-title');
      const checkCover = () => {
        if (!title) return;
        const t = [...title.children].filter(c => c.offsetParent !== null).map(c => c.getBoundingClientRect())[0] || title.getBoundingClientRect();
        const hit = [...el.querySelectorAll('.notes-graph-bar > *, .ng-panel:not([hidden])')].some(n => {
          const b = n.getBoundingClientRect();
          return b.width && b.left < t.right + 6 && b.right > t.left - 6 && b.top < t.bottom + 6 && b.bottom > t.top - 6;
        });
        el.classList.toggle('is-covered', hit);
      };
      new ResizeObserver(checkCover).observe(el);
      el.addEventListener('click', () => setTimeout(checkCover, 0));
      relabelers.push(() => setTimeout(checkCover, 0));
      document.addEventListener('fullscreenchange', () => setTimeout(checkCover, 200));
      checkCover();
    }
    if (!focus) {
      // The title fades while the graph is being used and returns after a quiet moment.
      let idle;
      const busy = () => { el.classList.add('is-busy'); clearTimeout(idle); idle = setTimeout(() => el.classList.remove('is-busy'), 3500); };
      ['pointerdown', 'wheel', 'touchstart', 'click', 'keydown'].forEach(t => el.addEventListener(t, busy, { passive: true }));
      el.addEventListener('pointermove', e => { if (e.buttons) busy(); });
    }
    update({ animate: false });
  }

  // Full graph controls: search, zoom, fold/unfold, reset, labels, details panel, fullscreen.
  const UI = {
    en: { search: 'Search notes…', zin: 'Zoom in', zout: 'Zoom out', fold: 'Open / fold all subjects', all: 'Reset view and filters',
          labels: 'Show / hide labels', panel: 'Graph details', full: 'Full screen', filter: 'Click to show / hide', open: 'Click to open / fold' },
    zh: { search: '搜索笔记…', zin: '放大', zout: '缩小', fold: '展开 / 收起全部门类', all: '重置视图和筛选',
          labels: '显示 / 隐藏标签', panel: '图谱详情', full: '全屏', filter: '点击显示 / 隐藏', open: '点击展开 / 收起' },
  };

  function toolbar(el, g) {
    const { M, open, hidden, d3, svg, zoom } = g;
    const firstColor = ([...M.SUBJ.values()][0] || { color: '#888' }).color;
    const stateIcon = k => k === 'learned' ? `background:${firstColor}` :
      k === 'learning' ? `box-sizing:border-box;border:2px solid ${firstColor};background:transparent` :
      `box-sizing:border-box;border:1.5px solid ${GREY};background:transparent`;
    const count = k => M.notes.filter(n => stateOf(n) === k).length;

    const bar = document.createElement('div');
    bar.className = 'notes-graph-bar';
    bar.innerHTML = `
      <label class="ng-search"><i class="fa fa-search" aria-hidden="true"></i><input type="search"></label>
      <button type="button" data-act="zin"><i class="fa fa-plus"></i></button>
      <button type="button" data-act="zout"><i class="fa fa-minus"></i></button>
      <button type="button" data-act="fold"><i class="fa fa-sitemap"></i></button>
      <button type="button" data-act="all"><i class="fa fa-arrows-alt"></i></button>
      <button type="button" data-act="labels" class="on"><i class="fa fa-font"></i></button>
      <button type="button" data-act="panel"><i class="fa fa-info"></i></button>
      <button type="button" data-act="full"><i class="fa fa-expand"></i></button>`;
    el.appendChild(bar);
    const input = bar.querySelector('input');
    let showLabels = true;

    // Details panel (right side; a sheet at the bottom on phones).
    const panel = document.createElement('div');
    panel.className = 'ng-panel';
    panel.hidden = el.clientWidth < 720;
    el.appendChild(panel);
    g.setPanel(() => !panel.hidden);

    const legend = document.createElement('div');
    legend.className = 'notes-graph-legend';
    el.appendChild(legend);

    function fill() {
      const L = LABELS[lang()], U = UI[lang()];
      const notes = M.notes.filter(n => !n.ghost);
      const dates = notes.map(n => n.date).filter(Boolean).sort();
      const subjects = [...M.SUBJ.values()];
      panel.innerHTML = `
        <div class="ng-panel-head"><b>${L.details}</b><button type="button" data-act="panel" aria-label="×">×</button></div>
        <h4>${L.basics}</h4>
        <dl><dt>${L.notesN}</dt><dd>${notes.length}</dd><dt>${L.subjects}</dt><dd>${subjects.length}</dd>
            <dt>${L.links}</dt><dd>${M.links.length}</dd>${dates.length ? `<dt>${L.updated}</dt><dd>${dates[dates.length - 1]}</dd>` : ''}</dl>
        <h4>${L.subjects} <span>(${subjects.length})</span></h4>
        <div class="ng-chips">${subjects.map(s => `<button type="button" class="ng-chip${open.has(s.zh) ? ' on' : ''}" data-subject="${s.zh}" style="--c:${s.color}" title="${U.open}"><i></i>${subjectName(s)} <span>${s.n}</span></button>`).join('')}</div>
        <h4>${L.states}</h4>
        <div class="ng-chips">${STATES.map(k => `<button type="button" class="ng-chip ng-state${hidden.has(k) ? ' off' : ''}" data-key="${k}" title="${U.filter}"><i style="${stateIcon(k)}"></i>${L[k]} <span>${count(k)}</span></button>`).join('')}</div>`;
      legend.innerHTML = STATES.map(k => `<button type="button" data-key="${k}" class="${hidden.has(k) ? 'off' : ''}" title="${U.filter}"><i style="${stateIcon(k)}"></i>${L[k]}</button>`).join('');
      input.placeholder = U.search;
      input.setAttribute('aria-label', U.search);
      bar.querySelectorAll('button').forEach(b => { b.title = U[b.dataset.act]; b.setAttribute('aria-label', U[b.dataset.act]); });
      bar.querySelector('[data-act=fold]').classList.toggle('on', open.size === M.SUBJ.size && open.size > 0);
      bar.querySelector('[data-act=panel]').classList.toggle('on', !panel.hidden);
    }
    g.setRefresh(fill);

    function togglePanel() { panel.hidden = !panel.hidden; fill(); g.fit(300); }
    function filterState(k) { hidden.has(k) ? hidden.delete(k) : hidden.add(k); g.update(); }
    [panel, legend].forEach(box => box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.act === 'panel') togglePanel();
      else if (b.dataset.subject) g.toggle(b.dataset.subject);
      else if (b.dataset.key) filterState(b.dataset.key);
    }));

    input.addEventListener('input', () => g.setQuery(input.value.trim().toLowerCase()));
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') { input.value = ''; g.setQuery(''); }
      if (e.key !== 'Enter') return;
      const hit = M.notes.find(n => g.matches(n));
      if (!hit) return;
      hidden.delete(stateOf(hit));
      if (!open.has(hit.subject) || !g.cur.includes(hit)) { open.add(hit.subject); g.update({ onto: hit }); }
      else g.fit(500, { onto: hit });
    });
    bar.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'zin') svg.transition().duration(250).call(zoom.scaleBy, 1.4);
      if (act === 'zout') svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.4);
      if (act === 'fold') {
        if (open.size === M.SUBJ.size) open.clear(); else M.SUBJ.forEach(s => open.add(s.zh));
        g.update();
      }
      if (act === 'all') {
        hidden.clear(); input.value = ''; g.setQuery(''); showLabels = true; g.setLabels(true);
        bar.querySelector('[data-act=labels]').classList.add('on');
        g.update();
      }
      if (act === 'labels') { showLabels = !showLabels; b.classList.toggle('on', showLabels); g.setLabels(showLabels); }
      if (act === 'panel') togglePanel();
      if (act === 'full') {
        if (document.fullscreenElement) document.exitFullscreen();
        else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      }
    });
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === el;
      el.style.background = on ? getComputedStyle(document.body).backgroundColor : '';
      bar.querySelector('[data-act=full] i').className = 'fa ' + (on ? 'fa-compress' : 'fa-expand');
      setTimeout(() => g.fit(300), 150);
    });
    fill();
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
