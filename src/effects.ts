import { $, canvas, child, context2d, type Context } from './dom';
import { names, paint } from './scenes';
const { PI } = Math;
interface EffectOptions {
  originals: string[];
  output: Context;
  invalidate: () => void;
}
export function createEffects({ originals, output, invalidate }: EffectOptions) {
  const pads: HTMLButtonElement[] = [],
    held = new Set<number>();
  let pulseAt = 0,
    beat = 0;
  const fx = canvas(),
    channels = canvas();
  const temp = context2d(fx),
    rgb = context2d(channels);
  const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'Space'];
  const labels = ['Mirror', 'RGB Shift', 'Kaleido', 'Invert', 'Pulse'];
  const icons = [
    '<path d="M12 2v20M8 5v14l-6-3V8zm8 0v14l6-3V8z"/>',
    '<circle cx="8" cy="12" r="6" stroke="#ff7565"/><circle cx="16" cy="12" r="6" stroke="#62bfff"/>',
    '<path d="m12 2 9 5v10l-9 5-9-5V7zm0 0v20M3 7l18 10M3 17 21 7M3 7h18l-9 15z"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/>',
    '<path d="M1 12h5l3-9 5 18 3-12 2 3h4"/>',
  ];
  const layers = $('#layers'),
    layerButton = $('#layersButton'),
    wash = canvas(),
    washCtx = context2d(wash, false);
  const overlays = names.map((name, i) => {
    const row = document.createElement('div');
    row.className = 'layerRow';
    row.innerHTML =
      '<button aria-pressed="false" title="Shift + ' +
      (i + 1) +
      '"><img alt="" draggable="false"><span>' +
      (i + 1) +
      '　' +
      name +
      '</span></button><input type="range" min="0" max="100" value="60" aria-label="' +
      name +
      ' の強さ"><output>60%</output>';
    child(row, 'img').src = originals[i];
    const button = child(row, 'button'),
      slider = child(row, 'input');
    button.onclick = () => {
      toggleLayer(i);
      button.blur();
    };
    slider.oninput = () => setLayer(i, slider.valueAsNumber > 0);
    slider.onpointerup = () => slider.blur();
    $('#layerList').append(row);
    return { row, button, slider, on: false, amount: 0.6 };
  });
  function setLayer(i: number, on: boolean) {
    const o = overlays[i];
    if (on && o.slider.valueAsNumber === 0) o.slider.valueAsNumber = 60;
    o.on = on;
    o.amount = o.slider.valueAsNumber / 100;
    child(o.row, 'output').textContent = o.slider.value + '%';
    o.row.classList.toggle('on', on);
    o.button.setAttribute('aria-pressed', String(on));
    const count = overlays.filter((layer) => layer.on).length;
    $('#layerCount').hidden = !count;
    $('#layerCount').textContent = String(count);
    layerButton.classList.toggle('enabled', count > 0);
    invalidate();
  }
  layers.addEventListener('beforetoggle', (e) => {
    if (
      e.newState === 'closed' &&
      document.activeElement instanceof HTMLElement &&
      layers.contains(document.activeElement)
    )
      document.activeElement.blur();
  });
  function toggleLayer(i: number) {
    setLayer(i, !overlays[i].on);
  }
  function resetLayers() {
    overlays.forEach((_, i) => setLayer(i, false));
  }
  $('#resetLayers').onclick = () => {
    resetLayers();
    $('#resetLayers').blur();
  };
  function drawLayers(w: number, h: number, motion: number) {
    if (!overlays.some((o) => o.on)) return;
    const ratio = Math.min(1, 1024 / w, 600 / h),
      W = Math.round(w * ratio),
      H = Math.round(h * ratio);
    if (wash.width !== W || wash.height !== H) {
      wash.width = W;
      wash.height = H;
    }
    output.save();
    output.globalCompositeOperation = 'screen';
    overlays.forEach((o, i) => {
      if (!o.on) return;
      paint(washCtx, i, motion);
      output.globalAlpha = o.amount;
      output.drawImage(wash, 0, 0, w, h);
    });
    output.restore();
  }

  function press(i: number, down: boolean) {
    invalidate();
    if (down && !held.has(i) && i === 4) pulseAt = beat;
    if (down) held.add(i);
    else held.delete(i);
    pads[i].classList.toggle('active', down);
    pads[i].setAttribute('aria-pressed', String(down));
  }
  function clear() {
    for (let i of held) press(i, false);
  }
  labels.forEach((label, i) => {
    const el = document.createElement('button'),
      key = ['A', 'S', 'D', 'F', 'Space'][i];
    el.className = 'effect';
    el.title = key + ' · ' + label;
    el.setAttribute('aria-pressed', 'false');
    el.innerHTML =
      '<kbd>' +
      key +
      '</kbd><svg viewBox="0 0 24 24">' +
      icons[i] +
      '</svg><span>' +
      label +
      '</span>';
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      press(i, true);
    };
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = () => press(i, false);
    el.oncontextmenu = (e) => e.preventDefault();
    el.onclick = (e) => {
      if (!e.detail) {
        press(i, true);
        setTimeout(() => press(i, false), 350);
      }
    };
    pads.push(el);
    $('#effects').append(el);
  });

  function render(ctx: Context, motion: number) {
    const art = ctx.canvas,
      w = art.width,
      h = art.height;
    let src = art;
    if (held.has(0)) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(art, 0, 0, w / 2, h, 0, 0, w / 2, h);
      ctx.restore();
    }
    if (held.has(2)) {
      temp.save();
      temp.fillStyle = '#030308';
      temp.fillRect(0, 0, w, h);
      temp.translate(w / 2, h / 2);
      const a = PI / 6,
        r = Math.hypot(w, h) / 2,
        zoom = Math.max(1.5, (r / w) * (held.has(0) ? 2 : 1.5), (r / h) * 1.24);
      for (let i = 0; i < 12; i++) {
        temp.save();
        temp.rotate((i + (i % 2)) * a);
        if (i % 2) temp.scale(1, -1);
        temp.beginPath();
        temp.moveTo(0, -1);
        temp.lineTo(r, -1);
        temp.lineTo(r, r * Math.tan(a) + 1);
        temp.closePath();
        temp.clip();
        temp.scale(zoom, zoom);
        temp.drawImage(art, held.has(0) ? -w * 0.49 : -w * 0.28, -h * 0.38);
        temp.restore();
      }
      temp.restore();
      src = fx;
    }
    if (held.has(1)) {
      const shift = Math.ceil(w * 0.012);
      rgb.save();
      rgb.fillStyle = '#000';
      rgb.fillRect(0, 0, w, h);
      for (const [n, color] of [
        [-1, '#f00'],
        [0, '#0f0'],
        [1, '#00f'],
      ] as const) {
        const aux = src === art ? temp : ctx;
        aux.drawImage(src, 0, 0);
        aux.globalCompositeOperation = 'multiply';
        aux.fillStyle = color;
        aux.fillRect(0, 0, w, h);
        aux.globalCompositeOperation = 'source-over';
        rgb.globalCompositeOperation = 'lighter';
        rgb.drawImage(aux.canvas, n * shift, 0);
      }
      rgb.restore();
      src = channels;
    }
    output.save();
    if (held.has(4)) {
      const p = Math.exp(-5 * ((beat - pulseAt) % 1));
      output.translate(w / 2, h / 2);
      output.scale(1 + 0.25 * p, 1 + 0.25 * p);
      output.translate(-w / 2, -h / 2);
    }
    output.drawImage(src, 0, 0);
    if (held.has(3)) {
      output.globalCompositeOperation = 'difference';
      output.fillStyle = 'white';
      output.fillRect(0, 0, w, h);
    }
    output.restore();
    drawLayers(w, h, motion);
  }

  return {
    render,
    layers,
    toggleLayer,
    resetLayers,
    clear,
    keys,
    press,
    resize(w: number, h: number) {
      for (const el of [fx, channels]) {
        el.width = w;
        el.height = h;
      }
    },
    updateBeat(value: number, reset = false) {
      beat = value;
      if (reset) pulseAt = beat;
    },
  };
}
