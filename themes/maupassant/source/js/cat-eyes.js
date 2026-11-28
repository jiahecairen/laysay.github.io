// The sidebar cat is alive: pupils follow the pointer, the head sways toward it,
// the tail swishes on its own, it blinks now and then, circling the pointer around it
// fast makes it dizzy, stroking it makes it purr, and leaving it alone sends it to sleep.
(() => {
  const avatar = document.querySelector('.info-avatar');
  const rig = avatar?.querySelector('.cat-rig');
  const svg = avatar?.querySelector('.cat-eyes');
  if (!rig || !svg) return;

  const pupils = [...svg.querySelectorAll('.cat-pupil')].map(node => ({
    node,
    maxX: Number(node.dataset.maxX),
    maxY: Number(node.dataset.maxY),
    cx: Number(node.dataset.cx),
    cy: Number(node.dataset.cy),
    x: 0,
    y: 0
  }));
  // Each eye has a top and a bottom lid that meet a little below the middle. The lid
  // rects reach 30 units past the eye so their tilted edges never show inside it.
  const LID_SPARE = 30;
  const lids = [...svg.querySelectorAll('.cat-lid[data-edge="top"]')].map(top => {
    const bottom = top.parentNode.querySelector('.cat-lid[data-edge="bottom"]');
    const start = Number(top.dataset.start);
    const end = Number(bottom.dataset.end);
    return { top, bottom, start, end, height: end - start };
  });
  const shut = [...svg.querySelectorAll('.cat-shut')];
  const hearts = [...svg.querySelectorAll('.cat-hearts path')];
  const zees = [...svg.querySelectorAll('.cat-zzz text')];
  const spirals = [...svg.querySelectorAll('.cat-spiral')].map(node => ({
    node,
    cx: Number(node.dataset.cx),
    cy: Number(node.dataset.cy),
    rx: Number(node.dataset.rx),
    ry: Number(node.dataset.ry)
  }));
  const stars = [...svg.querySelectorAll('.cat-stars path')];
  const tail = svg.querySelector('.cat-tail');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Geometry in the original 192px artwork, which sits at (24, 48) in the 240px canvas.
  const CANVAS = 240;
  const ORIGIN = { x: 24, y: 48 };
  const gaze = { x: 62, y: 120 }; // between the eyes
  const tailBase = { x: 157, y: 198 };
  const tailPose = [{ x: 178, y: 176 }, { x: 174, y: 130 }, { x: 148.5, y: 118 }];

  const head = { tilt: 0, shiftX: 0, shiftY: 0 };
  let target = null;
  let dizzy = 0; // 0..1, how dizzy the cat is right now
  let dizzyUntil = 0;
  let turns = [];
  const flick = { angle: 0, velocity: 0, next: 0 };
  const SLEEP_AFTER = 20000;
  let lastActive = performance.now();
  let sleep = 0; // 0 awake .. 1 fast asleep
  let startled = 0; // brief wide-eyed jolt when woken
  let blinkAt = performance.now() + 1500;
  let blinkQueue = [];
  let pet = 0; // builds up while the pointer strokes the cat
  let petLean = 0;
  let lastPointer = null;
  let happy = 0; // 0..1, eyes squeezed shut in contentment
  let visible = true;
  let frame = 0;
  let last = performance.now();

  const ease = (from, to, rate) => from + (to - from) * Math.min(rate, 1);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function rotate(point, origin, degrees) {
    const radians = (degrees * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    return { x: origin.x + dx * cos - dy * sin, y: origin.y + dx * sin + dy * cos };
  }

  function avatarBox() {
    const box = svg.getBoundingClientRect();
    return { box, scale: box.width / CANVAS };
  }

  function aim() {
    if (!target) return { x: 0, y: 0, tilt: 0 };
    const { box, scale } = avatarBox();
    const dx = target.x - (box.left + (gaze.x + ORIGIN.x) * scale);
    const dy = target.y - (box.top + (gaze.y + ORIGIN.y) * scale);
    const distance = Math.hypot(dx, dy) || 1;
    // Full look once the pointer is about two avatars away; gentler when it is close.
    const reach = Math.min(distance / (box.width * 2), 1);
    return { x: (dx / distance) * reach, y: (dy / distance) * reach, tilt: clamp(dx / 600, -1, 1) };
  }

  // Two quick laps around the cat within about a second and a half make it dizzy.
  function trackCircling(x, y, now) {
    const { box } = avatarBox();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const distance = Math.hypot(x - cx, y - cy);
    if (distance > Math.max(box.width * 4, 360)) {
      turns = [];
      return;
    }
    // Stroking on top of the cat is petting, not circling.
    if (distance < box.width * 0.6) return;
    const angle = Math.atan2(y - cy, x - cx);
    const previous = turns[turns.length - 1];
    let total = angle;
    if (previous) {
      const delta = angle - previous.raw;
      total = previous.angle + Math.atan2(Math.sin(delta), Math.cos(delta));
    }
    turns.push({ time: now, angle: total, raw: angle });
    while (turns.length && now - turns[0].time > 1500) turns.shift();
    if (turns.length > 8 && Math.abs(total - turns[0].angle) >= Math.PI * 4) {
      dizzyUntil = now + 3200;
      turns = [];
    }
  }

  function spiralPath(spiral, phase) {
    const loops = 2.6;
    const steps = 54;
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * loops * Math.PI * 2 + phase;
      const x = spiral.cx + Math.cos(angle) * spiral.rx * t;
      const y = spiral.cy + Math.sin(angle) * spiral.ry * t;
      d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return d;
  }

  function poke(now) {
    lastActive = now;
    if (sleep > 0.4) {
      startled = 1;
      flick.velocity += 160;
      blinkAt = now + 2500;
    }
  }

  // Moving the pointer across the cat strokes it; the faster the stroke, the more it likes it.
  function trackPetting(x, y) {
    const { box } = avatarBox();
    const over = Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2)) < box.width * 0.48;
    if (over && lastPointer) {
      const dx = x - lastPointer.x;
      const dy = y - lastPointer.y;
      pet = Math.min(pet + Math.min(Math.hypot(dx, dy) / 90, 0.12), 1.6);
      petLean = clamp(petLean + dx / 25, -1, 1);
    }
    lastPointer = { x, y };
  }

  // 0 open .. 1 shut, for a quick blink that started at `since`.
  function blinkShape(now) {
    if (now >= blinkAt && !blinkQueue.length) {
      blinkQueue = [now];
      if (Math.random() < 0.18) blinkQueue.push(now + 260);
      blinkAt = now + 2500 + Math.random() * 4000;
    }
    let lid = 0;
    for (const since of blinkQueue) {
      const age = now - since;
      if (age < 0) continue;
      if (age < 70) lid = Math.max(lid, age / 70);
      else if (age < 110) lid = 1;
      else if (age < 230) lid = Math.max(lid, 1 - (age - 110) / 120);
    }
    blinkQueue = blinkQueue.filter(since => now - since < 230);
    return lid;
  }

  // An irregular swish: layered slow waves plus an occasional springy flick.
  function tailAngles(now, dt) {
    const t = now / 1000;
    if (now > flick.next) {
      flick.velocity += (Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 40);
      flick.next = now + 3500 + Math.random() * 5000;
    }
    // A soft, slow spring so a flick eases out instead of snapping back.
    flick.velocity += (-flick.angle * 0.25 - flick.velocity * 0.07) * dt;
    flick.angle += flick.velocity * 0.016 * dt;
    const limp = (1 - dizzy * 0.7) * (1 - sleep * 0.9);
    const content = 1 + happy * 0.6; // a petted cat swishes a little wider, still slowly
    const sway = (6 * Math.sin(t * 0.55) + 3 * Math.sin(t * 1.25 + 1.1) + flick.angle * 0.35) * limp * content + dizzy * 10;
    const curl = (11 * Math.sin(t * 0.8 + 0.4) + 5 * Math.sin(t * 1.5 + 2) + flick.angle * 0.6) * limp * content;
    return { sway, curl };
  }

  function drawTail(now, dt, still) {
    if (!tail) return;
    const { sway, curl } = still ? { sway: 0, curl: 0 } : tailAngles(now, dt);
    // The whole tail swings from its root, and the upper half curls a little more.
    const [a, b, c] = tailPose.map(point => rotate(point, tailBase, sway * 0.6));
    const bend = rotate(b, a, curl * 0.4);
    const tip = rotate(rotate(c, a, curl * 0.4), bend, curl);
    tail.setAttribute('d', `M${tailBase.x} ${tailBase.y} C${a.x.toFixed(2)} ${a.y.toFixed(2)} ${bend.x.toFixed(2)} ${bend.y.toFixed(2)} ${tip.x.toFixed(2)} ${tip.y.toFixed(2)}`);
  }

  function step(now) {
    frame = 0;
    const dt = Math.min(now - last, 64) / 16.7;
    last = now;
    const still = reduceMotion.matches;
    const wantDizzy = !still && now < dizzyUntil ? 1 : 0;
    dizzy = ease(dizzy, wantDizzy, 0.08 * dt);
    if (Math.abs(dizzy - wantDizzy) < 0.01) dizzy = wantDizzy;

    if (dizzy > 0) lastActive = now;
    pet = ease(pet, 0, 0.025 * dt);
    petLean = ease(petLean, 0, 0.03 * dt);
    happy = ease(happy, dizzy ? 0 : clamp((pet - 0.3) * 1.6, 0, 1), 0.12 * dt);
    if (happy < 0.01) happy = 0;
    const wantSleep = now - lastActive > SLEEP_AFTER ? 1 : 0;
    // Drift off slowly; wake up at once.
    sleep = wantSleep ? ease(sleep, 1, 0.012 * dt) : ease(sleep, 0, 0.35 * dt);
    if (sleep < 0.01) sleep = 0;
    startled = ease(startled, 0, 0.05 * dt);
    if (startled < 0.01) startled = 0;

    // Eyelids: droop with sleep, snap shut for blinks, stay open while startled.
    // Petted, the eyes settle half-closed like a content cat's, with a slow blink now and then.
    const t = now / 1000;
    const slowPhase = t % 2.8;
    const slowBlink = happy > 0.5 && slowPhase < 0.9 ? Math.sin((slowPhase / 0.9) * Math.PI) * happy : 0;
    const lid = Math.max(clamp(sleep * 1.15, 0, 1), slowBlink, dizzy ? 0 : blinkShape(now)) * (1 - startled);
    for (const eye of lids) {
      const topHeight = eye.height * Math.max(0.6 * lid, 0.48 * happy * (1 - startled));
      const bottomHeight = eye.height * Math.max(0.4 * lid, 0.16 * happy * (1 - startled));
      eye.top.setAttribute('height', (LID_SPARE + topHeight).toFixed(2));
      eye.bottom.setAttribute('y', (eye.end - bottomHeight).toFixed(2));
      eye.bottom.setAttribute('height', (LID_SPARE + bottomHeight).toFixed(2));
    }
    // Asleep, a thin line marks each closed eye.
    const shutOpacity = clamp((sleep - 0.75) * 4, 0, 1) * (1 - startled) * (1 - happy);
    for (const line of shut) line.style.opacity = shutOpacity.toFixed(3);
    const heartOpacity = clamp((happy - 0.6) * 3, 0, 1) * (1 - startled);

    const look = aim();
    const awake = 1 - sleep;
    const dilate = 1 + startled * 0.18;
    for (const pupil of pupils) {
      const free = (1 - dizzy) * awake * (1 - happy);
      pupil.x = ease(pupil.x, look.x * pupil.maxX * free, 0.25 * dt);
      pupil.y = ease(pupil.y, look.y * pupil.maxY * free, 0.25 * dt);
      pupil.node.setAttribute('transform', `translate(${(pupil.x + pupil.cx).toFixed(2)} ${(pupil.y + pupil.cy).toFixed(2)}) scale(${dilate.toFixed(3)}) translate(${-pupil.cx} ${-pupil.cy})`);
      pupil.node.style.opacity = (1 - dizzy).toFixed(3);
    }

    for (const spiral of spirals) {
      spiral.node.style.opacity = dizzy.toFixed(3);
      if (dizzy > 0) spiral.node.setAttribute('d', spiralPath(spiral, t * 9));
    }
    stars.forEach((star, index) => {
      star.style.opacity = dizzy.toFixed(3);
      if (!dizzy) return;
      const angle = t * 3.2 + (index * Math.PI * 2) / stars.length;
      const x = 82 + Math.cos(angle) * 34;
      const y = 62 + Math.sin(angle) * 9;
      const size = 0.7 + 0.3 * Math.sin(angle);
      star.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(2)}) rotate(${(t * 140).toFixed(1)})`);
    });

    // Zs drift up from beside the head while asleep.
    zees.forEach((zee, index) => {
      const cycle = ((t / 2.4 + index / zees.length) % 1);
      const x = 118 + cycle * 22 + Math.sin(cycle * Math.PI * 2) * 3;
      const y = 74 - cycle * 52;
      const size = 0.55 + cycle * 0.7;
      zee.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(2)})`);
      zee.style.opacity = (clamp((sleep - 0.8) * 5, 0, 1) * Math.sin(cycle * Math.PI) * 0.95).toFixed(3);
    });

    // Little hearts rise while it is being petted.
    hearts.forEach((heart, index) => {
      const cycle = ((t / 1.8 + index / hearts.length) % 1);
      const x = 8 + index * 16 + Math.sin(cycle * Math.PI * 3 + index) * 3;
      const y = 78 - cycle * 46;
      heart.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(0.8 + cycle * 0.5).toFixed(2)})`);
      heart.style.opacity = (heartOpacity * Math.sin(cycle * Math.PI)).toFixed(3);
    });

    const sway = still ? 0 : 1;
    const wobble = dizzy * 7 * Math.sin(t * 5.5);
    // Petted, it leans into the hand and purrs with a tiny shiver.
    const purr = still ? 0 : happy * 0.3 * Math.sin(t * 75);
    const lean = petLean * 5 * happy * sway;
    // Asleep, the head sinks a little and rises with slow breaths.
    const breath = still ? 0 : sleep * 0.6 * Math.sin(t * 1.6);
    const attentive = (1 - dizzy) * awake * (1 - happy);
    head.tilt = ease(head.tilt, (look.tilt * 5 * attentive + sleep * 4) * sway + lean, 0.08 * dt);
    head.shiftX = ease(head.shiftX, look.x * 1.5 * sway * attentive, 0.08 * dt);
    head.shiftY = ease(head.shiftY, (look.y * (1 - dizzy) * awake + sleep * 2.5) * sway + breath - startled * 2, 0.08 * dt);
    const orbitX = dizzy * 1.5 * Math.cos(t * 5.5);
    const orbitY = dizzy * Math.sin(t * 11);
    rig.style.transform = `translate(${(head.shiftX + orbitX + purr).toFixed(2)}px, ${(head.shiftY + orbitY).toFixed(2)}px) rotate(${(head.tilt + wobble).toFixed(2)}deg)`;

    drawTail(now, dt, still);
    if (visible && !document.hidden) frame = requestAnimationFrame(step);
  }

  function start() {
    if (!frame && visible && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  window.addEventListener('pointermove', event => {
    target = { x: event.clientX, y: event.clientY };
    poke(performance.now());
    trackPetting(event.clientX, event.clientY);
    if (!reduceMotion.matches) trackCircling(event.clientX, event.clientY, performance.now());
  }, { passive: true });
  // Relax back to the painted pose when the pointer leaves the page.
  document.documentElement.addEventListener('pointerleave', () => {
    target = null;
    lastPointer = null;
  });
  for (const type of ['scroll', 'keydown', 'pointerdown', 'wheel', 'touchstart']) {
    window.addEventListener(type, () => poke(performance.now()), { passive: true });
  }
  document.addEventListener('visibilitychange', start);
  // Only animate while the cat is on screen.
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    start();
  }).observe(svg);
  reduceMotion.addEventListener?.('change', start);
  start();
})();
