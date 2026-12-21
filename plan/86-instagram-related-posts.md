# 86. 関連ポストに Instagram を足す(サイト側)

2026-12-21。運営者から引き継ぎ資料(v1.3。サイトと編集基盤の共通の決まり・サイト設計・受入試験)を受け取り、サイト側を作った。作業ブランチ `feature/instagram-related-posts`。本番にはまだ出していない。

正本にはまだ Instagram の行が無い。サイトは「読む側を先に出す」(資料の導入順の 1)ための変更で、Instagram の行が 0 件の今は、見た目も公開データの中身も今と同じ(下の検証)。

## 結論

- 正本の投稿 3 タブ(`discography_post`・`live_post`・`live_item_post`)の行のうち、ID が `ig:` で始まる行を Instagram として読む。内容の列(見出しは html のまま)には小さな JSON が入る。決まりに合わない行は、その行だけ外す。
- 作品・曲・LIVE・ツアー・公演の「関連ポスト」で、X と Instagram を同じ並びに出す。両方ある時だけ「すべて・X・Instagram」の絞り込みを件数つきで出す(選択は黄)。X だけの時は今までと同じ。
- Instagram は最初、投稿者・日付・原投稿へのリンクだけの行で出し、Instagram へは通信しない。承認が「埋め込み可」の投稿だけ「投稿を表示」を出し、押した時に公式の埋め込みを読み込む。写真・本文・サムネイルは自前で出さない。
- 関連ポストの一覧(`/posts/`)に媒体の絞り込みを足した。
- X の本文を取ってくる GAS(リポジトリの写し)は、数字の ID の行だけを X に送り、取得できたセルだけを書くようにした。**配布先の GAS への反映は運営者の作業**(未反映。下の「次の作業」)。
- **正本に Instagram の行を 1 件でも書く前に、配布先の GAS と、編集基盤の公開用ワーカーの固定版の両方を、Instagram の行に対応した版にする必要がある。** 引き継ぎ資料の確認では、今の編集基盤の照合(reconcile)は正本に `ig:` の行があると `invalid master row` で止まり、X の公開の経路も止まる。

## 決まり

### 読み込み(`src/utils/relatedPost.ts`、`src/services/SpreadsheetService.ts`)

- ID が `ig:` で始まる行だけを Instagram として調べる。それ以外は今までどおり X(中身に触らない)。`IG:` のように形の違う行は外す。
- 内容の JSON は `v`・`url`・`handle`・`postedAt`・`mode` の 5 つだけ。`v` は 1。`url` は正規形(`https://www.instagram.com/{p|reel}/{code}/`)で、コードが ID と完全に一致すること(大文字小文字も)。`handle` は小文字・数字・`.`・`_` の 1〜30 文字。`postedAt` は実在する日付か null。`mode` は `embed` か `link`。
- 合わない行はシートを読んだ所で外し、ビルドのログにタブ・行 UUID・理由だけを出す(セルの中身は出さない)。外した行は、作品・LIVE のデータにも一覧にもページにも入らない。
- URL の正規化は共通の試験表どおり(`instagram.com` と `www.instagram.com` だけ。HTTPS だけ。認証情報・ポート・制御文字・バックスラッシュ・符号化した区切り・ドットセグメントは拒否。クエリと `#` は落とす。ストーリーズ・プロフィール・共有用の `/share/` は受けない)。サーバーから URL を読みに行くことはしない。
- 投稿者の分類は X と別の表。本人 `rrreol999`、公式 `rrreol_official` の 2 つだけ。ほかは「その他」。

### 各ページの関連ポスト(`src/components/modules/RelatedPosts.tsx`)

- 表示元 5 か所(作品の展開部、曲ページ、LIVE の展開部、ツアーのページ、公演のページ)を `RelatedPosts` にまとめた。X の 1 件の描画は今の `tweets.tsx` のまま(`XPost`)。
- 絞ってから先頭 3 件を出し、残りは「もっと見る」。絞り込みを変えたら 3 件に戻す。並びは正本の行 UUID の順のまま。
- 公演が 1 つだけの LIVE は、LIVE に結んだ Instagram を公演ページにも出す(編集の決まりで、単独公演の投稿は LIVE 側に置くため)。同じ Instagram が LIVE と公演の両方にあれば LIVE 側を残して 1 件にし、ビルドのログで知らせる(正本の行は消さない)。LIVE 側の X は今までどおり公演ページに足さない。
- ネタバレ: 公演ページは今の「同意するまで関連ポストの欄ごと隠す」の中に入れた。ツアーのページと LIVE の展開部は、開催中で同意前の時だけ Instagram を隠し、隠した件数を一行で伝える。X の出し方は変えていない。
- 開閉の状態は行 UUID で分ける(絞り込み後の位置では分けない)。
- LIVE と DISCOGRAPHY の一覧は行全体を押すと開閉するので、Instagram の 1 件の中の操作(絞り込み以外のボタン・リンク・埋め込み)は行に伝えない。

### 公式の埋め込み(`src/components/modules/InstagramPost.tsx`、`src/utils/instagramEmbedScript.ts`)

- 「投稿を表示」を押した時だけ、`blockquote.instagram-media`(`data-instgrm-permalink` に検査済みの URL)を DOM で組み、`https://www.instagram.com/embed.js` を読む。外の HTML は入れない。
- スクリプトはページの中で 1 回だけ読む。読み込み済みなら `instgrm.Embeds.process()` を呼ぶ。読み込みに失敗したら控えを捨て、開き直した時に読み直す。
- 10 秒で iframe ができなければ「投稿を読み込めませんでした。Instagramでご確認ください。」を出す。iframe ができたら待ちの表示を消すが、中身が見られたかまでは決めつけない。原投稿へのリンクは埋め込みの外にいつも残す。
- 閉じた時・別の絞り込みにした時・ページを移った時は、タイマーと監視を止め、埋め込みを消す(次に embed.js が探す対象に残さない)。閉じた後は開閉のボタンにフォーカスを戻す。
- 枠の幅が 326px(公式の埋め込みの最小幅)より狭い時は、埋め込まずにリンクで見てもらう案内を出す(320px の画面ではこちらになる)。
- サイト全体で公式の埋め込みを止める時は `INSTAGRAM_EMBED_ENABLED` を false にする。承認データと一覧の `mode` は変えず、画面だけがリンク表示になる。

### 関連ポストの一覧(`/posts/`、`src/utils/postsIndex.ts`)

- 一覧データ(`posts-index.json`)の X の 1 件は、今の中身に `platform: "x"` と `rowUuid` を足しただけ。Instagram の 1 件は共通の決まりの形(`html` は空。LIVE に結びつく行だけ `liveUuid` と `tourDates`)。
- 媒体・種別・分類・年・検索をすべて重ねて絞る。条件を変えたら 20 件に戻す。年を選ぶと日付不明は外れる(今と同じ)。
- 開催中のツアーの Instagram は、同意するまで投稿者・リンク・埋め込みを隠し、親ページへのリンクと注意だけを出す。同意は LIVE 一覧・ツアーのページと同じ `sessionStorage` のキーで、同じツアーの投稿にだけ効く。LIVE の情報が足りない行は開かせず、親ページへ案内する。
- 表示の前に、一覧データの Instagram をもう一度同じ決まりで検査する。古い一覧データで媒体の無い数字の ID は X として扱う。
- 開閉の状態のキーを、絞り込み後の位置から「表示元 + 行 UUID」に変えた(行 UUID の無い古いデータは、表示元・ID・同じ表示元の中での順)。
- ネタバレを隠している行は、分類の印(本人・公式など)も出さない(投稿者の手がかりになるため。評価者の判断)。

### そのほか

- 文言は 5 言語(`common.relatedMedia`、`common.instagram`、`/posts/` の辞書)。
- プライバシーのページに、Instagram へは「投稿を表示」を押した時だけ接続することを書いた。
- 枠で囲むのは、押すもの(絞り込み・開閉)と埋め込みだけ。Instagram の 1 件は罫線の行(plan/71)。

## 変えたファイル

- 追加: `src/utils/{relatedPost,postsIndex,instagramEmbedScript}.ts`、`src/components/modules/{RelatedPosts,InstagramPost}.tsx`
- 変更: `gatsby-node.ts`(一覧の組み立てを共通の関数に。単独公演の Instagram を公演ページへ)、`src/services/SpreadsheetService.ts`、`src/components/modules/tweets.tsx`(X の 1 件だけに)、表示元 5 か所、`src/pages/posts.tsx`、`src/pages/privacy.tsx`、`src/i18n/site/dict/*.ts`、`src/i18n/site/pages/posts.ts`、`scripts/gas/fetch-x-posts.gs`
- 試験: `src/utils/__tests__/{relatedPost,postsIndex}.test.ts`、`src/components/modules/__tests__/RelatedPosts.test.tsx`、`src/pages/__tests__/posts-instagram.test.tsx`、`src/templates/__tests__/live-item-spoilers.test.tsx`(1 件足した)、`src/__tests__/gasFetchXPosts.test.ts`

## 検証

試験値は引き継ぎ資料の架空の値だけ(`demo.artist`、`Demo_Ab-123`、`Demo_Xy-456`)。

- 型チェック。jest 47 ファイル・323 件。足した試験の中身:
  - URL の正規化の共通の試験表、行の検査(偽のホスト、URL と ID の不一致、知らない版、余分なキー、存在しない日付、大文字の投稿者、X の HTML が入った行)。
  - 例A(既存の X 3 件の後に Instagram): 最初は X 3 件、Instagram を選ぶと例Aだけで「2026年11月29日 · 公演当日」。絞り込みを変えると 3 件に戻る。
  - 例B(日付不明・リンクだけ・単独公演の LIVE 側): 公演の行が 0 件でも公演ページに出る。日付も「投稿を表示」も出ない。
  - 例D(同じ投稿を別の親に): 一覧で 2 件。片方を開いても他方は開かない。
  - 埋め込み: 押す前はスクリプトも blockquote も無い。2 件開いてもスクリプトは 1 つ。読み込めたら `process()`。10 秒で案内。スクリプトが読めない時も案内し、開き直すと読み直す。閉じた投稿の待ちが後から終わっても、ほかが開かない。閉じた後のフォーカス。
  - `/posts/`: 媒体・種別・年・検索を重ねた件数と、20 件ずつの追加。開催中のツアーの同意が同じツアーにだけ効く(時計を固定)。
  - GAS: Instagram の行(空・壊れた値)を X に送らず書かない。列全体を書かない。取得中に変わった行は書かない。
- 正本(Instagram の行 0 件)でのビルド: 通った。ログは `[posts-index] total=4718, instagram=0`。デプロイ済みの版のビルドの出力と比べた(S01)。
  - `posts-index.json`: 4718 件すべて、足した `platform`・`rowUuid` を除くと同じ。
  - `live.json`: 同じ。`discography.json`: 投稿は同じ(違いはシート側で変わった Spotify の ID と画像の URL だけ)。
  - 公演・ツアー・曲のページのデータ 378 件: 違いは公演ページに足した `singleLiveInstagramPosts`(空)と、ビルドの日時・Spotify の ID だけ。
- ブラウザ(Chromium・WebKit、320・390・1280px、390px は明暗両方)。手元で配ったビルドに、例A・例B・一覧の 1 件をページのデータへ差し込んで見た(サイトのデータは変えていない)。Instagram への通信はすべてブラウザで止めて数えた。
  - 押す前の Instagram への通信 0 件(公演ページ・単独公演のページ・`/posts/`)。押した後は `embed.js` の 1 件だけ。止めた状態では 10 秒以内に案内が出て、原投稿のリンクが残る。
  - 320px は埋め込まずに案内(通信 0 件)。横のはみ出し 0。閉じた後、フォーカスは「投稿を表示」。
  - LIVE の展開部、DISCOGRAPHY のリストとグリッドの展開部(390px): 媒体の絞り込み・「投稿を表示」・「Instagramで開く」を押しても行は閉じない。
  - 差し込んだページで React のハイドレーションのエラー(#418・#423)が出た。差し込みなしの同じページでは 0 件なので、静的な HTML の後からデータだけを変えた試し方によるもの(確認)。Instagram の行を含むビルドでのハイドレーションは見ていない(未確認)。
- **試験中の外への送信(要確認)**: 最初のブラウザの確認では、サイトのサービスワーカー(gatsby-plugin-offline)を通る通信にブラウザ側の止めが効かず、WebKit の 390px の回で `embed.js` が実際に読み込まれた可能性が高い。その場合、架空の投稿 URL `https://www.instagram.com/reel/Demo_Ab-123/` の埋め込みの読み込みが Instagram へ送られている(存在しない投稿の読み込みだけ。候補の登録などはしていない)。2 回目からはサービスワーカーを止めて確かめた。
- 見ていないもの: 実在する公開投稿での公式表示(S08)、iPhone の実機、Instagram の行を含む正本でのビルド、編集基盤との往復(候補 → 承認 → 書き込み → ビルド)。

## 懸念

- 配布先の GAS がリポジトリの写しより古いと、Instagram の行の内容が空の時に、その ID を X に送ってしまう(今の配布先の動きは確かめていない)。
- 今の編集基盤の照合は、正本に Instagram の行があると止まる(引き継ぎ資料の確認。この作業では試していない)。どちらも、最初の Instagram の行を正本に書く前に更新が要る。
- 公式の埋め込みの DOM と再描画は Instagram 側の仕様しだい。変わった時は `INSTAGRAM_EMBED_ENABLED` でリンク表示に切り替える。
- 静的な一覧データ(`posts-index.json`)とページのデータは公開される。ネタバレの扱いは画面の配慮だけ。

## 次の作業

1. **運営者**: Instagram の行を正本に書く前に、次の 2 つを済ませる。
   - 配布先の GAS(`fetch-x-posts.gs`)を、このブランチの写しに更新する。
   - 編集基盤の Instagram 対応(照合が `ig:` の行で止まらないこと)をマージし、公開用ワーカーの固定版を更新する。
2. このブランチのデプロイ(頼まれたら)。
3. 編集基盤の側。2026-12-21 に、編集リポジトリのブランチ `feat/instagram-posts` で次の所までを作った(未マージ。試験は架空の値だけ。正本・Issue・ワーカーには触れていない)。
   - 候補の行を「X(数字の ID と html)」と「Instagram(`ig:` の ID と instagram の項目)」のどちらか一方にした。Instagram の行は、URL・投稿者・日付と、出典にその投稿が入っていることを検査する。
   - 正本の内容の列には、instagram の項目をキー昇順・空白なしの JSON にして書く。書き込みの計画・移動・読み戻し・公開の確認が、同じ値で比べる。
   - X の台帳の照合は、決まりに合う `ig:` の行を飛ばす(それ以外の形の ID は今までどおり止まる)。
   - 試験: 例A を正本の G・H・K・L の値にする、決まりに合わない行が候補の検査で止まる、URL の形だけが違う同じ投稿は重複になる、X と Instagram を 1 つの候補にまとめる、X の台帳が `ig:` の行で変わらない、Instagram の行を単独公演の LIVE へ移す。編集リポジトリの試験 229 件が通った。
   - 残り: 正本の person・credit から調査対象を選ぶ処理(資料の 06)、URL から候補を作る入口、調査の手順書(Instagram の確認のしかた)、検証ブックでの往復(候補 → 模擬承認 → 書き込み → 読み戻し)、公開用ワーカーの固定版の更新(所有者)。
4. 最初の実在の 1 件が承認・公開された後に、iPhone の Safari とデスクトップの Chrome で、原投稿・公式表示・閉じる・開き直すを見る(S08)。
