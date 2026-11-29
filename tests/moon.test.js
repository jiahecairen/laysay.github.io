'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const palettes = require('../themes/maupassant/moon-palettes.json');
const script = fs.readFileSync('themes/maupassant/source/js/moon.js', 'utf8');

function setup(selected) {
  const classes = new Set();
  const classList = {
    add: (...names) => names.forEach(name => classes.add(name)),
    remove: (...names) => names.forEach(name => classes.delete(name)),
    contains: name => classes.has(name),
    toggle(name, on = !classes.has(name)) { on ? classes.add(name) : classes.delete(name); }
  };
  const events = {};
  const moon = {
    textContent: '', classList, setPointerCapture() {}, setAttribute() {},
    addEventListener: (name, fn) => { events[name] = fn; },
    click: () => events.click()
  };
  const footer = { textContent: '', addEventListener() {} };
  const root = { lang: 'zh-CN', style: { setProperty() {} }, dataset: selected ? { moonTheme: selected } : {}, classList };
  const document = {
    hidden: false, title: 'Article | Lay🌓Say', documentElement: root,
    getElementById: name => ({ darkToggle: moon, footerMoon: footer,
      'moon-palettes': { textContent: JSON.stringify(palettes) }, 'moon-theme-status': {} })[name],
    addEventListener() {}
  };
  let tick, timer;
  vm.runInNewContext(script, {
    document,
    window: { matchMedia: () => ({ matches: false }) },
    // Two kinds of timer: the 3 s press-and-hold, and the chain that steps the moon's phase.
    setTimeout(fn, ms) {
      if (ms === 3000) { timer = fn; return 'hold'; }
      tick = fn;
      return 'phase';
    },
    clearTimeout(id) { if (id === 'hold') timer = null; }
  });
  return { root, document, moon, footer, events, tick: () => tick(), complete: () => timer() };
}

test('each phase freezes until release, selects its palette, then resumes', () => {
  for (const [id, palette] of Object.entries(palettes)) {
    const s = setup(id);
    s.events.pointerdown({ button: 0, pointerId: 1 });
    for (let i = 0; i < 3; i++) s.tick();
    assert.equal(s.moon.textContent, palette.emoji);
    assert.equal(s.footer.textContent, palette.emoji);
    s.complete();
    s.tick();
    assert.equal(s.moon.textContent, palette.emoji, 'still frozen after the threshold');
    assert.equal(s.root.dataset.moonTheme, id);
    assert.equal(s.root.classList.contains('dark-mode'), palette.dark);
    s.events.pointerup();
    s.events.click();
    assert.equal(s.root.dataset.moonTheme, id, 'release click preserves chosen palette');
    s.tick();
    assert.notEqual(s.moon.textContent, palette.emoji, 'cycling resumes on release');
    assert(s.document.title.includes(s.moon.textContent));
  }
});

test('early release, cancellation and keyboard activation preserve click behavior', () => {
  const s = setup();
  s.events.pointerdown({ button: 0, pointerId: 1 });
  s.events.pointerup();
  s.events.click();
  assert.equal(s.root.classList.contains('dark-mode'), true);
  s.events.pointerdown({ button: 0, pointerId: 2 });
  s.events.pointercancel();
  s.tick();
  assert.equal(s.root.dataset.moonTheme, undefined);
  const event = { key: ' ', repeat: false, preventDefault() {} };
  s.events.keydown(event);
  s.complete();
  assert(s.root.dataset.moonTheme);
  s.events.keyup(event);
  assert(s.root.dataset.moonTheme);
});

test('all palettes provide readable text, muted text and links', () => {
  function luminance(hex) {
    const rgb = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  }
  function contrast(a, b) {
    const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
    return (values[0] + .05) / (values[1] + .05);
  }
  for (const [id, p] of Object.entries(palettes)) {
    for (const color of ['text', 'muted', 'link', 'heading', 'accent']) {
      assert(contrast(p[color], p.background) >= 4.5, id + ' ' + color + ' on background');
    }
    for (const color of ['text', 'muted', 'accent']) {
      assert(contrast(p[color], p.surface) >= 4.5, id + ' ' + color + ' on surface');
    }
  }
});
