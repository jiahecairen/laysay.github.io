// One button swaps a post between English and Chinese. Like the mottos under the cats, the old
// words drift away letter by letter, bobbing as they go, while the new ones gather in. Only
// what is on screen is animated; the rest of the post simply changes.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MAX_LETTERS = 1400;
  const busy = new WeakSet();

  const shownLanguage = box => box.dataset.show
    || (box.dataset.primary === 'zh-CN' || document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en');

  const onScreen = rect => rect.width && rect.bottom > 0 && rect.top < window.innerHeight;

  // Wrap the letters of the text on screen. English words stay whole so lines do not reflow;
  // Chinese can break after any character, as usual.
  function split(body) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
      acceptNode: node => !node.textContent.trim() || node.parentElement.closest('pre, script, style, svg, mjx-container')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const range = document.createRange();
    const nodes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      range.selectNodeContents(node);
      if (onScreen(range.getBoundingClientRect())) nodes.push(node);
    }
    const letters = [];
    const places = [];
    const undo = [];
    // Separate boxes cannot be justified and may wrap differently, which left a ragged right
    // edge while the letters moved. So note where every letter sits before taking it apart.
    const chosen = [];
    let counted = 0;
    for (const node of nodes) {
      if (counted >= MAX_LETTERS) break;
      let offset = 0;
      for (const character of Array.from(node.textContent)) {
        if (!/\s/.test(character)) {
          range.setStart(node, offset);
          range.setEnd(node, offset + character.length);
          places.push(range.getClientRects()[0] || null);
          counted++;
        }
        offset += character.length;
      }
      chosen.push(node);
    }
    for (const node of chosen) {
      const holder = document.createElement('span');
      const words = node.textContent.match(/\s+|[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]|[^\s\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]+/g) || [];
      for (const word of words) {
        if (/^\s+$/.test(word)) {
          holder.append(word);
          continue;
        }
        const group = document.createElement('span');
        group.className = 'motto-word';
        for (const character of Array.from(word)) {
          const letter = document.createElement('span');
          letter.className = 'motto-char';
          letter.textContent = character;
          group.append(letter);
          letters.push(letter);
        }
        holder.append(group);
      }
      node.replaceWith(holder);
      undo.push(() => holder.replaceWith(node));
    }
    // Then hold each one exactly there. All positions are read before any is changed, and
    // relative offsets move nothing else; the animations use transform on top of them.
    const moved = letters.map(letter => letter.getBoundingClientRect());
    letters.forEach((letter, index) => {
      const was = places[index];
      if (!was || !was.width) return;
      letter.style.position = 'relative';
      letter.style.left = `${was.left - moved[index].left}px`;
      letter.style.top = `${(was.top + was.height / 2) - (moved[index].top + moved[index].height / 2)}px`;
    });
    return { letters, restore: () => undo.forEach(step => step()) };
  }

  // Pictures and other blocks that are not made of letters.
  const blocks = (body, skip = []) => [...body.querySelectorAll('img, video, iframe, table, pre, hr')]
    .filter(el => onScreen(el.getBoundingClientRect()) && !skip.some(box => box.contains(el)));

  // Code boxes look the same in both languages, so they do not drift away: each one stays
  // on show and glides straight up or down to where its twin sits in the other language.
  // Boxed passages (callouts, quotes): the frame stays as one box that glides and resizes to
  // its twin, while the words inside drift like the rest of the text.
  const frameBoxes = body => [...body.querySelectorAll('.note-callout, blockquote')].filter(el => !el.parentElement.closest('.note-callout, blockquote'));
  const FRAME_PROPS = ['backgroundColor', 'borderRadius', 'boxShadow',
    ...['Top', 'Right', 'Bottom', 'Left'].flatMap(side => [`border${side}Width`, `border${side}Style`, `border${side}Color`])];
  function hideFrame(el) {
    el.style.setProperty('background-color', 'transparent', 'important');
    el.style.setProperty('border-color', 'transparent', 'important');
    el.style.setProperty('box-shadow', 'none', 'important');
  }
  function showFrame(el) {
    ['background-color', 'border-color', 'box-shadow'].forEach(prop => el.style.removeProperty(prop));
  }

  const codeBoxes = body => [...body.querySelectorAll('figure.highlight, pre')].filter(el => !el.parentElement.closest('figure.highlight, pre'));

  // The marks that are not letters: bullets and list numbers (through --deco, see the CSS)
  // and the lines, borders and tinted backgrounds around headings, quotes, tables and code.
  // The two languages put them at different heights, so the old ones fade away before the
  // new ones fade in, and the two sets are never both on show.
  function fadeMarks(body, appearing, options, skip = [], frameEls = []) {
    const clear = 'rgba(0, 0, 0, 0)';
    const runs = [];
    const frames = (shown, hidden) => (appearing ? [hidden, shown] : [shown, hidden]);
    for (const el of body.querySelectorAll('*')) {
      if (!onScreen(el.getBoundingClientRect())) continue;
      if (frameEls.includes(el) || skip.some(box => box.contains(el))) continue;
      const style = getComputedStyle(el);
      const shown = {};
      const hidden = {};
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(style[`border${side}Width`]) > 0) {
          shown[`border${side}Color`] = style[`border${side}Color`];
          hidden[`border${side}Color`] = clear;
        }
      }
      if (style.backgroundColor !== clear && style.backgroundColor !== 'transparent') {
        shown.backgroundColor = style.backgroundColor;
        hidden.backgroundColor = clear;
      }
      if (style.boxShadow !== 'none') {
        shown.boxShadow = style.boxShadow;
        hidden.boxShadow = 'none';
      }
      if (Object.keys(shown).length) runs.push(el.animate(frames(shown, hidden), options));
    }
    runs.push(body.animate(frames({ '--deco': 1 }, { '--deco': 0 }), options));
    return runs;
  }

  // Knowledge-graph notes change language the way the button's label does: the words never
  // disappear, they go soft and bright, change language at the softest point and come back into
  // focus. Nothing flies sideways; in a lesson story the avatars, bubbles and cards stay put and
  // only glide when the new language needs more or fewer lines, all in step.
  const CLEAR = 'blur(0px) brightness(1)';
  const PEAK = 'blur(4px) brightness(1.6)';
  const EASE = 'cubic-bezier(.4, 0, .2, 1)';
  const blurOut = (el, extra = {}) => el.animate([{ filter: CLEAR }, { filter: PEAK }],
    { duration: 300, easing: 'ease-in', fill: 'forwards', ...extra });
  const blurIn = (el, extra = {}) => el.animate([{ filter: PEAK }, { filter: CLEAR }],
    { duration: 450, easing: 'ease-out', fill: 'backwards', ...extra });
  const near = el => { const r = el.getBoundingClientRect(); return r.bottom > -200 && r.top < window.innerHeight + 200; };

  // The parts of a lesson story, in the same order in both languages.
  const storyParts = body => [...body.querySelectorAll('.lesson-chat > *')];
  // What carries words (and so blurs); frames, bubbles and avatars do not.
  const wordsOf = part => part.classList.contains('lc-msg') ? [...part.querySelectorAll('.lc-text')]
    : part.classList.contains('lc-visual') ? [part] : [...part.children].length ? [...part.children] : [part];
  // Everything in the body that is not the story blurs as a whole.
  const plainParts = body => [...body.children].filter(el => !el.classList.contains('lesson-chat'));

  function blurSwap(box, from, to, current, next) {
    busy.add(box);
    // The title changes in the same instant as the text, so nothing below it jumps.
    const title = box.closest('.post')?.querySelector('.article-title');
    const titleFrom = title?.querySelector(`[data-title-lang="${current}"]`);
    const titleTo = title?.querySelector(`[data-title-lang="${next}"]`);
    const stage = from.parentElement;
    const top0 = () => stage.getBoundingClientRect().top;
    const oldParts = storyParts(from);
    const newParts = storyParts(to);
    const paired = oldParts.length && oldParts.length === newParts.length;
    const outs = [...plainParts(from), ...oldParts].filter(near).flatMap(part =>
      part.classList && part.parentElement.classList.contains('lesson-chat') ? wordsOf(part) : [part]).map(el => blurOut(el));
    if (titleFrom && titleTo) outs.push(blurOut(titleFrom));
    Promise.all(outs.map(run => run.finished)).then(() => {
      // Where every piece stood, relative to the stage, before the new language takes its place.
      const t = top0();
      const geometry = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top - t, w: r.width, h: r.height }; };
      const before = paired ? oldParts.map(part => ({
        part: geometry(part),
        avatar: part.querySelector('.lc-avatar') && geometry(part.querySelector('.lc-avatar')),
        bubble: part.querySelector('.lc-bubble') && geometry(part.querySelector('.lc-bubble'))
      })) : [];
      const oldHeight = from.offsetHeight;
      const oldTitle = title ? title.getBoundingClientRect().height : 0;
      box.dataset.show = next;
      outs.forEach(run => run.cancel());
      const runs = [];
      if (titleFrom && titleTo) {
        title.dataset.show = next;
        const newTitle = title.getBoundingClientRect().height;
        // Started before anything is measured, so the stage is still where it was.
        if (Math.abs(newTitle - oldTitle) > 0.5) runs.push(title.animate([{ height: `${oldTitle}px` }, { height: `${newTitle}px` }], { duration: 520, easing: EASE }));
        runs.push(blurIn(titleTo));
      }
      // Each bubble and card starts at its old size and grows or shrinks to the new one. That alone
      // carries everything below it (avatars sit on their bubbles) smoothly to the new place, and
      // the old layout is exactly where it all starts, so nothing jumps.
      const resize = (el, was) => {
        const r = el.getBoundingClientRect();
        if (Math.abs(was.w - r.width) < 0.5 && Math.abs(was.h - r.height) < 0.5) return;
        el.style.overflow = 'hidden';
        runs.push(el.animate([{ width: `${was.w}px`, height: `${was.h}px` }, { width: `${r.width}px`, height: `${r.height}px` }],
          { duration: 520, easing: EASE }));
      };
      newParts.forEach((part, i) => {
        if (before[i]) {
          const bubble = part.querySelector('.lc-bubble');
          if (bubble && before[i].bubble) resize(bubble, before[i].bubble);
          else if (!part.classList.contains('lc-msg')) resize(part, before[i].part);
        }
        if (near(part)) wordsOf(part).forEach(el => runs.push(blurIn(el)));
      });
      plainParts(to).filter(near).forEach(el => runs.push(blurIn(el)));
      const newHeight = to.offsetHeight;
      if (Math.abs(newHeight - oldHeight) > 0.5) {
        const clip = 'inset(-40px -120px 0px -120px)';
        runs.push(stage.animate([{ height: `${oldHeight}px`, clipPath: clip }, { height: `${newHeight}px`, clipPath: clip }], { duration: 520, easing: EASE }));
      }
      setTimeout(() => {
        runs.forEach(run => run.cancel());
        to.querySelectorAll('.lc-bubble, .lesson-chat > *').forEach(el => el.style.removeProperty('overflow'));
        busy.delete(box);
      }, 720);
    });
  }

  function swapTitle(box, current, next) {
    const title = box.closest('.post')?.querySelector('.article-title');
    if (!title) return;
    const from = title.querySelector(`[data-title-lang="${current}"]`);
    const to = title.querySelector(`[data-title-lang="${next}"]`);
    if (!from || !to) return;
    if (reduceMotion.matches || !from.animate) {
      title.dataset.show = next;
      return;
    }
    if (title.closest('.note-page')) return;          // blurSwap changes it with the text
    const way = current === 'en' ? -1 : 1;
    const area = from.getBoundingClientRect();
    const oldHeight = title.getBoundingClientRect().height;
    const wave = letter => {
      const x = Math.min(1, Math.max(0, (letter.getBoundingClientRect().left - area.left) / (area.width || 1)));
      return (way < 0 ? 1 - x : x) * 380;
    };
    const old = split(from);
    const delays = old.letters.map(wave);
    from.classList.add('title-leaving');
    title.dataset.show = next;
    const newHeight = title.getBoundingClientRect().height;
    const fresh = split(to);
    const runs = old.letters.map((letter, i) => letter.animate([
      { transform: 'translate(0, 0)', opacity: 1 },
      { transform: `translate(${way * 20}px, ${i % 2 ? 5 : -5}px)`, opacity: .7, offset: .35 },
      { transform: `translate(${way * 50}px, ${i % 2 ? -5 : 5}px)`, opacity: 0 }
    ], { duration: 620, delay: delays[i], easing: 'ease-in', fill: 'forwards' }));
    fresh.letters.forEach((letter, i) => runs.push(letter.animate([
      { transform: `translate(${-way * 16}px, ${i % 2 ? 5 : -5}px)`, opacity: 0 },
      { transform: 'translate(0, 0)', opacity: 1 }
    ], { duration: 420, delay: 300 + wave(letter), easing: 'ease-out', fill: 'backwards' })));
    // A title that gains or loses a line moves what follows in step with the text.
    if (Math.abs(newHeight - oldHeight) > 0.5) {
      runs.push(title.animate([{ height: `${oldHeight}px` }, { height: `${newHeight}px` }],
        { duration: 760, delay: 160, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'both' }));
    }
    setTimeout(() => {
      runs.forEach(run => run.cancel());
      from.classList.remove('title-leaving');
      old.restore();
      fresh.restore();
    }, 1350);
  }

  function swap(box) {
    if (busy.has(box)) return;
    const current = shownLanguage(box);
    const next = current === 'en' ? 'zh-CN' : 'en';
    box.closest('.post').dataset.articleLanguage = next;
    // The button may sit outside the text, in the row under the title.
    const control = box.closest('.post').querySelector('.article-lang-control');
    const buttonArea = control || box;
    if (control) control.dataset.show = next;
    swapTitle(box, current, next);
    if (!reduceMotion.matches) {
      const oldLabel = buttonArea.querySelector(`.article-lang-label[data-for="${current}"]`);
      const newLabel = buttonArea.querySelector(`.article-lang-label[data-for="${next}"]`);
      const clear = 'blur(0px) brightness(1) drop-shadow(0 0 0px currentColor)';
      const peak = 'blur(4px) brightness(1.8) drop-shadow(0 0 5px currentColor)';
      // Phones show the icon only, so there is no label to animate there.
      if (oldLabel && newLabel && !window.matchMedia('(max-width: 48em)').matches) {
        oldLabel.style.setProperty('display', 'inline', 'important');
        newLabel.style.setProperty('display', 'none', 'important');
        const leaving = oldLabel.animate([{ filter: clear }, { filter: peak }],
          { duration: 550, easing: 'ease-in', fill: 'forwards' });
        leaving.finished.then(async () => {
          oldLabel.style.removeProperty('display');
          newLabel.style.removeProperty('display');
          leaving.cancel();
          const arriving = newLabel.animate([{ filter: peak }, { filter: clear }],
            { duration: 550, easing: 'ease-out', fill: 'both' });
          await arriving.finished;
          arriving.cancel();
        });
      }
    }
    const from = box.querySelector(`:scope > .article-lang-stage > [data-article-lang="${current}"]`);
    const to = box.querySelector(`:scope > .article-lang-stage > [data-article-lang="${next}"]`);
    if (reduceMotion.matches || !from.animate) {
      box.dataset.show = next;
      return;
    }
    if (box.closest('.note-page')) return blurSwap(box, from, to, current, next);
    busy.add(box);
    // To Chinese the words leave to the left, back to English they leave to the right.
    const way = current === 'en' ? -1 : 1;
    const area = from.getBoundingClientRect();
    // The side being left toward goes last: leftward starts at the right-hand end.
    const wave = rect => {
      const across = Math.min(Math.max((rect.left - area.left) / (area.width || 1), 0), 1);
      return (way < 0 ? 1 - across : across) * 380 + Math.min(Math.max(rect.top, 0) / window.innerHeight, 1) * 120;
    };

    const stage = from.parentElement;
    const oldHeight = from.offsetHeight;
    // Pair the code boxes only when both languages have the same number of them.
    const oldCode = codeBoxes(from);
    const newCode = codeBoxes(to);
    const pairs = oldCode.length && oldCode.length === newCode.length ? oldCode.map((el, i) => [el, newCode[i]]) : [];
    const oldSkip = pairs.map(pair => pair[0]);
    const newSkip = pairs.map(pair => pair[1]);
    const oldTops = pairs.map(([el]) => el.getBoundingClientRect().top);
    const oldFrames = frameBoxes(from);
    const newFrames = frameBoxes(to);
    const framePairs = oldFrames.length && oldFrames.length === newFrames.length ? oldFrames.map((el, i) => [el, newFrames[i]]) : [];
    const stageRect = () => from.parentElement.getBoundingClientRect();
    const relRect = el => { const r = el.getBoundingClientRect(), s0 = stageRect(); return { top: r.top - s0.top, left: r.left - s0.left, width: r.width, height: r.height }; };
    const frameStart = framePairs.map(([el]) => {
      const cs = getComputedStyle(el);
      return { rect: relRect(el), style: Object.fromEntries(FRAME_PROPS.map(prop => [prop, cs[prop]])) };
    });
    from.classList.add('is-swapping');
    to.classList.add('is-swapping');
    // Measured and faded before the text is split, while everything is still in place.
    const oldMarks = fadeMarks(from, false, { duration: 240, easing: 'ease-out', fill: 'forwards' }, oldSkip, framePairs.map(pair => pair[0]));
    const old = split(from);
    const delays = old.letters.map(letter => wave(letter.getBoundingClientRect()) + Math.random() * 60);
    const oldBlocks = blocks(from, oldSkip);
    // Lift the old text out of the flow, exactly where it was, so the new can form beneath.
    from.classList.add('is-leaving');
    box.dataset.show = next;
    old.letters.forEach((letter, index) => {
      const drift = way * (36 + Math.random() * 28);
      const bob = (index % 2 ? 1 : -1) * (5 + Math.random() * 5);
      letter.animate([
        { transform: 'translate(0, 0)', opacity: 1 },
        { transform: `translate(${drift * 0.35}px, ${bob}px)`, opacity: 0.7, offset: 0.35 },
        { transform: `translate(${drift * 0.7}px, ${-bob * 0.8}px)`, opacity: 0.3, offset: 0.7 },
        { transform: `translate(${drift}px, ${bob * 0.5}px)`, opacity: 0 }
      ], { duration: 620, delay: delays[index], easing: 'ease-in', fill: 'forwards' });
    });
    for (const block of oldBlocks) {
      block.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${way * 40}px)` }],
        { duration: 520, delay: 120, easing: 'ease-in', fill: 'forwards' });
    }

    // The rest of the page glides to the new length instead of jumping to it. The clip only
    // trims the bottom edge; letters can still drift past the top and sides.
    const clip = 'inset(-40px -120px 0px -120px)';
    const resize = stage.animate(
      [{ height: `${oldHeight}px`, clipPath: clip }, { height: `${to.offsetHeight}px`, clipPath: clip }],
      { duration: 760, delay: 160, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'both' }
    );
    // Each code box: hide the leaving one at once and slide its twin from the old height.
    const glides = pairs.map(([leaving, arriving], i) => {
      leaving.style.visibility = 'hidden';
      const dy = oldTops[i] - arriving.getBoundingClientRect().top;
      return arriving.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
        { duration: 760, delay: 160, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'both' });
    });
    // One stand-in frame per boxed passage, behind the words, moving from the old box to the new.
    const ghosts = framePairs.map(([leaving, arriving], i) => {
      const end = relRect(arriving);
      const start = frameStart[i].rect;
      const ghost = document.createElement('div');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, frameStart[i].style, {
        position: 'absolute', zIndex: '-1', pointerEvents: 'none', boxSizing: 'border-box', margin: '0',
        top: `${end.top}px`, left: `${end.left}px`, width: `${end.width}px`, height: `${end.height}px`
      });
      stage.prepend(ghost);
      hideFrame(leaving);
      hideFrame(arriving);
      ghost.animate([
        { top: `${start.top}px`, left: `${start.left}px`, width: `${start.width}px`, height: `${start.height}px` },
        { top: `${end.top}px`, left: `${end.left}px`, width: `${end.width}px`, height: `${end.height}px` }
      ], { duration: 760, delay: 160, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'both' });
      return ghost;
    });
    // The new marks wait until the old ones have gone and the new words are arriving.
    const newMarks = fadeMarks(to, true, { duration: 480, delay: 640, easing: 'ease-in-out', fill: 'backwards' }, newSkip, framePairs.map(pair => pair[1]));
    const fresh = split(to);
    const runs = fresh.letters.map((letter, index) => letter.animate([
      { transform: `translate(${-way * 16}px, ${index % 2 ? 5 : -5}px)`, opacity: 0 },
      { transform: 'translate(0, 0)', opacity: 1 }
    ], { duration: 420, delay: 300 + wave(letter.getBoundingClientRect()), easing: 'ease-out', fill: 'backwards' }));
    for (const block of blocks(to, newSkip)) {
      block.animate([{ opacity: 0, transform: `translateX(${-way * 40}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 520, delay: 380, easing: 'ease-out', fill: 'backwards' });
    }

    setTimeout(() => {
      from.classList.remove('is-leaving');
      for (const block of oldBlocks) block.getAnimations().forEach(animation => animation.cancel());
      [...runs, ...oldMarks, ...newMarks, ...glides, resize].forEach(animation => animation.cancel());
      oldSkip.forEach(el => el.style.removeProperty('visibility'));
      ghosts.forEach(ghost => ghost.remove());
      framePairs.flat().forEach(showFrame);
      from.classList.remove('is-swapping');
      to.classList.remove('is-swapping');
      old.restore();
      fresh.restore();
      busy.delete(box);
    }, 1350);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest?.('.article-lang-toggle');
    if (!button) return;
    const box = button.closest('.article-lang') || button.closest('.post')?.querySelector('.article-lang');
    if (box) swap(box);
  });
  // Changing the whole site's language starts every post afresh in that language.
  let siteLanguage = document.documentElement.lang;
  new MutationObserver(() => {
    if (document.documentElement.lang === siteLanguage) return;
    siteLanguage = document.documentElement.lang;
    document.querySelectorAll('.article-lang[data-show], .article-lang-control[data-show]').forEach(box => delete box.dataset.show);
    document.querySelectorAll('.article-title[data-show]').forEach(title => delete title.dataset.show);
    document.querySelectorAll('.post[data-article-language]').forEach(post => delete post.dataset.articleLanguage);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
