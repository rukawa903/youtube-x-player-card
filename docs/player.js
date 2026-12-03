(() => {
  const frame = document.querySelector('#youtube');
  const output = document.querySelector('#diagnostics');
  const status = document.querySelector('#status');
  const consent = document.querySelector('#autoplay-consent');
  const refresh = document.querySelector('#refresh-diagnostics');
  const { mode, pattern } = frame.dataset;
  const frameUrl = new URL(frame.src);

  const stateNames = {
    '-1': '未開始', 0: '終了', 1: '再生中', 2: '一時停止', 3: 'バッファ中', 5: '再生準備済み',
  };
  const errorMessages = {
    101: '動画の所有者が埋め込み再生を許可していません。',
    150: '動画の所有者が埋め込み再生を許可していません（101と同じ）。',
    153: 'HTTP Referer または同等のクライアント識別情報がありません。',
  };

  const events = [];
  let player;
  let observer;
  let ratio;
  let iframeLoad = '未観測（イベントの取り逃しを含む）';
  let api = '読み込み待ち';
  let autoplay = consent ? '未許可' : 'オフ（手動対照）';
  let firstPlayback = '未観測';
  let attempted = false;
  let manualStarted = false;
  let failed = false;

  function sample(method, format) {
    try {
      const value = player?.[method]();
      return value === undefined ? '未取得' : format(value);
    } catch {
      return '未取得';
    }
  }

  function policyStatus(policy) {
    if (typeof policy?.allowsFeature !== 'function') return '取得不可';
    return policy.allowsFeature('autoplay') ? '許可' : '拒否';
  }

  function update(force = false) {
    if (!force && document.activeElement === output && output.selectionStart !== output.selectionEnd) {
      return;
    }
    const state = sample('getPlayerState', (value) => `${stateNames[value] ?? '不明'} (${value})`);
    const time = sample('getCurrentTime', (value) => `${value.toFixed(2)} 秒`);
    const muted = sample('isMuted', (value) => (value ? 'ミュート' : 'ミュート解除'));
    const referrerOrigin = document.referrer ? new URL(document.referrer).origin : null;
    output.value = [
      `パターン ${pattern.toUpperCase()} / ${window.top === window ? '単独ページ' : '外側iframeあり'}`,
      `iframe load: ${iframeLoad}`,
      `IFrame API: ${api}`,
      `再生状態: ${state} / 動画位置: ${time} / 音声: ${muted}`,
      `初回 PLAYING 到達 (UTC): ${firstPlayback}`,
      `ドキュメント: ${document.visibilityState} / 可視率: ${ratio === undefined ? '未取得' : `${(ratio * 100).toFixed(3)}%`}`,
      `自動再生: ${autoplay}`,
      `autoplay Permissions Policy（この文書）: ${policyStatus(document.permissionsPolicy ?? document.featurePolicy)}`,
      `autoplay Permissions Policy（YouTube iframe）: ${policyStatus(frame.permissionsPolicy ?? frame.featurePolicy)}`,
      `allow: ${frame.getAttribute('allow')}`,
      `origin: ${frameUrl.searchParams.get('origin')} / widget_referrer: 未設定`,
      `iframe の Referrer-Policy: ${frame.referrerPolicy}`,
      `document.referrer のオリジン: ${referrerOrigin ?? '空または取得不可'}`,
      'YouTubeに送信されたHTTP RefererとXの自動再生設定はこの画面から取得できません。',
      '',
      ...events,
    ].join('\n');
  }

  function record(event, detail = '') {
    const now = new Date().toISOString();
    events.push(`${now} ${event}${detail ? ` ${detail}` : ''}`);
    if (events.length > 80) events.shift();
    update();
  }

  function finishTrial(message) {
    autoplay = message;
    status.textContent = message;
    if (consent) {
      consent.checked = false;
      consent.disabled = true;
    }
  }

  function tryAutoplay() {
    if (!consent?.checked || attempted || manualStarted || failed || !player
        || document.visibilityState !== 'visible' || ratio === undefined) return;
    if (mode === 'full' ? ratio < 1 : ratio <= 0.5) return;

    const rect = frame.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 200 || getComputedStyle(frame).visibility !== 'visible') return;
    const state = player.getPlayerState();
    if (state !== YT.PlayerState.UNSTARTED && state !== YT.PlayerState.CUED) {
      finishTrial('自動再生の要求なし。プレイヤーは既に操作されています。');
      record('autoplay skipped', `state=${state}`);
      return;
    }

    attempted = true;
    finishTrial('ミュートで自動再生を要求しました。');
    record('playVideo requested', `userActivation=${navigator.userActivation?.isActive ?? '不明'}`);
    player.mute();
    player.playVideo();
  }

  function observeAgain() {
    ratio = undefined;
    if (!observer) return;
    observer.takeRecords();
    observer.disconnect();
    if (document.visibilityState === 'visible') observer.observe(frame);
  }

  frame.addEventListener('load', () => {
    iframeLoad = 'load イベント受信（再生可否は未判定）';
    record('iframe load');
  });

  // Static HTML uses the deployment origin. Local previews use their actual origin.
  if (location.origin !== 'null' && frameUrl.searchParams.get('origin') !== location.origin) {
    frameUrl.searchParams.set('origin', location.origin);
    frame.src = frameUrl.href;
  }

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      if (document.visibilityState !== 'visible') return;
      ratio = entries.at(-1).intersectionRatio;
      record('intersectionRatio', ratio.toFixed(6));
      tryAutoplay();
    }, { threshold: [0, 0.25, 0.5, 0.500001, 0.75, 1] });
    observeAgain();
  }

  document.addEventListener('visibilitychange', () => {
    observeAgain();
    record('visibilitychange', document.visibilityState);
  });

  document.addEventListener('securitypolicyviolation', (event) => {
    record('securitypolicyviolation', event.effectiveDirective);
  });

  if (consent) {
    consent.closest('label').hidden = false;
    consent.checked = false;
    consent.disabled = !observer;
    if (!observer) finishTrial('可視率を取得できません。公式プレイヤーで手動再生してください。');
    consent.addEventListener('change', () => {
      autoplay = consent.checked ? '許可済み。可視条件とAPIの準備待ち' : '未許可';
      status.textContent = autoplay;
      record('試行の許可', consent.checked ? 'オン' : 'オフ');
      observeAgain();
      update();
    });
  }
  refresh.hidden = false;
  refresh.addEventListener('click', () => update(true));
  output.addEventListener('blur', () => update());

  const timeout = setTimeout(() => {
    api = 'onReady 未観測（12秒）';
    record('API timeout');
  }, 12000);

  window.onYouTubeIframeAPIReady = () => {
    api = 'スクリプト準備済み / onReady 待ち';
    record('onYouTubeIframeAPIReady');
    new YT.Player(frame, {
      events: {
        onReady({ target }) {
          clearTimeout(timeout);
          player = target;
          api = '準備済み';
          record('onReady');
          tryAutoplay();
        },
        onStateChange({ data }) {
          if (data === YT.PlayerState.PLAYING) {
            if (firstPlayback === '未観測') firstPlayback = new Date().toISOString();
            manualStarted = true;
            if (consent?.checked) finishTrial('再生を検出しました。追加の自動再生は試みません。');
          }
          record('onStateChange', `${stateNames[data] ?? '不明'} (${data})`);
        },
        onAutoplayBlocked() {
          finishTrial('自動再生が拒否されました。公式プレイヤーで手動再生してください。');
          record('onAutoplayBlocked');
        },
        onError({ data }) {
          clearTimeout(timeout);
          failed = true;
          const reason = errorMessages[data] ?? '公開状況とプレイヤーのエラー表示を確認してください。';
          finishTrial(`YouTube エラー ${data}。 ${reason}`);
          record('onError', `${data} ${reason}`);
        },
      },
    });
  };

  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.addEventListener('error', () => {
    clearTimeout(timeout);
    failed = true;
    api = 'スクリプト取得失敗';
    finishTrial('IFrame Player APIを取得できません。公式プレイヤーで手動再生してください。');
    record('API script error');
  });
  document.head.append(script);
  record('診断開始');
})();
