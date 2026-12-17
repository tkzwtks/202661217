import { canvas, context2d, type Context } from './dom';
import { names, paint } from './scenes';
const { PI } = Math;
export const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'Space'];
export interface Layer {
  on: boolean;
  amount: number;
}
export const initialLayers = () => names.map(() => ({ on: false, amount: 0.6 }));
export function createEffects() {
  const fx = canvas(),
    channels = canvas(),
    wash = canvas();
  const temp = context2d(fx),
    rgb = context2d(channels),
    washCtx = context2d(wash, false);
  function drawLayers(output: Context, overlays: Layer[], w: number, h: number, motion: number) {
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

  function render(
    ctx: Context,
    output: Context,
    motion: number,
    held: ReadonlySet<number>,
    overlays: Layer[],
    beat: number,
    pulseAt: number,
  ) {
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
    drawLayers(output, overlays, w, h, motion);
  }
  return {
    render,
    resize(w: number, h: number) {
      for (const el of [fx, channels]) {
        el.width = w;
        el.height = h;
      }
    },
  };
}
