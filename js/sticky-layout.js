(function () {
  const root = document.documentElement;
  const header = document.getElementById('header');
  const sidebarColumn = document.querySelector('.sidebar-column');
  const sidebar = document.getElementById('sidebar');
  let initialSidebarStateApplied = false;

  if (!header) return;

  const updateStickyLayout = () => {
    root.style.setProperty('--sticky-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);

    if (sidebarColumn) {
      const sidebarRect = sidebarColumn.getBoundingClientRect();
      root.style.setProperty('--sidebar-fixed-left', `${sidebarRect.left}px`);
      root.style.setProperty('--sidebar-fixed-width', `${sidebarRect.width}px`);
    }

    root.classList.add('sticky-layout-ready');
  };

  const applyInitialSidebarState = () => {
    if (initialSidebarStateApplied || !sidebar) return;
    initialSidebarStateApplied = true;

    const overflows = () => sidebar.scrollHeight > sidebar.clientHeight + 1;
    // Fold the knowledge-graph list first; fold everything only if it still doesn't fit.
    const tree = sidebar.querySelector('.notes-tree-widget');
    if (tree && overflows()) tree.open = false;
    if (overflows()) {
      sidebar.querySelectorAll('.sidebar-collapsible').forEach((section) => {
        section.open = false;
      });
    }
  };

  updateStickyLayout();
  applyInitialSidebarState();
  window.addEventListener('resize', updateStickyLayout, { passive: true });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(updateStickyLayout);
    observer.observe(header);
    if (sidebarColumn) observer.observe(sidebarColumn);
  }
})();
