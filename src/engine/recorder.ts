import {
  ArrayBufferTarget,
  FileSystemWritableFileStreamTarget,
  Muxer,
} from 'mp4-muxer';
import type { RecordingConfig, RecordingStatus } from '../types';
import { clamp, clamp01 } from './math';
import type { AquariumAudio } from './audio';

const REC_MAX = 600;

export function fmtClock(s: number): string {
  const sec = Math.max(0, Math.floor(s));
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, '0')}`;
}

export function fmtSize(b: number): string {
  if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
  if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

export function ytBitrate(w: number, fps: number): number {
  if (w >= 3840) return fps > 30 ? 68e6 : 45e6;
  if (w >= 2560) return fps > 30 ? 24e6 : 16e6;
  if (w >= 1920) return fps > 30 ? 12e6 : 8e6;
  return fps > 30 ? 7.5e6 : 5e6;
}

export function estimateRecordingText(cfg: RecordingConfig): string {
  const w = Number(cfg.resolution.split('x')[0]) || 1920;
  const dur = clamp(cfg.duration || 15, 3, REC_MAX);
  const bytes = (ytBitrate(w, cfg.fps) * dur) / 8;
  const disk = dur >= 60 && 'showSaveFilePicker' in window ? ' · salvo direto no disco' : '';
  return `≈ ${fmtSize(bytes)} · ${fmtClock(dur)} de vídeo${disk}`;
}

async function pickAvc(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  const codes = [
    'avc1.420034',
    'avc1.420033',
    'avc1.42002a',
    'avc1.420028',
    'avc1.42001f',
    'avc1.4d002a',
    'avc1.64002a',
  ];
  for (const codec of codes) {
    for (const format of ['avc', 'annexb'] as const) {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        avc: { format },
        latencyMode: 'quality',
        bitrateMode: 'variable',
      };
      try {
        const s = await VideoEncoder.isConfigSupported(cfg);
        if (s && s.supported) return s.config || cfg;
      } catch {
        // try next profile
      }
    }
  }
  return null;
}

function nalAnnexB(b: Uint8Array): Uint8Array[] {
  const u: Uint8Array[] = [];
  let i = 0;
  let start = -1;
  while (i < b.length - 3) {
    if (
      b[i] === 0 &&
      b[i + 1] === 0 &&
      (b[i + 2] === 1 || (b[i + 2] === 0 && b[i + 3] === 1))
    ) {
      const n = b[i + 2] === 1 ? 3 : 4;
      if (start >= 0) u.push(b.subarray(start, i));
      start = i + n;
      i += n;
    } else {
      i++;
    }
  }
  if (start >= 0 && start < b.length) u.push(b.subarray(start));
  return u;
}

function nalLength(b: Uint8Array): Uint8Array[] {
  const u: Uint8Array[] = [];
  let i = 0;
  while (i + 4 <= b.length) {
    const n = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    i += 4;
    if (n < 1 || i + n > b.length) return u;
    u.push(b.subarray(i, i + n));
    i += n;
  }
  return u;
}

function annexbToAvc(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const u = nalAnnexB(b);
  let total = 0;
  for (const x of u) total += 4 + x.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const x of u) {
    out[o++] = (x.length >>> 24) & 255;
    out[o++] = (x.length >>> 16) & 255;
    out[o++] = (x.length >>> 8) & 255;
    out[o++] = x.length & 255;
    out.set(x, o);
    o += x.length;
  }
  return out;
}

function buildAvcDesc(b: Uint8Array, w: number, h: number): VideoDecoderConfig | null {
  let u = nalAnnexB(b);
  if (!u.some((x) => (x[0] & 31) === 7)) u = nalLength(b);
  const sps = u.find((x) => (x[0] & 31) === 7);
  const pps = u.find((x) => (x[0] & 31) === 8);
  if (!sps || !pps || sps.length < 4) return null;
  const d = new Uint8Array(11 + sps.length + pps.length);
  let o = 0;
  d[o++] = 1;
  d[o++] = sps[1];
  d[o++] = sps[2];
  d[o++] = sps[3];
  d[o++] = 255;
  d[o++] = 225;
  d[o++] = (sps.length >> 8) & 255;
  d[o++] = sps.length & 255;
  d.set(sps, o);
  o += sps.length;
  d[o++] = 1;
  d[o++] = (pps.length >> 8) & 255;
  d[o++] = pps.length & 255;
  d.set(pps, o);
  const hx = (n: number) => n.toString(16).padStart(2, '0');
  return {
    codec: 'avc1.' + hx(sps[1]) + hx(sps[2]) + hx(sps[3]),
    description: d,
    codedWidth: w,
    codedHeight: h,
  };
}

const COLOR_709: VideoColorSpaceInit = {
  primaries: 'bt709',
  transfer: 'bt709',
  matrix: 'bt709',
  fullRange: false,
};

export interface RecorderHost {
  getCanvas: () => HTMLCanvasElement;
  enterRecordingViewport: (w: number, h: number) => void;
  exitRecordingViewport: () => void;
  onStatus: (status: RecordingStatus) => void;
  onToast: (msg: string) => void;
  ensureSoundOn: () => void;
}

export class VideoRecorder {
  private readonly host: RecorderHost;
  private readonly audio: AquariumAudio;

  active = false;
  finalizing = false;
  starting = false;

  private mode: 'webcodecs' | 'mediarecorder' | null = null;
  private stream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private muxer: Muxer<ArrayBufferTarget | FileSystemWritableFileStreamTarget> | null = null;
  private target: ArrayBufferTarget | FileSystemWritableFileStreamTarget | null = null;
  private videoEncoder: VideoEncoder | null = null;
  private audioEncoder: AudioEncoder | null = null;
  private audioNode: ScriptProcessorNode | null = null;
  private audioSilent: GainNode | null = null;
  private audioDest: MediaStreamAudioDestinationNode | null = null;
  private frameIndex = 0;
  private targetFrames = 0;
  private fps = 30;
  private width = 1920;
  private height = 1080;
  private duration = 15;
  private startTime = 0;
  private frameClock = 0;
  private stopTimer: number | null = null;
  private audioFrames = 0;
  private frameDurUs = 33333;
  private videoChunks = 0;
  private videoConfig: VideoDecoderConfig | null = null;
  private annexb = false;
  private codecString = '';
  private fileHandle: FileSystemFileHandle | null = null;
  private fileStream: FileSystemWritableFileStream | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private bytes = 0;
  private fileName = '';
  private failed = '';
  private lastUrl: string | null = null;
  private lastStatusEmit = 0;

  private status: RecordingStatus = {
    active: false,
    finalizing: false,
    starting: false,
    progress: 0,
    message: 'Escolha a resolução e a duração para gravar o passeio.',
    resultUrl: null,
    resultName: null,
    resultSize: 0,
    savedToDisk: false,
    error: null,
  };

  constructor(host: RecorderHost, audio: AquariumAudio) {
    this.host = host;
    this.audio = audio;
  }

  private emit(patch: Partial<RecordingStatus>, force = false): void {
    this.status = { ...this.status, ...patch };
    const now = performance.now();
    if (force || now - this.lastStatusEmit > 120) {
      this.lastStatusEmit = now;
      this.host.onStatus({ ...this.status });
    }
  }

  private async pickFile(
    name: string,
  ): Promise<{ handle: FileSystemFileHandle; stream: FileSystemWritableFileStream } | null> {
    const win = window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle>;
    };
    if (!win.showSaveFilePicker) return null;
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: name,
        types: [
          {
            description: 'Vídeo',
            accept: { 'video/mp4': ['.mp4'], 'video/webm': ['.webm'] },
          },
        ],
      });
      const stream = await handle.createWritable();
      return { handle, stream };
    } catch {
      return null;
    }
  }

  private videoMeta(
    meta: EncodedVideoChunkMetadata | undefined,
    data: Uint8Array,
  ): EncodedVideoChunkMetadata | undefined {
    let dc = meta?.decoderConfig?.description ? meta.decoderConfig : null;
    if (dc) {
      this.annexb = false;
    } else if (!this.videoConfig) {
      const built = buildAvcDesc(data, this.width, this.height);
      if (built) {
        this.annexb = true;
        dc = built;
      }
    } else if (this.annexb) {
      dc = this.videoConfig;
    }
    if (!dc) return undefined;
    this.videoConfig = {
      codec: dc.codec || this.codecString,
      description: dc.description,
      codedWidth: this.width,
      codedHeight: this.height,
      colorSpace: COLOR_709,
    };
    return { decoderConfig: this.videoConfig };
  }

  private onVideoChunk = (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void => {
    if (!this.muxer || this.failed) return;
    try {
      let data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const m = this.videoMeta(meta, data);
      if (this.annexb) data = annexbToAvc(data);
      const dur = Number.isFinite(chunk.duration) && (chunk.duration ?? 0) > 0
        ? chunk.duration!
        : this.frameDurUs;
      let ts = Number.isFinite(chunk.timestamp)
        ? chunk.timestamp
        : this.videoChunks * this.frameDurUs;
      if (!(ts >= 0)) ts = 0;
      this.muxer.addVideoChunkRaw(
        data,
        chunk.type === 'delta' ? 'delta' : 'key',
        Math.round(ts),
        Math.round(dur),
        m,
      );
      this.videoChunks++;
      this.bytes += data.byteLength;
    } catch (e) {
      this.failed = e instanceof Error ? e.message : 'erro ao montar o vídeo';
    }
  };

  private onAudioChunk = (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata): void => {
    if (!this.muxer || this.failed) return;
    try {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const sr = this.audio.ctx ? this.audio.ctx.sampleRate : 48000;
      const dur = Number.isFinite(chunk.duration) && (chunk.duration ?? 0) > 0
        ? chunk.duration!
        : Math.round((1024 * 1e6) / sr);
      let ts = Number.isFinite(chunk.timestamp) ? chunk.timestamp : 0;
      if (!(ts >= 0)) ts = 0;
      const m = meta?.decoderConfig?.description
        ? { decoderConfig: meta.decoderConfig }
        : undefined;
      this.muxer.addAudioChunkRaw(data, 'key', Math.round(ts), Math.round(dur), m);
      this.bytes += data.byteLength;
    } catch {
      // ignore occasional trailing audio chunk
    }
  };

  async start(cfg: RecordingConfig): Promise<void> {
    if (this.active || this.finalizing || this.starting) return;
    const parts = cfg.resolution.split('x');
    const w = Number(parts[0]) || 1920;
    const h = Number(parts[1]) || 1080;
    const fps = cfg.fps || 30;
    const duration = clamp(cfg.duration || 15, 3, REC_MAX);
    const format = cfg.format;
    const includeMusic = cfg.includeMusic;
    const name = `galeria-aquarios-${w}x${h}-${fps}fps.${format === 'mp4' ? 'mp4' : 'webm'}`;

    this.width = w;
    this.height = h;
    this.fps = fps;
    this.duration = duration;
    this.frameIndex = 0;
    this.targetFrames = Math.round(duration * fps);
    this.frameClock = 0;
    this.audioFrames = 0;
    this.chunks = [];
    this.stopTimer = null;
    this.starting = true;
    this.frameDurUs = Math.round(1e6 / fps);
    this.videoChunks = 0;
    this.videoConfig = null;
    this.annexb = false;
    this.codecString = '';
    this.fileHandle = null;
    this.fileStream = null;
    this.writeQueue = Promise.resolve();
    this.bytes = 0;
    this.fileName = name;
    this.failed = '';

    this.emit(
      {
        starting: true,
        active: false,
        finalizing: false,
        progress: 0,
        message: 'Preparando gravação…',
        error: null,
      },
      true,
    );

    if (includeMusic) {
      this.audio.unlock();
      this.host.ensureSoundOn();
    }

    if (duration >= 60) {
      const f = await this.pickFile(name);
      if (f) {
        this.fileHandle = f.handle;
        this.fileStream = f.stream;
      } else if ('showSaveFilePicker' in window) {
        this.host.onToast('Nenhuma pasta escolhida: o vídeo ficará na memória.');
      }
    }

    this.host.enterRecordingViewport(w, h);
    const bitrate = ytBitrate(w, fps);

    if (format === 'mp4' && 'VideoEncoder' in window && 'VideoFrame' in window) {
      try {
        const avcCfg = await pickAvc(w, h, fps, bitrate);
        if (avcCfg) {
          this.codecString = avcCfg.codec;
          let acfg: AudioEncoderConfig | null = null;
          if (
            includeMusic &&
            this.audio.ctx &&
            'AudioEncoder' in window &&
            'AudioData' in window
          ) {
            const ac: AudioEncoderConfig = {
              codec: 'mp4a.40.2',
              sampleRate: this.audio.ctx.sampleRate,
              numberOfChannels: 2,
              bitrate: 128000,
            };
            try {
              const s = await AudioEncoder.isConfigSupported(ac);
              if (s && s.supported) acfg = ac;
            } catch {
              // continue without AAC audio
            }
          }

          this.target = this.fileStream
            ? new FileSystemWritableFileStreamTarget(this.fileStream, { chunkSize: 1048576 })
            : new ArrayBufferTarget();

          this.muxer = new Muxer({
            target: this.target,
            video: { codec: 'avc', width: w, height: h, frameRate: fps },
            audio: acfg
              ? { codec: 'aac', numberOfChannels: 2, sampleRate: acfg.sampleRate! }
              : undefined,
            fastStart: this.fileStream || duration > 90 ? 'fragmented' : 'in-memory',
            firstTimestampBehavior: 'offset',
          });

          this.videoEncoder = new VideoEncoder({
            output: this.onVideoChunk,
            error: (e) => {
              this.failed = e.message || 'erro no codificador de vídeo';
            },
          });
          this.videoEncoder.configure(avcCfg);

          if (acfg && this.audio.ctx && this.audio.master) {
            this.audioEncoder = new AudioEncoder({
              output: this.onAudioChunk,
              error: () => {},
            });
            this.audioEncoder.configure(acfg);
            const node = this.audio.ctx.createScriptProcessor(2048, 2, 2);
            const silent = this.audio.ctx.createGain();
            silent.gain.value = 0;
            node.onaudioprocess = (ev) => {
              if (!this.active || !this.audioEncoder || this.audioEncoder.state === 'closed') return;
              const buf = ev.inputBuffer;
              const n = buf.length;
              const ch = Math.min(2, buf.numberOfChannels);
              const data = new Float32Array(n * ch);
              for (let c = 0; c < ch; c++) data.set(buf.getChannelData(c), c * n);
              try {
                const ad = new AudioData({
                  format: 'f32-planar',
                  sampleRate: buf.sampleRate,
                  numberOfFrames: n,
                  numberOfChannels: ch,
                  timestamp: Math.round((this.audioFrames * 1e6) / buf.sampleRate),
                  data,
                });
                this.audioFrames += n;
                this.audioEncoder.encode(ad);
                ad.close();
              } catch {
                // ignore frame drop
              }
            };
            this.audio.master.connect(node);
            node.connect(silent);
            silent.connect(this.audio.ctx.destination);
            this.audioNode = node;
            this.audioSilent = silent;
          }

          this.mode = 'webcodecs';
          this.active = true;
          this.starting = false;
          this.startTime = performance.now();
          this.emit(
            {
              active: true,
              starting: false,
              message: `REC MP4 ${w}×${h} · ${fps}fps${acfg ? ' · com música' : ' · sem áudio'}`,
            },
            true,
          );
          this.host.onToast('Gravando vídeo! Mantenha esta aba visível.');
          return;
        }
      } catch {
        // Fallback to MediaRecorder
      }
    }

    const canvas = this.host.getCanvas();
    if (!('MediaRecorder' in window) || typeof canvas.captureStream !== 'function') {
      this.failed = 'Este navegador não consegue gravar vídeo.';
      this.host.onToast(this.failed);
      this.emit({ error: this.failed, message: this.failed }, true);
      await this.cleanup();
      return;
    }

    const stream = canvas.captureStream(fps);
    this.stream = stream;
    if (includeMusic && this.audio.ctx && this.audio.master) {
      try {
        const d = this.audio.ctx.createMediaStreamDestination();
        this.audio.master.connect(d);
        this.audioDest = d;
        d.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch {
        // ignore audio capture failure
      }
    }

    const cands =
      format === 'mp4'
        ? [
            'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm',
          ]
        : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    let mime = '';
    for (const m of cands) {
      if (MediaRecorder.isTypeSupported(m)) {
        mime = m;
        break;
      }
    }
    const isMp4 = mime.includes('mp4');
    this.fileName = name.replace(/\.(mp4|webm)$/, isMp4 ? '.mp4' : '.webm');
    try {
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: mime || undefined,
        videoBitsPerSecond: bitrate,
        audioBitsPerSecond: 128000,
      });
    } catch {
      this.mediaRecorder = new MediaRecorder(stream);
    }

    this.mediaRecorder.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      this.bytes += e.data.size;
      if (this.fileStream) {
        const d = e.data;
        this.writeQueue = this.writeQueue.then(() => this.fileStream!.write(d)).catch(() => {});
      } else {
        this.chunks.push(e.data);
      }
    };
    this.mediaRecorder.onerror = () => {
      this.failed = 'erro no gravador do navegador';
    };
    this.mediaRecorder.onstop = () => {
      void this.finishMediaRecorder(isMp4);
    };

    this.mode = 'mediarecorder';
    this.active = true;
    this.starting = false;
    this.startTime = performance.now();
    this.mediaRecorder.start(1000);
    this.emit(
      {
        active: true,
        starting: false,
        message: `REC ${isMp4 ? 'MP4' : 'WebM'} ${w}×${h} · ${fps}fps`,
      },
      true,
    );
    this.host.onToast(`Gravando ${isMp4 ? 'MP4' : 'WebM'}! Mantenha esta aba visível.`);
    this.stopTimer = window.setTimeout(() => this.stop(), duration * 1000);
  }

  stop(): void {
    if (this.finalizing) return;
    if (this.starting) {
      this.failed = 'Gravação cancelada antes de começar.';
      void this.cleanup();
      return;
    }
    if (this.mode === 'webcodecs') {
      void this.finishWebCodecs();
      return;
    }
    if (this.mode === 'mediarecorder' && this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      if (this.stopTimer !== null) {
        window.clearTimeout(this.stopTimer);
        this.stopTimer = null;
      }
      this.active = false;
      this.emit({ active: false, finalizing: true, message: 'Finalizando vídeo…' }, true);
      try {
        this.mediaRecorder.stop();
      } catch {
        void this.cleanup();
      }
      return;
    }
    void this.cleanup();
  }

  private presentResult(url: string, name: string, size: number, disk: boolean): void {
    if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
    this.lastUrl = url;
    this.emit(
      {
        resultUrl: url,
        resultName: name,
        resultSize: size,
        savedToDisk: disk,
        message: `Pronto: ${name}`,
        progress: 1,
        error: null,
      },
      true,
    );
  }

  private async finishMediaRecorder(isMp4: boolean): Promise<void> {
    if (this.finalizing) return;
    this.finalizing = true;
    try {
      await this.writeQueue;
      if (this.fileStream && this.fileHandle) {
        await this.fileStream.close();
        this.fileStream = null;
        const file = await this.fileHandle.getFile();
        this.presentResult(URL.createObjectURL(file), this.fileName, file.size, true);
        this.host.onToast('Vídeo salvo no disco!');
      } else {
        const blob = new Blob(this.chunks, { type: isMp4 ? 'video/mp4' : 'video/webm' });
        const url = URL.createObjectURL(blob);
        this.presentResult(url, this.fileName, blob.size, false);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        this.host.onToast(isMp4 ? 'MP4 salvo!' : 'WebM salvo (MP4 não suportado aqui).');
      }
    } catch (e) {
      this.failed = e instanceof Error ? e.message : 'erro ao salvar';
      this.host.onToast('Não foi possível salvar o vídeo.');
      this.emit({ error: this.failed, message: `Falha: ${this.failed}` }, true);
    }
    await this.cleanup();
  }

  private async finishWebCodecs(): Promise<void> {
    if (this.finalizing) return;
    this.finalizing = true;
    this.active = false;
    this.emit(
      { active: false, finalizing: true, message: 'Finalizando MP4… aguarde alguns segundos.' },
      true,
    );
    try {
      if (this.audioNode && this.audio.master) {
        try {
          this.audio.master.disconnect(this.audioNode);
          this.audioNode.disconnect();
        } catch {
          // ignore
        }
        this.audioNode = null;
      }
      if (this.audioSilent) {
        try {
          this.audioSilent.disconnect();
        } catch {
          // ignore
        }
        this.audioSilent = null;
      }
      if (this.audioEncoder && this.audioEncoder.state !== 'closed') {
        try {
          await this.audioEncoder.flush();
        } catch {
          // ignore
        }
        try {
          this.audioEncoder.close();
        } catch {
          // ignore
        }
      }
      if (this.videoEncoder && this.videoEncoder.state !== 'closed') {
        await this.videoEncoder.flush();
        try {
          this.videoEncoder.close();
        } catch {
          // ignore
        }
      }
      if (this.failed) throw new Error(this.failed);
      if (this.videoChunks === 0) throw new Error('Nenhum quadro foi codificado.');
      if (!this.videoConfig) {
        throw new Error('O codificador não enviou os dados H.264. Use o formato WebM.');
      }
      this.muxer?.finalize();
      if (this.fileStream && this.fileHandle) {
        await this.fileStream.close();
        this.fileStream = null;
        const file = await this.fileHandle.getFile();
        this.presentResult(URL.createObjectURL(file), this.fileName, file.size, true);
        this.host.onToast('MP4 salvo no disco!');
      } else if (this.target instanceof ArrayBufferTarget) {
        const blob = new Blob([this.target.buffer], { type: 'video/mp4' });
        const url = URL.createObjectURL(blob);
        this.presentResult(url, this.fileName, blob.size, false);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        this.host.onToast('MP4 pronto para o YouTube!');
      }
    } catch (e) {
      this.failed = e instanceof Error ? e.message : 'erro ao finalizar';
      this.host.onToast(this.failed);
      this.emit(
        { error: this.failed, message: `Falha: ${this.failed} — tente WebM ou menor resolução.` },
        true,
      );
    }
    await this.cleanup();
  }

  private async cleanup(): Promise<void> {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioDest && this.audio.master) {
      try {
        this.audio.master.disconnect(this.audioDest);
      } catch {
        // ignore
      }
      this.audioDest = null;
    }
    if (this.audioNode && this.audio.master) {
      try {
        this.audio.master.disconnect(this.audioNode);
        this.audioNode.disconnect();
      } catch {
        // ignore
      }
      this.audioNode = null;
    }
    if (this.audioSilent) {
      try {
        this.audioSilent.disconnect();
      } catch {
        // ignore
      }
      this.audioSilent = null;
    }
    if (this.fileStream) {
      try {
        await this.writeQueue;
        await this.fileStream.close();
      } catch {
        // ignore
      }
      this.fileStream = null;
    }
    if (this.videoEncoder && this.videoEncoder.state !== 'closed') {
      try {
        this.videoEncoder.close();
      } catch {
        // ignore
      }
    }
    if (this.audioEncoder && this.audioEncoder.state !== 'closed') {
      try {
        this.audioEncoder.close();
      } catch {
        // ignore
      }
    }
    const hadError = Boolean(this.failed);
    this.active = false;
    this.finalizing = false;
    this.starting = false;
    this.mode = null;
    this.mediaRecorder = null;
    this.muxer = null;
    this.target = null;
    this.videoEncoder = null;
    this.audioEncoder = null;
    this.chunks = [];
    this.host.exitRecordingViewport();
    this.emit(
      {
        active: false,
        finalizing: false,
        starting: false,
        progress: hadError ? 0 : 1,
      },
      true,
    );
  }

  step(dt: number): void {
    if (!this.active) return;
    if (this.failed) {
      this.stop();
      return;
    }
    if (this.mode === 'webcodecs') {
      this.frameClock += dt;
      const iv = 1 / this.fps;
      let guard = 0;
      const canvas = this.host.getCanvas();
      while (this.frameClock >= iv && this.frameIndex < this.targetFrames && guard < 4) {
        const ts = Math.round((this.frameIndex * 1e6) / this.fps);
        try {
          if (
            this.videoEncoder &&
            this.videoEncoder.state === 'configured' &&
            this.videoEncoder.encodeQueueSize < 12
          ) {
            const frame = new VideoFrame(canvas, { timestamp: ts, duration: this.frameDurUs });
            this.videoEncoder.encode(frame, {
              keyFrame: this.frameIndex % (this.fps * 2) === 0,
            });
            frame.close();
            this.frameIndex++;
          }
        } catch {
          // skip frame if busy
        }
        this.frameClock -= iv;
        guard++;
      }
      if (this.frameClock > iv * 4) this.frameClock = iv * 4;
      this.emit({
        progress: clamp01(this.frameIndex / this.targetFrames),
        message: `MP4 ${this.width}×${this.height} · ${fmtClock(this.frameIndex / this.fps)} / ${fmtClock(this.duration)} · ${fmtSize(this.bytes)}`,
      });
      if (this.frameIndex >= this.targetFrames) {
        void this.finishWebCodecs();
      }
    } else if (this.mode === 'mediarecorder') {
      const el = (performance.now() - this.startTime) / 1000;
      this.emit({
        progress: clamp01(el / this.duration),
        message: `${this.width}×${this.height} · ${fmtClock(el)} / ${fmtClock(this.duration)} · ${fmtSize(this.bytes)}`,
      });
    }
  }

  dispose(): void {
    if (this.active || this.starting) this.stop();
    if (this.lastUrl) {
      URL.revokeObjectURL(this.lastUrl);
      this.lastUrl = null;
    }
  }
}
