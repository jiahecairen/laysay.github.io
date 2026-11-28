(function () {
  const root = document.documentElement;
  const header = document.getElementById('header');
  const sidebarColumn = document.querySelector('.sidebar-column');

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

  updateStickyLayout();
  window.addEventListener('resize', updateStickyLayout, { passive: true });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(updateStickyLayout);
    observer.observe(header);
    if (sidebarColumn) observer.observe(sidebarColumn);
  }
})();
