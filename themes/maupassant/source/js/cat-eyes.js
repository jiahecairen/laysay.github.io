// The sidebar cat watches the pointer: pupils follow it and the head sways a little toward it.
(() => {
  const avatar = document.querySelector('.info-avatar');
  const rig = avatar?.querySelector('.cat-rig');
  const svg = avatar?.querySelector('.cat-eyes');
  if (!rig || !svg) return;

  const pupils = [...svg.querySelectorAll('.cat-pupil')].map(node => ({
    node,
    maxX: Number(node.dataset.maxX),
    maxY: Number(node.dataset.maxY),
    x: 0,
    y: 0
  }));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Where the pupils look from, in the avatar's 192px grid: between the two eyes.
  const gaze = { x: 62, y: 120 };
  const head = { tilt: 0, shiftX: 0, shiftY: 0 };
  let target = null;
  let frame = 0;

  function aim() {
    if (!target) return { x: 0, y: 0, tilt: 0 };
    const box = svg.getBoundingClientRect();
    const scale = box.width / 192;
    const dx = target.x - (box.left + gaze.x * scale);
    const dy = target.y - (box.top + gaze.y * scale);
    const distance = Math.hypot(dx, dy) || 1;
    // Full look once the pointer is about two avatars away; gentler when it is close.
    const reach = Math.min(distance / (box.width * 2), 1);
    return {
      x: (dx / distance) * reach,
      y: (dy / distance) * reach,
      tilt: Math.max(-1, Math.min(1, dx / 600))
    };
  }

  function step() {
    frame = 0;
    const look = aim();
    let moving = false;
    const ease = (from, to, rate) => {
      const next = from + (to - from) * rate;
      if (Math.abs(to - next) > 0.01) moving = true;
      return Math.abs(to - next) > 0.01 ? next : to;
    };

    for (const pupil of pupils) {
      pupil.x = ease(pupil.x, look.x * pupil.maxX, 0.25);
      pupil.y = ease(pupil.y, look.y * pupil.maxY, 0.25);
      pupil.node.setAttribute('transform', `translate(${pupil.x.toFixed(2)} ${pupil.y.toFixed(2)})`);
    }

    const sway = reduceMotion.matches ? 0 : 1;
    head.tilt = ease(head.tilt, look.tilt * 5 * sway, 0.08);
    head.shiftX = ease(head.shiftX, look.x * 1.5 * sway, 0.08);
    head.shiftY = ease(head.shiftY, look.y * 1 * sway, 0.08);
    rig.style.transform = `translate(${head.shiftX.toFixed(2)}px, ${head.shiftY.toFixed(2)}px) rotate(${head.tilt.toFixed(2)}deg)`;

    if (moving) frame = requestAnimationFrame(step);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(step);
  }

  window.addEventListener('pointermove', event => {
    target = { x: event.clientX, y: event.clientY };
    schedule();
  }, { passive: true });
  // Relax back to the painted pose when the pointer leaves the page.
  document.documentElement.addEventListener('pointerleave', () => {
    target = null;
    schedule();
  });
  window.addEventListener('scroll', schedule, { passive: true });
})();
