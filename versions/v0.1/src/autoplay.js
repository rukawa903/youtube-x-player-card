(() => {
  const frame = document.querySelector('#youtube');
  const status = document.querySelector('#status');
  const frameUrl = new URL(frame.src);

  // Production HTML already contains the published origin. Adapt for local HTTP previews.
  if (frameUrl.searchParams.get('origin') !== location.origin) {
    frameUrl.searchParams.set('origin', location.origin);
    frame.src = frameUrl.href;
  }

  let observer;
  let finished = false;
  let requested = false;

  function stopObserving() {
    finished = true;
    observer?.disconnect();
    document.removeEventListener('visibilitychange', observeWhenVisible);
  }

  function observeWhenVisible() {
    observer.takeRecords();
    observer.disconnect();
    if (document.visibilityState === 'visible') observer.observe(frame);
  }

  window.onYouTubeIframeAPIReady = () => {
    new YT.Player(frame, {
      events: {
        onReady({ target: player }) {
          if (finished) return;
          if (!('IntersectionObserver' in window)) {
            status.textContent = '可視性を判定できません。プレイヤーの再生ボタンを押してください。';
            return;
          }

          status.textContent = 'プレイヤーの半分を超える範囲が表示されると、ミュートで自動再生を試します。';
          observer = new IntersectionObserver((entries) => {
            const { intersectionRatio } = entries.at(-1);
            if (finished || intersectionRatio <= 0.5 || document.visibilityState !== 'visible') return;

            stopObserving();
            const state = player.getPlayerState();
            if (state !== YT.PlayerState.UNSTARTED && state !== YT.PlayerState.CUED) {
              status.textContent = '自動再生の要求なし。プレイヤーの操作を継続できます。';
              return;
            }

            requested = true;
            status.textContent = 'ミュートで自動再生を要求しました。';
            player.mute();
            player.playVideo();
          }, { threshold: [0, 0.500001] });

          document.addEventListener('visibilitychange', observeWhenVisible);
          observeWhenVisible();
        },
        onStateChange({ data, target: player }) {
          if (data !== YT.PlayerState.PLAYING) return;
          stopObserving();
          status.textContent = requested && player.isMuted()
            ? 'APIがミュート再生を通知しました。'
            : 'APIが再生を通知しました。';
          requested = false;
        },
        onAutoplayBlocked() {
          requested = false;
          stopObserving();
          status.textContent = '自動再生が拒否されました。プレイヤーの再生ボタンを押してください。';
        },
        onError({ data }) {
          requested = false;
          stopObserving();
          status.textContent = data === 153
            ? 'YouTube エラー153。埋め込みリクエストの Referer を確認してください。'
            : `YouTube エラー ${data}。`;
        },
      },
    });
  };

  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.addEventListener('error', () => {
    status.textContent = 'IFrame Player APIを取得できません。プレイヤーの再生ボタンを押してください。';
  });
  document.head.append(script);
})();
