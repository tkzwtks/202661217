import { useCallback, useSyncExternalStore, useRef, useEffect, type RefObject } from 'react';
import type { Mixer } from './mixer';
import type { Layer } from './effects';
import { names } from './scenes';

type Deck = ReturnType<Mixer['snapshot']>['decks'][number];
function DeckButton({
  mixer,
  index,
  deck,
  selected,
  percent,
  target,
}: {
  mixer: Mixer;
  index: 0 | 1;
  deck: Deck;
  selected: boolean;
  percent: number;
  target: boolean;
}) {
  const preview = useCallback(
    (node: HTMLCanvasElement | null) => mixer.preview(index, node),
    [mixer, index],
  );
  const key = index === 0 ? 'Q' : 'W';
  return (
    <button
      className={'deck' + (target ? ' target' : '')}
      id={'deck' + deck.id}
      data-deck={index}
      aria-pressed={selected}
      title={key + ' でデッキ' + deck.id + 'を編集・動画をここにドロップ'}
      onClick={() => mixer.chooseDeck(index)}
    >
      <canvas ref={preview} width="240" height="130" />
      <span className="deckLabel">
        <span>
          <kbd>{key}</kbd> DECK {deck.id}
        </span>
        <strong>{deck.slots[deck.scene].name}</strong>
      </span>
      <output>{percent}%</output>
    </button>
  );
}

function Nudge({ mixer, sign }: { mixer: Mixer; sign: 1 | -1 }) {
  const stop = () => mixer.stopNudge(sign);
  const label = sign < 0 ? 'Aを強くする' : 'Bを強くする';
  const icon = sign < 0 ? '←' : '→';
  return (
    <button
      id={sign < 0 ? 'less' : 'more'}
      title={label + '（' + icon + '）'}
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button === 0) {
          e.currentTarget.setPointerCapture(e.pointerId);
          mixer.nudge(sign);
        }
      }}
      onPointerCancel={stop}
      onPointerUp={stop}
      onLostPointerCapture={stop}
      onClick={(e) => {
        if (!e.detail) mixer.cut(mixer.fader().mix + 5 * sign);
      }}
    >
      {icon}
    </button>
  );
}

export function MixerPanel({ mixer, drop }: { mixer: Mixer; drop: string }) {
  const { decks, editing } = useSyncExternalStore(mixer.subscribe, mixer.snapshot);
  const { mix, fading } = useSyncExternalStore(mixer.subscribe, mixer.fader);
  const b = mix === 0 || mix === 100 ? mix : Math.min(99, Math.max(1, Math.round(mix)));
  return (
    <div id="mixer" role="group" aria-label="デッキの選択と映像のミックス">
      <DeckButton
        deck={decks[0]}
        selected={editing === 'A'}
        mixer={mixer}
        index={0}
        percent={100 - b}
        target={drop === 'deckA'}
      />
      <div className="mixTools">
        <div className="cuts">
          <button
            id="cutA"
            className={mix === 0 ? 'active' : ''}
            title="Aだけを出力（J）"
            onClick={() => mixer.cut(0)}
          >
            <kbd>J</kbd> A
          </button>
          <button
            id="center"
            className={mix === 50 ? 'active' : ''}
            title="両方を同じ割合で出力（K）"
            onClick={() => mixer.cut(50)}
          >
            <kbd>K</kbd> 50 / 50
          </button>
          <button
            id="cutB"
            className={mix === 100 ? 'active' : ''}
            title="Bだけを出力（L）"
            onClick={() => mixer.cut(100)}
          >
            <kbd>L</kbd> B
          </button>
          <button
            id="fade"
            className={fading ? 'active' : ''}
            title="2拍で反対側にフェード（M）"
            onClick={mixer.crossfade}
          >
            <kbd>M</kbd> 自動
          </button>
        </div>
        <div className="track">
          <Nudge sign={-1} mixer={mixer} />
          <input
            id="mix"
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={mix}
            aria-valuetext={'A ' + (100 - b) + '% / B ' + b + '%'}
            aria-label="クロスフェーダー、左がA、右がB"
            onChange={(e) => mixer.cut(e.target.valueAsNumber)}
            onPointerDown={() => mixer.cut(mix)}
            onPointerUp={(e) => e.currentTarget.blur()}
          />
          <Nudge sign={1} mixer={mixer} />
        </div>
      </div>
      <DeckButton
        deck={decks[1]}
        selected={editing === 'B'}
        mixer={mixer}
        index={1}
        percent={b}
        target={drop === 'deckB'}
      />
    </div>
  );
}

export function Scenes({ mixer, deck, drop }: { mixer: Mixer; deck: Deck; drop: string }) {
  return (
    <section>
      <h2 className="sectionName">
        <svg viewBox="0 0 24 24">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
        <span id="sceneHeading">DECK {deck.id} / SCENES</span>{' '}
        <span className="hint">数字キーで切り替え</span>
      </h2>
      <div id="scenes">
        {deck.slots.map(({ name, poster, video }, i) => (
          <button
            key={i}
            className={
              'scene' +
              (video ? ' movie' : '') +
              (deck.scene === i ? ' current' : '') +
              (drop === 'slot' + i ? ' target' : '')
            }
            data-slot={i}
            aria-pressed={i === deck.scene}
            title={deck.id + ' · ' + (i + 1) + ' · ' + name + '　動画をドロップして変更'}
            onClick={() => mixer.select(i)}
          >
            <img alt="" draggable={false} src={poster} />
            <kbd>{i + 1}</kbd>
            <strong>{name}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
const icons = [
  <>
    <path d="M12 2v20M8 5v14l-6-3V8zm8 0v14l6-3V8z" />
  </>,
  <>
    <circle cx="8" cy="12" r="6" stroke="#ff7565" />
    <circle cx="16" cy="12" r="6" stroke="#62bfff" />
  </>,
  <>
    <path d="m12 2 9 5v10l-9 5-9-5V7zm0 0v20M3 7l18 10M3 17 21 7M3 7h18l-9 15z" />
  </>,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" />
  </>,
  <>
    <path d="M1 12h5l3-9 5 18 3-12 2 3h4" />
  </>,
];
const labels = ['Mirror', 'RGB Shift', 'Kaleido', 'Invert', 'Pulse'];
export function Pads({
  held,
  press,
}: {
  held: ReadonlySet<number>;
  press: (i: number, on: boolean) => void;
}) {
  const timers = useRef(new Map<number, number>());
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);
  return (
    <section>
      <h2 className="sectionName">
        <svg viewBox="0 0 24 24">
          <path d="m13 2-10 12h8l-1 8 11-13h-9z" />
        </svg>
        EFFECTS <span className="hint">押している間だけ有効</span>
      </h2>
      <div id="effects">
        {labels.map((label, i) => {
          const key = ['A', 'S', 'D', 'F', 'Space'][i];
          const release = () => press(i, false);
          return (
            <button
              key={key}
              className={'effect' + (held.has(i) ? ' active' : '')}
              aria-pressed={held.has(i)}
              title={key + ' · ' + label}
              onPointerDown={(e) => {
                if (e.button === 0) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  press(i, true);
                }
              }}
              onPointerCancel={release}
              onLostPointerCapture={release}
              onPointerUp={release}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (!e.detail) {
                  press(i, true);
                  clearTimeout(timers.current.get(i));
                  timers.current.set(i, window.setTimeout(release, 350));
                }
              }}
            >
              <kbd>{key}</kbd>
              <svg viewBox="0 0 24 24">{icons[i]}</svg>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Layers({
  panel,
  originals,
  layers,
  toggle,
  reset,
  change,
}: {
  panel: RefObject<HTMLElement | null>;
  originals: string[];
  layers: Layer[];
  toggle: (i: number) => void;
  reset: () => void;
  change: (i: number, value: number) => void;
}) {
  return (
    <aside
      id="layers"
      popover="auto"
      ref={panel}
      aria-label="映像を重ねる"
      onBeforeToggle={(e) => {
        if (
          e.newState === 'closed' &&
          document.activeElement instanceof HTMLElement &&
          e.currentTarget.contains(document.activeElement)
        )
          document.activeElement.blur();
      }}
    >
      <h2>
        映像を重ねる{' '}
        <button
          id="closeLayers"
          popoverTarget="layers"
          popoverTargetAction="hide"
          aria-label="閉じる"
        >
          <svg viewBox="0 0 24 24">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </h2>
      <p>Shift ＋ 数字でオン・オフ。複数選べます。</p>
      <div id="layerList">
        {layers.map(({ on, amount }, i) => {
          const percent = Math.round(100 * amount);
          return (
            <div className={'layerRow' + (on ? ' on' : '')} key={names[i]}>
              <button
                aria-pressed={on}
                title={'Shift + ' + (i + 1)}
                onClick={(e) => {
                  toggle(i);
                  e.currentTarget.blur();
                }}
              >
                <img alt="" draggable={false} src={originals[i]} />
                <span>
                  {i + 1}　{names[i]}
                </span>
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={percent}
                aria-label={names[i] + ' の強さ'}
                onChange={(e) => change(i, e.target.valueAsNumber / 100)}
                onPointerUp={(e) => e.currentTarget.blur()}
              />
              <output>{percent}%</output>
            </div>
          );
        })}
      </div>
      <button
        id="resetLayers"
        onClick={(e) => {
          reset();
          e.currentTarget.blur();
        }}
      >
        すべてオフ <kbd>0</kbd>
      </button>
    </aside>
  );
}
