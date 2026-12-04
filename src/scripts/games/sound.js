/* 棋类音效引擎（国际象棋 / 中国象棋共用）
 *
 * 三个取舍：
 * 1. 不打包任何音频文件。棋子落盘本质是短促的木质敲击，用 Web Audio 现场
 *    合成足够真实，还省掉素材版权、额外请求与缓存失效的问题。
 * 2. 「棋局事件 → 音符序列」抽成纯函数 planCue，单测能直接断言映射关系；
 *    发声部分只负责把音符排进 AudioContext 的时间轴。
 * 3. 所有音符在同一次用户手势里排程（用 ctx.currentTime 偏移，不用
 *    setTimeout），否则 iOS Safari 会把非手势时段的播放静音。
 */

/** 一次敲击的默认包络：4ms 起振，避免爆音。 */
const ATTACK = 0.004;
const FLOOR = 0.0001;

/**
 * 事件 → 音符序列。
 * 音符字段：at 相对起点秒数、freq 基音、dur 时长、gain 音量、
 * knock 噪声带通中心频率（有值表示叠一层敲击噪声）、type 波形。
 */
export function planCue(kind) {
  switch (kind) {
    /* 普通落子：一记干脆的敲击 */
    case 'place':
      return [{ at: 0, freq: 196, dur: 0.1, gain: 0.16, knock: 1500 }];

    /* 提子：落子 + 被提的子离开棋盘，第二声更低更闷 */
    case 'capture':
      return [
        { at: 0, freq: 208, dur: 0.09, gain: 0.17, knock: 1650 },
        { at: 0.088, freq: 148, dur: 0.15, gain: 0.14, knock: 950 },
      ];

    /* 王车易位：王和车先后落位 */
    case 'castle':
      return [
        { at: 0, freq: 196, dur: 0.09, gain: 0.15, knock: 1400 },
        { at: 0.118, freq: 196, dur: 0.1, gain: 0.13, knock: 1400 },
      ];

    /* 将军：不敲击，两个上行纯音，提示但不刺耳 */
    case 'check':
      return [
        { at: 0.02, freq: 784, dur: 0.13, gain: 0.09, type: 'triangle' },
        { at: 0.135, freq: 1046, dur: 0.2, gain: 0.09, type: 'triangle' },
      ];

    /* 升变：落子之后一段上行琶音 */
    case 'promote':
      return [
        { at: 0, freq: 190, dur: 0.09, gain: 0.15, knock: 1500 },
        { at: 0.07, freq: 659, dur: 0.11, gain: 0.09, type: 'sine' },
        { at: 0.15, freq: 784, dur: 0.11, gain: 0.09, type: 'sine' },
        { at: 0.23, freq: 988, dur: 0.26, gain: 0.1, type: 'sine' },
      ];

    /* 终局：大三和弦，慢慢收尾 */
    case 'win':
      return [
        { at: 0, freq: 523, dur: 0.55, gain: 0.085, type: 'sine' },
        { at: 0.02, freq: 659, dur: 0.55, gain: 0.075, type: 'sine' },
        { at: 0.04, freq: 784, dur: 0.6, gain: 0.07, type: 'sine' },
      ];

    /* 和棋：中性双音，不带胜负情绪 */
    case 'draw':
      return [
        { at: 0, freq: 392, dur: 0.3, gain: 0.075, type: 'sine' },
        { at: 0.16, freq: 392, dur: 0.34, gain: 0.06, type: 'sine' },
      ];

    /* 悔棋：两声下行，和落子区分开 */
    case 'undo':
      return [
        { at: 0, freq: 392, dur: 0.08, gain: 0.07, knock: 1100 },
        { at: 0.07, freq: 294, dur: 0.1, gain: 0.06, knock: 900 },
      ];

    /* 非法着法：低沉的短音，不吵但能听出来 */
    case 'invalid':
      return [{ at: 0, freq: 110, dur: 0.11, gain: 0.1, knock: 420 }];

    default:
      return [];
  }
}

/**
 * 切换图标的显隐。
 * SVG 元素没有 HTMLElement 的 hidden IDL 属性，直接写 el.hidden 只会加一个
 * JS 自有属性，DOM 上的 attribute 不会变，图标看起来就「切了但没反应」。
 * 所以这里一律走 setAttribute / removeAttribute。
 */
export function setHidden(el, hide) {
  if (!el) return;
  if (hide) el.setAttribute('hidden', '');
  else el.removeAttribute('hidden');
}

/** planCue 认识的全部事件名，测试与调用方共用一份清单。 */
export const SOUND_KINDS = Object.freeze([
  'place', 'capture', 'castle', 'check', 'promote', 'win', 'draw', 'undo', 'invalid',
]);

let noise = null;

/** 0.2 秒白噪声，整个会话复用一份，避免每次敲击都建 buffer。 */
function noiseBuffer(ctx) {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const length = Math.floor(ctx.sampleRate * 0.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    /* 轻微衰减的白噪声，尾部不会有明显的“咔” */
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 1.6;
  }
  noise = buffer;
  return buffer;
}

/** 把一个音符排进时间轴：噪声层负责“敲”，振荡器负责“响”。 */
function schedule(ctx, out, note, t0) {
  const t = t0 + (note.at || 0);
  const end = t + note.dur;

  const env = ctx.createGain();
  env.connect(out);
  env.gain.setValueAtTime(FLOOR, t);
  env.gain.exponentialRampToValueAtTime(Math.max(note.gain, FLOOR), t + ATTACK);
  env.gain.exponentialRampToValueAtTime(FLOOR, end);

  if (note.knock) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = note.knock;
    band.Q.value = 1.2;
    const wet = ctx.createGain();
    wet.gain.value = 0.85;
    src.connect(band).connect(wet).connect(env);
    src.start(t);
    src.stop(Math.min(end, t + 0.12));
  }

  if (note.freq) {
    const osc = ctx.createOscillator();
    osc.type = note.type || 'triangle';
    osc.frequency.setValueAtTime(note.freq, t);
    /* 下滑一点点，木头的“闷”就是这么来的 */
    osc.frequency.exponentialRampToValueAtTime(note.freq * 0.74, end);
    const level = ctx.createGain();
    level.gain.value = note.knock ? 0.5 : 1;
    osc.connect(level).connect(env);
    osc.start(t);
    osc.stop(end + 0.02);
  }
}

/**
 * 建一个音效控制器。
 * @param {{ storageKey?: string, defaultOn?: boolean, volume?: number }} options
 */
export function createSoundKit({ storageKey, defaultOn = true, volume = 0.85 } = {}) {
  let ctx = null;
  let master = null;
  let enabled = defaultOn;

  if (storageKey) {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === '0') enabled = false;
      else if (saved === '1') enabled = true;
    } catch { /* 隐私模式下读不到，用默认值 */ }
  }

  function persist() {
    if (!storageKey) return;
    try { window.localStorage.setItem(storageKey, enabled ? '1' : '0'); } catch { /* 忽略 */ }
  }

  function ensure() {
    if (!enabled) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return null;
    try { ctx = new Ctor(); } catch { ctx = null; }
    if (!ctx) return null;
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    get enabled() { return enabled; },

    setEnabled(next) {
      const value = Boolean(next);
      if (value === enabled) return enabled;
      enabled = value;
      persist();
      if (!value) this.stop();
      return enabled;
    },

    toggle() { return this.setEnabled(!enabled); },

    /** 在用户手势里提前唤醒，避免第一声被浏览器拦下。 */
    unlock() { ensure(); },

    /**
     * 播放一个事件。
     * @param {string} kind planCue 的键
     * @param {{ delay?: number }} options delay 秒，用来给将军、终局让位
     * @returns {number} 实际排程的音符数，0 表示没发声
     */
    play(kind, options = {}) {
      const notes = planCue(kind);
      if (!notes.length) return 0;
      const context = ensure();
      if (!context) return 0;
      const delay = Number(options.delay) > 0 ? Number(options.delay) : 0;
      const t0 = context.currentTime + 0.01 + delay;
      for (const note of notes) schedule(context, master, note, t0);
      return notes.length;
    },

    /** 挂起但要保留上下文，关掉开关时用。 */
    stop() {
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    },

    dispose() {
      if (ctx) { try { ctx.close(); } catch { /* 忽略 */ } }
      ctx = null;
      master = null;
    },
  };
}
