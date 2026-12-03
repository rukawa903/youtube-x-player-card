# YouTube × X Player Card 検証ツール Ver.0.2

YouTube 公式プレイヤーだけを使い、同じ動画の X 投稿を6種類の静的ページで比較します。元のA・B・Cの公開パスと設定形式を引き継ぎました。Cには自動再生試行の許可と診断を追加しました。従来のビルド、ソース、テスト、結果は [Ver.0.1](versions/v0.1/README.md) に保存しています。

YouTube 公式プレイヤーの広告、ロゴ、操作ボタン、埋め込み制限に従います。X側は公開されている通常投稿と Validator で確認します。 [YouTube開発者ポリシー](https://developers.google.com/youtube/terms/developer-policies) · [X利用規約](https://x.com/en/tos)

[実装・比較結果とスマートフォン用チェックリスト](TESTING.md)

## 設定とローカル確認

Node.js 22 以上と、ローカル確認には Python 3 を使用します。生成物は HTML・CSS・JavaScript で、サーバー側の実行環境や API キーは不要です。

```bash
cp config.example.json config.json
# config.json の動画・画像・公開先を編集
node build.mjs
python3 -m http.server 3000 --directory docs --bind 127.0.0.1
```

| 設定 | 入力 |
| --- | --- |
| `baseUrl` | 実際の HTTPS 公開先。例は `https://ACCOUNT.github.io/REPOSITORY/` |
| `videoId` | 11文字の YouTube 動画 ID |
| `durationSeconds` | YouTube Studio などで確認した動画全体の秒数。0 より大きく10以下 |
| `title` / `description` | 動画のタイトルと説明。カードタイトルに A〜F の識別子を付けます |
| `imageUrl` | 公開 HTTPS の許諾済みカード画像。640×360 の JPEG または PNG を推奨 |
| `twitterSite` | サイトを表す `@ACCOUNT`。空欄の場合はタグを省略 |

A〜Fで統一した許諾済みの短い動画を使います。YouTube Studio で公開または限定公開、埋め込み許可、動画全体の尺、「子ども向けではない」設定を確認します。限定公開の動画も公開した共有ページ経由でアクセス可能です。依頼時の2本は [比較記録](TESTING.md#youtube-直リンク2本の比較) に掲載しており、実験動画は別途指定します。 [動画の埋め込み](https://support.google.com/youtube/answer/171780) · [子ども向け設定の確認](https://developers.google.com/youtube/data/guides/made_for_kids_status)

この検証用に作成した MP4 は8秒・1280×720・30 fps・H.264の無音動画です。自分の YouTube チャンネルに限定公開でアップロードし、処理完了後に共有 URL の ID を `videoId` に設定します。設定ひな形にはこの動画の尺・タイトル・説明が入っています。同梱の [検証用カード画像](assets/card.png) は動画の3.20秒時点を640×360に縮小したPNGです。 `imageUrl` を `baseUrl` 配下の `card.png` の公開 HTTPS URL に設定し、ビルド後に `cp assets/card.png docs/card.png` を実行します。

ローカルでは `http://127.0.0.1:3000/` がトップです。C〜E の IFrame API の `origin` はローカル確認時に実際のオリジンに合わせます。各共有ページのメタタグおよびコピーボタンは設定した公開 HTTPS URLを使用します。

## ページ一覧

ビルドは各公開URLを標準出力に表示します。下表のパスは `baseUrl` からの相対パスです。

| パターン | 投稿するページ | `twitter:player` | 主な観察点 |
| --- | --- | --- | --- |
| A 公式プレイヤーを直接指定 | `a.html` | `https://www.youtube.com/embed/VIDEO_ID?playsinline=1` | X が直接 YouTube を開く時の再生・遷移・Referer |
| B 自作ページで通常埋め込み | `b.html` | `embed/b.html` | 標準 iframe の手動再生 |
| C ミュート自動再生 | `c.html` | `embed/c.html` | 許可後、可視面積が50%を超えた時の API 再生要求 |
| D 全体が見えてからミュート自動再生 | `d.html` | `embed/d.html` | 許可後、可視面積が100%になった時の API 再生要求 |
| E 自動再生オフの対照群 | `e.html` | `embed/e.html` | C・Dと同じ API で手動再生を診断 |
| F 画像カードの対照群 | `f.html` | — | `summary_large_image` として画像リンク・遷移先を確認 |

A〜E の共有ページの初期 HTML に `twitter:card=player`、HTTPS のプレイヤーURL、640×360 の寸法、タイトル、説明、画像と OGP を出力します。F は同じ動画の概要と画像を使い、Player Card 用タグを出力しません。F のトップページからは比較用の E を開けます。トップページの **URLをコピー** から投稿用 URL を取得でき、クリップボードが拒否された場合は選択済みの入力欄から手動でコピーできます。Validator にはコピーした URL を貼り付けます。

## 再生診断

C・D・E のプレイヤーページを開き、公式プレイヤーの下へスクロールします。画面に IFrame API の `onReady`、`onStateChange`、`onError`、`onAutoplayBlocked` とその UTC 時刻、最初の `PLAYING` 到達時刻を記録します。再生状態、動画内の現在位置、ミュートの取得値、可視率、iframe の `load` 観測、autoplay の Permissions Policy、Referrer 関連の情報も表示します。手動でミュートを変更した後は **状態を更新** を使います。**診断をコピー** で一括取得でき、拒否時はログ欄を選択します。ログは開いているページ内に保持します。

- C・D の事前チェックはこのツールが設けた試験条件です。YouTube は公式の `autoplay` パラメータと IFrame API による自動再生を案内し、再生前にプレイヤーの半分を超える面積が見えることなどを求めています。X の公開資料にも、このチェックを必須とする記載は確認できませんでした。自サイトから X の利用者設定を取得できないため、C・D の試行はテスターが当該クライアントの設定と回線条件を確認した上で明示的に有効にします。拒否時は公式プレイヤーで手動再生します。 [YouTube の自動再生とサイズ要件](https://developers.google.com/youtube/terms/required-minimum-functionality#autoplay-and-scripted-playbacks) · [YouTube の autoplay パラメータ](https://developers.google.com/youtube/player_parameters#autoplay) · [X の自動再生設定](https://help.x.com/en/using-x/x-videos)
- A は X が YouTube を直接表示するため、このサイトの診断が入りません。B は API を使わない対照として保ち、同じ動画の診断には E を使います。F はカード用プレイヤーを持ちません。X の iframe がロードされない、スクリプトが拒否される、または診断欄がクリップされる場合、外からログを回収できません。URL をブラウザで別途開いた結果は「単独ページ」として記録します。 [同一オリジンの制約](https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-objects)
- `load` はネットワーク応答・再生成功の証明にはなりません。イベントが登録より前に発生した場合は「未観測」です。可視率は Intersection Observer の幾何学的な交差率で、外側のオーバーレイなど視覚的な遮蔽を完全には判定できません。埋め込みプレイヤーには最小 200×200 px を確保し、X がそれより小さな領域を割り当てた場合はクリップされ得ます。 [Intersection Observer 仕様](https://www.w3.org/TR/intersection-observer/) · [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference)
- エラー **101 / 150** は動画所有者による埋め込み再生の制限、**153** は YouTube への HTTP Referer または同等のクライアント識別情報の欠落です。ログの `document.referrer` は親のオリジンの手掛かりです。YouTubeへ実際に送信された `Referer` は開発者ツールの Network で確認します。 `origin` は IFrame API を呼ぶ自サイトのオリジンです。`widget_referrer` は多重埋め込みで流入元を YouTube Analytics に伝えるパラメータで、実際の流入元を確定できないため設定していません。 [YouTube のエラー定義](https://developers.google.com/youtube/iframe_api_reference#onError) · [識別要件](https://developers.google.com/youtube/terms/required-minimum-functionality#api-client-identity-and-credentials) · [プレイヤーパラメータ](https://developers.google.com/youtube/player_parameters#widget_referrer)

## GitHub Pagesで公開する

1. 公開リポジトリを用意し、`baseUrl` に Pages の URL を指定します。標準のプロジェクトサイトではリポジトリ名まで含めます。
2. `node build.mjs` を実行し、生成した `docs/`（`.nojekyll` を含む）をソースとともにコミットしてプッシュします。画像も Pages で配信する場合は、たとえば `docs/card.jpg` に置き、対応する HTTPS URL を設定します。
3. **Settings → Pages → Build and deployment → Deploy from a branch** で公開ブランチと **`/docs`** を選び、**Enforce HTTPS** を確認します。
4. ログアウトした端末でトップページ、共有6ページ、埋め込み4ページ、画像を開きます。ヘッダー確認の後、[スマートフォンの手順](TESTING.md#スマートフォンでの手順) で確認します。

Pages が初めてのリポジトリでは、公開元の設定を GitHub Web 版の **Settings → Pages** で行います。スマートフォンで項目が収まらない場合はブラウザでデスクトップ表示に切り替えます。以後はその公開元に新しい出力が入ると再デプロイされます。Pages が表示したトップ URL を開けば、スマートフォンで各投稿用 URL をコピーできます。 [GitHub Pagesの公開元設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

キャッシュを切り分ける再試験では、同じホスト内に新しい物理パスを作ります。たとえば `config.round02.json` の `baseUrl` を `https://ACCOUNT.github.io/REPOSITORY/round02/` とし、`node build.mjs config.round02.json docs/round02` を実行します。6ページの固有パス、OGP URL、プレイヤー指定先がその回の配下を指します。画像を更新する回は画像名も変えます。ページ取得に成功した時刻と、その版のカードを X で確認した時刻は別々に記録します。 [GitHub Pagesの公開元設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [HTTPS設定](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site)

### 公開後の確認

```bash
base='https://ACCOUNT.github.io/REPOSITORY'
image="$base/card.jpg"

for variant in a b c d e f; do
  curl -fsSL -A 'Twitterbot/1.0' "$base/$variant.html" -o "/tmp/card-$variant.html"
  rg 'name="twitter:|property="og:' "/tmp/card-$variant.html"
done
for variant in b c d e; do
  curl -fsSL -D - -o /dev/null "$base/embed/$variant.html"
done
curl -fsSL -A 'Twitterbot/1.0' -D - -o /dev/null "$image"
curl -sSL -i 'https://ACCOUNT.github.io/robots.txt'
```

| 項目 | 見る箇所 |
| --- | --- |
| HTTPS / Twitterbot | 最終応答がHTTPSの `200`、HTMLは `text/html`、画像は `image/*`。リダイレクト、認証、ボットチャレンジを確認。UAを付けた curl は取得経路の予備確認 |
| robots.txt | 各リソースのオリジン直下 `/robots.txt` を確認。プロジェクト配下の `/REPOSITORY/robots.txt` にはルート規則を上書きする効力がありません |
| 多重 iframe / CSP | B〜E の最終レスポンスで `frame-ancestors` が X の祖先フレームを許可するか、`X-Frame-Options` が埋め込みを妨げないかを確認。CSPを設定している場合は `frame-src` で YouTube、`script-src` で C〜E の公式 API や自サイトのJSを許可します |
| Permissions Policy / allow | C・D の内側 iframe は autoplay を委任し、E は明示的に無効化。外側の iframe やレスポンスヘッダーが拒否すると、内側の設定では再許可できません。 `allow` が示すのは権限で、再生の結果は API と映像で確認します |
| Referrer-Policy | B〜E の HTML と YouTube iframe に `strict-origin-when-cross-origin`。実際に YouTube に送る `Referer` はPCの Network パネルで確認。A で X 側から送られる値は自サイトが指定できません |
| ドメイン承認 | 旧手順に承認の記載があります。旧公式専用ページは総合ページに転送され、現行インデックスと公式サンプルから適用範囲や新規申請経路を確定できません。Validator や X が承認エラーを返したら文言を記録し、制限に従います |

[YouTubeのReferrer要件](https://developers.google.com/youtube/terms/required-minimum-functionality#api-client-identity-and-credentials) · [Permissions Policy仕様](https://www.w3.org/TR/permissions-policy/) · [CSP frame-ancestors仕様](https://www.w3.org/TR/CSP3/#directive-frame-ancestors) · [X公式サンプル](https://github.com/xdevplatform/cards-player-samples) · [X現行インデックス](https://docs.x.com/llms.txt) · [Brightcoveの承認手順の記録](https://studio.support.brightcove.com/social/general/sharing-videos-twitter-player-cards.html)

## 現時点の制約

X はヘルプでタイムラインのネイティブ動画と GIF の自動再生を案内しています。第三者が視聴者の設定を尊重しながら、YouTube の Player Card を X のタイムラインで無操作再生させる公開手段は確認できていません。通常のウェブページには公式のミュート自動再生手段があります。X 上でそのコードが実行されるには、X が iframe を読み込み、親フレームとブラウザまたは WebView が再生を許す必要があります。別オリジンの子ページから X のタイムラインや自動再生設定を読み取ったり、フレームが開く時刻を制御したりすることはできません。 [Xの動画ヘルプ](https://help.x.com/en/using-x/x-videos) · [X公式Player Cardサンプル](https://github.com/xdevplatform/cards-player-samples/blob/main/player/page.html) · [YouTube の再生拒否イベント](https://developers.google.com/youtube/iframe_api_reference#onAutoplayBlocked) · [HTMLの同一オリジンの制約](https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-objects)

The House は通常投稿で Web はインライン、モバイルはポップアップだったと報告しています。このツールの YouTube 構成の結果は、実クライアントで [レベル1〜6](TESTING.md#レベル別の判定) を個別に記録します。C・Dの明示許可後の再生は、許可付き試行の欄に記録します。 [The Houseの実測](https://thehouse.game/updates/2026-10-22-interactive-x-embeds#update-what-worked-in-real-posts)
