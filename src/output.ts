import { $, context2d } from './dom';
import { openLobby, outputFeed, type Dimensions, type FromOutput, type ToOutput } from './protocol';
const id = crypto.randomUUID(),
  code = id.slice(0, 4).toUpperCase();
const screenEl = $('canvas', HTMLCanvasElement),
  ctx = context2d(screenEl, false);
const statusEl = $('#state');
document.title = 'FLUX — OUTPUT ' + code;
$('#code').textContent = code;
const lobby = openLobby();
let link: { bus: ReturnType<typeof outputFeed>; last: number; needsTick: boolean } | null = null;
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
  document.body.classList.remove('live');
  statusEl.textContent = 'アタッチ待ち';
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
  document.body.classList.add('live');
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
  link = { bus, last: Date.now(), needsTick: false };
  bus.onmessage = receive;
  statusEl.textContent = '接続中…';
  send({ type: 'ready', ...dimensions() });
  announce();
};
function tick() {
  if (link && link.needsTick) send({ type: 'tick' });
  requestAnimationFrame(tick);
}
setInterval(() => {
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
addEventListener('resize', reportSize);
document.addEventListener('fullscreenchange', reportSize);
addEventListener('pagehide', () => {
  detach();
  lobby.postMessage({ type: 'gone', id });
});
addEventListener('pageshow', announce);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => e.preventDefault());
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    statusEl.textContent = 'ブラウザで全画面表示を許可してください';
    send({ type: 'fullscreenError' });
  }
}
$('#full').onclick = fullscreen;
// A double click that starts in windowed mode should only enter once.
let startedFull = false;
screenEl.onclick = (e) => {
  if (e.detail > 1) return;
  startedFull = !!document.fullscreenElement;
  if (!startedFull) fullscreen();
};
screenEl.ondblclick = () => {
  if (startedFull && document.fullscreenElement) fullscreen();
};
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat) return;
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    fullscreen();
  }
  if (e.shiftKey && e.code === 'KeyN') {
    e.preventDefault();
    detach();
  }
});
announce();
requestAnimationFrame(tick);
