import { $, canvas, context2d } from './dom';
import { createCaptions } from './captions';
import { createRouter } from './routing';
import { createMixer } from './mixer';
import { createEffects } from './effects';

const screenEl = $('#screen', HTMLCanvasElement),
  output = context2d(screenEl, false);
const art = canvas(),
  ctx = context2d(art, false);
let beat = 0,
  motion = 0,
  bpm = 120,
  paused = false;
let noticeTimer: number | undefined;
let dirty = true;
function invalidate() {
  dirty = true;
}
function clear() {
  mixer.stopNudge();
  effects.clear();
}
function notice(msg: string) {
  const el = $('#notice');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), 3800);
}

const mixer = createMixer({ clear, notice, invalidate });
const { cut, chooseDeck, removeClip, select, nudge, pick, toggleFit, crossfade } = mixer;
const effects = createEffects({ output, originals: mixer.originals, invalidate });
const { layers, keys, toggleLayer, resetLayers, press } = effects;
const captions = createCaptions({ output, draw, clear, invalidate });
const { editor, editText, toggleText } = captions;
const router = createRouter({ screenEl, frame, resize, clear, notice });
const { routing, detachDisplay, showRouting } = router;

function draw(withText = true) {
  mixer.drawMix(ctx, motion);
  effects.render(ctx, motion);
  if (withText) captions.render();
}
function resize() {
  invalidate();
  mixer.resetPreviews();
  const { display } = router;
  const view = display?.ready && display.width ? display : null;
  const rect = view || $('#stage').getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const scale = Math.min(view?.ratio || devicePixelRatio, 1920 / rect.width, 1200 / rect.height);
  const w = Math.max(2, Math.round((rect.width * scale) / 2) * 2),
    h = Math.max(2, Math.round((rect.height * scale) / 2) * 2);
  if (screenEl.width === w && screenEl.height === h) return;
  effects.resize(w, h);
  for (let el of [screenEl, art]) {
    el.width = w;
    el.height = h;
  }
  $('#res').textContent = w + ' × ' + h;
}
new ResizeObserver(resize).observe($('#stage'));
const views = ['A', 'B', 'C'],
  titles = ['Console', 'Rack', 'Focus'];
let variant = views.indexOf(
  location.hash.slice(1) || new URLSearchParams(location.search).get('variant') || 'A',
);
function layout(n: number, save = true) {
  variant = (n + 3) % 3;
  const v = views[variant];
  document.body.dataset.view = v;
  $('#layout').textContent = titles[variant];
  if (save) {
    const url = new URL(location.href);
    url.hash = '';
    url.searchParams.set('variant', v);
    try {
      history.replaceState(null, '', url);
    } catch {
      location.hash = v;
    }
  }
}
layout(Math.max(0, variant), false);
$('#prev').onclick = () => layout(variant - 1);
$('#next').onclick = () => layout(variant + 1);
function pause() {
  paused = !paused;
  mixer.setPaused(paused);
  invalidate();
  document.body.classList.toggle('paused', paused);
  $('#live').textContent = paused ? 'PAUSED' : 'LIVE';
  $('#pause').setAttribute('aria-label', paused ? '再生' : '一時停止');
  $('#playicon', SVGPathElement).setAttribute(
    'd',
    paused ? 'M3 1L14 8L3 15Z' : 'M3 2H6.5V14H3ZM9.5 2H13V14H9.5Z',
  );
}
$('#pause').onclick = pause;
let taps: number[] = [],
  timeout: number | undefined;
function tempo(n: number) {
  bpm = Math.max(40, Math.min(240, Math.round(n)));
  $('#bpm').textContent = String(bpm);
}
function tap() {
  const now = performance.now(),
    gap = now - taps[taps.length - 1];
  if (gap < 180) return;
  if (gap > 1600) taps = [];
  taps.push(now);
  if (taps.length > 6) taps.shift();
  if (taps.length > 1) tempo(((taps.length - 1) * 60000) / (now - taps[0]));
  beat = Math.round(beat);
  effects.updateBeat(beat, true);
  invalidate();
  $('#tap').classList.add('active');
  clearTimeout(timeout);
  timeout = setTimeout(() => $('#tap').classList.remove('active'), 125);
}
$('#tap').onclick = tap;
const guide = $('#guide', HTMLDialogElement);
function help() {
  clear();
  if (guide.open) guide.close();
  else guide.showModal();
}
$('#help').onclick = $('#close').onclick = help;
guide.onclick = (e) => {
  const r = guide.getBoundingClientRect();
  if (
    e.target === guide &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    guide.close();
};
window.addEventListener('keydown', (e) => {
  if (!(e.target instanceof Element)) return;
  const { display } = router;
  if (
    e.defaultPrevented ||
    editor.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.keyCode === 229
  )
    return;
  if (e.target.matches('textarea,input:not([type=range]),select,[contenteditable]')) return;
  if (
    layers.matches(':popover-open') &&
    e.target.matches('#layerList input') &&
    /^(Arrow|Home|End|Page)/.test(e.code)
  )
    return;
  const k = e.code;
  if (routing.open) {
    if (k === 'KeyN') {
      e.preventDefault();
      if (!e.repeat) {
        if (e.shiftKey) detachDisplay();
        else routing.close();
      }
    }
    return;
  }
  if (
    layers.matches(':popover-open') &&
    e.target.closest('#layers button') &&
    (k === 'Enter' || k === 'Space')
  )
    return;
  if (k === 'Slash' || e.key === '?') {
    if (!e.repeat) help();
    e.preventDefault();
    return;
  }
  if (guide.open) return;
  if (k === 'KeyN') {
    e.preventDefault();
    if (!e.repeat) {
      if (e.shiftKey) detachDisplay();
      else showRouting();
    }
    return;
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight') {
    e.preventDefault();
    if (e.repeat) return;
    const sign = k === 'ArrowLeft' ? -1 : 1;
    if (e.shiftKey) layout(variant + sign);
    else nudge(sign);
    return;
  }
  if (['KeyQ', 'KeyW', 'KeyJ', 'KeyK', 'KeyL', 'KeyM'].includes(k)) {
    e.preventDefault();
    if (e.repeat) return;
    if (k === 'KeyQ' || k === 'KeyW') chooseDeck(k === 'KeyQ' ? 0 : 1);
    else if (k === 'KeyM') crossfade();
    else cut(k === 'KeyJ' ? 0 : k === 'KeyK' ? 50 : 100);
    return;
  }
  if (k === 'KeyO') {
    e.preventDefault();
    if (!e.repeat) layers.togglePopover();
    return;
  }
  if (k === 'Digit0' || k === 'Numpad0') {
    e.preventDefault();
    if (!e.repeat) resetLayers();
    return;
  }
  if (e.shiftKey && /^(Digit|Numpad)[1-6]$/.test(k)) {
    e.preventDefault();
    if (!e.repeat) toggleLayer(+k.slice(-1) - 1);
    return;
  }
  if (['KeyV', 'KeyE', 'KeyX', 'KeyC', 'Backspace', 'Delete'].includes(k)) {
    e.preventDefault();
    if (e.repeat) return;
    if (k === 'KeyV') pick();
    if (k === 'KeyE') editText();
    if (k === 'KeyX') toggleText();
    if (k === 'KeyC') toggleFit();
    if (k === 'Backspace' || k === 'Delete') removeClip();
    return;
  }
  const i = keys.indexOf(k);
  if (i !== -1) {
    e.preventDefault();
    if (!e.repeat) press(i, true);
    return;
  }
  if (/^(Digit|Numpad)[1-6]$/.test(k)) {
    select(+k.slice(-1) - 1);
    return;
  }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault();
    tempo(bpm + (k === 'ArrowUp' ? 1 : -1));
    taps = [];
    return;
  }
  if ((k === 'Enter' || k === 'NumpadEnter') && !e.target.closest('button')) {
    e.preventDefault();
    if (!e.repeat)
      notice(
        !display?.ready
          ? 'N で出力タブを選び、出力先で Enter を押してください。'
          : display.full
            ? '出力タブは全画面です。解除は出力先で Esc を押してください。'
            : '出力タブで映像をクリックするか Enter を押すと全画面になります。',
      );
    return;
  }
  if (!['KeyT', 'KeyP'].includes(k)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (k === 'KeyT') tap();
  if (k === 'KeyP') pause();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft') mixer.stopNudge(-1);
  if (e.code === 'ArrowRight') mixer.stopNudge(1);
  const i = keys.indexOf(e.code);
  if (i !== -1) press(i, false);
});
window.addEventListener('blur', clear);
document.addEventListener('visibilitychange', clear);
const beats = [...document.querySelectorAll('.beats i')];

let previous = performance.now(),
  last = previous,
  frames = 0,
  lastIndex = -1;
function frame(now: number) {
  const elapsed = Math.max(0, Math.min(150, now - previous));
  previous = now;
  if (!paused) {
    const delta = (elapsed * bpm) / 60000;
    beat += delta;
    motion += delta;
  }
  const index = Math.floor(beat) % 4;
  if (lastIndex !== index) {
    beats.forEach((el, i) => el.classList.toggle('on', i === index));
    lastIndex = index;
  }
  effects.updateBeat(beat);
  mixer.moveFader(elapsed, bpm);
  const changed = !paused || dirty;
  if (changed) {
    draw();
    dirty = false;
  }
  router.publish(changed);
  frames++;
  if (now - last > 800) {
    $('#fps').textContent = paused ? 'PAUSED' : Math.round((frames * 1000) / (now - last)) + ' FPS';
    frames = 0;
    last = now;
  }
}
function controlTick() {
  if (!document.hidden || !router.display?.ready) frame(performance.now());
  requestAnimationFrame(controlTick);
}
resize();
requestAnimationFrame(controlTick);
