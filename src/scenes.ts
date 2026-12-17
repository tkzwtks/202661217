import { canvas, context2d, type Context } from './dom';
const TAU = 2 * Math.PI,
  { sin, cos, abs, pow } = Math;
export const names = ['Drift', 'Tunnel', 'Terrain', 'Solar', 'Helix', 'Signal'];
let seed = 77321;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const rand = Array.from({ length: 18000 }, random);
function glow(c: Context, x: number, y: number, r: number, color: string, alpha = 1, flat = 0) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(flat, color);
  g.addColorStop(flat + (1 - flat) * 0.38, color + '55');
  g.addColorStop(1, color + '00');
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function gradient(c: Context, colors: string[], w: number) {
  const g = c.createLinearGradient(0, 0, w, 0);
  colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
  return g;
}
function stars(c: Context, w: number, h: number, t: number, count: number) {
  c.fillStyle = '#fff4ec';
  for (let i = 0; i < count; i++) {
    let n = i * 4,
      x = ((rand[n] + t * (rand[n + 2] + 0.2) * 0.002) % 1) * w,
      y = (rand[n + 1] + 0.018 * sin(t * 0.7 + i)) * h;
    let size = 0.45 + pow(rand[n + 2], 6) * 1.7;
    c.globalAlpha = rand[n + 3] * (0.38 + 0.22 * sin(i + t));
    c.fillRect(x, y, size, size);
  }
}
// Accumulate the light of each strand before applying the colour ramp.
interface StrandBuffer {
  field: Float32Array;
  bitmap: ImageData;
  pixels: Uint32Array;
  palette: Uint32Array;
}
const strands = new WeakMap<Context, StrandBuffer>();
function drift(c: Context, w: number, h: number, t: number) {
  const W = c.canvas.width,
    H = c.canvas.height;
  let buffer = strands.get(c);
  if (!buffer || W !== buffer.bitmap.width || H !== buffer.bitmap.height) {
    const bitmap = c.createImageData(W, H),
      pixels = new Uint32Array(bitmap.data.buffer);
    const field = new Float32Array(W * H);
    const ramp = canvas();
    ramp.width = 256;
    ramp.height = 1;
    const rc = context2d(ramp);
    rc.fillStyle = gradient(
      rc,
      [
        '#ff380d',
        '#ff5819',
        '#ff9257',
        '#ff4015',
        '#fc143d',
        '#ae209f',
        '#743dff',
        '#245bff',
        '#557dff',
      ],
      256,
    );
    rc.fillRect(0, 0, 256, 1);
    const color = rc.getImageData(0, 0, 256, 1).data;
    const palette = new Uint32Array(256 * 512);
    for (let x = 0; x < 256; x++)
      for (let i = 0; i < 512; i++) {
        const intensity = pow(i / 140, 0.93),
          hot = pow(i / 330, 2) * 102;
        const channel = (n: number) =>
          Math.min(255, (n === 2 ? 8 : 3) + color[x * 4 + n] * intensity + hot) | 0;
        palette[x * 512 + i] = 0xff000000 | (channel(2) << 16) | (channel(1) << 8) | channel(0);
      }
    buffer = { field, bitmap, pixels, palette };
    strands.set(c, buffer);
  }
  const { field, bitmap, pixels, palette } = buffer;
  field.fill(0);
  function strand(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    opacity: number,
  ) {
    let px = x0,
      py = y0;
    for (let n = 1; n <= 35; n++) {
      const f = n / 35,
        g = 1 - f,
        l = g * g * g,
        m = 3 * g * g * f,
        p = 3 * g * f * f,
        q = f * f * f;
      const xx = l * x0 + m * x1 + p * x2 + q * x3,
        yy = l * y0 + m * y1 + p * y2 + q * y3;
      const slope = (yy - py) / (xx - px),
        inc = opacity * Math.sqrt(1 + slope * slope);
      let x = Math.max(Math.ceil(px), 0),
        y = py + (x - px) * slope,
        end = Math.min(W, Math.ceil(xx));
      for (; x < end; x++, y += slope) {
        if (y < 0 || y >= H - 1) continue;
        const row = y | 0,
          index = row * W + x,
          sub = y - row;
        if (Math.abs(slope) > 1.4) {
          const side = inc * 0.2;
          if (row > 0) field[index - W] += side * (1 - sub);
          field[index] += inc * (0.6 - 0.4 * sub);
          field[index + W] += inc * (0.2 + 0.4 * sub);
          if (row + 2 < H) field[index + W * 2] += side * sub;
        } else {
          field[index] += inc * (1 - sub);
          field[index + W] += inc * sub;
        }
      }
      px = xx;
      py = yy;
    }
  }
  const count = W < 600 ? 100 : 240;
  for (let k = 0; k < 3; k++) {
    const a = t * 0.62 + k * 2.02;
    for (let i = 0; i < count; i++) {
      const j = i * 5 + 1700 * k,
        s = rand[j] * 2 - 1,
        ph = a + s * 0.88;
      const y0 = 0.54 + 0.26 * sin(ph + 0.9) + 0.22 * s,
        y1 = 0.35 + 0.56 * cos(ph - 0.6) + 0.34 * s;
      const y2 =
        0.42 + 0.26 * sin(a + 1.4) + s * (0.17 + 0.15 * cos(a * 1.3)) + 0.07 * sin(4 * s + t);
      const y3 = 0.49 + 0.22 * cos(ph + 1.9) + 0.025 * sin(5 * s + t) + 0.045 * s;
      const y4 = 0.31 + 0.5 * sin(ph - 1.1) - 0.2 * s,
        y6 = 0.5 + 0.23 * sin(ph + 0.4) - 0.3 * s;
      const noise = (rand[j + 1] - 0.5) * (0.025 + pow(rand[j + 3], 5) * 0.24);
      const mid = 0.51 + 0.11 * sin(ph * 0.71),
        ex = 0.11 + 0.03 * sin(a);
      const yy = (y: number) => H * (y + noise);
      const weight =
        ((rand[j + 2] > 0.95 ? 66 : 8 + rand[j + 4] * 15) *
          (k === 2 ? 0.56 : 1) *
          (H / 620) *
          240) /
        count;
      strand(-0.08 * W, yy(y0), W * 0.12, yy(y1), W * (mid - ex), yy(y2), W * mid, yy(y3), weight);
      strand(
        W * mid,
        yy(y3),
        W * (mid + ex),
        yy(2 * y3 - y2),
        W * 0.85,
        yy(y4),
        W * 1.08,
        yy(y6),
        weight,
      );
    }
  }
  const dx = 256 / W;
  for (let y = 0; y < H; y++) {
    const row = y * W,
      top = y > 0 ? row - W : row,
      bot = y < H - 1 ? row + W : row;
    for (let x = 0; x < W; x++) {
      const v = field[row + x] + 0.18 * (field[top + x] + field[bot + x]);
      pixels[row + x] = palette[(((x * dx) | 0) << 9) + Math.min(511, v | 0)];
    }
  }
  c.putImageData(bitmap, 0, 0);
  c.globalCompositeOperation = 'lighter';
  glow(c, 0.25 * w, 0.55 * h, 0.67 * h, '#ec370c', 0.21);
  glow(c, 0.7 * w, 0.52 * h, 0.87 * h, '#4f16ff', 0.23);
  stars(c, w, h, t, 1400);
}
function tunnel(c: Context, w: number, h: number, t: number) {
  c.translate(w / 2, h / 2);
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, h * 0.72, '#4808a2', 0.38);
  starsOffset(c, w, h, t);
  for (let i = 0; i < 26; i++) {
    const age = ((i + t * 1.55) % 26) / 26,
      r = h * 0.028 * pow(62, age);
    c.save();
    c.rotate(0.22 * sin(t * 0.6) + age * 1.4 + t * 0.13);
    c.translate(
      cos(t * 0.5 + age * 4) * h * 0.075 * (1 - age),
      sin(t * 0.7 + age * 5) * h * 0.065 * (1 - age),
    );
    c.beginPath();
    for (let j = 0; j < 3; j++) c.lineTo(r * sin((j * TAU) / 3), -r * cos((j * TAU) / 3));
    c.closePath();
    const color = i % 4 === 1 ? '#367eff' : i % 4 === 2 ? '#ed20ff' : '#8528ff';
    for (const [size, opacity] of [
      [36, 0.06],
      [13, 0.17],
      [4, 0.76],
      [1.1, 0.94],
    ]) {
      c.lineWidth = size * (age + 0.09);
      c.strokeStyle = size < 2 ? '#ffcaff' : color;
      c.globalAlpha = opacity * Math.min(1, age * 6);
      c.stroke();
    }
    c.restore();
  }
}
function starsOffset(c: Context, w: number, h: number, t: number) {
  c.save();
  c.translate(-w / 2, -h / 2);
  stars(c, w, h, t, 560);
  c.restore();
}
function terrain(c: Context, w: number, h: number, t: number) {
  glow(c, w * 0.49, h * 0.44, h * 0.65, '#00b99f', 0.24);
  stars(c, w, h, t, 560);
  const ink = gradient(c, ['#0086c2', '#00ede5', '#b2ffcc', '#1afdad', '#00abca'], w);
  for (let i = 0; i < 76; i++) {
    const z = i / 76;
    c.beginPath();
    for (let j = 0; j <= 220; j++) {
      const x = j / 220,
        xx = (x - 0.5) * (3 - z * 1.4),
        q = xx * 5 + z * 6 + t * 0.46;
      const n =
        sin(q) * 0.32 +
        0.24 * sin(2.2 * q - t * 0.83 + z * 5) +
        0.07 * cos(4.3 * q + t * 0.43) +
        0.028 * sin(9 * q - z * 9);
      let y =
        0.38 +
        0.72 * z * z +
        (n - 0.15) * (0.51 - z * 0.19) * (0.17 + 0.9 * abs(sin(xx * 1.8))) +
        0.044 * sin(7 * xx + t * 0.62);
      c.lineTo(x * w, y * h);
    }
    c.lineWidth = 0.8 + z * 1.25;
    c.globalAlpha = 0.8 + z * 0.2;
    c.strokeStyle = ink;
    c.stroke();
    if (i % 3 === 0) {
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.fillStyle = '#020c12';
      c.globalAlpha = 0.62;
      c.fill();
    }
  }
}
function solar(c: Context, w: number, h: number, t: number) {
  c.translate(w / 2, h / 2);
  let r = h * 0.274;
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, r * 2.9, '#ff3907', 0.34, 0.22);
  starsOffset(c, w, h, t);
  for (let i = 0; i < 2700; i++) {
    let j = i * 4,
      p = (rand[j] + t * (0.05 + rand[j + 2] * 0.13)) % 1,
      a = rand[j + 1] * TAU + t * 0.07 + p * 0.2;
    let d = r * (0.98 + pow(p, 3) * (0.25 + rand[j + 3] * 2.9));
    let l = (1 + rand[j + 2] * 6) * (0.5 + p);
    c.globalAlpha = (1 - p) * 0.92;
    c.strokeStyle = i % 4 ? '#ff5e12' : '#ffdf70';
    c.lineWidth = 0.5 + rand[j + 3] * 2;
    c.beginPath();
    c.moveTo(d * cos(a), d * sin(a));
    c.lineTo((d + l) * cos(a + 0.002), (d + l) * sin(a + 0.002));
    c.stroke();
  }
  for (let i = 0; i < 74; i++) {
    c.beginPath();
    for (let j = 0; j <= 300; j++) {
      let a = (TAU * j) / 300,
        rr =
          r *
          (1 +
            0.034 * sin(7 * a + t + i * 0.06) +
            0.035 * sin(13 * a - t * 1.25 + i * 0.3) +
            0.06 * cos(4 * a + t * 0.6 + i * 0.2) +
            0.014 * sin(33 * a + t * 3 + i));
      c.lineTo(rr * cos(a), rr * sin(a));
    }
    c.strokeStyle = i % 3 ? '#ff4909' : '#ff991c';
    c.lineWidth = 1.5;
    c.globalAlpha = 0.31;
    c.stroke();
  }
  glow(c, cos(t * 0.55) * r, sin(t * 0.55) * r, r * 0.8, '#ff5509', 0.86);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#090204';
  c.globalAlpha = 1;
  c.beginPath();
  c.arc(0, 0, 0.945 * r, 0, TAU);
  c.fill();
}
function helix(c: Context, w: number, h: number, t: number) {
  c.translate(w / 2, h / 2);
  c.rotate(-0.32 + 0.23 * sin(t * 0.51));
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, h * 0.8, '#7796c9', 0.12);
  for (let i = 0; i < 154; i++) {
    let a = (i * TAU) / 154 + 0.16 * t;
    c.beginPath();
    for (let j = 0; j <= 80; j++) {
      let q = (j * TAU) / 80,
        tw = 3 * a - t * 0.75,
        r = 0.46 + 0.19 * cos(q) * cos(tw) - 0.095 * sin(q) * sin(tw);
      let x = cos(a) * r,
        y = sin(a) * r,
        z = 0.19 * cos(q) * sin(tw) + 0.095 * sin(q) * cos(tw),
        angle = 0.95 + 0.35 * sin(t * 0.68);
      let scale = h / (1.12 - 0.64 * (y * sin(angle) + z * cos(angle)));
      c.lineTo(scale * x * 1.34, (y * cos(angle) - z * sin(angle)) * scale);
    }
    c.lineWidth = 1.35;
    c.strokeStyle = '#eaefff';
    c.globalAlpha = 0.36 + 0.26 * sin(a);
    c.stroke();
  }
}
function signal(c: Context, w: number, h: number, t: number) {
  c.globalCompositeOperation = 'lighter';
  const cols = ['#ff004f', '#00baff', '#ff2244', '#2447ff', '#ff008c'];
  for (let i = 0; i < 210; i++) {
    const j = i * 7,
      step = Math.floor(t * (1 + rand[j + 5] * 4)),
      a = (j + step * 97) % 13000;
    let x = ((rand[a] + 0.056 * t) % 1) * w,
      y = rand[a + 1] * h;
    const l = (0.025 + rand[a + 2] * 0.26) * w,
      d = h * (0.001 + pow(rand[a + 3], 6) * 0.104);
    c.globalAlpha = 0.24 + rand[a + 4] * 0.7;
    c.fillStyle = cols[i % 5];
    c.fillRect(x, y, l, d);
    if (i % 5 === 0) {
      c.globalAlpha = 0.26;
      for (let k = 0; k < 15; k++) c.fillRect(x + sin(k + t) * 7, y + 4 * k, l, 1);
    }
  }
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 0.32;
  c.fillStyle = '#02000a';
  for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1.5);
}
const pictures = [drift, tunnel, terrain, solar, helix, signal];
export function paint(c: Context, i: number, phase: number) {
  const W = c.canvas.width,
    H = c.canvas.height,
    scale = H / 620;
  c.save();
  c.fillStyle = '#030308';
  c.fillRect(0, 0, W, H);
  c.scale(scale, scale);
  pictures[i](c, W / scale, 620, phase * 0.54);
  c.restore();
}
