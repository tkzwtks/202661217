import { $, child, canvas, context2d, type Context } from './dom';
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
  button: HTMLButtonElement;
  scene: number;
  clips: (Clip | null)[];
  pending: (Clip | null)[];
  surface: HTMLCanvasElement;
  context: Context;
  preview: Context;
  lastTime: number;
  lastClip: Clip | null;
}
interface MixerOptions {
  clear: () => void;
  invalidate: () => void;
  notice: (text: string) => void;
}
export function createMixer({ clear, invalidate, notice }: MixerOptions) {
  let paused = false;
  const buttons: HTMLButtonElement[] = [];
  const decks = (['A', 'B'] as const).map((id, index): Deck => {
    const button = $('#deck' + id, HTMLButtonElement),
      surface = canvas();
    return {
      id,
      button,
      scene: index,
      clips: Array<Clip | null>(names.length).fill(null),
      pending: Array<Clip | null>(names.length).fill(null),
      surface,
      context: context2d(surface, false),
      preview: context2d(child(button, 'canvas'), false),
      lastTime: -Infinity,
      lastClip: null,
    };
  });
  let editing = decks[0],
    pickerDeck = editing,
    pickerSlot = 0;
  const originals: string[] = [];
  let mix = 0,
    direction = 0;
  let fade: { from: number; to: number; progress: number } | null = null;
  const fader = $('#mix', HTMLInputElement);
  function setMix(value: number) {
    mix = Math.min(100, Math.max(0, value));
    const b = mix === 0 || mix === 100 ? mix : Math.min(99, Math.max(1, Math.round(mix))),
      a = 100 - b;
    fader.valueAsNumber = mix;
    fader.setAttribute('aria-valuetext', 'A ' + a + '% / B ' + b + '%');
    child(decks[0].button, 'output').textContent = a + '%';
    child(decks[1].button, 'output').textContent = b + '%';
    $('#cutA').classList.toggle('active', mix === 0);
    $('#cutB').classList.toggle('active', mix === 100);
    $('#center').classList.toggle('active', mix === 50);
    $('#fade').classList.toggle('active', !!fade);
    invalidate();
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
  fader.oninput = () => cut(fader.valueAsNumber);
  fader.onpointerdown = () => cut(mix);
  fader.onpointerup = () => fader.blur();
  $('#cutA').onclick = () => cut(0);
  $('#center').onclick = () => cut(50);
  $('#cutB').onclick = () => cut(100);
  $('#fade').onclick = crossfade;
  for (const [selector, sign] of [
    ['#less', -1],
    ['#more', 1],
  ] as const) {
    const el = $(selector);
    el.onpointerdown = (e) => {
      if (e.button === 0) {
        el.setPointerCapture(e.pointerId);
        nudge(sign);
      }
    };
    el.onpointerup =
      el.onlostpointercapture =
      el.onpointercancel =
        () => {
          direction = 0;
        };
    el.onclick = (e) => {
      if (!e.detail) cut(mix + sign * 5);
    };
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
    const item = deck.clips[i],
      name = item?.name || names[i];
    if (deck === editing) {
      const el = buttons[i];
      child(el, 'img').src = item?.poster || originals[i];
      child(el, 'strong').textContent = name;
      el.classList.toggle('movie', !!item);
      el.classList.toggle('current', i === deck.scene);
      el.setAttribute('aria-pressed', String(i === deck.scene));
      el.title = deck.id + ' · ' + (i + 1) + ' · ' + name + '　動画をドロップして変更';
    }
    if (i !== deck.scene) return;
    deck.lastTime = -Infinity;
    invalidate();
    child(deck.button, 'strong').textContent = name;
    if (deck !== editing) return;
    $('#now').textContent =
      'EDIT ' + deck.id + '  /  0' + (i + 1) + '  /  ' + (item ? name : name.toUpperCase());
    $('.clipInfo').hidden = !item;
    $('#clipName').textContent = '編集中 ' + deck.id + ' · ' + name;
    $('#fit').textContent = item?.cover ? '全体表示' : '画面を埋める';
  }
  function editDeck(deck: Deck) {
    editing = deck;
    document.body.dataset.edit = deck.id;
    $('#sceneHeading').textContent = 'DECK ' + deck.id + '  /  SCENES';
    $('#upload').title = 'デッキ' + deck.id + 'の選択中のシーンに動画を読み込む（V）';
    decks.forEach((d) => d.button.setAttribute('aria-pressed', String(d === deck)));
    for (let i = 0; i < names.length; i++) refreshSlot(deck, i);
  }
  function select(i: number) {
    const deck = editing;
    if (deck.scene !== i) deck.clips[deck.scene]?.video.pause();
    const was = deck.scene;
    deck.scene = i;
    if (was !== i) refreshSlot(deck, was);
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
  function pick() {
    clear();
    pickerDeck = editing;
    pickerSlot = editing.scene;
    $('#files', HTMLInputElement).click();
  }
  $('#upload').onclick = pick;
  const filesInput = $('#files', HTMLInputElement);
  filesInput.onchange = () => {
    if (filesInput.files) importFiles(filesInput.files, pickerSlot, pickerDeck);
    filesInput.value = '';
  };
  $('#fit').onclick = toggleFit;
  $('#removeClip').onclick = removeClip;
  function clearDrop() {
    document.querySelectorAll('.target').forEach((el) => el.classList.remove('target'));
  }
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files') || !(e.target instanceof Element)) return;
    e.preventDefault();
    clearDrop();
    if (document.querySelector('dialog[open]')) return;
    const target = e.target.closest('.scene,.deck') || $('#stage');
    target.classList.add('target');
    e.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) clearDrop();
  });
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    clearDrop();
    if (document.querySelector('dialog[open]')) return;
    if (!e.dataTransfer || !(e.target instanceof Element)) return;
    const slot = e.target.closest<HTMLButtonElement>('.scene');
    const n = slot ? buttons.indexOf(slot) : -1;
    const target = e.target.closest<HTMLElement>('.deck');
    const deck = target ? decks[Number(target.dataset.deck)] : editing;
    if (target) editDeck(deck);
    importFiles(e.dataTransfer.files, n < 0 ? deck.scene : n, deck);
  });
  names.forEach((s, i) => {
    const el = document.createElement('button'),
      thumb = canvas();
    thumb.width = 456;
    thumb.height = 260;
    paint(context2d(thumb), i, [2.7, 1.2, 3, 2, 1.6, 1][i]);
    el.className = 'scene';
    el.title = i + 1 + ' · ' + s;
    el.innerHTML =
      '<img alt="" draggable="false" src="' +
      thumb.toDataURL('image/jpeg', 0.92) +
      '"><kbd>' +
      (i + 1) +
      '</kbd><strong>' +
      s +
      '</strong>';
    originals.push(child(el, 'img').src);
    el.title += '　動画をドロップして変更';
    el.onclick = () => select(i);
    buttons.push(el);
    $('#scenes').append(el);
  });
  decks.forEach((deck) => {
    deck.button.onclick = () => editDeck(deck);
    refreshSlot(deck, deck.scene);
  });
  editDeck(decks[0]);
  setMix(0);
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
    if (now - deck.lastTime >= 70) {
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
    pick,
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
