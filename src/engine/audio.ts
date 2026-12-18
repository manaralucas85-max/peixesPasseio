import type { MusicStyleDef } from '../types';

export const MUSIC_STYLES: readonly MusicStyleDef[] = [
  {
    name: 'Caixinha de música',
    bpm: 92,
    wave: 'triangle',
    attack: 0.008,
    decay: 1.3,
    gain: 0.5,
    echo: 0.29,
    melody: [76, 0, 73, 76, 81, 0, 78, 76, 73, 0, 71, 73, 76, 0, 69, 0],
    bass: null,
  },
  {
    name: 'Ninar da Lua',
    bpm: 60,
    wave: 'sine',
    attack: 0.08,
    decay: 2.2,
    gain: 0.42,
    echo: 0.45,
    melody: [69, 0, 72, 0, 76, 0, 72, 0, 69, 0, 67, 0, 64, 0, 60, 0],
    bass: [48, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0],
  },
  {
    name: 'Ciranda dos Peixes',
    bpm: 112,
    wave: 'triangle',
    attack: 0.006,
    decay: 0.55,
    gain: 0.46,
    echo: 0.22,
    perc: true,
    melody: [72, 74, 76, 79, 76, 74, 72, 0, 69, 71, 72, 74, 72, 71, 69, 0],
    bass: [48, 0, 55, 0, 45, 0, 52, 0, 43, 0, 50, 0, 48, 0, 55, 0],
  },
  {
    name: 'Ukulele de Papelão',
    bpm: 96,
    wave: 'triangle',
    attack: 0.004,
    decay: 0.38,
    gain: 0.44,
    echo: 0.18,
    pluck: true,
    melody: [60, 64, 67, 72, 67, 64, 60, 64, 65, 69, 72, 77, 72, 69, 65, 69],
    bass: [48, 0, 0, 0, 53, 0, 0, 0, 55, 0, 0, 0, 48, 0, 0, 0],
  },
  {
    name: 'Xilofone Arco-Íris',
    bpm: 104,
    wave: 'sine',
    attack: 0.004,
    decay: 0.65,
    gain: 0.46,
    echo: 0.25,
    harmonic: 3,
    melody: [72, 76, 79, 84, 79, 76, 72, 76, 74, 77, 81, 86, 81, 77, 74, 77],
    bass: null,
  },
  {
    name: 'Fundo do Mar Calmo',
    bpm: 52,
    wave: 'sine',
    attack: 0.35,
    decay: 3.0,
    gain: 0.38,
    echo: 0.55,
    melody: [64, 0, 0, 67, 0, 0, 71, 0, 0, 72, 0, 0, 67, 0, 0, 0],
    bass: [40, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0],
  },
  {
    name: 'Festa do Caranguejo',
    bpm: 124,
    wave: 'square',
    attack: 0.004,
    decay: 0.3,
    gain: 0.3,
    echo: 0.16,
    perc: true,
    melody: [67, 67, 0, 69, 71, 0, 74, 71, 69, 0, 67, 0, 64, 67, 69, 0],
    bass: [43, 0, 43, 0, 45, 0, 45, 0, 47, 0, 47, 0, 43, 0, 43, 0],
  },
  {
    name: 'Valsa das Bolhinhas',
    bpm: 84,
    wave: 'triangle',
    attack: 0.01,
    decay: 0.9,
    gain: 0.44,
    echo: 0.34,
    melody: [72, 0, 0, 76, 0, 0, 79, 0, 0, 77, 0, 0, 74, 0, 0, 71, 0, 0, 72, 0, 0],
    bass: [48, 0, 0, 55, 0, 0, 53, 0, 0, 50, 0, 0, 48, 0, 0, 55, 0, 0, 43, 0, 0],
  },
  {
    name: 'Tambor do Fundo do Mar',
    bpm: 100,
    wave: 'sine',
    attack: 0.006,
    decay: 0.5,
    gain: 0.4,
    echo: 0.2,
    perc: true,
    harmonic: 2,
    melody: [60, 0, 63, 0, 65, 0, 63, 0, 60, 0, 58, 0, 60, 0, 63, 0],
    bass: [36, 0, 36, 0, 41, 0, 41, 0, 38, 0, 38, 0, 36, 0, 36, 0],
  },
];

const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const styleStep = (st: MusicStyleDef) => 60 / st.bpm / 2;

export class AquariumAudio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delay: DelayNode | null = null;
  private noise: AudioBuffer | null = null;
  private nextTime = 0;
  private idx = 0;
  private timer: number | null = null;

  private soundEnabled = true;
  private musicStyle = 0;
  private musicVol = 0.78;
  private keepAliveDuringRecording = () => false;

  setRecordingGuard(fn: () => boolean): void {
    this.keepAliveDuringRecording = fn;
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  private musicNote(freq: number, when: number, st: MusicStyleDef): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.delay) return;
    const o = ctx.createOscillator();
    o.type = st.wave;
    o.frequency.value = freq;
    o.detune.value = (Math.random() - 0.5) * 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(st.gain, when + st.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + st.attack + st.decay);
    o.connect(g);
    g.connect(this.musicBus);
    if (st.echo) g.connect(this.delay);
    o.start(when);
    o.stop(when + st.attack + st.decay + 0.1);

    if (st.harmonic) {
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = freq * st.harmonic;
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0, when);
      g2.gain.linearRampToValueAtTime(st.gain * 0.18, when + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0001, when + st.decay * 0.7);
      o2.connect(g2);
      g2.connect(this.musicBus);
      o2.start(when);
      o2.stop(when + st.decay);
    }

    if (st.pluck && this.noise) {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2;
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.06, when);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.musicBus);
      n.start(when);
      n.stop(when + 0.06);
    }
  }

  private bassNote(freq: number, when: number, st: MusicStyleDef): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(st.gain * 0.35, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.5);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(when);
    o.stop(when + 0.6);
  }

  private percTick(when: number, accent: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.noise) return;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = accent ? 'lowpass' : 'highpass';
    bp.frequency.value = accent ? 300 : 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.12 : 0.05, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 0.12 : 0.04));
    n.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    n.start(when);
    n.stop(when + 0.15);

    if (accent) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(55, when + 0.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.1, when);
      og.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
      o.connect(og);
      og.connect(this.musicBus);
      o.start(when);
      o.stop(when + 0.13);
    }
  }

  init(): void {
    if (this.ctx) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.soundEnabled ? 0.16 : 0;
      this.master.connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVol;
      this.musicBus.connect(this.master);

      this.delay = ctx.createDelay(1);
      this.delay.delayTime.value = MUSIC_STYLES[this.musicStyle]?.echo ?? 0.29;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const wet = ctx.createGain();
      wet.gain.value = 0.2;
      this.delay.connect(fb);
      fb.connect(this.delay);
      this.delay.connect(wet);
      wet.connect(this.musicBus);

      this.noise = this.makeNoise(ctx);
      this.nextTime = ctx.currentTime + 0.15;

      this.timer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const st = MUSIC_STYLES[this.musicStyle] || MUSIC_STYLES[0];
        const step = styleStep(st);
        if (this.nextTime < this.ctx.currentTime) {
          this.nextTime = this.ctx.currentTime + 0.05;
        }
        while (this.nextTime < this.ctx.currentTime + 0.6) {
          const n = st.melody[this.idx % st.melody.length];
          if (n) this.musicNote(midiToFreq(n), this.nextTime, st);
          if (st.bass) {
            const bn = st.bass[this.idx % st.bass.length];
            if (bn) this.bassNote(midiToFreq(bn), this.nextTime, st);
          }
          if (st.perc && this.idx % 2 === 0) {
            this.percTick(this.nextTime, this.idx % 8 === 0);
          }
          this.nextTime += step;
          this.idx++;
        }
      }, 200);
    } catch {
      // AudioContext unavailable in restricted environment
    }
  }

  unlock(): void {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended' && this.soundEnabled) {
      this.ctx.resume().catch(() => {});
    }
  }

  setSound(enabled: boolean): void {
    this.soundEnabled = enabled;
    this.init();
    if (this.ctx && this.master) {
      if (enabled && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.master.gain.setTargetAtTime(enabled ? 0.16 : 0, this.ctx.currentTime, 0.05);
      if (enabled) this.nextTime = this.ctx.currentTime + 0.15;
    }
  }

  setMusicStyle(styleIndex: number): void {
    this.musicStyle = styleIndex;
    const st = MUSIC_STYLES[styleIndex] || MUSIC_STYLES[0];
    this.unlock();
    if (this.ctx && this.delay) {
      this.idx = 0;
      this.nextTime = this.ctx.currentTime + 0.05;
      this.delay.delayTime.setTargetAtTime(st.echo || 0.29, this.ctx.currentTime, 0.05);
    }
  }

  setMusicVolume(vol: number): void {
    this.musicVol = vol;
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05);
    }
  }

  pluck(freq: number, vol = 0.4): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.master || !this.delay) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.45);
  }

  chirp(up = true): void {
    this.pluck(up ? 523 : 392, 0.24);
    window.setTimeout(() => this.pluck(up ? 784 : 262, 0.18), 90);
  }

  handleVisibilityChange = (): void => {
    if (!this.ctx) return;
    if (document.hidden) {
      if (!this.keepAliveDuringRecording()) {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.soundEnabled) {
      this.ctx.resume().catch(() => {});
      this.nextTime = this.ctx.currentTime + 0.15;
    }
  };

  dispose(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
