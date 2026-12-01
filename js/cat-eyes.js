// The sidebar cat is alive: pupils follow the pointer, the head sways toward it,
// the tail swishes on its own, it blinks now and then, circling the pointer around it
// fast makes it dizzy, stroking it makes it purr, leaving it alone sends it to sleep,
// its pupils react when the page gets brighter or darker, and it hangs on tight when the
// footer moon sends the page whooshing back to the top. A click sends it over to steal a
// kiss from the other cat. It also crouches when the pointer
// wiggles slowly nearby, watches the caret while you type a search, nods when you finish
// reading an article, and puffs up its tail when the page scrolls very fast.
// On wide screens the title moon is its light: the long shadow falls away from the moon.
// Holding the avatar down fills a ring around it and swaps between the black and the white cat.
(() => {
  const avatar = document.querySelector('.info-avatar');
  const headEl = avatar?.querySelector('.cat-head');
  const rig = avatar?.querySelector('.cat-rig');
  if (!rig || !headEl) return;

  const searchInput = document.querySelector('#bilingual-search input');
  const measure = document.createElement('canvas').getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ringProgress = avatar.querySelector('.cat-ring-progress');

  // Each picture is a 240-unit canvas with the 192-unit artwork placed at (24, 48).
  const CANVAS = 240;
  const ORIGIN = { x: 24, y: 48 };
  const LID_SPARE = 30;
  const numbers = text => String(text).trim().split(/\s+/).map(Number);

  // ---- The cat on show: every live part is looked up again after a swap.
  let cat;

  // Binds the given cat, or on start-up the one the page shows. During a swap both cats are
  // briefly visible, so the swap always says which one it means.
  function bindCat(chosen) {
    const variant = chosen || headEl.querySelector(`.cat-variant[data-cat="${headEl.dataset.cat}"]`) || headEl.querySelector('.cat-variant');
    cat = readParts(variant);
    avatar.style.setProperty('--cat-ring', variant.querySelector('.cat-eyes').dataset.ring);
    buildSilhouette(cat);
  }

  // Every live part of one of the two cats.
  function readParts(variant) {
    const svg = variant.querySelector('.cat-eyes');
    const data = svg.dataset;
    const [gazeX, gazeY] = numbers(data.gaze);
    const [baseX, baseY] = numbers(data.tailBase);
    const pose = numbers(data.tailPose);
    const [starX, starY, starRX, starRY] = numbers(data.stars);
    const [zzzX, zzzY] = numbers(data.zzz);
    const [heartX, heartY] = numbers(data.hearts);
    const shadowCanvas = variant.querySelector('.cat-shadow');
    return {
      name: variant.dataset.cat,
      variant,
      img: variant.querySelector('img'),
      shadowContext: shadowCanvas.getContext('2d'),
      svg,
      pupils: [...svg.querySelectorAll('.cat-pupil')].map(node => ({
        node,
        maxX: Number(node.dataset.maxX),
        maxY: Number(node.dataset.maxY),
        cx: Number(node.dataset.cx),
        cy: Number(node.dataset.cy),
        x: 0,
        y: 0
      })),
      // Each eye has a top and a bottom lid that meet a little below the middle.
      lids: [...svg.querySelectorAll('.cat-lid[data-edge="top"]')].map(top => {
        const start = Number(top.dataset.start);
        const end = Number(top.dataset.end);
        return {
          top,
          bottom: top.parentNode.querySelector('.cat-lid[data-edge="bottom"]'),
          start,
          end,
          height: end - start,
          cx: Number(top.dataset.cx),
          reach: Number(top.dataset.reach),
          arch: Number(top.dataset.arch)
        };
      }),
      shut: [...svg.querySelectorAll('.cat-shut')],
      hearts: [...svg.querySelectorAll('.cat-hearts path')],
      zees: [...svg.querySelectorAll('.cat-zzz text')],
      stars: [...svg.querySelectorAll('.cat-stars path')],
      spirals: [...svg.querySelectorAll('.cat-spiral')].map(node => ({
        node,
        cx: Number(node.dataset.cx),
        cy: Number(node.dataset.cy),
        rx: Number(node.dataset.rx),
        ry: Number(node.dataset.ry)
      })),
      tail: svg.querySelector('.cat-tail'),
      fur: svg.querySelector('.cat-tail-fur'),
      tailShadows: [...svg.querySelectorAll('.cat-tail-shadow-copy')].map(node => ({ node, step: Number(node.dataset.step) })),
      tailWidth: Number(data.tailWidth),
      gaze: { x: gazeX, y: gazeY },
      tailBase: { x: baseX, y: baseY },
      tailPose: [{ x: pose[0], y: pose[1] }, { x: pose[2], y: pose[3] }, { x: pose[4], y: pose[5] }],
      starOrbit: { x: starX, y: starY, rx: starRX, ry: starRY },
      zzzFrom: { x: zzzX, y: zzzY },
      heartsFrom: { x: heartX, y: heartY },
      shadowOpacity: Number(data.shadow),
      silhouette: null,
      centroid: { x: CANVAS / 2, y: CANVAS / 2 }
    };
  }

  // ---- Light and shadow: the title moon is the lamp, so the long shadow falls away from it.
  // The shadow is worked out at half resolution: each spot behind the cat (seen from the
  // light) is shaded by how far it is from the cat along the light, fading to nothing,
  // which is the flat long shadow of the original artwork.
  const SHADOW_RES = CANVAS / 2;
  const SHADOW_REACH = 34; // in half-resolution pixels: about 68 canvas pixels long
  // A high light from the top left: the shadow drops steeply down and to the right.
  const DEFAULT_LIGHT = (62 * Math.PI) / 180;
  const work = document.createElement('canvas');
  work.width = work.height = SHADOW_RES;
  const workContext = work.getContext('2d');
  const shadowPixels = workContext.createImageData(SHADOW_RES, SHADOW_RES);
  const titleMoon = document.getElementById('darkToggle');
  let shadowAngle = DEFAULT_LIGHT; // canvas-space direction the shadow points
  let lightAngle = DEFAULT_LIGHT; // the same on screen, before undoing the head's tilt
  let drawnAngle = null;

  // Which half-resolution pixels the cat covers.
  function buildSilhouette(target) {
    const make = () => {
      const outline = document.createElement('canvas');
      outline.width = outline.height = SHADOW_RES;
      const context = outline.getContext('2d');
      context.drawImage(target.img, 0, 0, SHADOW_RES, SHADOW_RES);
      const pixels = context.getImageData(0, 0, SHADOW_RES, SHADOW_RES).data;
      const mask = new Uint8Array(SHADOW_RES * SHADOW_RES);
      for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] > 110 ? 1 : 0;
      target.silhouette = mask;
      drawnAngle = null;
      start();
    };
    if (target.img.complete && target.img.naturalWidth) make();
    else target.img.addEventListener('load', make, { once: true });
  }

  function drawShadow() {
    const mask = cat.silhouette;
    if (!mask) return;
    const ux = Math.cos(shadowAngle);
    const uy = Math.sin(shadowAngle);
    const data = shadowPixels.data;
    const strength = cat.shadowOpacity * 255;
    for (let y = 0; y < SHADOW_RES; y++) {
      for (let x = 0; x < SHADOW_RES; x++) {
        const index = y * SHADOW_RES + x;
        let alpha = 0;
        if (!mask[index]) {
          // Walk back toward the light until the cat is found.
          for (let k = 1; k <= SHADOW_REACH; k++) {
            const sx = Math.round(x - ux * k);
            const sy = Math.round(y - uy * k);
            if (sx < 0 || sy < 0 || sx >= SHADOW_RES || sy >= SHADOW_RES) break;
            if (mask[sy * SHADOW_RES + sx]) {
              alpha = strength * (1 - k / SHADOW_REACH);
              break;
            }
          }
        }
        data[index * 4 + 3] = alpha;
      }
    }
    workContext.putImageData(shadowPixels, 0, 0);
    cat.shadowContext.clearRect(0, 0, CANVAS, CANVAS);
    cat.shadowContext.imageSmoothingEnabled = true;
    cat.shadowContext.drawImage(work, 0, 0, CANVAS, CANVAS);
    // The tail's own short shadow points the same way.
    for (const copy of cat.tailShadows) {
      copy.node.setAttribute('transform', `translate(${(ux * copy.step).toFixed(2)} ${(uy * copy.step).toFixed(2)})`);
    }
    drawnAngle = shadowAngle;
  }

  // Where the light comes from on screen: the title moon when the cat sits beside the page,
  // otherwise the painted direction.
  function measureLight() {
    if (!titleMoon || window.innerWidth < 768) return DEFAULT_LIGHT;
    const moon = titleMoon.getBoundingClientRect();
    const circle = headEl.getBoundingClientRect();
    if (!moon.width || !circle.width) return DEFAULT_LIGHT;
    const toward = Math.atan2(circle.top + circle.height / 2 - (moon.top + moon.height / 2), circle.left + circle.width / 2 - (moon.left + moon.width / 2));
    // The moon hangs high in the sky, so it only nudges the steep shadow toward its side
    // instead of laying the shadow flat along the page.
    return DEFAULT_LIGHT + angleGap(DEFAULT_LIGHT, toward) * 0.15;
  }

  const angleGap = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  const head = { tilt: 0, shiftX: 0, shiftY: 0 };
  let pointer = null;
  // Riding the page back to the top: 0 calm .. 1 holding on for dear life.
  let rush = 0;
  let rushing = false;
  let rushStarted = 0;
  const landing = { offset: 0, velocity: 0 }; // springy bump when the ride stops
  // Stalking: a slow wiggle nearby makes it crouch; a sudden dash makes it lunge.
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
  // The search box popping open: it jumps, then can't help peeking at it.
  const searchBox = document.querySelector('.header-search');
  let searchOpenedAt = -1;
  let curious = 0;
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
  // Long press: hold the avatar to fill the ring and swap cats.
  const HOLD_MS = 1100;
  const TAP_MS = 260; // let go sooner than this and it is a click
  let hold = null;
  let ringShown = 0;
  // Light reflex: steady pupil size follows page brightness; a sudden change overshoots.
  let light = pageLight();
  let reflex = 0; // < 0 just got brighter (squeeze), > 0 just got darker (widen)
  let glare = 0; // brief squint when the page suddenly brightens
  const iris = { x: 1 + 0.12 * (1 - light), y: 1 + 0.06 * (1 - light) };
  let visible = true;
  let frame = 0;
  let last = performance.now();

  const ease = (from, to, rate) => from + (to - from) * Math.min(rate, 1);
  // Seconds on the wall clock: the swish, breathing and other rhythms follow it, so they carry
  // on from one page to the next instead of starting over each time.
  const clock = () => (Date.now() % 1e7) / 1000;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function rotate(point, origin, degrees) {
    const radians = (degrees * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    return { x: origin.x + dx * cos - dy * sin, y: origin.y + dx * sin + dy * cos };
  }

  // Edge at height y, raised by `arch` over the middle of the eye; filled toward `away`.
  function lidPath(eye, y, arch, away) {
    const left = eye.cx - eye.reach;
    const right = eye.cx + eye.reach;
    const outLeft = left - LID_SPARE;
    const outRight = right + LID_SPARE;
    return `M${outLeft} ${away} H${outRight} V${y.toFixed(2)} H${right} Q${eye.cx} ${(y - arch * 2).toFixed(2)} ${left} ${y.toFixed(2)} H${outLeft} Z`;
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

  function checkLight(edgeArrived) {
    // While day and night sweep across the page, the eyes wait until the rim of the circle
    // reaches them (the `themeedge` event) and react right then.
    if (document.documentElement.dataset.themeShift && edgeArrived !== true) return;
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
    const box = cat.svg.getBoundingClientRect();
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
    const dx = target.x - (box.left + (cat.gaze.x + ORIGIN.x) * scale);
    const dy = target.y - (box.top + (cat.gaze.y + ORIGIN.y) * scale);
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

  // Waking takes some disturbing. While it sleeps, movement and noise add up in `stir` (and
  // drain away again when things go quiet). A little only makes the tail twitch; enough of
  // it wakes the cat: it opens its eyes groggily, blinks twice, then notices you, jerks back
  // with its pupils blown wide, and settles down.
  const WAKE = { blinks: [[560, 790], [900, 1130]], startle: 1330, hold: 1750, back: 2600, end: 3400 };
  let stir = 0;
  let stirTwitched = false;
  let wake = null; // { start, startled } while the wake-up plays

  const asleep = () => sleep > 0.4 && !wake;

  // Something happened. `noise` is how much it would disturb a sleeping cat (1 wakes it).
  function poke(now, noise = 0) {
    if (wake) return;
    if (!asleep()) {
      lastActive = now;
      return;
    }
    stir += noise;
    if (stir >= 0.5 && !stirTwitched) {
      stirTwitched = true;
      flick.velocity += 45; // half-heard it: the tail flicks in its sleep
    }
    if (stir >= 1) beginWake(now);
  }

  function beginWake(now) {
    stir = 0;
    stirTwitched = false;
    lastActive = now;
    pet = 0;
    if (!reduceMotion.matches) wake = { start: now, startled: false, away: 1 };
    start();
  }

  // End any sleep or wake-up at once, for things that have their own reaction.
  function wakeNow(now) {
    endKiss();
    wake = null;
    stir = 0;
    stirTwitched = false;
    sleep = 0;
    lastActive = now;
  }

  // The black cat faces left and the white one right. Close in front means within about an
  // avatar's width of its face, on the side it is facing, at head height.
  function closeInFront(point) {
    if (!point) return false;
    const { box } = avatarBox();
    const ahead = (point.x - (box.left + box.width / 2)) * (cat.name === 'black' ? -1 : 1);
    const height = point.y - (box.top + box.height * 0.6);
    return ahead > -box.width * 0.1 && ahead < box.width * 1.1 && Math.abs(height) < box.width * 0.55;
  }

  // How the wake-up looks at this moment, or null when it is over.
  function wakeFrame(now) {
    if (!wake) return null;
    const t = now - wake.start;
    // It only flinches if something is close, right in front of its face; otherwise it just
    // finishes opening its eyes.
    const calm = wake.flinch === false;
    if (t >= (calm ? WAKE.startle + 700 : WAKE.end)) {
      wake = null;
      lastActive = now;
      blinkAt = now + 1800;
      return null;
    }
    const smooth = x => { const c = Math.min(Math.max(x, 0), 1); return c * c * (3 - 2 * c); };
    // Lids: drift from shut to half open, two heavy blinks, then snap wide at the startle.
    let lid = 1 - smooth(t / 520) * 0.58;
    for (const [from, to] of WAKE.blinks) {
      if (t > from && t < to) lid = Math.max(lid, 0.42 + 0.58 * Math.sin(((t - from) / (to - from)) * Math.PI));
    }
    if (t > WAKE.blinks[1][1]) lid = 0.42 - 0.2 * smooth((t - WAKE.blinks[1][1]) / (WAKE.startle - WAKE.blinks[1][1]));
    let recoil = 0;
    let wide = 0;
    if (t >= WAKE.startle && wake.flinch === undefined) {
      wake.flinch = closeInFront(pointer);
      // It jerks back, away from what is in front of it.
      wake.away = cat.name === 'black' ? 1 : -1;
      if (wake.flinch) {
        startled = 1;
        puff = Math.max(puff, 0.55);
        flick.velocity += 150;
      }
    }
    if (t >= WAKE.startle && wake.flinch === false) {
      lid = 0.22 * (1 - smooth((t - WAKE.startle) / 500));
    }
    if (t >= WAKE.startle && wake.flinch) {
      const since = t - WAKE.startle;
      lid = 0;
      // A fast jump back with a little overshoot, a frozen moment, then easing home.
      const out = Math.min(since / 150, 1);
      const jump = 1 + 2.2 * (out - 1) ** 3 + 1.2 * (out - 1) ** 2;
      recoil = t < WAKE.hold ? jump : 1 - smooth((t - WAKE.hold) / (WAKE.back - WAKE.hold));
      wide = smooth(since / 110) * (t < WAKE.hold ? 1 : 1 - smooth((t - WAKE.hold) / (WAKE.end - WAKE.hold)));
    }
    return { lid, recoil, wide, away: wake.away, noticed: t >= WAKE.startle };
  }

  // Moving the pointer across the cat strokes it; the faster the stroke, the more it likes it.
  function trackPetting(x, y) {
    const { box } = avatarBox();
    const over = Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2)) < box.width * 0.48;
    if (over && lastPointer && !hold) {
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
    const t = clock();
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
    // Crouched, only the tip twitches, quick and uneven.
    const twitch = stalk * (7 * Math.sin(t * 13) + 4 * Math.sin(t * 23 + 1));
    const curl = (11 * Math.sin(t * 0.8 + 0.4) + 5 * Math.sin(t * 1.5 + 2) + flick.angle * 0.6) * limp * content + twitch;
    return { sway, curl };
  }

  function drawTail(now, dt, still) {
    if (!cat.tail) return;
    const { sway, curl } = still ? { sway: 0, curl: 0 } : tailAngles(now, dt);
    // The whole tail swings from its root, and the upper half curls a little more.
    const [a, b, c] = cat.tailPose.map(point => rotate(point, cat.tailBase, sway * 0.6));
    const bend = rotate(b, a, curl * 0.4);
    const tip = rotate(rotate(c, a, curl * 0.4), bend, curl);
    const d = `M${cat.tailBase.x} ${cat.tailBase.y} C${a.x.toFixed(2)} ${a.y.toFixed(2)} ${bend.x.toFixed(2)} ${bend.y.toFixed(2)} ${tip.x.toFixed(2)} ${tip.y.toFixed(2)}`;
    cat.tail.setAttribute('d', d);
    // A puffed tail is thicker, with bristles standing out all along it.
    cat.tail.setAttribute('stroke-width', (cat.tailWidth + puff * 4).toFixed(2));
    if (cat.fur) {
      cat.fur.setAttribute('d', d);
      cat.fur.setAttribute('stroke-width', (cat.tailWidth + puff * 13).toFixed(2));
      cat.fur.setAttribute('opacity', puff.toFixed(3));
    }
  }

  // Each cat has its own line under the avatar. On a swap the old line drifts away letter by
  // letter the way the camera pans, bobbing up and down as it goes, starting from the letter
  // at its trailing end; the new line gathers in letter by letter from the side its cat
  // arrives on.
  const mottos = [...document.querySelectorAll('.info-motto')];
  const mottoRuns = new Map();

  // The innermost pieces of text (each line, in each language), in reading order.
  const textParts = motto => [...motto.querySelectorAll('*')].filter(part => !part.children.length && part.textContent);

  // Wrap every character of the language on show in its own span, keeping the spans around them.
  function splitMotto(motto) {
    const chars = [];
    for (const part of textParts(motto).filter(part => part.getClientRects().length)) {
      // English words stay in one piece so lines break where they did before; Chinese can
      // break after any character, as it normally does.
      const words = part.textContent.match(/\s+|[\u2e80-\u9fff\uff00-\uffef]|[^\s\u2e80-\u9fff\uff00-\uffef]+/g) || [];
      part.textContent = '';
      for (const word of words) {
        if (/^\s+$/.test(word)) {
          part.append(word);
          continue;
        }
        const group = document.createElement('span');
        group.className = 'motto-word';
        for (const letter of Array.from(word)) {
          const span = document.createElement('span');
          span.className = 'motto-char';
          span.textContent = letter;
          group.append(span);
          chars.push(span);
        }
        part.append(group);
      }
    }
    return chars;
  }

  function joinMotto(motto) {
    for (const part of motto.querySelectorAll('*')) {
      if (part.firstElementChild?.classList.contains('motto-word')) part.textContent = part.textContent;
    }
  }

  function showMotto(name, way) {
    for (const motto of mottos) {
      mottoRuns.get(motto)?.forEach(animation => animation.cancel());
      mottoRuns.delete(motto);
      motto.classList.remove('is-leaving');
      joinMotto(motto);
    }
    const leaving = mottos.find(motto => !motto.hidden && motto.dataset.cat !== name);
    const coming = mottos.find(motto => motto.dataset.cat === name);
    if (!coming) return;
    coming.hidden = false;
    if (!leaving) return;
    if (reduceMotion.matches || !coming.animate) {
      leaving.hidden = true;
      return;
    }
    // way is -1 when the camera pans so things leave to the left, +1 to the right.
    leaving.classList.add('is-leaving');
    const out = splitMotto(leaving);
    // Leaving to the left starts from the rightmost letter, and the other way round.
    if (way < 0) out.reverse();
    const runs = out.map((letter, index) => {
      const drift = way * (36 + Math.random() * 24);
      const bob = (index % 2 ? 1 : -1) * (5 + Math.random() * 4);
      return letter.animate([
        { transform: 'translate(0, 0)', opacity: 1 },
        { transform: `translate(${drift * 0.35}px, ${bob}px)`, opacity: 0.8, offset: 0.35 },
        { transform: `translate(${drift * 0.7}px, ${-bob * 0.8}px)`, opacity: 0.4, offset: 0.7 },
        { transform: `translate(${drift}px, ${bob * 0.5}px)`, opacity: 0 }
      ], { duration: 650, delay: index * 28, easing: 'ease-in', fill: 'forwards' });
    });
    const gathered = splitMotto(coming);
    // The new line builds up from the side its cat comes in from.
    if (way < 0) gathered.reverse();
    gathered.forEach((letter, index) => {
      runs.push(letter.animate([
        { transform: `translate(${-way * 14}px, ${index % 2 ? 4 : -4}px)`, opacity: 0 },
        { transform: 'translate(0, 0)', opacity: 1 }
      ], { duration: 420, delay: 220 + index * 24, easing: 'ease-out', fill: 'backwards' }));
    });
    mottoRuns.set(coming, runs);
    const total = Math.max(650 + out.length * 28, 640 + gathered.length * 24);
    setTimeout(() => {
      if (mottoRuns.get(coming) !== runs) return;
      mottoRuns.delete(coming);
      leaving.hidden = true;
      leaving.classList.remove('is-leaving');
      joinMotto(leaving);
      joinMotto(coming);
    }, total + 50);
  }

  // The full ring bursts: a shockwave, a flick of the avatar and sparks flung off the rim,
  // carried along the way the ring was filling. Drawn on the page itself so the sidebar's
  // edges never clip it.
  function burstRing() {
    const ring = avatar.querySelector('.cat-ring');
    if (!ring || reduceMotion.matches || !ring.animate) return;
    const box = ring.getBoundingClientRect();
    const colour = getComputedStyle(avatar).getPropertyValue('--cat-ring').trim() || '#ffd24a';
    const radius = box.width * 0.47;
    const turn = cat.name === 'white' ? -1 : 1; // black fills clockwise, white the other way
    const burst = document.createElement('div');
    burst.className = 'cat-burst';
    burst.setAttribute('aria-hidden', 'true');
    burst.style.left = `${box.left + box.width / 2}px`;
    burst.style.top = `${box.top + box.height / 2}px`;
    burst.style.setProperty('--burst-colour', colour);
    document.body.append(burst);

    const wave = document.createElement('i');
    wave.className = 'cat-burst-wave';
    wave.style.width = wave.style.height = `${radius * 2}px`;
    burst.append(wave);
    wave.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, borderWidth: '5px' },
      { transform: 'translate(-50%, -50%) scale(1.42)', opacity: 0, borderWidth: '1px' }
    ], { duration: 520, easing: 'cubic-bezier(.15, .7, .3, 1)', fill: 'forwards' });

    const colours = [colour, '#ffd24a', '#ff8a3d', '#ffe98a', colour];
    const count = 44;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const out = 18 + Math.random() * 46;
      const swirl = turn * (6 + Math.random() * 24);
      const from = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      const to = {
        x: from.x + Math.cos(angle) * out - Math.sin(angle) * swirl,
        y: from.y + Math.sin(angle) * out + Math.cos(angle) * swirl
      };
      const heading = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      const spark = document.createElement('i');
      spark.className = 'cat-burst-spark';
      const dot = Math.random() < 0.3;
      spark.style.width = `${dot ? 4 : 7 + Math.random() * 9}px`;
      spark.style.height = `${dot ? 4 : 2 + Math.random()}px`;
      spark.style.background = colours[i % colours.length];
      burst.append(spark);
      const at = (x, y, size) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${heading.toFixed(0)}deg) scale(${size})`;
      spark.animate([
        { transform: at(from.x, from.y, 1), opacity: 1 },
        { transform: at(to.x, to.y, 1), opacity: 1, offset: 0.62 },
        // The last of it sags as it burns out.
        { transform: at(to.x + (to.x - from.x) * 0.15, to.y + 14 + Math.random() * 10, 0.2), opacity: 0 }
      ], { duration: 480 + Math.random() * 380, easing: 'cubic-bezier(.1, .7, .35, 1)', fill: 'forwards' });
    }
    avatar.querySelector('.cat-face')?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: 0.35 }, { transform: 'scale(1)' }],
      { duration: 340, easing: 'ease-out' }
    );
    setTimeout(() => burst.remove(), 1000);
  }

  // ---- A stolen kiss: click the avatar and the cat on show creeps over to the other cat's
  // screen and kisses it. The colour sweeping across behind them shows the way travelled
  // (the white cat's blue lies to the left, the black cat's orange to the right).
  // Positions are fractions of the cat layer; the kiss point is where the muzzles meet.
  const KISS = { creep: 500, arrive: 2000, lean: 2450, touch: 2750, part: 3900, leave: 4300, end: 5600 };
  const KISS_SIZE = 0.72;
  const KISS_POINT = { x: 0.5, y: 0.6 };
  const KISS_TILT = 14; // degrees: tipping the head back brings the muzzle forward
  // For each cat: the point the head turns about, and where its muzzle is once tipped.
  const FACE = {
    black: { pivot: { x: 0.433, y: 0.667 }, muzzle: { x: 0.181, y: 0.702 }, faces: -1 },
    white: { pivot: { x: 0.567, y: 0.667 }, muzzle: { x: 0.813, y: 0.702 }, faces: 1 }
  };
  let kiss = null;

  const smoothStep = x => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
  const phase = (t, from, to) => smoothStep((t - from) / (to - from));
  const blend = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, size: a.size + (b.size - a.size) * k, tilt: a.tilt + (b.tilt - a.tilt) * k });

  // Where a cat stands to be touching muzzles (a hair of overlap so they truly meet).
  function kissPose(name) {
    const face = FACE[name];
    return {
      x: KISS_POINT.x - KISS_SIZE * face.muzzle.x - face.faces * 0.011,
      y: KISS_POINT.y - KISS_SIZE * face.muzzle.y,
      size: KISS_SIZE,
      tilt: -face.faces * KISS_TILT
    };
  }

  function placeCat(target, pose) {
    const { pivot } = FACE[target.name];
    target.variant.style.transformOrigin = '0 0';
    target.variant.style.transform = `translate(${(pose.x * 100).toFixed(2)}%, ${(pose.y * 100).toFixed(2)}%) scale(${pose.size.toFixed(3)}) `
      + `translate(${pivot.x * 100}%, ${pivot.y * 100}%) rotate(${pose.tilt.toFixed(2)}deg) translate(${-pivot.x * 100}%, ${-pivot.y * 100}%)`;
  }

  function setEyes(target, lid, closedLine, lookX, wide) {
    for (const eye of target.lids) {
      const topEdge = eye.start + eye.height * 0.6 * lid;
      const bottomEdge = eye.end - eye.height * 0.4 * lid;
      eye.top.setAttribute('d', lidPath(eye, topEdge, eye.arch, eye.start - LID_SPARE));
      eye.bottom.setAttribute('d', lidPath(eye, bottomEdge, eye.arch * lid, eye.end + LID_SPARE));
    }
    for (const line of target.shut) line.style.opacity = closedLine.toFixed(3);
    for (const pupil of target.pupils) {
      const x = pupil.cx + lookX * pupil.maxX;
      pupil.node.style.opacity = '1';
      pupil.node.setAttribute('transform', `translate(${x.toFixed(2)} ${pupil.cy}) scale(${wide.toFixed(3)}) translate(${-pupil.cx} ${-pupil.cy})`);
    }
  }

  const kissParts = target => ({
    body: target.svg.querySelector('.cat-kiss-body'),
    blush: target.svg.querySelector('.cat-blush'),
    shadows: [target.variant.querySelector('.cat-shadow'), target.svg.querySelector('.cat-tail-shadow')]
  });

  function startKiss() {
    if (kiss || wake || panning || hold || sleep > 0.2 || dizzy > 0 || rushing || searchOpenedAt >= 0) return;
    if (reduceMotion.matches) return;
    const hostVariant = headEl.querySelector(`.cat-variant:not([data-cat="${cat.name}"])`);
    const host = readParts(hostVariant);
    const way = FACE[cat.name].faces; // which way the visitor travels
    const sky = document.createElement('span');
    sky.className = 'cat-kiss-sky';
    sky.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    headEl.insertBefore(sky, rig);
    hostVariant.hidden = false;
    hostVariant.style.zIndex = '1';
    cat.variant.style.zIndex = '2';
    rig.style.transform = '';
    const parts = [kissParts(cat), kissParts(host)];
    parts.forEach(part => part.body.setAttribute('opacity', '1'));
    // The visited cat has no drawn shadow yet; both go without while they are together.
    parts[1].shadows.forEach(node => { node.style.opacity = '0'; });
    kiss = { start: performance.now(), visitor: cat, host, way, sky, parts, hearts: 0 };
    pet = 0;
    stalk = 0;
    stalkTime = 0;
    start();
  }

  function endKiss() {
    if (!kiss) return;
    const { visitor, host, sky, parts } = kiss;
    kiss = null;
    sky.remove();
    for (const target of [visitor, host]) {
      target.variant.style.transform = '';
      target.variant.style.transformOrigin = '';
      target.variant.style.zIndex = '';
    }
    setEyes(host, 0, 0, 0, 1);
    host.variant.hidden = true;
    parts.forEach(part => {
      part.body.setAttribute('opacity', '0');
      part.blush.setAttribute('opacity', '0');
      part.shadows.forEach(node => { node.style.opacity = ''; });
    });
    drawnAngle = null;
    blinkAt = performance.now() + 1200;
    lastActive = performance.now();
  }

  // Little hearts floating up from where they kissed.
  function throwHearts(count) {
    const box = headEl.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'cat-burst';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = `${box.left + box.width * (-0.04 + KISS_POINT.x * 1.08)}px`;
    layer.style.top = `${box.top + box.height * (-0.04 + (KISS_POINT.y - 0.06) * 1.08)}px`;
    document.body.append(layer);
    for (let i = 0; i < count; i++) {
      const heart = document.createElement('i');
      heart.textContent = '\u2665';
      const size = i === 0 ? 30 : 12 + Math.random() * 9;
      heart.style.cssText = `font-style:normal;line-height:1;font-size:${size}px;color:${i % 3 === 2 ? '#ff8fab' : '#ff4d73'};text-shadow:0 0 3px #fff`;
      layer.append(heart);
      const drift = i === 0 ? 0 : (i % 2 ? 1 : -1) * (10 + Math.random() * 34);
      const rise = i === 0 ? 62 : 38 + Math.random() * 46;
      const at = (x, y, scale) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale})`;
      heart.animate([
        { transform: at(0, 0, 0.2), opacity: 0 },
        { transform: at(drift * 0.35, -rise * 0.35, 1.15), opacity: 1, offset: 0.22 },
        { transform: at(drift * 0.85, -rise * 0.75, 1), opacity: 0.95, offset: 0.7 },
        { transform: at(drift, -rise, 0.85), opacity: 0 }
      ], { duration: 1200 + Math.random() * 400, delay: i * 90, easing: 'ease-out', fill: 'both' });
    }
    setTimeout(() => layer.remove(), 2600);
  }

  function runKiss(now, dt) {
    const t = now - kiss.start;
    if (t >= KISS.end) {
      endKiss();
      return;
    }
    const { visitor, host, way, sky, parts } = kiss;
    lastActive = now;
    // Out on the way there (0 -> 1), and back again afterwards.
    const out = phase(t, KISS.creep, KISS.arrive) * (1 - phase(t, KISS.leave, KISS.end));
    const lean = phase(t, KISS.lean, KISS.touch) * (1 - phase(t, KISS.part, KISS.leave));

    // The seam between the two colours crosses the circle as the visitor travels.
    const seam = way < 0 ? -20 + out * 140 : 120 - out * 140;
    sky.style.background = `linear-gradient(90deg, #04b6f9 ${(seam - 16).toFixed(1)}%, #fdac01 ${(seam + 16).toFixed(1)}%)`;

    const home = { x: 0, y: 0, size: 1, tilt: 0 };
    const meet = kissPose(visitor.name);
    const near = { x: meet.x - way * 0.11, y: meet.y, size: meet.size, tilt: -way * 2 };
    const pose = blend(blend(home, near, out), meet, lean);
    // Three tiptoe hops on the way, a duck of the head before setting off.
    const travelling = t > KISS.creep && t < KISS.arrive ? (t - KISS.creep) / (KISS.arrive - KISS.creep) : 0;
    pose.y -= Math.abs(Math.sin(travelling * Math.PI * 3)) * 0.035;
    pose.y += Math.sin(phase(t, 0, KISS.creep) * Math.PI) * 0.025;
    // A soft squeeze as they touch.
    const kissing = t > KISS.touch && t < KISS.part;
    const press = kissing ? Math.max(0, Math.sin(((t - KISS.touch) / (KISS.part - KISS.touch)) * Math.PI * 2)) : 0;
    pose.x += way * press * 0.012;
    placeCat(visitor, pose);

    // The other cat slides into view from its own side and tips its face to meet the kiss.
    const spot = kissPose(host.name);
    const away = { x: spot.x + way * 0.82, y: spot.y, size: spot.size, tilt: 0 };
    const waiting = { x: spot.x, y: spot.y, size: spot.size, tilt: 0 };
    const hostPose = blend(blend(away, waiting, out), spot, lean);
    hostPose.x -= way * press * 0.006;
    placeCat(host, hostPose);

    // Both close their eyes for the kiss and open them again after pulling apart.
    const closed = phase(t, KISS.lean + 80, KISS.touch) * (1 - phase(t, KISS.part + 120, KISS.part + 420));
    const line = clamp((closed - 0.75) * 4, 0, 1);
    const glance = t < KISS.arrive ? way : 0;
    setEyes(visitor, closed, line, glance || way * 0.6, 1.04);
    // Unaware at first, looking elsewhere; wide-eyed for a moment as the visitor leans in.
    const surprised = t > KISS.arrive && t < KISS.lean + 80 ? 1.2 : 1;
    const hostBlink = t > 1500 && t < 1700 ? Math.sin(((t - 1500) / 200) * Math.PI) : 0;
    setEyes(host, Math.max(closed, hostBlink), line, t < KISS.arrive ? way * 0.8 : -way * 0.7, surprised);

    const rosy = phase(t, KISS.touch, KISS.touch + 300) * (1 - phase(t, KISS.leave + 500, KISS.end - 200));
    parts.forEach(part => part.blush.setAttribute('opacity', (rosy * 0.8).toFixed(3)));
    parts[0].shadows.forEach(node => { node.style.opacity = (1 - clamp(out * 4, 0, 1)).toFixed(3); });

    if (kiss.hearts === 0 && t >= KISS.touch) {
      kiss.hearts = 1;
      throwHearts(6);
    } else if (kiss.hearts === 1 && t >= KISS.touch + 600) {
      kiss.hearts = 2;
      throwHearts(4);
    }
    drawTail(now, dt, false);
  }

  // Swap to the other cat like a camera panning across: the current cat slides out of the
  // circle, the other slides in, and the background colour fades between them.
  let panning = false;
  function swapCat() {
    if (panning) return;
    const next = cat.name === 'black' ? 'white' : 'black';
    try {
      localStorage.setItem('laysay-cat', next);
    } catch {
      // Private windows may refuse storage; the swap still works for this visit.
    }
    const outgoing = cat.variant;
    const incoming = headEl.querySelector(`.cat-variant[data-cat="${next}"]`);
    // The white cat waits to the left of the black one. way is which way the pictures slide:
    // +1 (to the right) brings in the white cat, -1 brings back the black one.
    const way = next === 'white' ? 1 : -1;
    incoming.hidden = false;
    headEl.dataset.cat = next;
    bindCat(incoming);
    showMotto(next, way);
    startled = 0.5;
    wakeNow(performance.now());
    if (reduceMotion.matches || !incoming.animate) {
      outgoing.hidden = true;
      return;
    }
    panning = true;
    const timing = { duration: 720, easing: 'cubic-bezier(.65, 0, .35, 1)' };
    outgoing.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${way * 100}%)` }], timing);
    const arrive = incoming.animate([{ transform: `translateX(${-way * 100}%)` }, { transform: 'translateX(0)' }], timing);
    // Tidy up when the pan ends, or shortly after in case the tab was hidden mid-pan.
    const settle = () => {
      if (!panning) return;
      outgoing.hidden = outgoing !== cat.variant;
      panning = false;
    };
    arrive.onfinish = arrive.oncancel = settle;
    setTimeout(settle, timing.duration + 150);
  }

  function step(now) {
    frame = 0;
    const dt = Math.min(now - last, 64) / 16.7;
    last = now;
    if (kiss) {
      runKiss(now, dt);
      if (visible && !document.hidden) frame = requestAnimationFrame(step);
      return;
    }
    const still = reduceMotion.matches;
    const wantDizzy = !still && now < dizzyUntil ? 1 : 0;
    dizzy = ease(dizzy, wantDizzy, 0.08 * dt);
    if (Math.abs(dizzy - wantDizzy) < 0.01) dizzy = wantDizzy;

    // Long press: the ring fills while held, then the cats swap.
    if (hold) {
      const progress = clamp((now - hold.start - TAP_MS) / (HOLD_MS - TAP_MS), 0, 1);
      ringShown = progress;
      lastActive = now;
      if (progress >= 1) {
        hold = null;
        avatar.classList.remove('is-holding');
        // Full: it pops in a shower of sparks instead of winding back.
        ringShown = 0;
        burstRing();
        swapCat();
      }
    } else {
      ringShown = ease(ringShown, 0, 0.18 * dt);
      if (ringShown < 0.005) ringShown = 0;
    }
    if (ringProgress) {
      ringProgress.setAttribute('stroke-dashoffset', (100 - ringShown * 100).toFixed(2));
      // A round cap would leave a dot at the top of an empty ring.
      ringProgress.style.opacity = ringShown > 0.004 ? '1' : '0';
    }

    if (dizzy > 0) lastActive = now;
    pet = ease(pet, 0, 0.025 * dt);
    petLean = ease(petLean, 0, 0.03 * dt);
    happy = ease(happy, dizzy ? 0 : clamp((pet - 0.3) * 1.6, 0, 1), 0.12 * dt);
    if (happy < 0.01) happy = 0;
    const waking = wakeFrame(now);
    stir = Math.max(0, stir - 0.0045 * dt);
    if (stir < 0.2) stirTwitched = false;
    const wantSleep = !waking && now - lastActive > SLEEP_AFTER ? 1 : 0;
    // Drift off slowly; come round gently while waking, otherwise at once.
    sleep = wantSleep ? ease(sleep, 1, 0.012 * dt) : ease(sleep, 0, (waking ? 0.05 : 0.35) * dt);
    if (sleep < 0.01) sleep = 0;
    startled = ease(startled, 0, 0.05 * dt);
    if (startled < 0.01) startled = 0;

    // Eyelids: droop with sleep, snap shut for blinks, stay open while startled.
    // Petted, the eyes settle half-closed like a content cat's, with a slow blink now and then.
    const t = clock();
    const slowPhase = t % 2.8;
    const slowBlink = happy > 0.5 && slowPhase < 0.9 ? Math.sin((slowPhase / 0.9) * Math.PI) * happy : 0;
    const nodLid = nodStart >= 0 ? Math.sin(Math.PI * clamp((now - nodStart) / 900, 0, 1)) * 0.5 : 0;
    const lid = waking ? waking.lid : Math.max(clamp(sleep * 1.15, 0, 1), slowBlink, nodLid, dizzy ? 0 : blinkShape(now)) * (1 - startled);
    for (const eye of cat.lids) {
      const topShut = Math.max(lid, 0.8 * happy * (1 - startled), glare);
      const bottomShut = Math.max(lid, 0.4 * happy * (1 - startled), glare * 0.5);
      const topEdge = eye.start + eye.height * 0.6 * topShut;
      const bottomEdge = eye.end - eye.height * 0.4 * bottomShut;
      eye.top.setAttribute('d', lidPath(eye, topEdge, eye.arch, eye.start - LID_SPARE));
      // The lower lid only arches as it rises, so an open eye keeps its round bottom.
      eye.bottom.setAttribute('d', lidPath(eye, bottomEdge, eye.arch * bottomShut, eye.end + LID_SPARE));
    }
    // Asleep, a thin line marks each closed eye.
    const shutOpacity = waking ? 0 : clamp((sleep - 0.75) * 4, 0, 1) * (1 - startled) * (1 - happy);
    for (const line of cat.shut) line.style.opacity = shutOpacity.toFixed(3);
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
    if (fast > 0 && !asleep() && !waking) startled = Math.max(startled, fast * 0.9);

    // Stalking: the pointer creeping slowly a little way off, never on the cat itself.
    let stalking = false;
    if (pointer && lastMove && now - lastMove < 250 && !rushing && !happy && sleep < 0.2 && !dizzy && !waking) {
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

    // After the jump it creeps toward the search box for a look, draws back, and tries again.
    const sinceSearch = searchOpenedAt < 0 ? -1 : now - searchOpenedAt;
    curious = ease(curious, sinceSearch > 750 ? 1 : 0, 0.05 * dt);
    if (curious < 0.01) curious = 0;
    let toSearch = 0; // -1 the box is to the left, +1 to the right
    let recoil = 0;
    if (sinceSearch >= 0 && searchInput) {
      const box = searchInput.getBoundingClientRect();
      const circle = headEl.getBoundingClientRect();
      toSearch = box.left + box.width / 2 < circle.left + circle.width / 2 ? -1 : 1;
      if (sinceSearch < 750) recoil = Math.sin(Math.PI * Math.min(sinceSearch / 750, 1));
    }
    // A slow lean in, a hold at the furthest point, then back.
    const peek = curious * clamp(0.5 - 0.75 * Math.cos(((sinceSearch - 750) / 2600) * Math.PI * 2), 0, 1);

    // While a search is being typed, it watches the caret instead of the pointer.
    const typing = searchInput && document.activeElement === searchInput ? caretPoint() : null;
    const pointerLook = aim(typing || pointer);
    // Mid-ride it stares straight up at where the page is heading.
    const look = {
      x: pointerLook.x * (1 - rush),
      y: pointerLook.y * (1 - rush) - rush,
      tilt: pointerLook.tilt * (1 - rush)
    };
    // Groggy eyes stay put; once it has noticed you they fix on the pointer.
    const awake = waking ? (waking.noticed ? 1 : 0.1) : 1 - sleep;
    reflex = ease(reflex, 0, 0.022 * dt);
    glare = ease(glare, 0, 0.04 * dt);
    // Steady size is the painted size on a bright page and a little wider on a dark one;
    // only the brief reflex after a sudden brightening narrows them.
    const steadyX = 1 + 0.12 * (1 - light);
    const steadyY = 1 + 0.06 * (1 - light);
    const excited = startled * 0.18 + stalk * 0.1 + curious * 0.1;
    const wantX = clamp(steadyX + reflex * 0.55 + excited, 0.32, 1.25);
    const wantY = clamp(steadyY + reflex * 0.12 + excited, 0.85, 1.22);
    // Startled awake, the pupils blow up far past their usual size, then shrink back.
    const blown = waking ? waking.wide : 0;
    iris.x = ease(iris.x, wantX + (1.42 - wantX) * blown, (blown ? 0.45 : 0.12) * dt);
    iris.y = ease(iris.y, wantY + (1.32 - wantY) * blown, (blown ? 0.45 : 0.12) * dt);
    for (const pupil of cat.pupils) {
      const free = (1 - dizzy) * awake * (1 - happy);
      pupil.x = ease(pupil.x, look.x * pupil.maxX * free, 0.25 * dt);
      pupil.y = ease(pupil.y, look.y * pupil.maxY * free, 0.25 * dt);
      pupil.node.setAttribute('transform', `translate(${(pupil.x + pupil.cx).toFixed(2)} ${(pupil.y + pupil.cy).toFixed(2)}) scale(${iris.x.toFixed(3)} ${iris.y.toFixed(3)}) translate(${-pupil.cx} ${-pupil.cy})`);
      pupil.node.style.opacity = (1 - dizzy).toFixed(3);
    }

    for (const spiral of cat.spirals) {
      spiral.node.style.opacity = dizzy.toFixed(3);
      if (dizzy > 0) spiral.node.setAttribute('d', spiralPath(spiral, t * 9));
    }
    const orbit = cat.starOrbit;
    cat.stars.forEach((star, index) => {
      star.style.opacity = dizzy.toFixed(3);
      if (!dizzy) return;
      const angle = t * 3.2 + (index * Math.PI * 2) / cat.stars.length;
      const x = orbit.x + Math.cos(angle) * orbit.rx;
      const y = orbit.y + Math.sin(angle) * orbit.ry;
      const size = 0.7 + 0.3 * Math.sin(angle);
      star.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(2)}) rotate(${(t * 140).toFixed(1)})`);
    });

    // Zs drift up from beside the head while asleep.
    cat.zees.forEach((zee, index) => {
      const cycle = ((t / 2.4 + index / cat.zees.length) % 1);
      const x = cat.zzzFrom.x + cycle * 22 + Math.sin(cycle * Math.PI * 2) * 3;
      const y = cat.zzzFrom.y - cycle * 52;
      const size = 0.55 + cycle * 0.7;
      zee.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(2)})`);
      zee.style.opacity = (clamp((sleep - 0.8) * 5, 0, 1) * Math.sin(cycle * Math.PI) * 0.95).toFixed(3);
    });

    // Little hearts rise while it is being petted.
    cat.hearts.forEach((heart, index) => {
      const cycle = ((t / 1.8 + index / cat.hearts.length) % 1);
      const x = cat.heartsFrom.x + index * 16 + Math.sin(cycle * Math.PI * 3 + index) * 3;
      const y = cat.heartsFrom.y - cycle * 46;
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
    head.tilt = ease(head.tilt, (look.tilt * 5 * attentive + sleep * 4 - nod * 5 + toSearch * (peek * 11 - recoil * 6)) * sway + lean, 0.08 * dt);
    head.shiftX = ease(head.shiftX, (look.x * 1.5 * attentive + toSearch * (peek * 6 - recoil * 5)) * sway, 0.1 * dt);
    // The upward rush presses the head down, like a lift starting fast.
    head.shiftY = ease(head.shiftY, (look.y * (1 - dizzy) * awake * (1 - rush) + sleep * 2.5 + rush * 4 + stalk * 3.5 + nod * 4 - peek * 3.5) * sway + breath - startled * 2 * (1 - rush), 0.12 * dt);
    const orbitX = dizzy * 1.5 * Math.cos(t * 5.5);
    const orbitY = dizzy * Math.sin(t * 11);
    // Crouching flattens it a little, like a cat lowering itself.
    const squashX = 1 + (rush * 0.035 + stalk * 0.025) * sway;
    const squashY = 1 - (rush * 0.045 + stalk * 0.035) * sway;
    // The jerk backwards on waking: away, up a touch, leaning back and drawn in.
    const jerk = waking ? waking.recoil * sway : 0;
    const side = waking ? waking.away : 1;
    const turn = head.tilt + wobble + side * jerk * 9;
    rig.style.transform = `translate(${(head.shiftX + orbitX + purr + lunge.x * sway + side * jerk * 8).toFixed(2)}px, ${(head.shiftY + orbitY + landing.offset * sway + lunge.y * sway - jerk * 3).toFixed(2)}px) rotate(${turn.toFixed(2)}deg) scale(${(squashX * (1 - jerk * 0.05)).toFixed(3)}, ${(squashY * (1 + jerk * 0.035)).toFixed(3)})`;

    // The shadow falls away from the moon. The cat's own tilt is undone, so the shadow keeps
    // its direction however the head moves.
    lightAngle = measureLight();
    const wantShadow = lightAngle - (turn * Math.PI) / 180;
    shadowAngle += angleGap(shadowAngle, wantShadow) * Math.min(0.2 * dt, 1);
    if (drawnAngle === null || Math.abs(angleGap(drawnAngle, shadowAngle)) > 0.012) drawShadow();

    drawTail(now, dt, still);
    if (visible && !document.hidden) frame = requestAnimationFrame(step);
  }

  function start() {
    if (!frame && visible && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  bindCat();
  // The line under the avatar always belongs to the cat on show.
  const matchMotto = () => mottos.forEach(motto => { motto.hidden = motto.dataset.cat !== cat.name; });
  matchMotto();
  // Back and Forward can bring a page back as it was left; follow the latest choice.
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    endKiss();
    let choice;
    try {
      choice = localStorage.getItem('laysay-cat') || 'black';
    } catch {
      return;
    }
    if (choice !== cat.name) {
      const variants = [...headEl.querySelectorAll('.cat-variant')];
      variants.forEach(variant => { variant.hidden = variant.dataset.cat !== choice; });
      headEl.dataset.cat = choice;
      bindCat(variants.find(variant => variant.dataset.cat === choice));
      matchMotto();
    }
    start();
  });

  window.addEventListener('pointermove', event => {
    const now = performance.now();
    if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 12) cancelHold();
    if (lastMove && pointer) {
      const speed = (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) / Math.max(now - lastMove, 8)) * 1000;
      pointerSpeed = pointerSpeed * 0.8 + speed * 0.2;
      // A sudden dash while it is crouched: a quick lunge toward the pointer.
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
    // How much this movement would disturb a sleeping cat: it takes a good deal of moving
    // about, and less of it when close to the cat.
    let noise = 0;
    if (pointer && asleep()) {
      const { box } = avatarBox();
      const near = Math.hypot(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2)) < box.width * 1.5;
      noise = (Math.min(Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y), 120) / 2200) * (near ? 2 : 1);
    }
    lastMove = now;
    pointer = { x: event.clientX, y: event.clientY };
    poke(performance.now(), noise);
    if (!asleep() && !wake) {
      trackPetting(event.clientX, event.clientY);
      if (!reduceMotion.matches) trackCircling(event.clientX, event.clientY, performance.now());
    }
    start();
  }, { passive: true });
  // Relax back to the painted pose when the pointer leaves the page.
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = null;
    lastPointer = null;
  });
  // Other disturbances, each with how much it bothers a sleeping cat.
  for (const [type, noise] of [['scroll', 0.04], ['wheel', 0], ['keydown', 0.2], ['pointerdown', 0.35], ['touchstart', 0.25]]) {
    window.addEventListener(type, event => {
      // Tapping the cat itself wakes it straight into the wake-up.
      const onCat = type === 'pointerdown' && avatar.contains(event.target);
      poke(performance.now(), onCat ? 1 : noise);
    }, { passive: true });
  }

  // Long press on the avatar: the ring fills, then the other cat takes its place.
  function cancelHold() {
    if (!hold) return;
    hold = null;
    avatar.classList.remove('is-holding');
    start();
  }
  avatar.addEventListener('pointerdown', event => {
    if (event.button !== 0 || kiss) return;
    hold = { start: performance.now(), x: event.clientX, y: event.clientY };
    avatar.dataset.holdCat = cat.name; // decides which way the ring fills
    avatar.classList.add('is-holding');
    start();
  });
  window.addEventListener('pointerup', event => {
    const clicked = hold && performance.now() - hold.start < TAP_MS && avatar.contains(event.target);
    cancelHold();
    if (clicked) startKiss();
  });
  window.addEventListener('pointercancel', cancelHold);
  window.addEventListener('blur', cancelHold);
  avatar.addEventListener('contextmenu', event => event.preventDefault());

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
  if (searchBox) {
    new MutationObserver(() => {
      const open = searchBox.classList.contains('is-open');
      if (!open) {
        searchOpenedAt = -1;
        return;
      }
      if (searchOpenedAt >= 0) return;
      const now = performance.now();
      searchOpenedAt = now;
      wakeNow(now);
      if (!reduceMotion.matches) {
        // The jolt: eyes wide, a hop, fur up and a lash of the tail.
        startled = 1;
        landing.velocity -= 9;
        puff = Math.max(puff, 0.85);
        flick.velocity += 150;
      }
      start();
    }).observe(searchBox, { attributes: true, attributeFilter: ['class'] });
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
      if (asleep() || wake) return;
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
  }).observe(headEl);
  reduceMotion.addEventListener?.('change', start);
  // The footer moon sends the page back to the top; the cat goes along for the ride.
  window.addEventListener('backtotop', () => {
    if (reduceMotion.matches || window.scrollY <= 2) return;
    const now = performance.now();
    wakeNow(now);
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
  new MutationObserver(watchLight).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-moon-theme', 'data-theme-shift', 'style'] });
  new MutationObserver(watchLight).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', watchLight);
  window.addEventListener('themeedge', () => checkLight(true));
  start();
})();
