import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './src/render.mjs';
import { patterns } from './src/patterns.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));

function httpsUrl(value, field) {
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${field} に認証情報を含まない絶対HTTPS URLを指定してください。`);
  }
  return url;
}

function validate(config) {
  const baseUrl = httpsUrl(config.baseUrl, 'baseUrl');
  if (baseUrl.search || baseUrl.hash) throw new Error('baseUrl は公開先ディレクトリのURLを指定してください。');
  if (!baseUrl.pathname.endsWith('/')) baseUrl.pathname += '/';

  if (typeof config.videoId !== 'string' || !/^[\w-]{11}$/.test(config.videoId)) {
    throw new Error('videoId にYouTubeの11文字の動画IDを指定してください。');
  }
  if (!Number.isFinite(config.durationSeconds) || config.durationSeconds <= 0 || config.durationSeconds > 10) {
    throw new Error('durationSeconds に確認済みの動画全体の尺（0秒超、10秒以下）を指定してください。');
  }
  for (const field of ['title', 'description']) {
    if (typeof config[field] !== 'string' || !config[field].trim()) {
      throw new Error(`${field} を入力してください。`);
    }
  }
  const twitterSite = config.twitterSite ?? '';
  if (twitterSite !== '' && (typeof twitterSite !== 'string' || !/^@[\w]{1,15}$/.test(twitterSite))) {
    throw new Error('twitterSite には @ 付きのXアカウント名を指定してください。');
  }
  return { ...config, baseUrl, imageUrl: httpsUrl(config.imageUrl, 'imageUrl'), twitterSite };
}

try {
  const configPath = process.argv[2] ?? path.join(root, 'config.json');
  const output = process.argv[3] ?? path.join(root, 'docs');
  const config = validate(JSON.parse(await readFile(configPath, 'utf8')));
  const files = render(config);

  await mkdir(path.join(output, 'embed'), { recursive: true });
  await Promise.all([
    ...Object.entries(files).map(([name, content]) => writeFile(path.join(output, name), content)),
    ...['style.css', 'copy.js', 'player.js'].map((name) =>
      copyFile(path.join(root, 'src', name), path.join(output, name))),
  ]);
  console.log(`生成先 ${output}`);
  for (const { id } of patterns) console.log(new URL(`${id}.html`, config.baseUrl).href);
} catch (error) {
  console.error(error.code === 'ENOENT' && !process.argv[2]
    ? 'config.example.json を config.json にコピーして設定してください。'
    : error.message);
  process.exitCode = 1;
}
