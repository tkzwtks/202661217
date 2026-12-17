import { $, child } from './dom';
import {
  openLobby,
  controllerFeed,
  type ToOutput,
  type FromOutput,
  type Dimensions,
} from './protocol';

interface Target {
  width: number;
  height: number;
  full: boolean;
  busy: boolean;
  last: number;
  row?: HTMLDivElement;
}
interface Display extends Dimensions {
  id: string;
  token: string;
  bus: ReturnType<typeof controllerFeed>;
  ready: boolean;
  last: number;
  serial: number;
  inFlight: boolean;
  dirty: boolean;
  sentAt: number;
}
interface RouterOptions {
  screenEl: HTMLCanvasElement;
  frame: (time: number) => void;
  resize: () => void;
  clear: () => void;
  notice: (text: string) => void;
}
export function createRouter({ screenEl, frame, resize, clear, notice }: RouterOptions) {
  // Discovery is independent of window.open. Each attachment has a fresh channel.
  const lobby = openLobby();
  const routing = $('#routing', HTMLDialogElement),
    displayButton = $('#display'),
    targets = new Map<string, Target>();
  let display: Display | null = null;
  function updateMode() {
    const tag = $('#outputMode');
    tag.hidden = !display?.ready;
    if (!display?.ready) return;
    tag.classList.toggle('expanded', !!display.full);
    const mode = display.full ? '全画面' : '通常表示';
    child(tag, 'span').textContent = mode;
    tag.title =
      '出力タブは' +
      mode +
      'です。' +
      (display.full ? '出力先で Esc を押して解除' : '出力先で Enter を押して全画面表示');
    tag.setAttribute('aria-label', tag.title);
  }
  function outputStatus() {
    const active = !!display;
    document.body.classList.toggle('separate', active);
    displayButton.title = active ? '出力先を変更（N）' : '出力タブにアタッチ（N）';
    displayButton.setAttribute('aria-label', displayButton.title);
    child(displayButton, 'span').textContent = display
      ? '出力 ' + display.id.slice(0, 4).toUpperCase()
      : '出力先';
    $('#endDisplay').hidden = !active;
    updateMode();
    refreshTargets();
  }
  function refreshTargets() {
    const list = $('#targets');
    for (const row of list.querySelectorAll<HTMLElement>('.targetRow'))
      if (!targets.has(row.dataset.id ?? '')) row.remove();
    for (const [id, t] of targets) {
      let row = t.row;
      if (!row) {
        row = t.row = document.createElement('div');
        row.className = 'targetRow';
        row.dataset.id = id;
        row.innerHTML = '<div><strong></strong><small></small></div><button></button>';
        child(row, 'strong').textContent = 'OUTPUT ' + id.slice(0, 4).toUpperCase();
        child(row, 'button').onclick = () => {
          if (display?.id === id) detachDisplay();
          else attachDisplay(id);
        };
        list.append(row);
      }
      const linked = display?.id === id,
        btn = child(row, 'button');
      row.classList.toggle('linked', linked);
      child(row, 'small').textContent =
        t.width + ' × ' + t.height + (t.full ? '　全画面' : '　通常表示');
      btn.textContent = linked
        ? display?.ready
          ? '切断'
          : 'キャンセル'
        : t.busy
          ? '使用中'
          : 'アタッチ';
      btn.disabled = !linked && t.busy;
    }
    $('#emptyTargets').hidden = targets.size > 0;
  }
  function showRouting() {
    if (routing.open) {
      routing.close();
      return;
    }
    clear();
    refreshTargets();
    lobby.postMessage({ type: 'find' });
    routing.showModal();
    (
      routing.querySelector<HTMLButtonElement>('.targetRow button:not(:disabled)') ||
      $('#newOutput')
    ).focus();
  }
  function sendDisplay(message: ToOutput) {
    display?.bus.postMessage(message);
  }
  function detachDisplay(reason = '') {
    if (!display) return;
    const old = display;
    sendDisplay({ type: 'bye' });
    old.bus.close();
    display = null;
    const target = targets.get(old.id);
    if (target) target.busy = false;
    outputStatus();
    resize();
    lobby.postMessage({ type: 'find' });
    if (reason) notice(reason);
  }
  function syncClock() {
    if (display?.ready) sendDisplay({ type: 'clock', hidden: document.hidden });
  }
  function onOutputMessage(msg: FromOutput) {
    const view = display;
    if (!view) return;
    view.last = Date.now();
    if (msg.type === 'bye') {
      detachDisplay('出力タブとの接続を解除しました');
      return;
    }
    if (msg.type === 'tick') {
      if (document.hidden && view.ready) frame(performance.now());
      return;
    }
    if (msg.type === 'ack') {
      if (msg.serial === view.serial) view.inFlight = false;
      return;
    }

    if (msg.type === 'fullscreenError') {
      notice('出力先で全画面にできませんでした。出力タブの設定を確認してください。');
      return;
    }
    if (msg.full !== view.full) {
      view.full = msg.full;
      updateMode();
    }
    if (msg.type === 'ready') {
      view.ready = true;
      outputStatus();
      syncClock();
      if (routing.open) routing.close();
      notice(
        'OUTPUT ' +
          view.id.slice(0, 4).toUpperCase() +
          (view.full
            ? ' に接続しました。全画面で出力中です。'
            : ' に接続しました。全画面にするには出力タブで Enter を押してください。'),
      );
    }
    if (
      msg.width > 1 &&
      msg.height > 1 &&
      view.ready &&
      (view.width !== msg.width || view.height !== msg.height || view.ratio !== msg.ratio)
    ) {
      view.width = msg.width;
      view.height = msg.height;
      view.ratio = msg.ratio;
      resize();
      view.dirty = true;
    }
  }
  function attachDisplay(id: string) {
    const target = targets.get(id);
    if (!target || target.busy) return;
    if (display) detachDisplay();
    const token = crypto.randomUUID(),
      bus = controllerFeed(token);
    display = {
      id,
      token,
      bus,
      ready: false,
      last: Date.now(),
      serial: 0,
      inFlight: false,
      dirty: true,
      sentAt: 0,
      width: 0,
      height: 0,
      ratio: 1,
      full: false,
    };
    bus.onmessage = onOutputMessage;
    bus.onerror = () => detachDisplay('出力タブに再接続してください');
    outputStatus();
    lobby.postMessage({ type: 'attach', to: id, token });
  }
  lobby.onmessage = (data) => {
    if (data.type === 'busy' && display?.token === data.token) {
      detachDisplay('この出力タブは使用中です');
      return;
    }
    if (!('id' in data)) return;
    if (data.type === 'gone') {
      targets.delete(data.id);
      if (display?.id === data.id) detachDisplay('出力タブが閉じられました');
    } else if (data.type === 'output') {
      targets.set(data.id, {
        ...targets.get(data.id),
        width: data.width,
        height: data.height,
        full: data.full,
        busy: data.busy,
        last: Date.now(),
      });
    } else return;
    refreshTargets();
  };
  // Keep only one image in transit. A paused frame or a final key release
  // still needs to be delivered after the outstanding image is acknowledged.
  async function copyOutput(view: Display) {
    if (!view.ready || view.inFlight || !view.dirty) return;
    view.inFlight = true;
    view.dirty = false;
    view.serial++;
    view.sentAt = Date.now();
    let image;
    try {
      image = await createImageBitmap(screenEl);
      if (display === view) sendDisplay({ type: 'frame', image, serial: view.serial });
    } catch {
      if (display === view) detachDisplay('映像を送れませんでした。出力タブに再接続してください。');
    } finally {
      image?.close();
    }
  }
  setInterval(() => {
    const now = Date.now();
    for (const [id, t] of targets) if (now - t.last > 12000) targets.delete(id);
    if (display) {
      if (now - display.last > (display?.ready ? 14000 : 5000))
        detachDisplay('出力先から応答がありません。接続を解除しました。');
      else {
        sendDisplay({ type: 'ping' });
        syncClock();
        if (display.inFlight && now - display.sentAt > 3500) {
          display.inFlight = false;
          display.dirty = true;
        }
      }
    }
    refreshTargets();
  }, 1800);
  displayButton.onclick = showRouting;
  $('#dismissRoute').onclick = () => routing.close();
  $('#endDisplay').onclick = () => detachDisplay();
  document.addEventListener('visibilitychange', syncClock);
  window.addEventListener('pagehide', () => detachDisplay());
  window.addEventListener('pageshow', () => lobby.postMessage({ type: 'find' }));
  lobby.postMessage({ type: 'find' });

  return {
    routing,
    showRouting,
    detachDisplay,
    get display() {
      return display;
    },
    publish(changed: boolean) {
      if (!display) return;
      if (changed) display.dirty = true;
      void copyOutput(display);
    },
  };
}
