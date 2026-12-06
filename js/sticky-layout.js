(function () {
  const root = document.documentElement;
  const header = document.getElementById('header');
  const sidebarColumn = document.querySelector('.sidebar-column');
  const sidebar = document.getElementById('sidebar');
  let initialSidebarStateApplied = false;

  if (!header) return;

  // Pages scaled with CSS zoom (the knowledge graph is at 110%) report on-screen pixels,
  // but CSS lengths set inside them are zoomed again: divide so nothing is scaled twice.
  const zoom = () => parseFloat(getComputedStyle(root).zoom) || 1;

  const updateStickyLayout = () => {
    const z = zoom();
    root.style.setProperty('--sticky-header-height', `${Math.ceil(header.getBoundingClientRect().height / z)}px`);

    if (sidebarColumn) {
      const sidebarRect = sidebarColumn.getBoundingClientRect();
      root.style.setProperty('--sidebar-fixed-left', `${sidebarRect.left / z}px`);
      root.style.setProperty('--sidebar-fixed-width', `${sidebarRect.width / z}px`);
    }

    root.classList.add('sticky-layout-ready');
  };

  // Once the reader folds or opens a section, leave the sidebar as they set it.
  let readerTouched = false;
  if (sidebar) sidebar.addEventListener('click', (e) => { if (e.target.closest('summary')) readerTouched = true; });

  const applyInitialSidebarState = () => {
    if (readerTouched || !sidebar) return;
    initialSidebarStateApplied = true;

    // Sidebar rule: a lone foldable section is always open and fills down to the page bottom.
    // With several, the table of contents opens first; while there is still room below,
    // the next section opens too (it fills the rest and scrolls); the others stay folded.
    const overflows = () => sidebar.scrollHeight > sidebar.clientHeight + 1;
    const sections = [...sidebar.querySelectorAll('.sidebar-collapsible')];
    const tocs = sections.filter((s) => s.matches('.article-toc-widget'));
    const order = [...tocs, ...sections.filter((s) => !tocs.includes(s))];
    order.forEach((s) => { s.open = false; });
    for (const s of order) {
      s.open = true;
      if (overflows()) break;
    }
    // Still room at the bottom: reveal more items of the open sections, up to the page bottom.
    if (!overflows()) {
      for (const li of sidebar.querySelectorAll('details[open] .fill-more[hidden]')) {
        li.hidden = false;
        if (overflows()) { li.hidden = true; break; }
      }
    }
  };

  updateStickyLayout();
  applyInitialSidebarState();
  // Other scripts still change the sidebar while loading (e.g. hiding the table of contents
  // of the language not being read), so measure again once the page has loaded.
  window.addEventListener('load', () => requestAnimationFrame(() => { updateStickyLayout(); applyInitialSidebarState(); }));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => applyInitialSidebarState());
  window.addEventListener('resize', updateStickyLayout, { passive: true });
  // Once the page has scrolled under the header, a line and soft shadow mark where it ends.
  const markScrolled = () => root.classList.toggle('page-scrolled', window.scrollY > 4);
  markScrolled();
  window.addEventListener('scroll', markScrolled, { passive: true });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(updateStickyLayout);
    observer.observe(header);
    if (sidebarColumn) observer.observe(sidebarColumn);
  }
})();
