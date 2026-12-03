export const validatorUrl = 'https://cards-dev.x.com/validator';

export const patterns = [
  {
    id: 'a', label: 'YouTube公式プレイヤーを直接指定',
    purpose: '自サイトの中間ページを挟まない場合の再生を確認します。',
    expected: 'Player Card。再生方法と遷移先はXが決定します。',
    check: '手動再生、外部遷移、YouTubeのエラー表示',
  },
  {
    id: 'b', label: '自作ページで通常の埋め込み',
    purpose: '標準のYouTube iframeを手動再生します。',
    expected: 'Player Card。プレイヤーでの再生操作が必要です。',
    check: '手動再生、iframeの多重埋め込み、遷移先',
  },
  {
    id: 'c', label: 'ミュート自動再生（半分超）',
    purpose: '許可後、プレイヤーの可視面積が50%を超えた時点で、公式APIから試行します。',
    expected: 'Player Card。条件を満たすとミュート再生を一度だけ要求します。',
    check: '可視率、ミュート、再生開始時刻、onAutoplayBlocked',
    mode: 'majority',
  },
  {
    id: 'd', label: 'ミュート自動再生（全体表示）',
    purpose: 'Cと同じAPIで、プレイヤー全体が見えるまで待ちます。',
    expected: 'Player Card。部分表示中は待機し、全体表示で一度だけ要求します。',
    check: 'Cとの開始条件の差、スクロール、親iframeによるクリップ',
    mode: 'full',
  },
  {
    id: 'e', label: '自動再生オフの対照群',
    purpose: 'C・Dと同じ公式APIで診断しながら、手動で再生します。',
    expected: 'Player Card。公式プレイヤーを操作するまで再生を開始しません。',
    check: '待機状態、手動再生開始、C・Dとの差',
    mode: 'manual',
  },
  {
    id: 'f', label: '画像カードの対照群',
    purpose: '同じ動画の情報を、Summary Large Image Cardで共有します。',
    expected: '画像リンク。リンク先から E の手動プレイヤーを開けます。',
    check: 'カード種別、リンク先、投稿内プレイヤーの有無',
  },
];
