import test from 'node:test';
import assert from 'node:assert/strict';

import { planCue, SOUND_KINDS, createSoundKit, setHidden } from '../src/scripts/games/sound.js';

/* ---------------- 音符序列 ---------------- */

test('每个事件都有音符，未知事件返回空数组', () => {
  for (const kind of SOUND_KINDS) {
    const notes = planCue(kind);
    assert.ok(Array.isArray(notes) && notes.length > 0, `${kind} 没有音符`);
  }
  assert.deepEqual(planCue('nope'), []);
  assert.deepEqual(planCue(''), []);
});

test('音符参数都在可播放范围内', () => {
  for (const kind of SOUND_KINDS) {
    for (const note of planCue(kind)) {
      assert.ok(note.at >= 0, `${kind} 的 at 为负`);
      assert.ok(note.dur > 0 && note.dur <= 1, `${kind} 的 dur 越界: ${note.dur}`);
      assert.ok(note.gain > 0 && note.gain <= 0.2, `${kind} 的 gain 越界: ${note.gain}`);
      assert.ok(!note.freq || (note.freq >= 60 && note.freq <= 2000), `${kind} 的频率越界: ${note.freq}`);
      assert.ok(!note.knock || note.knock > 0, `${kind} 的 knock 非法`);
      if (note.type) assert.ok(['sine', 'triangle', 'square', 'sawtooth'].includes(note.type));
    }
  }
});

test('同一事件内音符按时间递增，不会倒着排', () => {
  for (const kind of SOUND_KINDS) {
    const times = planCue(kind).map((n) => n.at);
    const sorted = [...times].sort((a, b) => a - b);
    assert.deepEqual(times, sorted, `${kind} 的音符时间没有递增`);
  }
});

test('落子只有一记敲击，吃子与易位各有两声', () => {
  assert.equal(planCue('place').length, 1);
  assert.equal(planCue('capture').length, 2, '落子 + 被提的子离开棋盘');
  assert.equal(planCue('castle').length, 2, '王和车先后落位');

  /* 第二声要比第一声更低，听感上才是「拿走」而不是「再放一颗」 */
  const [first, second] = planCue('capture');
  assert.ok(second.freq < first.freq);
  assert.ok(second.at > first.at);
});

test('落子与提子都带敲击层，将军是纯音', () => {
  assert.ok(planCue('place').every((n) => n.knock > 0));
  assert.ok(planCue('capture').every((n) => n.knock > 0));
  assert.ok(planCue('check').every((n) => !n.knock), '将军不该有敲击声');

  /* 将军两音上行，才像「提醒」而不是「又走了一步」 */
  const [a, b] = planCue('check');
  assert.ok(b.freq > a.freq);
});

test('升变是敲击加一段上行琶音', () => {
  const notes = planCue('promote');
  assert.ok(notes.length >= 4);
  assert.ok(notes[0].knock > 0, '第一声仍是落子');
  const arpeggio = notes.slice(1).map((n) => n.freq);
  assert.deepEqual(arpeggio, [...arpeggio].sort((a, b) => a - b), '琶音要上行');
});

test('终局音比落子长，和棋与胜利分开', () => {
  const longest = (kind) => Math.max(...planCue(kind).map((n) => n.dur));
  assert.ok(longest('win') > longest('place') * 3);
  assert.ok(longest('draw') > longest('place'));
  assert.notDeepEqual(planCue('win'), planCue('draw'));
});

/* ---------------- 图标显隐 ---------------- */

test('setHidden 直接改 attribute，SVG 元素才真的会隐藏', () => {
  /* 这里刻意不用 HTMLElement：SVG 元素没有 hidden IDL 属性，
   * 写 el.hidden 只是加一个 JS 字段，DOM 上的 attribute 不会变。 */
  const el = {
    attrs: new Set(),
    setAttribute(name) { this.attrs.add(name); },
    removeAttribute(name) { this.attrs.delete(name); },
  };

  setHidden(el, true);
  assert.ok(el.attrs.has('hidden'), '关闭时要真的写 hidden 属性');
  setHidden(el, false);
  assert.ok(!el.attrs.has('hidden'), '开启时要移除 hidden 属性');
  setHidden(null, true);
  assert.ok(true, '传 null 不能抛错');
});

/* ---------------- 开关与播放 ---------------- */

/** 够用的 AudioContext 替身：只统计建了几个、排了多少个音符。 */
function fakeWindow() {
  const store = new Map();
  const stats = { contexts: 0, oscillators: 0, buffers: 0 };

  class FakeNode {
    constructor() { this.gain = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }; }
    connect(next) { return next; }
    start() {}
    stop() {}
  }

  class FakeContext {
    constructor() {
      stats.contexts += 1;
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.destination = {};
    }
    createGain() { return new FakeNode(); }
    createOscillator() {
      stats.oscillators += 1;
      const node = new FakeNode();
      node.type = 'sine';
      node.frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      return node;
    }
    createBufferSource() {
      stats.buffers += 1;
      return Object.assign(new FakeNode(), { buffer: null });
    }
    createBiquadFilter() {
      const node = new FakeNode();
      node.type = 'lowpass';
      node.frequency = { value: 0 };
      node.Q = { value: 0 };
      return node;
    }
    createBuffer(channels, length, rate) {
      return { sampleRate: rate, getChannelData: () => new Float32Array(length) };
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; }
  }

  return {
    stats,
    store,
    win: {
      AudioContext: FakeContext,
      localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
      },
    },
  };
}

/** 临时装一个 window，跑完还原，避免污染其他用例。 */
function withWindow(run) {
  const fake = fakeWindow();
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const prev = globalThis.window;
  globalThis.window = fake.win;
  try {
    return run(fake);
  } finally {
    if (had) globalThis.window = prev;
    else delete globalThis.window;
  }
}

test('默认开启，关闭后写入本地存储', () => {
  withWindow(({ store }) => {
    const kit = createSoundKit({ storageKey: 'k' });
    assert.equal(kit.enabled, true);
    kit.setEnabled(false);
    assert.equal(kit.enabled, false);
    assert.equal(store.get('k'), '0');
    kit.toggle();
    assert.equal(kit.enabled, true);
    assert.equal(store.get('k'), '1');
  });
});

test('读回上次的开关状态', () => {
  withWindow(({ store }) => {
    store.set('k', '0');
    assert.equal(createSoundKit({ storageKey: 'k' }).enabled, false);
    store.set('k', '1');
    assert.equal(createSoundKit({ storageKey: 'k' }).enabled, true);
  });
});

test('关闭时既不建上下文也不排音符', () => {
  withWindow(({ stats }) => {
    const kit = createSoundKit({ storageKey: 'k' });
    kit.setEnabled(false);
    assert.equal(kit.play('place'), 0);
    assert.equal(stats.contexts, 0);
    assert.equal(stats.oscillators, 0);
  });
});

test('播放返回排程的音符数，上下文只建一次', () => {
  withWindow(({ stats }) => {
    const kit = createSoundKit({ storageKey: 'k' });
    assert.equal(kit.play('place'), 1);
    assert.equal(kit.play('capture'), 2);
    assert.equal(stats.contexts, 1, '两次播放要复用同一个上下文');
    assert.equal(stats.oscillators, 3);
  });
});

test('未知事件不会白建上下文', () => {
  withWindow(({ stats }) => {
    const kit = createSoundKit({ storageKey: 'k' });
    assert.equal(kit.play('nothing-here'), 0);
    assert.equal(stats.contexts, 0);
  });
});

test('delay 参数只延后排程，不改变音符数', () => {
  withWindow(({ stats }) => {
    const kit = createSoundKit({ storageKey: 'k' });
    assert.equal(kit.play('check', { delay: 0.3 }), 2);
    assert.equal(kit.play('check', { delay: -5 }), 2, '负数按 0 处理');
    assert.equal(stats.contexts, 1);
  });
});

test('浏览器没有 AudioContext 时安静退化', () => {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const prev = globalThis.window;
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
  try {
    const kit = createSoundKit();
    assert.equal(kit.play('place'), 0, '不支持 Web Audio 时不能抛错');
    assert.equal(kit.enabled, true, '开关状态仍然可用');
  } finally {
    if (had) globalThis.window = prev;
    else delete globalThis.window;
  }
});

test('没有 window 时（SSR 预渲染）也能安全构造', () => {
  const kit = createSoundKit({ storageKey: 'ssr' });
  assert.equal(kit.enabled, true);
  assert.equal(kit.play('place'), 0);
});
