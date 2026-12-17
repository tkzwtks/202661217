import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { canvas, context2d } from './dom';
import { createEffects, initialLayers } from './effects';
import { createCaptionRenderer, initialCaption } from './captions';
import { createRouter, type RoutingState } from './routing';
import { createMixer } from './mixer';

function createRenderer() {
  const art = context2d(canvas(), false),
    effects = createEffects(),
    letter = createCaptionRenderer();
  return { art, effects, letter, beat: 0, motion: 0, pulseAt: 0, dirty: true };
}

export function usePlayback() {
  const screen = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const router = useRef<ReturnType<typeof createRouter> | null>(null);
  const [route, setRoute] = useState<RoutingState>({ targets: new Map(), display: null });
  const [dialog, setDialog] = useState<'guide' | 'routing' | 'editor' | null>(null);
  const [message, setMessage] = useState('');
  const timer = useRef<number>(0);
  const notice = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(''), 3800);
  }, []);
  const [mixer] = useState(() => createMixer(notice));
  const [renderer] = useState(createRenderer);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState<ReadonlySet<number>>(() => new Set());
  const [layers, setLayers] = useState(initialLayers);
  const [caption, setCaption] = useState(initialCaption);
  const [bpm, setBpm] = useState(120);
  const [beatIndex, setBeatIndex] = useState(0);
  const [fps, setFps] = useState(0);
  const [resolution, setResolution] = useState('');
  const taps = useRef<number[]>([]);
  const flash = useRef<number>(0);
  const [tapping, setTapping] = useState(false);

  function clear() {
    mixer.stopNudge();
    setHeld((prev) => (prev.size ? new Set() : prev));
  }
  function press(i: number, on: boolean) {
    if (on && i === 4 && !held.has(i)) renderer.pulseAt = renderer.beat;
    setHeld((prev) => {
      if (prev.has(i) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(i);
      else next.delete(i);
      return next;
    });
  }
  function toggleLayer(index: number) {
    setLayers((old) =>
      old.map((o, i) => (i === index ? { on: !o.on, amount: o.amount || 0.6 } : o)),
    );
  }
  function changeLayer(index: number, amount: number) {
    setLayers((old) => old.map((o, i) => (i === index ? { on: amount > 0, amount } : o)));
  }
  function resetLayers() {
    setLayers((old) => old.map((o) => ({ ...o, on: false })));
  }
  function tempo(delta: number) {
    taps.current = [];
    setBpm((v) => Math.max(40, Math.min(240, v + delta)));
  }
  function tap() {
    const now = performance.now(),
      gap = now - (taps.current.at(-1) ?? -Infinity);
    if (gap < 180) return;
    if (gap > 1600) taps.current = [];
    const history = taps.current;
    history.push(now);
    if (history.length > 6) history.shift();
    if (history.length > 1)
      setBpm(
        Math.min(
          240,
          Math.max(40, Math.round(((history.length - 1) * 60000) / (now - history[0]))),
        ),
      );
    renderer.beat = Math.round(renderer.beat);
    renderer.pulseAt = renderer.beat;
    renderer.dirty = true;
    setTapping(true);
    clearTimeout(flash.current);
    flash.current = window.setTimeout(() => setTapping(false), 125);
  }

  // Draw the editor background into a separate buffer so a draft can never go live.
  function capture() {
    const { art, motion, effects, beat, pulseAt } = renderer;
    const still = canvas(),
      scale = Math.min(860 / art.canvas.width, 480 / art.canvas.height);
    still.width = Math.round(art.canvas.width * scale);
    still.height = Math.round(art.canvas.height * scale);
    const image = canvas();
    image.width = art.canvas.width;
    image.height = art.canvas.height;
    mixer.drawMix(art, motion);
    effects.render(art, context2d(image, false), motion, new Set(), layers, beat, pulseAt);
    context2d(still).drawImage(image, 0, 0, still.width, still.height);
    renderer.dirty = true;
    return still;
  }

  useLayoutEffect(() => {
    mixer.setPaused(paused);
  }, [mixer, paused]);
  useLayoutEffect(() => {
    renderer.dirty = true;
  }, [held, caption, layers, paused, renderer]);
  const renderFrame = useEffectEvent((elapsed: number) => {
    if (!paused) {
      const delta = (elapsed * bpm) / 60000;
      renderer.beat += delta;
      renderer.motion += delta;
    }
    const { art, effects, letter, beat, motion, pulseAt } = renderer;
    const index = Math.floor(beat) % 4;
    if (index !== beatIndex) setBeatIndex(index);
    mixer.moveFader(elapsed, bpm);
    const changed = !paused || mixer.isDirty() || renderer.dirty;
    if (changed && screen.current) {
      const output = context2d(screen.current, false);
      mixer.drawMix(art, motion);
      effects.render(art, output, motion, held, layers, beat, pulseAt);
      letter(output, caption);
      renderer.dirty = false;
    }
    router.current?.publish(changed);
  });

  useLayoutEffect(() => {
    const screenEl = screen.current!,
      container = stage.current!;
    const { art, effects } = renderer;
    let sized = false;
    let raf = 0,
      previous = performance.now(),
      last = previous,
      frames = 0;
    function frame(now: number) {
      const elapsed = Math.min(150, Math.max(0, now - previous));
      previous = now;
      renderFrame(elapsed);
      frames++;
      if (now - last > 800) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
    }
    function resize() {
      renderer.dirty = true;
      mixer.resetPreviews();
      const target = router.current?.display;
      const view = target?.ready && target.width ? target : null;
      const rect = view ?? container.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const scale = Math.min(
        view?.ratio ?? devicePixelRatio,
        1920 / rect.width,
        1200 / rect.height,
      );
      const w = Math.max(2, Math.round((rect.width * scale) / 2) * 2),
        h = Math.max(2, Math.round((rect.height * scale) / 2) * 2);
      if (
        art.canvas.width === w &&
        art.canvas.height === h &&
        screenEl.width === w &&
        screenEl.height === h &&
        sized
      )
        return;
      sized = true;
      effects.resize(w, h);
      for (const el of [screenEl, art.canvas]) {
        el.width = w;
        el.height = h;
      }
      setResolution(w + ' × ' + h);
    }
    router.current = createRouter({
      screenEl,
      resize,
      frame,
      onState: setRoute,
      notice,
      onReady: () => setDialog((d) => (d === 'routing' ? null : d)),
    });
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    function tick(now: number) {
      // When the operator tab is hidden the visible output tab supplies the clock.
      if (!document.hidden || !router.current?.display?.ready) frame(now);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      router.current?.dispose();
      router.current = null;
      clearTimeout(timer.current);
      clearTimeout(flash.current);
      mixer.dispose();
    };
  }, [mixer, renderer, notice]);
  return {
    screen,
    stage,
    paused,
    pause: () => setPaused((p) => !p),
    held,
    layers,
    toggleLayer,
    changeLayer,
    resetLayers,
    press,
    clear,
    bpm,
    beatIndex,
    tempo,
    tap,
    tapping,
    fps,
    resolution,
    mixer,
    caption,
    setCaption,
    capture,
    dialog,
    setDialog,
    route,
    router,
    message,
    notice,
  };
}
