import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src/player.js', import.meta.url), 'utf8');

function setup(mode, { intersectionSupported = true } = {}) {
  const calls = [];
  const callbacks = new Map();
  const consent = mode === 'manual' ? null : {
    addEventListener: (_, callback) => callbacks.set('consent', callback),
    closest: () => ({}),
  };
  const status = {};
  const output = { addEventListener: () => {} };
  const frame = {
    dataset: { pattern: { majority: 'c', full: 'd', manual: 'e' }[mode], mode },
    src: 'https://www.youtube.com/embed/TestOnly001?enablejsapi=1&origin=https%3A%2F%2Fexample.org',
    referrerPolicy: 'strict-origin-when-cross-origin',
    getAttribute: () => 'fullscreen',
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    addEventListener: (_, callback) => callbacks.set('load', callback),
  };
  const player = {
    state: -1,
    getPlayerState() { return this.state; },
    getCurrentTime: () => 0.17,
    mute: () => calls.push('mute'),
    isMuted: () => calls.includes('mute'),
    playVideo: () => calls.push('playVideo'),
  };
  const elements = {
    '#youtube': frame,
    '#diagnostics': output,
    '#status': status,
    '#autoplay-consent': consent,
    '#refresh-diagnostics': { addEventListener: () => {} },
  };
  const document = {
    visibilityState: 'visible',
    referrer: 'https://x.com/example/status/42',
    querySelector: (selector) => elements[selector],
    addEventListener: (event, callback) => callbacks.set(event, callback),
    createElement: () => ({ addEventListener: (event, callback) => callbacks.set('script-' + event, callback) }),
    head: { append: (element) => assert.equal(element.src, 'https://www.youtube.com/iframe_api') },
  };
  let intersection;
  let events;
  const IntersectionObserver = class {
    constructor(callback) { intersection = callback; }
    observe(target) { assert.equal(target, frame); }
    disconnect() {}
    takeRecords() { return []; }
  };
  const window = intersectionSupported ? { IntersectionObserver, top: {} } : { top: {} };
  runInNewContext(script, {
    Date, URL, window, document, IntersectionObserver,
    location: { origin: 'http://localhost:3000' },
    navigator: { userActivation: { isActive: false } },
    getComputedStyle: () => ({ visibility: 'visible' }),
    setTimeout: (callback) => callbacks.set('timeout', callback),
    clearTimeout: () => callbacks.delete('timeout'),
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
    calls, frame, output, player,
    intersection(ratio) { intersection([{ intersectionRatio: ratio }]); },
    ready() {
      window.onYouTubeIframeAPIReady();
      events.onReady({ target: player });
    },
    arm(enabled = true) {
      consent.checked = enabled;
      callbacks.get('consent')();
    },
    show(visible) {
      document.visibilityState = visible ? 'visible' : 'hidden';
      callbacks.get('visibilitychange')();
    },
    playing() {
      player.state = 1;
      events.onStateChange({ data: 1 });
    },
    blocked() { events.onAutoplayBlocked(); },
    error(code) { events.onError({ data: code }); },
    callback(name) { callbacks.get(name)(); },
  };
}

test('C requires consent, a visible document and just over 50% before one muted attempt', () => {
  const run = setup('majority');
  run.ready();
  run.intersection(1);
  assert.deepEqual(run.calls, []);
  run.arm();
  run.show(false);
  run.intersection(1);
  run.show(true);
  run.intersection(0.5);
  assert.deepEqual(run.calls, []);
  run.intersection(0.51);
  run.intersection(1);
  assert.deepEqual(run.calls, ['mute', 'playVideo']);
  run.playing();
  assert.match(run.output.value, /初回 PLAYING 到達 \(UTC\): \d{4}-/);
  assert.match(run.output.value, /onStateChange 再生中/);
  assert.match(run.output.value, /音声: ミュート/);
});

test('D waits for full visibility, and revoking consent cancels a pending trial', () => {
  const run = setup('full');
  run.ready();
  run.arm();
  run.intersection(0.99);
  run.arm(false);
  run.intersection(1);
  assert.deepEqual(run.calls, []);
  run.arm();
  run.intersection(1);
  assert.deepEqual(run.calls, ['mute', 'playVideo']);
});

test('E never requests playback and records current state, load and origin', () => {
  const run = setup('manual');
  run.ready();
  run.callback('load');
  run.intersection(1);
  run.playing();
  assert.deepEqual(run.calls, []);
  assert.match(run.output.value, /onReady/);
  assert.match(run.output.value, /iframe load/);
  assert.match(run.output.value, /動画位置: 0.17 秒/);
  assert.match(run.output.value, /document.referrer のオリジン: https:\/\/x.com\b/);
  assert.doesNotMatch(run.output.value, /status\/42/);
  assert.equal(new URL(run.frame.src).searchParams.get('origin'), 'http://localhost:3000');
});

test('block and errors are reported and the existing iframe is kept for manual use', () => {
  const run = setup('majority');
  run.ready();
  run.arm();
  run.intersection(1);
  const url = run.frame.src;
  run.blocked();
  run.intersection(1);
  assert.deepEqual(run.calls, ['mute', 'playVideo']);
  assert.equal(run.frame.src, url);
  assert.match(run.output.value, /自動再生が拒否/);
  assert.match(run.output.value, /onAutoplayBlocked/);
  for (const code of [101, 150, 153]) {
    run.error(code);
    assert.match(run.output.value, new RegExp(`onError ${code}`));
  }
});

test('no supported visibility and API failures are reported without scripted playback', () => {
  const noObserver = setup('full', { intersectionSupported: false });
  noObserver.ready();
  assert.match(noObserver.output.value, /可視率を取得できません/);

  const failedApi = setup('majority');
  failedApi.callback('timeout');
  assert.match(failedApi.output.value, /onReady 未観測/);
  failedApi.callback('script-error');
  assert.match(failedApi.output.value, /API script error/);
  assert.deepEqual(failedApi.calls, []);
});

test('does not mute or restart playback already underway', () => {
  const run = setup('majority');
  run.ready();
  run.arm();
  run.player.state = 3;
  run.intersection(1);
  assert.deepEqual(run.calls, []);
});
