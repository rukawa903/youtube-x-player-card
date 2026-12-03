# YouTube × X Player Card 検証ツール Ver.0.1

同じ YouTube 動画を使い、`twitter:player` の指定先と再生開始方法を変えた3種類のページを比較します。配信は YouTube の公式プレイヤーが行い、広告・ロゴ・操作ボタンは公式の表示に従います。サイトは静的 HTML・CSS・JavaScript だけで動きます。Node.js は HTML 生成時に使い、API キーや有料 API は不要です。

[テスト結果](TESTING.md) に実装確認と公開後の実測項目を記録しています。

## 1. テスト動画を設定する

1. 自作または埋め込み・公開に必要な利用許諾を持つ動画を用意します。A・B・C の条件を揃えるため、同じ **動画全体が10秒以下** の動画を使います。YouTube Studio で全体の尺、公開または限定公開、埋め込み許可、視聴者設定が「子ども向けではない」ことを確認してください。限定公開の URL も、公開した検証ページから閲覧できます。MIX 素材を使う場合は音源と映像の両方を確認してください。 [YouTube の動画埋め込みヘルプ](https://support.google.com/youtube/answer/171780) · [子ども向け設定の確認](https://developers.google.com/youtube/data/guides/made_for_kids_status)
2. `config.example.json` を `config.json` にコピーします。
3. 次の値を入れて `node build.mjs` を実行します。Node.js 22 以上を使用します。

| 設定 | 入力 |
| --- | --- |
| `baseUrl` | 最終的な公開先。例は `https://ACCOUNT.github.io/REPOSITORY/` |
| `videoId` | YouTube の11文字の動画 ID。`watch?v=` の値または共有 URL の ID 部分 |
| `durationSeconds` | Studio 等で確認した動画全体の秒数。0 より大きく10以下。生成処理は入力値の範囲を検証します |
| `title` / `description` | 実際の動画を説明するタイトルと説明。タイトルの先頭に比較用の A、B、C が付きます |
| `imageUrl` | 認証なしで取得できる、利用許諾のあるカード画像の絶対 HTTPS URL。640×360 の JPEG または PNG を推奨 |
| `twitterSite` | 投稿元のサイトを表す実際の X アカウント名。例は `@YourAccount`。空欄ならタグを省略 |

同じサイトから画像を配信する場合は、たとえば `imageUrl` を `https://ACCOUNT.github.io/REPOSITORY/card.jpg` にして、生成後に `docs/card.jpg` を置きます。生成処理は画像をダウンロードしません。サムネイルは内容が分かる画像を使い、再生ボタン風の装飾は載せず、X の表示に委ねます。

## 2. ローカルで確認する

```bash
cp config.example.json config.json
# config.json を編集
node build.mjs
python3 -m http.server 3000 --directory docs --bind 127.0.0.1
```

ローカルの `http://127.0.0.1:3000/` から各ページの「プレイヤーURLを開く」を試せます。C の `origin` はローカル確認時に実際のページのオリジンに合わせます。カードのメタタグには設定した公開先 HTTPS URL が入ります。ローカル HTTP サーバーの URL は X から取得できません。

## 3. ページ URL 一覧

例の公開先を `https://ACCOUNT.github.io/REPOSITORY/` としています。実際の投稿用 URL はビルド時にも表示します。

| パターン | X に投稿するページ | `twitter:player` |
| --- | --- | --- |
| A 公式プレイヤー直接指定 | `https://ACCOUNT.github.io/REPOSITORY/a.html` | `https://www.youtube.com/embed/VIDEO_ID?playsinline=1` |
| B 自作ページで手動再生 | `https://ACCOUNT.github.io/REPOSITORY/b.html` | `https://ACCOUNT.github.io/REPOSITORY/embed/b.html` |
| C 自作ページでミュート自動再生 | `https://ACCOUNT.github.io/REPOSITORY/c.html` | `https://ACCOUNT.github.io/REPOSITORY/embed/c.html` |

一覧は `https://ACCOUNT.github.io/REPOSITORY/` です。投稿ページの初期 HTML に必須の `twitter:*` と OGP を生成します。YouTube 公式 iframe を使うため、メディアファイル向けの `twitter:player:stream` は生成しません。

## 4. GitHub Pages に公開する

1. GitHub Free で公開リポジトリを用意します。デフォルトのプロジェクトサイトなら `baseUrl` にリポジトリ名を含めます。ユーザーサイトやカスタムドメインの場合は GitHub Pages の実際の公開先に合わせます。
2. 設定を入れて `node build.mjs` を実行し、生成した `docs/` とソースをリポジトリにコミットしてプッシュします。自サイト配信のカード画像を `docs/` に入れた場合は、一緒にコミットします。`docs/.nojekyll` も含めます。
3. リポジトリの **Settings → Pages → Build and deployment** で **Deploy from a branch** を選び、公開ブランチ（例 `main`）と **`/docs`** を指定して保存します。**Enforce HTTPS** を確認します。
4. デプロイ完了後、ログアウト状態で共有ページ、B・C のプレイヤーページ、画像のすべてにアクセスします。下記の HTTP 確認を済ませてから X に進みます。

[GitHub Pages の公開ソース設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [GitHub Pages での HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site)

### 公開後の HTTP 確認

`base` と `image` は実際の公開 URL に置き換えます。以下は Bash の例です。

```bash
base='https://ACCOUNT.github.io/REPOSITORY'
image="$base/card.jpg"

for variant in a b c; do
  curl -fsSL -A 'Twitterbot/1.0' "$base/$variant.html" -o "/tmp/card-$variant.html"
  rg 'name="twitter:|property="og:' "/tmp/card-$variant.html"
done

for url in "$base/embed/b.html" "$base/embed/c.html" "$image"; do
  curl -fsSL -A 'Twitterbot/1.0' -D - -o /dev/null "$url"
done

curl -sSL -i 'https://ACCOUNT.github.io/robots.txt'
```

- 共有ページと B/C の埋め込みページは最終レスポンスが `200`、型が `text/html`、画像は `200` と `image/*` であることを確認します。画像が別ドメインならそのホストでも確認します。一般のブラウザと Twitterbot の双方でログイン、認証、ボット用チャレンジが出ない状態にします。
- クローラーが参照するのは各オリジンの **ルートの `/robots.txt`** です。プロジェクトサイトの `/REPOSITORY/robots.txt` はルート規則を上書きできません。このツールが生成する `robots.txt` は公開先がオリジン直下の場合に使えます。画像ホストのルートも確認し、許可ルールまたはファイル未設置の `404` で、対象パスが拒否されないことを確かめます。
- B/C の最終レスポンスに `X-Frame-Options: DENY`・`SAMEORIGIN` や、X 側の祖先フレームを拒否する CSP `frame-ancestors` がないことを確認します。CSP を設ける場合は B/C が YouTube の iframe を読み込める `frame-src`、C が公式 API を読み込める `script-src` も確認します。ホストや CDN の `Permissions-Policy` が C の自動再生権限を制限していないか、ブラウザコンソールで確認します。
- YouTube の iframe リクエストの **Request Headers** に `Referer` があるか、ブラウザの Network パネルで確認します。B/C ではページと iframe に `strict-origin-when-cross-origin` を指定しているため、通常は自サイトのオリジンが送られます。エラー **153** は Referer または同等のクライアント識別情報の欠落を示します。A は X が YouTube を直接開くため、X の親フレームや WebView が送る Referer を自サイトから制御できません。C の `origin` は API のオリジン指定です。Referer の実測も行ってください。 [YouTube のクライアント識別要件](https://developers.google.com/youtube/terms/required-minimum-functionality#api-client-identity-and-credentials) · [IFrame API のエラー定義](https://developers.google.com/youtube/iframe_api_reference#onError)

## 5. X Card Validator と実投稿

1. [X Card Validator](https://cards-dev.x.com/validator) を開き、利用できる場合は A、B、C の**投稿用 URL**を一つずつ入力して、取得ログとエラーを記録します。必要なら [旧 Validator URL](https://cards-dev.twitter.com/validator) も確認します。調査時点ではこちらの環境から Validator の画面を確認できませんでした。プレビューが出ない場合やツールにアクセスできない場合も、HTTP の確認と次の手順は実施できます。 [X 開発者コミュニティのプレビュー移行告知](https://devcommunity.x.com/t/card-validator-preview-removal/175006)
2. X の投稿作成欄に URL を一つずつ貼り、カードの有無を確認します。Validator や投稿作成欄の結果とは別に、実投稿で再生動作を判定します。
3. 通常投稿で A、B、C を1件ずつ投稿し、タイムラインと投稿詳細で、操作前・カードを1回押した直後・プレイヤーの再生ボタンを押した後を観察します。PC Web、モバイル Web、iOS アプリ、Android アプリで [チェックリスト](TESTING.md#公開後チェックリスト) を埋めます。確認中はクライアントの普段の自動再生設定を記録します。
4. 古いタイトルや画像が出る場合は、公開 HTML とレスポンスの内容を先に確認します。キャッシュが疑わしい場合は公開パスや画像ファイル名を変更した比較を行い、使った URL を記録します。メタタグ取得、カード描画、実際の再生はそれぞれ記録します。

## 調査結果と現時点の制約

- 2026-12-03 時点で、X の旧 Player Card 仕様ページとマークアップ一覧は現行 API の総合ページにリダイレクトされ、現行インデックスに専用仕様を見つけられませんでした。X の公式サンプルで `player`、HTTPS の iframe URL、寸法、画像などの構成を確認しました。旧資料にあったドメイン承認手順の現行運用は確認できていません。 [現行インデックス](https://docs.x.com/llms.txt) · [X 公式サンプル](https://github.com/xdevplatform/cards-player-samples/blob/main/player/page.html)
- The House は2026年10月、通常投稿の自作 Player Card が Web ではインライン、モバイルではプレイヤー URL のポップアップで開いたと報告しています。Brightcove もフィード内再生の実例を掲載しています。これらは各社のプレイヤーでの観測です。今回の YouTube iframe、公開ドメイン、クライアントの組み合わせは実投稿で判定します。 [The House の実測](https://thehouse.game/updates/2026-10-22-interactive-x-embeds#update-what-worked-in-real-posts) · [Brightcove の実例](https://studio.support.brightcove.com/social/general/sharing-videos-twitter-player-cards.html)
- C はドキュメントが表示状態で、プレイヤーの半分を超える面積が見えた時に、公式 IFrame Player API の `mute()` と `playVideo()` を順に一度だけ呼びます。自動再生が許可されるかはブラウザ、OS、X の外側の iframe などに依存します。拒否された場合は公式 UI の再生ボタンが使えます。状態通知はプレイヤーの下に表示します。領域が小さい場合はスクロールして確認してください。iframe のビューポートは最小 200×200 px を確保します。X がそれより小さく表示した場合は、プレイヤーが切れて見えることがあります。 [YouTube のサイズ・可視性要件](https://developers.google.com/youtube/terms/required-minimum-functionality#youtube-embedded-player-and-video-playback) · [自動再生拒否イベント](https://developers.google.com/youtube/iframe_api_reference#onAutoplayBlocked)
- 動画側の外部埋め込み制限、年齢制限、地域制限などは YouTube の判定に従います。X のカード選択や、どの画面で開くかもクライアント側の判定です。検証時は [X 利用規約](https://x.com/tos) と [YouTube API 開発者ポリシー](https://developers.google.com/youtube/terms/developer-policies) が適用されます。

## 次の改善案

1. A・B・C と YouTube 直リンクの実測を集め、クライアントごとにインライン再生できた構成を特定する。
2. X のラッパーの影響を切り分けるため、別オリジンで画面サイズと iframe 権限を変更できるローカル比較ページを追加する。
3. 動作が確認できた方式を使って、許諾済み MIX サンプルごとの静的共有ページを生成する。長尺のサンプルは手動再生用として扱う。
