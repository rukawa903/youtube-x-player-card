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

export function render({ baseUrl, videoId, title, description, imageUrl, twitterSite }) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const embedUrl = `https://www.youtube.com/embed/${videoId}?playsinline=1`;
  const apiUrl = new URL(embedUrl);
  apiUrl.searchParams.set('enablejsapi', '1');
  apiUrl.searchParams.set('origin', baseUrl.origin);

  const patterns = [
    { id: 'a', label: '公式プレイヤー直接指定', playerUrl: embedUrl },
    { id: 'b', label: '自作ページで手動再生', playerUrl: new URL('embed/b.html', baseUrl) },
    { id: 'c', label: '自作ページでミュート自動再生', playerUrl: new URL('embed/c.html', baseUrl) },
  ];

  const files = {
    '.nojekyll': '',
    'robots.txt': 'User-agent: Twitterbot\nAllow: /\n\nUser-agent: *\nAllow: /\n',
  };

  files['index.html'] = page('YouTube × X Player Card 検証ツール', `<main>
  <h1>YouTube × X Player Card 検証ツール</h1>
  <p>Ver.0.1。Xへの投稿に使う検証ページを選んでください。</p>
  <ul>
${patterns.map(({ id, label }) => `    <li><a href="./${id}.html">${id.toUpperCase()}　${label}</a></li>`).join('\n')}
  </ul>
</main>`);

  for (const { id, label, playerUrl } of patterns) {
    const variantTitle = `${id.toUpperCase()} | ${title}`;
    const shareUrl = new URL(`${id}.html`, baseUrl);
    const tags = {
      'twitter:card': 'player',
      'twitter:player': playerUrl,
      'twitter:player:width': width,
      'twitter:player:height': height,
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
    const head = Object.entries(tags).map(([key, value]) =>
      `  <meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escape(value)}">\n`
    ).join('');

    const testLink = id === 'a' ? playerUrl : `./embed/${id}.html`;
    files[`${id}.html`] = page(variantTitle, `<main>
  <p><a href="./">検証ページ一覧</a></p>
  <h1>${escape(variantTitle)}</h1>
  <p>${label}</p>
  <p>${escape(description)}</p>
  <p>投稿用URL <a href="${escape(shareUrl)}">${escape(shareUrl)}</a></p>
  <ul>
    <li><a href="${escape(testLink)}">プレイヤーURLを開く</a></li>
    <li><a href="${escape(watchUrl)}">YouTubeで視聴する</a></li>
  </ul>
</main>`, { head });
  }

  for (const id of ['b', 'c']) {
    const autoplay = id === 'c';
    const permissions = `${autoplay ? 'autoplay; ' : ''}encrypted-media; picture-in-picture; fullscreen`;
    files[`embed/${id}.html`] = page(title, `<iframe id="youtube" title="${escape(title)} — YouTube"
  src="${escape(autoplay ? apiUrl : embedUrl)}" width="${width}" height="${height}"
  referrerpolicy="strict-origin-when-cross-origin" allow="${permissions}" allowfullscreen></iframe>
<footer>
${autoplay ? '  <p id="status" role="status">自動再生できない場合は、プレイヤーの再生ボタンを押してください。</p>\n' : ''}  <a href="${escape(watchUrl)}" target="_blank" rel="noopener">YouTubeで開く</a>
</footer>`, { player: true, head: autoplay ? '  <script src="../autoplay.js" defer></script>\n' : '' });
  }

  return files;
}
