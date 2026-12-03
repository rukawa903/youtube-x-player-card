import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/autoplay.js', import.meta.url), 'utf8');

function setup({ visible = true, intersectionSupported = true } = {}) {
  const calls = [];
  const status = { textContent: '' };
  const frame = { src: 'https://www.youtube.com/embed/TestOnly001?enablejsapi=1&origin=https%3A%2F%2Fexample.org' };
  const listeners = new Map();
  let events;
  let intersection;
  let observed = false;
  let state = -1;
  let scriptError;
  const player = {
    getPlayerState: () => state,
    mute: () => calls.push('mute'),
    isMuted: () => calls.includes('mute'),
    playVideo: () => calls.push('playVideo'),
  };
  const document = {
    visibilityState: visible ? 'visible' : 'hidden',
    querySelector: (selector) => (selector === '#youtube' ? frame : status),
    addEventListener: (event, listener) => listeners.set(event, listener),
    removeEventListener: (event) => listeners.delete(event),
    createElement: () => ({ addEventListener: (_, listener) => { scriptError = listener; } }),
    head: { append: (script) => assert.equal(script.src, 'https://www.youtube.com/iframe_api') },
  };
  const IntersectionObserver = class {
    constructor(callback) { intersection = callback; }
    observe(target) {
      assert.equal(target, frame);
      observed = true;
    }
    disconnect() { observed = false; }
    takeRecords() { return []; }
  };
  const window = intersectionSupported ? { IntersectionObserver } : {};
  runInNewContext(source, {
    URL, window, document, IntersectionObserver, location: { origin: 'http://localhost:3000' },
    YT: {
      PlayerState: { UNSTARTED: -1, CUED: 5, PLAYING: 1 },
      Player: class {
        constructor(target, options) {
          assert.equal(target, frame);
          events = options.events;
        }
      },
    },
  });

  return {
    calls, status, frame,
    reportVisibility(ratio) { intersection([{ intersectionRatio: ratio }]); },
    get observed() { return observed; },
    ready() {
      window.onYouTubeIframeAPIReady();
      events.onReady({ target: player });
    },
    show() {
      document.visibilityState = 'visible';
      listeners.get('visibilitychange')?.();
    },
    manualPlaybackInProgress() { state = 3; },
    playing() { events.onStateChange({ data: 1, target: player }); },
    blocked() { events.onAutoplayBlocked(); },
    error(code) { events.onError({ data: code }); },
    scriptError,
  };
}

test('waits for visible document and more than half of the iframe, then mutes and requests playback once', () => {
  const run = setup({ visible: false });
  run.ready();
  assert.equal(run.observed, false);
  run.reportVisibility(1);
  assert.deepEqual(run.calls, []);
  run.show();
  assert.equal(run.observed, true);
  run.reportVisibility(0.5);
  assert.deepEqual(run.calls, []);
  run.reportVisibility(0.51);
  run.reportVisibility(1); // A previously queued callback must not restart playback.
  assert.deepEqual(run.calls, ['mute', 'playVideo']);
  run.playing();
  assert.match(run.status.textContent, /ミュート再生を通知/);
  assert.equal(run.observed, false);
});

test('rejection leaves the existing iframe and reports manual playback without retries', () => {
  const run = setup();
  run.ready();
  run.reportVisibility(1);
  const url = run.frame.src;
  run.blocked();
  run.reportVisibility(1);
  assert.deepEqual(run.calls, ['mute', 'playVideo']);
  assert.equal(run.frame.src, url);
  assert.match(run.status.textContent, /拒否.*再生ボタン/);
  run.playing();
  assert.equal(run.status.textContent, 'APIが再生を通知しました。');
});

test('does not interrupt manual playback already in progress', () => {
  const run = setup();
  run.ready();
  run.manualPlaybackInProgress();
  run.reportVisibility(1);
  assert.deepEqual(run.calls, []);
});

test('shows fallback states for unsupported visibility, script failure and error 153', () => {
  const unsupported = setup({ intersectionSupported: false });
  unsupported.ready();
  assert.match(unsupported.status.textContent, /可視性を判定できません/);
  const failedScript = setup();
  failedScript.scriptError();
  assert.match(failedScript.status.textContent, /APIを取得できません/);
  const error = setup();
  error.ready();
  error.error(153);
  error.reportVisibility(1);
  assert.match(error.status.textContent, /153.*Referer/);
  assert.deepEqual(error.calls, []);
  assert.equal(new URL(error.frame.src).searchParams.get('origin'), 'http://localhost:3000');
});
