import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { keys } from './effects';
import { usePlayback } from './usePlayback';

const views = ['A', 'B', 'C'];
const titles = ['Console', 'Rack', 'Focus'];
export function useControls() {
  const player = usePlayback();
  const { clear, dialog, setDialog, router, route, caption, setCaption, press, mixer } = player;
  const { decks, editing } = useSyncExternalStore(mixer.subscribe, mixer.snapshot);
  const index = editing === 'A' ? 0 : 1;
  const deck = decks[index],
    slot = deck.slots[deck.scene];
  const [variant, setVariant] = useState(() =>
    Math.max(
      0,
      views.indexOf(
        location.hash.slice(1) || new URLSearchParams(location.search).get('variant') || 'A',
      ),
    ),
  );
  const files = useRef<HTMLInputElement>(null);
  const pickTarget = useRef({ index, slot: deck.scene });
  const panel = useRef<HTMLElement>(null);
  const [drop, setDrop] = useState('');
  const [still, setStill] = useState<HTMLCanvasElement | null>(null);
  const display = route.display;
  function layout(sign: number) {
    const next = (variant + sign + views.length) % views.length;
    setVariant(next);
    const url = new URL(location.href);
    url.hash = '';
    url.searchParams.set('variant', views[next]);
    try {
      history.replaceState(null, '', url);
    } catch {
      location.hash = views[next];
    }
  }
  useLayoutEffect(() => {
    document.body.dataset.view = views[variant];
    document.body.dataset.edit = editing;
    document.body.classList.toggle('paused', player.paused);
    document.body.classList.toggle('separate', !!display);
  }, [variant, editing, player.paused, display]);
  function close() {
    setDialog(null);
    setStill(null);
  }
  function editText() {
    clear();
    setStill(player.capture());
    setDialog('editor');
  }
  function toggleText() {
    if (!caption.text) editText();
    else setCaption((c) => ({ ...c, show: !c.show }));
  }
  function help() {
    clear();
    setDialog('guide');
  }
  function showRouting() {
    clear();
    router.current?.find();
    setDialog('routing');
  }
  function detach() {
    router.current?.detachDisplay();
  }
  function pick() {
    clear();
    pickTarget.current = { index, slot: deck.scene };
    files.current?.click();
  }
  function load(input: HTMLInputElement) {
    if (input.files) mixer.load(input.files, pickTarget.current.index, pickTarget.current.slot);
    input.value = '';
  }

  const keydown = useEffectEvent((e: KeyboardEvent) => {
    if (
      !(e.target instanceof Element) ||
      e.defaultPrevented ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.isComposing ||
      e.keyCode === 229
    )
      return;
    const k = e.code;
    if (dialog) {
      if (dialog === 'routing' && k === 'KeyN') {
        e.preventDefault();
        if (!e.repeat) {
          if (e.shiftKey) detach();
          else close();
        }
      }
      if (dialog === 'guide' && k === 'Slash') {
        e.preventDefault();
        if (!e.repeat) close();
      }
      return;
    }
    if (e.target.matches('textarea,input:not([type=range]),select,[contenteditable]')) return;
    if (panel.current?.matches(':popover-open') && panel.current.contains(e.target)) {
      if (e.target.matches('input') && /^(Arrow|Home|End|Page)/.test(k)) return;
      if (e.target.closest('button') && (k === 'Enter' || k === 'Space')) return;
    }
    const fx = keys.indexOf(k);
    if (fx !== -1) {
      e.preventDefault();
      if (!e.repeat) press(fx, true);
      return;
    }
    if (/^(Digit|Numpad)[1-6]$/.test(k)) {
      e.preventDefault();
      if (e.repeat) return;
      const n = Number(k.slice(-1)) - 1;
      if (e.shiftKey) player.toggleLayer(n);
      else mixer.select(n);
      return;
    }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault();
      player.tempo(k === 'ArrowUp' ? 1 : -1);
      return;
    }
    if ((k === 'Enter' || k === 'NumpadEnter') && !e.target.closest('button')) {
      e.preventDefault();
      if (!e.repeat)
        player.notice(
          !display?.ready
            ? 'N で出力タブを選び、出力先で Enter を押してください。'
            : display.full
              ? '出力タブは全画面です。解除は出力先で Esc を押してください。'
              : '出力タブで映像をクリックするか Enter を押すと全画面になります。',
        );
      return;
    }
    const actions: Record<string, () => void> = {
      Slash: help,
      KeyN: e.shiftKey ? detach : showRouting,
      ArrowLeft: () => (e.shiftKey ? layout(-1) : mixer.nudge(-1)),
      ArrowRight: () => (e.shiftKey ? layout(1) : mixer.nudge(1)),
      KeyQ: () => mixer.chooseDeck(0),
      KeyW: () => mixer.chooseDeck(1),
      KeyJ: () => mixer.cut(0),
      KeyK: () => mixer.cut(50),
      KeyL: () => mixer.cut(100),
      KeyM: mixer.crossfade,
      KeyO: () => panel.current?.togglePopover(),
      Digit0: player.resetLayers,
      Numpad0: player.resetLayers,
      KeyV: pick,
      KeyE: editText,
      KeyX: toggleText,
      KeyC: mixer.toggleFit,
      Backspace: mixer.removeClip,
      Delete: mixer.removeClip,
      KeyP: player.pause,
      KeyT: player.tap,
    };
    if (Object.hasOwn(actions, k)) {
      e.preventDefault();
      if (!e.repeat) actions[k]();
    }
  });
  const keyup = useEffectEvent((e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft') mixer.stopNudge(-1);
    if (e.code === 'ArrowRight') mixer.stopNudge(1);
    const fx = keys.indexOf(e.code);
    if (fx !== -1) press(fx, false);
  });
  const release = useEffectEvent(clear);
  const handleDrag = useEffectEvent((e: DragEvent) => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (dialog || !(e.target instanceof Element)) return;
    const target = e.target.closest<HTMLElement>('.deck,.scene');
    const slot = target?.dataset.slot;
    const which = target?.dataset.deck;
    if (e.type === 'drop') {
      setDrop('');
      const dest = which === undefined ? index : which === '0' ? 0 : 1;
      if (which !== undefined) mixer.chooseDeck(dest);
      mixer.load(e.dataTransfer.files, dest, slot === undefined ? undefined : Number(slot));
    } else {
      e.dataTransfer.dropEffect = 'copy';
      setDrop(slot !== undefined ? 'slot' + slot : target?.id || 'stage');
    }
  });
  useEffect(() => {
    const events = new AbortController(),
      { signal } = events;
    window.addEventListener('keydown', keydown, { signal });
    window.addEventListener('keyup', keyup, { signal });
    window.addEventListener('blur', release, { signal });
    document.addEventListener('visibilitychange', release, { signal });
    document.addEventListener('dragover', handleDrag, { signal });
    document.addEventListener('drop', handleDrag, { signal });
    document.addEventListener(
      'dragleave',
      (e) => {
        if (!e.relatedTarget) setDrop('');
      },
      { signal },
    );
    return () => events.abort();
  }, []);
  return {
    ...player,
    drop,
    files,
    panel,
    load,
    pick,
    display,
    deck,
    slot,
    layout,
    layoutTitle: titles[variant],
    help,
    close,
    editText,
    still,
    toggleText,
    detach,
    showRouting,
  };
}
export type Controls = ReturnType<typeof useControls>;
