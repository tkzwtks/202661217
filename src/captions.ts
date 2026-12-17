import { $, canvas, context2d, type Context } from './dom';

interface Caption {
  text: string;
  position: number;
  size: number;
  ink: string;
  show: boolean;
  font: string;
  custom: string;
  opacity: number;
}
interface EditorOptions {
  output: Context;
  clear: () => void;
  invalidate: () => void;
  draw: (withText: boolean) => void;
}
export function createCaptions({ output, clear, invalidate, draw }: EditorOptions) {
  const screenEl = output.canvas;
  const editor = $('#editor', HTMLDialogElement),
    copy = $('#copy', HTMLTextAreaElement),
    sample = $('#sample', HTMLCanvasElement),
    still = canvas();
  const sans = '"Helvetica Neue",Arial,"Hiragino Sans","Yu Gothic",sans-serif';
  const fonts: Record<string, [number, string]> = {
    bold: [900, sans],
    sans: [400, sans],
    serif: [600, 'Georgia,"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif'],
    round: [600, '"Hiragino Maru Gothic ProN","Arial Rounded MT Bold","Yu Gothic",sans-serif'],
    mono: [600, 'Menlo,Consolas,"MS Gothic",monospace'],
    impact: [400, 'Impact,"Arial Black","Hiragino Sans",sans-serif'],
  };
  let caption: Caption = {
    text: '',
    position: 0.5,
    size: 0.15,
    ink: '#ffffff',
    show: false,
    font: 'bold',
    custom: '',
    opacity: 1,
  };
  const textSurface = canvas(),
    textCtx = context2d(textSurface);
  let textKey = '';
  function letter(target: Context, style: Caption) {
    if (!style.show || !style.text || !style.opacity) return;
    const w = target.canvas.width,
      h = target.canvas.height;
    const key = JSON.stringify([w, h, style]);
    if (key !== textKey) {
      textSurface.width = w;
      textSurface.height = h;
      typeset(textCtx, style);
      textKey = key;
    }
    target.save();
    target.globalAlpha = style.opacity;
    target.drawImage(textSurface, 0, 0);
    target.restore();
  }
  function typeset(c: Context, style: Caption) {
    const w = c.canvas.width,
      h = c.canvas.height,
      lines = style.text.split('\n');
    const [weight, font] = fonts[style.font] || [
      400,
      '"' + style.custom.replace(/["\\]/g, '') + '",' + sans,
    ];
    const type = (size: number) => weight + ' ' + size + 'px ' + font;
    c.font = type(100);
    const widest = Math.max(...lines.map((line) => c.measureText(line).width), 1);
    const size = Math.min(
      h * style.size,
      (w * 0.88 * 100) / widest,
      (h * 0.82) / (lines.length * 1.17),
    );
    const spacing = size * 1.17,
      half = (spacing * lines.length) / 2 + h * 0.055;
    const center = Math.min(h - half, Math.max(half, h * style.position));
    c.font = type(size);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = style.ink;
    c.lineJoin = 'round';
    c.lineWidth = size * 0.042;
    c.strokeStyle = 'rgba(0,0,0,.5)';
    c.shadowColor = 'rgba(0,0,0,.8)';
    c.shadowBlur = size * 0.1;
    c.shadowOffsetY = size * 0.035;
    lines.forEach((line, i) => {
      const y = center + (i - (lines.length - 1) / 2) * spacing;
      c.strokeText(line, w / 2, y);
      c.fillText(line, w / 2, y);
    });
  }
  function readStyle(): Caption {
    const text = copy.value.trim();
    return {
      text,
      position: Number($('#position', HTMLSelectElement).value),
      size: Number($('#size', HTMLSelectElement).value),
      ink: $('#ink', HTMLInputElement).value,
      show: !!text,
      font: $('#font', HTMLSelectElement).value,
      custom: $('#fontName', HTMLInputElement).value.trim(),
      opacity: $('#opacity', HTMLInputElement).valueAsNumber / 100,
    };
  }
  function showSample() {
    $('#opacityValue').textContent = $('#opacity', HTMLInputElement).value + '%';
    $('#fontName', HTMLInputElement).hidden = $('#font', HTMLSelectElement).value !== 'custom';
    const c = context2d(sample);
    c.drawImage(still, 0, 0);
    letter(c, readStyle());
    $('#applyText', HTMLButtonElement).textContent = copy.value.trim()
      ? '表示する ↵'
      : caption.text
        ? '消去 ↵'
        : '表示する ↵';
    $('#applyText', HTMLButtonElement).disabled = !copy.value.trim() && !caption.text;
  }
  function editText() {
    clear();
    $('#font', HTMLSelectElement).value = caption.font;
    $('#fontName', HTMLInputElement).value = caption.custom;
    $('#opacity', HTMLInputElement).valueAsNumber = Math.round(caption.opacity * 100);
    copy.value = caption.text;
    $('#ink', HTMLInputElement).value = caption.ink;
    $('#size', HTMLSelectElement).value = String(caption.size);
    $('#position', HTMLSelectElement).value = String(caption.position);
    $('#removeText', HTMLButtonElement).disabled = !caption.text;
    const scale = Math.min(860 / screenEl.width, 480 / screenEl.height);
    still.width = sample.width = Math.round(screenEl.width * scale);
    still.height = sample.height = Math.round(screenEl.height * scale);
    draw(false);
    context2d(still).drawImage(screenEl, 0, 0, still.width, still.height);
    letter(output, caption);
    editor.showModal();
    showSample();
    copy.focus();
    copy.select();
  }
  function updateText() {
    $('#visibility', HTMLButtonElement).disabled = !caption.text;
    $('#visibility', HTMLButtonElement).setAttribute('aria-pressed', String(caption.show));
    $('#strike', SVGPathElement).style.display = caption.show ? 'none' : '';
    invalidate();
  }
  function toggleText() {
    if (!caption.text) {
      editText();
      return;
    }
    caption.show = !caption.show;
    updateText();
  }
  function applyText() {
    caption = readStyle();
    updateText();
    editor.close();
  }
  $('#edit').onclick = editText;
  $('#visibility', HTMLButtonElement).onclick = toggleText;
  $('#cancelText').onclick = $('#editor .cross').onclick = () => editor.close();
  $('#applyText', HTMLButtonElement).onclick = applyText;
  $('#removeText', HTMLButtonElement).onclick = () => {
    copy.value = '';
    applyText();
  };
  editor.addEventListener('input', showSample);
  copy.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat && !$('#applyText', HTMLButtonElement).disabled) applyText();
    }
  });

  return { editor, editText, toggleText, render: () => letter(output, caption) };
}
