(function () {
  const root = document.documentElement;
  const header = document.getElementById('header');

  if (!header) return;

  const updateHeaderHeight = () => {
    root.style.setProperty('--sticky-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
  };

  updateHeaderHeight();
  window.addEventListener('resize', updateHeaderHeight, { passive: true });

  if ('ResizeObserver' in window) {
    new ResizeObserver(updateHeaderHeight).observe(header);
  }
})();
