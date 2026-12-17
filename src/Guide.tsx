export function Guide() {
  return (
    <>
      <dl>
        <div>
          <dt>出力タブを選んでアタッチ</dt>
          <dd>
            <kbd>N</kbd>
          </dd>
        </div>
        <div>
          <dt>出力タブを全画面にする</dt>
          <dd>
            映像をクリック / <kbd>Enter</kbd>
          </dd>
        </div>
        <div>
          <dt>出力タブとの接続を解除</dt>
          <dd>
            <kbd>Shift</kbd> + <kbd>N</kbd>
          </dd>
        </div>
        <div>
          <dt>編集するデッキを選択</dt>
          <dd>
            <kbd>Q</kbd> A　<kbd>W</kbd> B
          </dd>
        </div>
        <div>
          <dt>選んだデッキの映像を変更</dt>
          <dd>
            <kbd>1</kbd> 〜 <kbd>6</kbd>
          </dd>
        </div>
        <div>
          <dt>混ぜる割合を調整（長押しで連続）</dt>
          <dd>
            <kbd>←</kbd> <kbd>→</kbd>
          </dd>
        </div>
        <div>
          <dt>A のみ・半々・B のみ</dt>
          <dd>
            <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd>
          </dd>
        </div>
        <div>
          <dt>2拍かけて反対側に切り替え</dt>
          <dd>
            <kbd>M</kbd>
          </dd>
        </div>
        <div>
          <dt>重ねる映像と強さを設定</dt>
          <dd>
            <kbd>O</kbd>
          </dd>
        </div>
        <div>
          <dt>内蔵映像を個別に重ねる・外す</dt>
          <dd>
            <kbd>Shift</kbd> + <kbd>1</kbd> 〜 <kbd>6</kbd>
          </dd>
        </div>
        <div>
          <dt>重ねた映像をすべて外す</dt>
          <dd>
            <kbd>0</kbd>
          </dd>
        </div>
        <div>
          <dt>選択中の番号に動画を読み込む</dt>
          <dd>
            <kbd>V</kbd>
          </dd>
        </div>
        <div>
          <dt>動画全体を表示・画面を埋める</dt>
          <dd>
            <kbd>C</kbd>
          </dd>
        </div>
        <div>
          <dt>動画を外して元の映像に戻す</dt>
          <dd>
            <kbd>Delete</kbd>
          </dd>
        </div>
        <div>
          <dt>テキストを編集・表示切り替え</dt>
          <dd>
            <kbd>E</kbd> <kbd>X</kbd>
          </dd>
        </div>

        <div>
          <dt>ミラー・色ずれ・万華鏡・色反転</dt>
          <dd>
            <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd>
          </dd>
        </div>
        <div>
          <dt>拍に合わせて映像を拡大</dt>
          <dd>
            <kbd>Space</kbd>
          </dd>
        </div>
        <div>
          <dt>曲に合わせて連打してテンポを設定</dt>
          <dd>
            <kbd>T</kbd>
          </dd>
        </div>
        <div>
          <dt>テンポを1 BPMずつ調整</dt>
          <dd>
            <kbd>↑</kbd> <kbd>↓</kbd>
          </dd>
        </div>
        <div>
          <dt>一時停止・再生</dt>
          <dd>
            <kbd>P</kbd>
          </dd>
        </div>
        <div>
          <dt>出力タブの全画面・ヘルプを閉じる</dt>
          <dd>
            <kbd>Esc</kbd>
          </dd>
        </div>
        <div>
          <dt>操作パネルの配置を切り替える</dt>
          <dd>
            <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd>
          </dd>
        </div>
        <div>
          <dt>このガイドを開く・閉じる</dt>
          <dd>
            <kbd>?</kbd>
          </dd>
        </div>
      </dl>
      <p>
        デッキかシーンに動画をドロップできます。各デッキに6本ずつ登録できます。複数選択時は指定の番号から順に空き枠に割り当てます。動画は無音でループします。再読み込みで動画と文字はリセットされます。
      </p>
      <p>
        A・S・D・F・Space
        は押している間だけ有効です。重ねた映像はシーンを切り替えても残ります。複数の同時押しもできます。音楽は別のアプリで再生し、Tを数回叩いて合わせてください。
      </p>
    </>
  );
}
