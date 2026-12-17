import { createRoot } from 'react-dom/client';
import { useControls, type Controls } from './useControls';
import { MixerPanel, Scenes, Layers, Pads } from './Panels';
import { CaptionEditor, Routes, Dialog } from './Dialogs';
import { Guide } from './Guide';

function Toolbar({ c }: { c: Controls }) {
  const count = c.layers.filter((o) => o.on).length;
  const { display } = c;
  const action = display ? '出力先を変更' : '出力タブにアタッチ';
  const mode = display?.full ? '全画面' : '通常表示';
  return (
    <header>
      <div className="brand">
        <svg viewBox="0 0 36 30">
          <path d="M0 25 10 5h7L7 25zm10 0L20 5h7L17 25zm10 0L30 5h6L26 25z" />
        </svg>
        FLUX
      </div>
      <div id="tools">
        <div className="rule"></div>
        <button
          id="upload"
          onClick={c.pick}
          title={'デッキ' + c.deck.id + 'の選択中のシーンに動画を読み込む（V）'}
          aria-label="動画を読み込む"
        >
          <svg viewBox="0 0 24 24">
            <rect x="2" y="4" width="20" height="16" rx="3" />
            <path d="M12 8v8M8 12h8" />
          </svg>
          <span>動画を追加</span>
          <kbd>V</kbd>
        </button>
        <input
          type="file"
          id="files"
          accept="video/*,.mp4,.mov,.webm,.m4v"
          multiple
          hidden
          ref={c.files}
          onChange={(e) => c.load(e.currentTarget)}
        />
        <button
          id="layersButton"
          className={count ? 'enabled' : ''}
          popoverTarget="layers"
          aria-label="映像を重ねる"
          title="映像を重ねる（O）"
        >
          <svg viewBox="0 0 24 24">
            <path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5" />
          </svg>
          <span>重ねる</span>
          <b id="layerCount" hidden={!count}>
            {count}
          </b>
          <kbd>O</kbd>
        </button>
        <button
          id="edit"
          onClick={c.editText}
          title="テキストを編集（E）"
          aria-label="テキストを編集"
        >
          <svg viewBox="0 0 24 24">
            <path d="M4 7V4h16v3M12 4v16m-4 0h8" />
          </svg>
          <span>テキスト</span>
          <kbd>E</kbd>
        </button>
        <button
          id="visibility"
          aria-label="テキストの表示切り替え"
          aria-pressed={c.caption.show}
          onClick={c.toggleText}
          title="テキストの表示・非表示（X）"
          disabled={!c.caption.text}
        >
          <svg viewBox="0 0 24 24">
            <path d="M2 12Q12 -4 22 12Q12 28 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            <path
              id="strike"
              style={{ display: c.caption.show ? 'none' : undefined }}
              d="M3 3L21 21"
            />
          </svg>
          <kbd>X</kbd>
        </button>
      </div>
      <div className="right">
        <div className="tempo">
          <div className="beats" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={i === c.beatIndex ? 'on' : ''} />
            ))}
          </div>
          <span id="bpm">{c.bpm}</span>
          <span className="unit">BPM</span>
        </div>
        <button
          id="tap"
          onClick={c.tap}
          className={c.tapping ? 'active' : ''}
          title="曲のテンポに合わせて繰り返し押す"
        >
          Tap <kbd>T</kbd>
        </button>
        <div className="rule"></div>
        <button id="help" onClick={c.help} title="キーボード操作（?）" aria-label="キーボード操作">
          <svg viewBox="0 0 24 24">
            <rect x="1.5" y="5" width="21" height="14" rx="2.5" />
            <path d="M5.5 9h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1m-12.9 3h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1M8 15h8" />
          </svg>
          <kbd>?</kbd>
        </button>
        <div id="displayTools">
          <button id="display" onClick={c.showRouting} aria-label={action} title={action + '（N）'}>
            <svg viewBox="0 0 24 24">
              <rect x="2" y="3" width="20" height="14" rx="2.5" />
              <path d="M12 17v4m-5 0h10M10 8h6v5m0-5-6 5" />
            </svg>
            <span>{display ? '出力 ' + display.id.slice(0, 4).toUpperCase() : '出力先'}</span>
            <kbd>N</kbd>
          </button>
          <button
            id="endDisplay"
            hidden={!display}
            onClick={c.detach}
            title="出力タブとの接続を解除（Shift + N）"
            aria-label="出力タブとの接続を解除"
          >
            <svg viewBox="0 0 24 24">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <span
          id="outputMode"
          role="status"
          hidden={!display?.ready}
          className={display?.full ? 'expanded' : ''}
          title={
            '出力タブは' +
            mode +
            'です。' +
            (display?.full ? '出力先で Esc を押して解除' : '出力先で Enter を押して全画面表示')
          }
        >
          <svg viewBox="0 0 24 24">
            <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
          </svg>
          <span>{mode}</span>
        </span>
      </div>
    </header>
  );
}
function Stage({ c }: { c: Controls }) {
  return (
    <div id="stage" ref={c.stage} className={c.drop === 'stage' ? 'target' : ''}>
      <canvas id="screen" ref={c.screen} aria-label="映像プレビュー"></canvas>
      <div className="clipInfo" hidden={!c.slot.video}>
        <strong id="clipName">
          編集中 {c.deck.id} · {c.slot.name}
        </strong>
        <span>無音ループ</span>
        <button id="fit" onClick={c.mixer.toggleFit} title="動画全体を表示 / 画面を埋める（C）">
          {c.slot.cover ? '全体表示' : '画面を埋める'}
        </button>
        <button
          id="removeClip"
          onClick={c.mixer.removeClip}
          title="動画を外して元の映像に戻す（Delete）"
          aria-label="動画を外す"
        >
          <svg viewBox="0 0 24 24">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div id="notice" role="status" hidden={!c.message}>
        {c.message}
      </div>
      <div className="live" id="live">
        {c.paused ? 'PAUSED' : 'LIVE'}
      </div>
      <button
        id="pause"
        title="一時停止 / 再生（P）"
        aria-label={c.paused ? '再生' : '一時停止'}
        onClick={c.pause}
      >
        <svg viewBox="0 0 16 16">
          <path
            id="playicon"
            d={c.paused ? 'M3 1L14 8L3 15Z' : 'M3 2H6.5V14H3ZM9.5 2H13V14H9.5Z'}
          />
        </svg>
      </button>
    </div>
  );
}
function Footer({ c }: { c: Controls }) {
  return (
    <footer>
      <div className="status">
        <span id="res">{c.resolution}</span>
        <i></i>
        <span id="fps">{c.paused ? 'PAUSED' : (c.fps || '—') + ' FPS'}</span>
      </div>
      <nav id="layouts" aria-label="レイアウト切り替え">
        <button
          id="prev"
          onClick={() => c.layout(-1)}
          aria-label="前のレイアウト"
          title="Shift + ←"
        >
          <svg viewBox="0 0 24 24">
            <path d="M14 6l-6 6 6 6" />
          </svg>
        </button>
        <span id="layout">{c.layoutTitle}</span>
        <button id="next" onClick={() => c.layout(1)} aria-label="次のレイアウト" title="Shift + →">
          <svg viewBox="0 0 24 24">
            <path d="m10 6 6 6-6 6" />
          </svg>
        </button>
      </nav>
      <span className="status" id="now">
        EDIT {c.deck.id} / 0{c.deck.scene + 1} /{' '}
        {c.slot.video ? c.slot.name : c.slot.name.toUpperCase()}
      </span>
    </footer>
  );
}
function Controller() {
  const c = useControls();
  return (
    <>
      <Toolbar c={c} />
      <main>
        <Stage c={c} />
        <MixerPanel mixer={c.mixer} drop={c.drop} />
        <div id="controls">
          <Scenes mixer={c.mixer} deck={c.deck} drop={c.drop} />
          <Pads held={c.held} press={c.press} />
        </div>
      </main>
      <Footer c={c} />
      <Layers
        panel={c.panel}
        originals={c.mixer.originals}
        layers={c.layers}
        toggle={c.toggleLayer}
        reset={c.resetLayers}
        change={c.changeLayer}
      />
      {c.dialog === 'editor' && c.still && (
        <CaptionEditor initial={c.caption} still={c.still} close={c.close} apply={c.setCaption} />
      )}
      {c.dialog === 'routing' && (
        <Routes
          state={c.route}
          attach={(id) => c.router.current?.attachDisplay(id)}
          detach={c.detach}
          close={c.close}
        />
      )}
      {c.dialog === 'guide' && (
        <Dialog title="キーボード操作" id="guide" onClose={c.close}>
          <Guide />
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Controller />);
