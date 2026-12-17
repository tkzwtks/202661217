import { canvas, context2d, type Context } from './dom';
import { names, paint } from './scenes';
interface Clip {
  name: string;
  url: string;
  video: HTMLVideoElement;
  cover: boolean;
  poster?: string;
}
interface Deck {
  id: 'A' | 'B';
  scene: number;
  clips: (Clip | null)[];
  pending: (Clip | null)[];
  surface: HTMLCanvasElement;
  context: Context;
  preview: Context | null;
  lastTime: number;
  lastClip: Clip | null;
}
export type Mixer = ReturnType<typeof createMixer>;
export function createMixer(notice: (text: string) => void) {
  let dirty = true;
  const listeners = new Set<() => void>();
  let fader = { mix: 0, fading: false };
  function emit() {
    dirty = true;
    listeners.forEach((fn) => fn());
  }
  let paused = false;

  const decks = (['A', 'B'] as const).map((id, index): Deck => {
    const surface = canvas();
    return {
      id,
      scene: index,
      clips: Array<Clip | null>(names.length).fill(null),
      pending: Array<Clip | null>(names.length).fill(null),
      surface,
      context: context2d(surface, false),
      preview: null,
      lastTime: -Infinity,
      lastClip: null,
    };
  });
  let editing = decks[0];
  const originals = names.map((_, i) => {
    const thumb = canvas();
    thumb.width = 456;
    thumb.height = 260;
    paint(context2d(thumb), i, [2.7, 1.2, 3, 2, 1.6, 1][i]);
    return thumb.toDataURL('image/jpeg', 0.92);
  });
  function snapshot() {
    return {
      editing: editing.id,
      decks: decks.map((d) => ({
        id: d.id,
        scene: d.scene,
        slots: names.map((name, i) => {
          const clip = d.clips[i];
          return {
            name: clip?.name ?? name,
            poster: clip?.poster ?? originals[i],
            video: !!clip,
            cover: clip?.cover,
          };
        }),
      })),
    };
  }
  let state = snapshot();
  let mix = 0,
    direction = 0;
  let fade: { from: number; to: number; progress: number } | null = null;
  function setMix(value: number) {
    mix = Math.min(100, Math.max(0, value));
    fader = { mix, fading: !!fade };
    emit();
  }
  function cut(value: number) {
    fade = null;
    direction = 0;
    setMix(value);
  }
  function crossfade() {
    const to = fade
      ? 100 - fade.to
      : mix < 50
        ? 100
        : mix > 50
          ? 0
          : editing === decks[1]
            ? 100
            : 0;
    direction = 0;
    fade = { from: mix, to, progress: 0 };
    setMix(mix);
  }
  function moveFader(elapsed: number, bpm: number) {
    if (direction) {
      setMix(mix + (direction * elapsed) / 14);
      if (mix === 0 || mix === 100) direction = 0;
    } else if (fade) {
      fade.progress = Math.min(1, fade.progress + (elapsed * bpm) / 120000);
      const next =
        fade.progress === 1 ? fade.to : fade.from + (fade.to - fade.from) * fade.progress;
      if (fade.progress === 1) fade = null;
      setMix(next);
    }
  }
  function nudge(sign: number) {
    cut(Math.round(mix) + sign * 5);
    direction = sign;
  }
  function fitVideo(c: Context, v: HTMLVideoElement, cover: boolean) {
    const w = c.canvas.width,
      h = c.canvas.height;
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    if (!v.videoWidth || v.readyState < 2) return;
    const scale = (cover ? Math.max : Math.min)(w / v.videoWidth, h / v.videoHeight);
    const dw = v.videoWidth * scale,
      dh = v.videoHeight * scale;
    c.drawImage(v, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  function dispose(item: Clip | null) {
    if (!item) return;
    for (const deck of decks) if (deck.lastClip === item) deck.lastClip = null;
    const v = item.video;
    v.onerror = v.onloadeddata = null;
    v.pause();
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(item.url);
  }
  function syncVideo(deck: Deck) {
    const item = deck.clips[deck.scene];
    if (!item) return;
    if (paused) item.video.pause();
    else
      item.video.play().catch((err) => {
        if (err.name !== 'AbortError' && item === deck.clips[deck.scene])
          notice('再生できません。別の形式の動画をお試しください。');
      });
  }
  function refreshSlot(deck: Deck, i: number) {
    if (i === deck.scene) deck.lastTime = -Infinity;
    state = snapshot();
    emit();
  }
  function editDeck(deck: Deck) {
    editing = deck;
    refreshSlot(deck, deck.scene);
  }
  function select(i: number) {
    const deck = editing;
    if (deck.scene !== i) deck.clips[deck.scene]?.video.pause();
    deck.scene = i;
    refreshSlot(deck, i);
    syncVideo(deck);
  }
  function removeClip() {
    const deck = editing,
      { scene: i, clips, pending } = deck;
    if (!clips[i] && !pending[i]) return;
    dispose(pending[i]);
    pending[i] = null;
    dispose(clips[i]);
    clips[i] = null;
    refreshSlot(deck, i);
    notice(deck.id + ' · ' + (i + 1) + ' を ' + names[i] + ' に戻しました');
  }
  function toggleFit() {
    const item = editing.clips[editing.scene];
    if (!item) return;
    item.cover = !item.cover;
    refreshSlot(editing, editing.scene);
  }
  function loadClip(file: File, i: number, deck: Deck) {
    const { clips, pending } = deck;
    dispose(pending[i]);
    const video = document.createElement('video');
    const item: Clip = { name: file.name, url: URL.createObjectURL(file), video, cover: true };
    pending[i] = item;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    const loadFailed = () => {
      if (pending[i] === item) pending[i] = null;
      if (clips[i] === item) {
        clips[i] = null;
        refreshSlot(deck, i);
      }
      dispose(item);
      notice(
        deck.id +
          ' · ' +
          (i + 1) +
          ' の動画を再生できません。ブラウザ対応の MP4 や WebM をお試しください。',
      );
    };
    video.onerror = loadFailed;
    video.onloadeddata = () => {
      if (pending[i] !== item) return;
      if (!video.videoWidth) {
        loadFailed();
        return;
      }
      const thumb = canvas();
      thumb.width = 456;
      thumb.height = 260;
      fitVideo(context2d(thumb), video, true);
      item.poster = thumb.toDataURL('image/jpeg', 0.85);
      dispose(clips[i]);
      clips[i] = item;
      pending[i] = null;
      refreshSlot(deck, i);
      if (deck.scene === i) syncVideo(deck);
    };
    video.src = item.url;
  }
  function importFiles(files: FileList, start: number, deck: Deck) {
    const { clips, pending } = deck;
    if (!files.length) return;
    const slots = [start];
    for (let j = 1; j < names.length; j++) {
      const i = (start + j) % names.length;
      if (!clips[i] && !pending[i]) slots.push(i);
    }
    const total = Math.min(slots.length, files.length);
    for (let n = 0; n < total; n++) loadClip(files[n], slots[n], deck);
    notice(
      total < files.length
        ? total + ' 本を読み込みます。残りは空きがないためスキップします。'
        : deck.id + ' に動画を読み込みます　·　無音ループ再生',
    );
  }
  function renderDeck(
    deck: Deck,
    visible: boolean,
    now: number,
    art: HTMLCanvasElement,
    motion: number,
  ) {
    if (!visible && now - deck.lastTime < 90) return;
    const { context: c, surface, preview, scene } = deck,
      item = deck.clips[scene];
    const factor = visible ? 1 : Math.min(1, 360 / art.width, 200 / art.height);
    const w = Math.max(2, Math.round(art.width * factor)),
      h = Math.max(2, Math.round(art.height * factor));
    const waiting = item && (item.video.readyState < 2 || item.video.seeking);
    if (waiting && item === deck.lastClip) return;
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
    }
    if (item) fitVideo(c, item.video, item.cover);
    else paint(c, scene, motion);
    deck.lastClip = item;
    if (preview && now - deck.lastTime >= 70) {
      const p = preview.canvas,
        scale = Math.min(p.width / w, p.height / h),
        dw = w * scale,
        dh = h * scale;
      preview.fillStyle = '#050507';
      preview.fillRect(0, 0, p.width, p.height);
      preview.drawImage(surface, (p.width - dw) / 2, (p.height - dh) / 2, dw, dh);
      deck.lastTime = now;
    }
  }
  function drawMix(ctx: Context, motion: number) {
    dirty = false;
    const art = ctx.canvas;
    const w = art.width,
      h = art.height,
      now = performance.now();
    renderDeck(decks[0], mix < 100, now, art, motion);
    renderDeck(decks[1], mix > 0, now, art, motion);
    if (mix < 100) ctx.drawImage(decks[0].surface, 0, 0, w, h);
    if (mix > 0) {
      ctx.globalAlpha = mix / 100;
      ctx.drawImage(decks[1].surface, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
  return {
    originals,
    select,
    load(files: FileList, deckIndex: number, slot?: number) {
      const deck = decks[deckIndex];
      if (deck) importFiles(files, slot ?? deck.scene, deck);
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => state,
    fader: () => fader,
    isDirty: () => dirty,
    preview(index: number, el: HTMLCanvasElement | null) {
      decks[index].preview = el ? context2d(el, false) : null;
      decks[index].lastTime = -Infinity;
      dirty = true;
    },
    dispose() {
      for (const d of decks) {
        d.clips.forEach(dispose);
        d.pending.forEach(dispose);
        d.clips.fill(null);
        d.pending.fill(null);
      }
    },
    removeClip,
    toggleFit,
    nudge,
    cut,
    crossfade,
    moveFader,
    drawMix,

    chooseDeck(index: 0 | 1) {
      editDeck(decks[index]);
    },
    stopNudge(sign?: number) {
      if (sign === undefined || direction === sign) direction = 0;
    },
    resetPreviews() {
      decks.forEach((deck) => (deck.lastTime = -Infinity));
    },
    setPaused(value: boolean) {
      paused = value;
      decks.forEach(syncVideo);
    },
  };
}
