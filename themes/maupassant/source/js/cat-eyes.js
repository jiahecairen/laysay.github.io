// The sidebar cat is alive: pupils follow the pointer, the head sways toward it,
// the tail swishes on its own, it blinks now and then, circling the pointer around it
// fast makes it dizzy, stroking it makes it purr, leaving it alone sends it to sleep,
// its pupils react when the page gets brighter or darker, and it hangs on tight when the
// footer moon sends the page whooshing back to the top. It also crouches to pounce when
// the pointer wiggles slowly nearby, watches the caret while you type a search, nods when
// you finish reading an article, and puffs up its tail when the page scrolls very fast.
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
  // Each eye has a top and a bottom lid that meet a little below the middle. Their edges
  // arch upward over the eye, and the shapes reach well past it so a slanted edge never shows.
  const LID_SPARE = 30;
  const lids = [...svg.querySelectorAll('.cat-lid[data-edge="top"]')].map(top => {
    const bottom = top.parentNode.querySelector('.cat-lid[data-edge="bottom"]');
    const start = Number(top.dataset.start);
    const end = Number(top.dataset.end);
    return {
      top,
      bottom,
      start,
      end,
      height: end - start,
      cx: Number(top.dataset.cx),
      reach: Number(top.dataset.reach),
      arch: Number(top.dataset.arch)
    };
  });

  // Edge at height y, raised by `arch` over the middle of the eye; filled toward `away`.
  function lidPath(eye, y, arch, away) {
    const left = eye.cx - eye.reach;
    const right = eye.cx + eye.reach;
    const outLeft = left - LID_SPARE;
    const outRight = right + LID_SPARE;
    return `M${outLeft} ${away} H${outRight} V${y.toFixed(2)} H${right} Q${eye.cx} ${(y - arch * 2).toFixed(2)} ${left} ${y.toFixed(2)} H${outLeft} Z`;
  }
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
  const fur = svg.querySelector('.cat-tail-fur');
  const searchInput = document.querySelector('#bilingual-search input');
  const measure = document.createElement('canvas').getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Geometry in the original 192px artwork, which sits at (24, 48) in the 240px canvas.
  const CANVAS = 240;
  const ORIGIN = { x: 24, y: 48 };
  const gaze = { x: 62, y: 120 }; // between the eyes
  const tailBase = { x: 157, y: 198 };
  const tailPose = [{ x: 178, y: 176 }, { x: 174, y: 130 }, { x: 148.5, y: 118 }];

  const head = { tilt: 0, shiftX: 0, shiftY: 0 };
  let pointer = null;
  // Riding the page back to the top: 0 calm .. 1 holding on for dear life.
  let rush = 0;
  let rushing = false;
  let rushStarted = 0;
  const landing = { offset: 0, velocity: 0 }; // springy bump when the ride stops
  // Stalking: a slow wiggle nearby makes it crouch; a sudden dash makes it pounce.
  let pointerSpeed = 0;
  let lastMove = null;
  let stalkTime = 0;
  let stalk = 0;
  const lunge = { x: 0, y: 0, vx: 0, vy: 0 };
  // Reading: one nod when the end of an article comes into view.
  let nodStart = -1;
  // Fast scrolling: eyes go wide and the tail fur stands up.
  let scrollSpeed = 0;
  let lastScroll = { y: window.scrollY, time: performance.now() };
  let puff = 0;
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
  let happy = 0; // 0..1, eyes half-closed in contentment
  // Light reflex: steady pupil size follows page brightness; a sudden change overshoots.
  let light = pageLight();
  let reflex = 0; // < 0 just got brighter (squeeze), > 0 just got darker (widen)
  let glare = 0; // brief squint when the page suddenly brightens
  const iris = { x: 1 + 0.12 * (1 - light), y: 1 + 0.06 * (1 - light) };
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

  // Relative luminance of the page background, 0 (black) .. 1 (white).
  function pageLight() {
    const match = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
    if (!match) return 1;
    const [r, g, b, a = 1] = match.map(Number);
    if (a === 0) return 1;
    const channel = value => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  function checkLight() {
    const next = pageLight();
    const change = next - light;
    if (Math.abs(change) > 0.02) {
      reflex = clamp(reflex - change * 1.6, -1, 1);
      if (change > 0.1) glare = Math.min(1, change * 0.9);
      light = next;
      start();
    }
  }

  function avatarBox() {
    const box = svg.getBoundingClientRect();
    return { box, scale: box.width / CANVAS };
  }

  // Where the text caret sits in the search box, on screen.
  function caretPoint() {
    const rect = searchInput.getBoundingClientRect();
    if (!rect.width) return null;
    const style = getComputedStyle(searchInput);
    measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const before = searchInput.value.slice(0, searchInput.selectionStart ?? searchInput.value.length);
    const x = rect.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth) + measure.measureText(before).width - searchInput.scrollLeft;
    return { x: Math.min(x, rect.right - 8), y: rect.top + rect.height / 2 };
  }

  function aim(target) {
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
    const limp = (1 - dizzy * 0.7) * (1 - sleep * 0.9) * (1 - stalk * 0.85);
    const content = 1 + happy * 0.6; // a petted cat swishes a little wider, still slowly
    // While the page shoots upward the tail streams down behind the cat and flutters.
    const streamed = rush * (22 + 3 * Math.sin(t * 18));
    const sway = (6 * Math.sin(t * 0.55) + 3 * Math.sin(t * 1.25 + 1.1) + flick.angle * 0.35) * limp * content * (1 - rush) + dizzy * 10 + streamed;
    // Crouched to pounce, only the tip twitches, quick and uneven.
    const twitch = stalk * (7 * Math.sin(t * 13) + 4 * Math.sin(t * 23 + 1));
    const curl = (11 * Math.sin(t * 0.8 + 0.4) + 5 * Math.sin(t * 1.5 + 2) + flick.angle * 0.6) * limp * content + twitch;
    return { sway, curl };
  }

  function drawTail(now, dt, still) {
    if (!tail) return;
    const { sway, curl } = still ? { sway: 0, curl: 0 } : tailAngles(now, dt);
    // The whole tail swings from its root, and the upper half curls a little more.
    const [a, b, c] = tailPose.map(point => rotate(point, tailBase, sway * 0.6));
    const bend = rotate(b, a, curl * 0.4);
    const tip = rotate(rotate(c, a, curl * 0.4), bend, curl);
    const d = `M${tailBase.x} ${tailBase.y} C${a.x.toFixed(2)} ${a.y.toFixed(2)} ${bend.x.toFixed(2)} ${bend.y.toFixed(2)} ${tip.x.toFixed(2)} ${tip.y.toFixed(2)}`;
    tail.setAttribute('d', d);
    // A puffed tail is thicker, with bristles standing out all along it.
    tail.setAttribute('stroke-width', (11.5 + puff * 4).toFixed(2));
    if (fur) {
      fur.setAttribute('d', d);
      fur.setAttribute('stroke-width', (11.5 + puff * 13).toFixed(2));
      fur.setAttribute('opacity', puff.toFixed(3));
    }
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
    const nodLid = nodStart >= 0 ? Math.sin(Math.PI * clamp((now - nodStart) / 900, 0, 1)) * 0.5 : 0;
    const lid = Math.max(clamp(sleep * 1.15, 0, 1), slowBlink, nodLid, dizzy ? 0 : blinkShape(now)) * (1 - startled);
    for (const eye of lids) {
      const topShut = Math.max(lid, 0.8 * happy * (1 - startled), glare);
      const bottomShut = Math.max(lid, 0.4 * happy * (1 - startled), glare * 0.5);
      const topEdge = eye.start + eye.height * 0.6 * topShut;
      const bottomEdge = eye.end - eye.height * 0.4 * bottomShut;
      eye.top.setAttribute('d', lidPath(eye, topEdge, eye.arch, eye.start - LID_SPARE));
      // The lower lid only arches as it rises, so an open eye keeps its round bottom.
      eye.bottom.setAttribute('d', lidPath(eye, bottomEdge, eye.arch * bottomShut, eye.end + LID_SPARE));
    }
    // Asleep, a thin line marks each closed eye.
    const shutOpacity = clamp((sleep - 0.75) * 4, 0, 1) * (1 - startled) * (1 - happy);
    for (const line of shut) line.style.opacity = shutOpacity.toFixed(3);
    const heartOpacity = clamp((happy - 0.6) * 3, 0, 1) * (1 - startled);

    // The ride: hold on while the page scrolls up, then a small bump at the top.
    if (rushing && (window.scrollY <= 2 || now - rushStarted > 4000)) {
      rushing = false;
      landing.velocity -= 6;
    }
    rush = ease(rush, rushing ? 1 : 0, (rushing ? 0.2 : 0.1) * dt);
    if (rush < 0.01) rush = 0;
    landing.velocity += (-landing.offset * 0.18 - landing.velocity * 0.16) * dt;
    landing.offset += landing.velocity * 0.6 * dt;
    if (rushing) startled = Math.max(startled, 0.9);

    // Fast scrolling: wide eyes and a puffed tail that settles slowly afterwards.
    scrollSpeed = ease(scrollSpeed, 0, 0.12 * dt);
    const fast = rushing ? 0 : clamp((scrollSpeed - 2500) / 3000, 0, 1);
    puff = fast > puff ? ease(puff, fast, 0.3 * dt) : ease(puff, 0, 0.015 * dt);
    if (puff < 0.01) puff = 0;
    if (fast > 0) startled = Math.max(startled, fast * 0.9);

    // Stalking: the pointer creeping slowly a little way off, never on the cat itself.
    let stalking = false;
    if (pointer && lastMove && now - lastMove < 250 && !rushing && !happy && sleep < 0.2 && !dizzy) {
      const { box } = avatarBox();
      const away = Math.hypot(pointer.x - (box.left + box.width / 2), pointer.y - (box.top + box.height / 2)) / box.width;
      stalking = away > 0.65 && away < 3.5 && pointerSpeed > 15 && pointerSpeed < 350;
    }
    stalkTime = stalking ? stalkTime + dt * 16.7 : Math.max(0, stalkTime - dt * 33);
    stalk = ease(stalk, clamp((stalkTime - 700) / 600, 0, 1), 0.1 * dt);
    if (stalk < 0.01) stalk = 0;
    lunge.vx += (-lunge.x * 0.2 - lunge.vx * 0.25) * dt;
    lunge.vy += (-lunge.y * 0.2 - lunge.vy * 0.25) * dt;
    lunge.x += lunge.vx * dt;
    lunge.y += lunge.vy * dt;

    // Reading done: one slow nod, eyes softening at the bottom of it.
    let nod = 0;
    if (nodStart >= 0) {
      const progress = (now - nodStart) / 900;
      if (progress < 1) nod = Math.sin(Math.PI * progress);
      else nodStart = -1;
    }

    // While a search is being typed, it watches the caret instead of the pointer.
    const typing = searchInput && document.activeElement === searchInput ? caretPoint() : null;
    const pointerLook = aim(typing || pointer);
    // Mid-ride it stares straight up at where the page is heading.
    const look = {
      x: pointerLook.x * (1 - rush),
      y: pointerLook.y * (1 - rush) - rush,
      tilt: pointerLook.tilt * (1 - rush)
    };
    const awake = 1 - sleep;
    // Bright pages narrow the pupils toward a slit; dark pages open them wide.
    reflex = ease(reflex, 0, 0.022 * dt);
    glare = ease(glare, 0, 0.04 * dt);
    // Steady size is the painted size on a bright page and a little wider on a dark one;
    // only the brief reflex after a sudden brightening narrows them.
    const steadyX = 1 + 0.12 * (1 - light);
    const steadyY = 1 + 0.06 * (1 - light);
    const wantX = clamp(steadyX + reflex * 0.55 + startled * 0.18 + stalk * 0.1, 0.32, 1.25);
    const wantY = clamp(steadyY + reflex * 0.12 + startled * 0.18 + stalk * 0.1, 0.85, 1.22);
    iris.x = ease(iris.x, wantX, 0.12 * dt);
    iris.y = ease(iris.y, wantY, 0.12 * dt);
    for (const pupil of pupils) {
      const free = (1 - dizzy) * awake * (1 - happy);
      pupil.x = ease(pupil.x, look.x * pupil.maxX * free, 0.25 * dt);
      pupil.y = ease(pupil.y, look.y * pupil.maxY * free, 0.25 * dt);
      pupil.node.setAttribute('transform', `translate(${(pupil.x + pupil.cx).toFixed(2)} ${(pupil.y + pupil.cy).toFixed(2)}) scale(${iris.x.toFixed(3)} ${iris.y.toFixed(3)}) translate(${-pupil.cx} ${-pupil.cy})`);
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
    head.tilt = ease(head.tilt, (look.tilt * 5 * attentive + sleep * 4 - nod * 5) * sway + lean, 0.08 * dt);
    head.shiftX = ease(head.shiftX, look.x * 1.5 * sway * attentive, 0.08 * dt);
    // The upward rush presses the head down, like a lift starting fast.
    head.shiftY = ease(head.shiftY, (look.y * (1 - dizzy) * awake * (1 - rush) + sleep * 2.5 + rush * 4 + stalk * 3.5 + nod * 4) * sway + breath - startled * 2 * (1 - rush), 0.12 * dt);
    const orbitX = dizzy * 1.5 * Math.cos(t * 5.5);
    const orbitY = dizzy * Math.sin(t * 11);
    // Crouching flattens it a little, like a cat lowering itself before a pounce.
    const squashX = 1 + (rush * 0.035 + stalk * 0.025) * sway;
    const squashY = 1 - (rush * 0.045 + stalk * 0.035) * sway;
    rig.style.transform = `translate(${(head.shiftX + orbitX + purr + lunge.x * sway).toFixed(2)}px, ${(head.shiftY + orbitY + landing.offset * sway + lunge.y * sway).toFixed(2)}px) rotate(${(head.tilt + wobble).toFixed(2)}deg) scale(${squashX.toFixed(3)}, ${squashY.toFixed(3)})`;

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
    const now = performance.now();
    if (lastMove && pointer) {
      const speed = (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) / Math.max(now - lastMove, 8)) * 1000;
      pointerSpeed = pointerSpeed * 0.8 + speed * 0.2;
      // A sudden dash while it is crouched: pounce toward the pointer.
      if (stalk > 0.6 && speed > 1500 && !reduceMotion.matches) {
        const { box } = avatarBox();
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height / 2);
        const distance = Math.hypot(dx, dy) || 1;
        lunge.vx += (dx / distance) * 3.2;
        lunge.vy += (dy / distance) * 3.2 - 1;
        flick.velocity += 90;
        startled = 1;
        stalk = 0;
        stalkTime = 0;
      }
    }
    lastMove = now;
    pointer = { x: event.clientX, y: event.clientY };
    poke(performance.now());
    trackPetting(event.clientX, event.clientY);
    if (!reduceMotion.matches) trackCircling(event.clientX, event.clientY, performance.now());
  }, { passive: true });
  // Relax back to the painted pose when the pointer leaves the page.
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = null;
    lastPointer = null;
  });
  for (const type of ['scroll', 'keydown', 'pointerdown', 'wheel', 'touchstart']) {
    window.addEventListener(type, () => poke(performance.now()), { passive: true });
  }
  document.addEventListener('visibilitychange', start);
  window.addEventListener('scroll', () => {
    const now = performance.now();
    const elapsed = Math.max(now - lastScroll.time, 8);
    const speed = (Math.abs(window.scrollY - lastScroll.y) / elapsed) * 1000;
    // Ignore the first event after a long pause; its distance is not a speed.
    if (elapsed < 200) scrollSpeed = Math.max(scrollSpeed * 0.7, speed);
    lastScroll = { y: window.scrollY, time: now };
    start();
  }, { passive: true });
  // Typing in the search box wakes it up and keeps it watching.
  if (searchInput) {
    for (const type of ['focus', 'input', 'keyup', 'click']) {
      searchInput.addEventListener(type, () => {
        poke(performance.now());
        start();
      });
    }
  }
  // One nod when you reach the end of an article, after actually scrolling through it.
  const article = document.querySelector('.article-page > .post-content');
  if (article && 'IntersectionObserver' in window) {
    const end = document.createElement('div');
    end.className = 'cat-read-end';
    end.setAttribute('aria-hidden', 'true');
    end.style.height = '1px';
    article.after(end);
    const reader = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting || rushing || window.scrollY < window.innerHeight * 0.4) return;
      reader.disconnect();
      if (reduceMotion.matches) return;
      nodStart = performance.now();
      poke(nodStart);
      start();
    });
    reader.observe(end);
  }
  // Only animate while the cat is on screen.
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    start();
  }).observe(svg);
  reduceMotion.addEventListener?.('change', start);
  // The footer moon sends the page back to the top; the cat goes along for the ride.
  window.addEventListener('backtotop', () => {
    if (reduceMotion.matches || window.scrollY <= 2) return;
    const now = performance.now();
    if (sleep > 0.2) poke(now);
    lastActive = now;
    rushing = true;
    rushStarted = now;
    start();
  });
  // Theme switches change the page colours; look again once their transitions settle.
  const watchLight = () => {
    checkLight();
    setTimeout(checkLight, 120);
    setTimeout(checkLight, 500);
  };
  new MutationObserver(watchLight).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-moon-theme', 'style'] });
  new MutationObserver(watchLight).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', watchLight);
  start();
})();
