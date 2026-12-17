import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { context2d } from './dom';
import { createCaptionRenderer, type Caption } from './captions';
import type { RoutingState } from './routing';

export function Dialog({
  id,
  title,
  onClose,
  children,
}: {
  id: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    if (id === 'routing')
      (
        el.querySelector<HTMLButtonElement>('.targetRow button:enabled') ?? el.querySelector('a')
      )?.focus();
    if (id === 'editor') {
      const copy = el.querySelector('textarea');
      copy?.focus();
      copy?.select();
    }
    return () => el.close();
  }, [id]);
  return (
    <dialog
      id={id}
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          onClose();
      }}
    >
      <h2>
        {title}
        <button
          className="cross"
          id={id === 'guide' ? 'close' : id === 'routing' ? 'dismissRoute' : undefined}
          onClick={onClose}
          aria-label="閉じる"
        >
          <svg viewBox="0 0 24 24">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </h2>
      {children}
    </dialog>
  );
}

export function Routes({
  state,
  attach,
  detach,
  close,
}: {
  state: RoutingState;
  attach: (id: string) => void;
  detach: () => void;
  close: () => void;
}) {
  const { targets, display } = state;
  return (
    <Dialog id="routing" title="出力タブにアタッチ" onClose={close}>
      <p>出力タブに表示されたIDを選んでください。</p>
      <div id="targets">
        {Array.from(targets, ([id, t]) => {
          const linked = display?.id === id;
          return (
            <div key={id} className={'targetRow' + (linked ? ' linked' : '')}>
              <div>
                <strong>OUTPUT {id.slice(0, 4).toUpperCase()}</strong>
                <small>
                  {t.width} × {t.height}　{t.full ? '全画面' : '通常表示'}
                </small>
              </div>
              <button disabled={!linked && t.busy} onClick={() => (linked ? detach() : attach(id))}>
                {linked ? (display.ready ? '切断' : 'キャンセル') : t.busy ? '使用中' : 'アタッチ'}
              </button>
            </div>
          );
        })}
      </div>
      {!targets.size && <div id="emptyTargets">接続できる出力タブを探しています…</div>}
      <a id="newOutput" href="./flux-output.html" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24">
          <path d="M12 5v14M5 12h14" />
        </svg>{' '}
        新しい出力タブを開く
      </a>
      <p>
        同じブラウザで <b>flux-output.html</b>{' '}
        を直接開いても接続できます。全画面にするには、出力タブで <kbd>Enter</kbd>{' '}
        を押すか、接続後の映像をクリックします。
      </p>
    </Dialog>
  );
}

export function CaptionEditor({
  initial,
  still,
  close,
  apply,
}: {
  initial: Caption;
  still: HTMLCanvasElement;
  close: () => void;
  apply: (caption: Caption) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [render] = useState(createCaptionRenderer);
  const ref = useRef<HTMLCanvasElement>(null);
  const text = draft.text.trim();
  const disabled = !text && !initial.text;
  function change(edit: Partial<Caption>) {
    setDraft((d) => ({ ...d, ...edit }));
  }
  function submit(value = text) {
    apply({ ...draft, custom: draft.custom.trim(), text: value, show: !!value });
    close();
  }
  useLayoutEffect(() => {
    const ctx = context2d(ref.current!);
    ctx.drawImage(still, 0, 0);
    render(ctx, { ...draft, text, show: !!text });
  }, [draft, text, still, render]);
  return (
    <Dialog id="editor" title="テキスト" onClose={close}>
      <canvas
        ref={ref}
        id="sample"
        width={still.width}
        height={still.height}
        aria-label="テキストのプレビュー"
      />
      <textarea
        id="copy"
        aria-label="重ねるテキスト"
        maxLength={300}
        rows={2}
        placeholder="映像に重ねるテキストを入力"
        value={draft.text}
        onChange={(e) => change({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!disabled && !e.repeat) submit();
          }
        }}
      />
      <div className="fine">Enter で表示　 Shift + Enter で改行　 Esc でキャンセル</div>
      <div className="choices">
        <label>
          位置
          <select
            id="position"
            value={draft.position}
            onChange={(e) => change({ position: +e.target.value })}
          >
            <option value="0.2">上</option>
            <option value="0.5">中央</option>
            <option value="0.8">下</option>
          </select>
        </label>
        <label>
          サイズ
          <select id="size" value={draft.size} onChange={(e) => change({ size: +e.target.value })}>
            <option value="0.075">小</option>
            <option value="0.15">中</option>
            <option value="0.26">大</option>
          </select>
        </label>
        <label>
          文字色
          <input
            type="color"
            value={draft.ink}
            id="ink"
            onChange={(e) => change({ ink: e.target.value })}
          />
        </label>
      </div>
      <div className="choices typeOptions">
        <label>
          フォント
          <select id="font" value={draft.font} onChange={(e) => change({ font: e.target.value })}>
            <option value="bold">ゴシック・太字</option>
            <option value="sans">ゴシック</option>
            <option value="serif">明朝</option>
            <option value="round">丸ゴシック</option>
            <option value="mono">等幅</option>
            <option value="impact">Impact</option>
            <option value="custom">フォント名を指定…</option>
          </select>
        </label>
        <label>
          <span>
            不透明度{' '}
            <output className="value" id="opacityValue" htmlFor="opacity">
              {Math.round(draft.opacity * 100)}%
            </output>
          </span>
          <input
            id="opacity"
            type="range"
            min="0"
            max="100"
            value={Math.round(draft.opacity * 100)}
            onChange={(e) => change({ opacity: e.target.valueAsNumber / 100 })}
          />
        </label>
      </div>
      <input
        id="fontName"
        type="text"
        aria-label="端末のフォント名"
        placeholder="端末にあるフォント名（例：Futura）"
        maxLength={100}
        hidden={draft.font !== 'custom'}
        value={draft.custom}
        onChange={(e) => change({ custom: e.target.value })}
      />
      <div className="dialogActions">
        <button id="removeText" disabled={!initial.text} onClick={() => submit('')}>
          消去
        </button>
        <button id="cancelText" onClick={close}>
          キャンセル
        </button>
        <button id="applyText" disabled={disabled} onClick={() => submit()}>
          {!text && initial.text ? '消去' : '表示する'} ↵
        </button>
      </div>
    </Dialog>
  );
}
