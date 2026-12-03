import { patterns, validatorUrl } from './patterns.mjs';

const width = 640;
const height = 360;

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function page(title, body, { head = '', player = false } = {}) {
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${escape(title)}</title>
  <link rel="stylesheet" href="${player ? '../' : './'}style.css">
${head}</head>
<body${player ? ' class="player"' : ''}>
${body}
</body>
</html>
`;
}

function actions({ id, shareUrl, testLink }) {
  return `<p>公開URL <a href="./${id}.html">${escape(shareUrl)}</a></p>
<div class="actions">
  <button type="button" data-copy="url-${id}" hidden>URLをコピー</button>
  <a href="${escape(testLink)}">${id === 'f' ? '比較用の手動プレイヤーを開く' : 'プレイヤーページを開く'}</a>
  <a href="${validatorUrl}" target="_blank" rel="noopener">Card Validatorを開く</a>
</div>
<input class="copy-field" id="url-${id}" aria-label="${id.toUpperCase()}の公開URL" value="${escape(shareUrl)}" readonly hidden>
<p class="copy-status" data-copy-status="url-${id}" role="status"></p>`;
}

function metadata({ variantTitle, description, imageUrl, shareUrl, playerUrl, twitterSite }) {
  const tags = {
    'twitter:card': playerUrl ? 'player' : 'summary_large_image',
    ...(playerUrl ? {
      'twitter:player': playerUrl,
      'twitter:player:width': width,
      'twitter:player:height': height,
    } : {}),
    'twitter:title': variantTitle,
    'twitter:description': description,
    'twitter:image': imageUrl,
    ...(twitterSite ? { 'twitter:site': twitterSite } : {}),
    'og:type': 'website',
    'og:title': variantTitle,
    'og:description': description,
    'og:image': imageUrl,
    'og:url': shareUrl,
  };

  return Object.entries(tags).map(([key, value]) =>
    `  <meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escape(value)}">\n`
  ).join('');
}

function playerPage(title, { id, mode, embedUrl, apiUrl, watchUrl }) {
  const script = mode ? '  <script src="../copy.js" defer></script>\n  <script src="../player.js" defer></script>\n' : '';
  const permissions = mode && mode !== 'manual'
    ? 'autoplay; encrypted-media; picture-in-picture; fullscreen'
    : mode === 'manual'
      ? "autoplay 'none'; encrypted-media; picture-in-picture; fullscreen"
      : 'encrypted-media; picture-in-picture; fullscreen';
  const settings = mode && mode !== 'manual' ? `
  <p>自動再生の試行は初期状態でオフです。Xで試すときは、自分の自動再生設定が現在の回線で許可されていることを確認してください。</p>
  <label class="consent" hidden><input id="autoplay-consent" type="checkbox"> このページでミュート自動再生を一度試す</label>
  <p>チェック後、上にスクロールしてプレイヤーを表示してください。</p>` : '';
  const diagnostics = mode ? `
  <section aria-labelledby="diagnostics-title">
    <h1 id="diagnostics-title">${id.toUpperCase()}の再生診断</h1>${settings}
    <p id="status" role="status">再生するには公式プレイヤーの再生ボタンを使用してください。</p>
    <p>可視率はiframeの幾何学的な交差です。実際の一時的な遮蔽やXの設定は取得できません。</p>
    <div class="actions">
      <button type="button" data-copy="diagnostics" hidden>診断をコピー</button>
      <button type="button" id="refresh-diagnostics" hidden>状態を更新</button>
    </div>
    <label for="diagnostics">診断ログ</label>
    <textarea id="diagnostics" readonly rows="12">診断スクリプトの開始待ち</textarea>
    <p class="copy-status" data-copy-status="diagnostics" role="status"></p>
  </section>` : '\n  <p><a href="./e.html">同じ動画の手動再生診断（E）</a></p>';

  return page(title, `<iframe id="youtube"${mode ? ` data-pattern="${id}" data-mode="${mode}"` : ''}
  title="${escape(title)} — YouTube" src="${escape(mode ? apiUrl : embedUrl)}"
  width="${width}" height="${height}" referrerpolicy="strict-origin-when-cross-origin"
  allow="${permissions}" allowfullscreen></iframe>
<footer>${diagnostics}
  <a href="${escape(watchUrl)}" target="_blank" rel="noopener">YouTubeで開く</a>
</footer>`, { player: true, head: script });
}

export function render({ baseUrl, videoId, title, description, imageUrl, twitterSite }) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const embedUrl = `https://www.youtube.com/embed/${videoId}?playsinline=1`;
  const apiUrl = new URL(embedUrl);
  apiUrl.searchParams.set('enablejsapi', '1');
  apiUrl.searchParams.set('origin', baseUrl.origin);
  apiUrl.searchParams.set('autoplay', '0');
  const copyScript = '  <script src="./copy.js" defer></script>\n';

  const variants = patterns.map((pattern) => {
    const { id } = pattern;
    return {
      ...pattern,
      shareUrl: new URL(`${id}.html`, baseUrl),
      playerUrl: id === 'a' ? embedUrl : id === 'f' ? null : new URL(`embed/${id}.html`, baseUrl),
      testLink: id === 'a' ? embedUrl : `./embed/${id === 'f' ? 'e' : id}.html`,
    };
  });

  const files = {
    '.nojekyll': '',
    'robots.txt': 'User-agent: Twitterbot\nAllow: /\n\nUser-agent: *\nAllow: /\n',
    'index.html': page('YouTube × X Player Card 検証ツール', `<main>
  <h1>YouTube × X Player Card 検証ツール</h1>
  <p>Ver.0.2 · ${escape(title)}</p>
  <p>各公開URLを一つずつXの通常投稿で比較します。C・Dを試すときは、プレイヤーページで試行を許可してください。</p>
  <div class="patterns">
${variants.map((variant) => `    <article>
      <h2>${variant.id.toUpperCase()}　${variant.label}</h2>
      <p>${variant.purpose}</p>
      ${actions(variant)}
      <dl>
        <dt>想定結果</dt><dd>${variant.expected}</dd>
        <dt>確認項目</dt><dd>${variant.check}</dd>
      </dl>
    </article>`).join('\n')}
  </div>
</main>`, { head: copyScript }),
  };

  for (const variant of variants) {
    const { id, label, mode } = variant;
    const variantTitle = `${id.toUpperCase()} | ${title}`;
    const head = metadata({ ...variant, variantTitle, description, imageUrl, twitterSite });
    files[`${id}.html`] = page(variantTitle, `<main>
  <p><a href="./">検証ページ一覧</a></p>
  <h1>${escape(variantTitle)}</h1>
  <p>${label}</p>
  <p>${escape(description)}</p>
  <p>投稿用URL <a href="${escape(variant.shareUrl)}">${escape(variant.shareUrl)}</a></p>
  <ul>
    <li><a href="${escape(variant.testLink)}">プレイヤーページを開く</a></li>
    <li><a href="${escape(watchUrl)}">YouTubeで視聴する</a></li>
  </ul>
</main>`, { head });
    if (id === 'b' || mode) {
      files[`embed/${id}.html`] = playerPage(title, { id, mode, embedUrl, apiUrl, watchUrl });
    }
  }

  return files;
}
