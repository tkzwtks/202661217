import { useLayoutEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { context2d } from './dom';
import { openLobby, outputFeed, type Dimensions, type FromOutput, type ToOutput } from './protocol';

async function fullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
function Output() {
  const [id] = useState(() => crypto.randomUUID());
  const code = id.slice(0, 4).toUpperCase();
  const [status, setStatus] = useState('アタッチ待ち');
  const [live, setLive] = useState(false);
  const screen = useRef<HTMLCanvasElement>(null);
  const startedFull = useRef(false);
  const error = useRef<() => void>(() => {});
  function toggle() {
    void fullscreen().catch(() => error.current());
  }
  useLayoutEffect(() => {
    const screenEl = screen.current!;
    const ctx = context2d(screenEl, false);
    document.title = 'FLUX — OUTPUT ' + code;
    const events = new AbortController();
    const { signal } = events;
    const lobby = openLobby();
    let link: {
      bus: ReturnType<typeof outputFeed>;
      last: number;
      live: boolean;
      needsTick: boolean;
    } | null = null;
    function dimensions(): Dimensions {
      return {
        width: innerWidth,
        height: innerHeight,
        ratio: devicePixelRatio,
        full: !!document.fullscreenElement,
      };
    }
    function announce() {
      lobby.postMessage({ type: 'output', id, busy: !!link, ...dimensions() });
    }
    function send(message: FromOutput) {
      link?.bus.postMessage(message);
    }
    function detach(notify = true) {
      if (!link) return;
      if (notify) send({ type: 'bye' });
      link.bus.close();
      link = null;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, screenEl.width, screenEl.height);
      setLive(false);
      setStatus('アタッチ待ち');
      announce();
    }
    function receive(data: ToOutput) {
      if (!link) return;
      link.last = Date.now();
      if (data.type === 'clock') link.needsTick = data.hidden;
      if (data.type === 'bye') {
        detach(false);
        return;
      }
      if (data.type === 'ping') {
        send({ type: 'pong', ...dimensions() });
        return;
      }
      if (data.type !== 'frame') return;
      const image = data.image;
      if (screenEl.width !== image.width || screenEl.height !== image.height) {
        screenEl.width = image.width;
        screenEl.height = image.height;
      }
      ctx.drawImage(image, 0, 0);
      image.close();
      if (!link.live) {
        link.live = true;
        setLive(true);
      }
      send({ type: 'ack', serial: data.serial });
    }
    lobby.onmessage = (data) => {
      if (data.type === 'find') {
        announce();
        return;
      }
      if (data.type !== 'attach' || data.to !== id) return;
      if (link) {
        lobby.postMessage({ type: 'busy', token: data.token });
        return;
      }
      const bus = outputFeed(data.token);
      link = { bus, last: Date.now(), live: false, needsTick: false };
      bus.onmessage = receive;
      setStatus('接続中…');
      send({ type: 'ready', ...dimensions() });
      announce();
    };
    function tick() {
      if (link && link.needsTick) send({ type: 'tick' });
      raf = requestAnimationFrame(tick);
    }
    const timer = setInterval(() => {
      if (link && Date.now() - link.last > 14000) detach();
      else {
        announce();
        send({ type: 'pong', ...dimensions() });
      }
    }, 1800);
    function reportSize() {
      announce();
      send({ type: 'size', ...dimensions() });
    }
    addEventListener('resize', reportSize, { signal });
    document.addEventListener('fullscreenchange', reportSize, { signal });
    addEventListener(
      'pagehide',
      () => {
        detach();
        lobby.postMessage({ type: 'gone', id });
      },
      { signal },
    );
    addEventListener('pageshow', announce, { signal });
    addEventListener('dragover', (e) => e.preventDefault(), { signal });
    addEventListener('drop', (e) => e.preventDefault(), { signal });

    error.current = () => {
      setStatus('ブラウザで全画面表示を許可してください');
      send({ type: 'fullscreenError' });
    };
    addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat) return;
        if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          void fullscreen().catch(() => error.current());
        }
        if (e.shiftKey && e.code === 'KeyN') {
          e.preventDefault();
          detach();
        }
      },
      { signal },
    );
    announce();
    let raf = requestAnimationFrame(tick);
    return () => {
      events.abort();
      cancelAnimationFrame(raf);
      clearInterval(timer);
      send({ type: 'bye' });
      link?.bus.close();
      lobby.postMessage({ type: 'gone', id });
      lobby.close();
    };
  }, [id, code]);
  useLayoutEffect(() => {
    document.body.classList.toggle('live', live);
    return () => document.body.classList.remove('live');
  }, [live]);
  return (
    <>
      <canvas
        ref={screen}
        aria-label="FLUX 映像出力"
        onClick={(e) => {
          if (e.detail > 1) return;
          startedFull.current = !!document.fullscreenElement;
          if (!startedFull.current) toggle();
        }}
        onDoubleClick={() => {
          if (startedFull.current && document.fullscreenElement) toggle();
        }}
      />
      <main>
        <section>
          <div className="brand">
            <svg viewBox="0 0 36 30">
              <path d="M0 25 10 5h7L7 25zm10 0L20 5h7L17 25zm10 0L30 5h6L26 25z" />
            </svg>
            FLUX
          </div>
          <h1>OUTPUT</h1>
          <strong id="code">{code}</strong>
          <div id="state" role="status">
            {status}
          </div>
          <p>
            操作タブで <kbd>N</kbd> を押し、上のIDを選んでください。
            <br />
            同じブラウザの同じプロファイルで接続できます。
          </p>
          <button id="full" onClick={toggle}>
            全画面で待機 <kbd>Enter</kbd>
          </button>
          <small>
            全画面で待機中は黒い画面になります。Esc で戻れます。
            <br />
            接続後は映像をクリックしても全画面にできます。
          </small>
        </section>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Output />);
