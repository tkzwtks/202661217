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
export interface RoutingState {
  targets: ReadonlyMap<string, Target>;
  display: Pick<Display, 'id' | 'ready' | 'full'> | null;
}
interface RouterOptions {
  screenEl: HTMLCanvasElement;
  frame: (time: number) => void;
  resize: () => void;
  onState: (state: RoutingState) => void;
  onReady: () => void;
  notice: (text: string) => void;
}
export function createRouter({ screenEl, frame, resize, onState, onReady, notice }: RouterOptions) {
  const lobby = openLobby(),
    targets = new Map<string, Target>();
  let display: Display | null = null;
  function publishState() {
    onState({
      targets: new Map(targets),
      display: display && { id: display.id, full: display.full, ready: display.ready },
    });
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
    if (target) targets.set(old.id, { ...target, busy: false });
    publishState();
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
      publishState();
    }
    if (msg.type === 'ready') {
      view.ready = true;
      publishState();
      syncClock();
      onReady();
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
    publishState();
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
      const previous = targets.get(data.id);
      targets.set(data.id, {
        width: data.width,
        height: data.height,
        full: data.full,
        busy: data.busy,
        last: Date.now(),
      });
      if (
        previous &&
        previous.width === data.width &&
        previous.height === data.height &&
        previous.busy === data.busy &&
        previous.full === data.full
      )
        return;
    } else return;
    publishState();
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
  const timer = setInterval(() => {
    const now = Date.now();
    const before = targets.size;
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
    if (before !== targets.size) publishState();
  }, 1800);
  const events = new AbortController();
  const { signal } = events;
  const find = () => lobby.postMessage({ type: 'find' });
  document.addEventListener('visibilitychange', syncClock, { signal });
  window.addEventListener('pagehide', () => detachDisplay(), { signal });
  window.addEventListener('pageshow', find, { signal });
  find();
  return {
    find,
    attachDisplay,
    detachDisplay,
    dispose() {
      clearInterval(timer);
      events.abort();
      sendDisplay({ type: 'bye' });
      display?.bus.close();
      display = null;
      lobby.close();
    },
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
