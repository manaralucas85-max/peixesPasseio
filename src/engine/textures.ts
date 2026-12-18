import * as THREE from 'three';
import { clamp, mulberry32, pick, rr } from './math';
import type { BiomeDef } from './biomes';

export type WallArtTheme =
  | 'peixe'
  | 'sol'
  | 'barco'
  | 'polvo'
  | 'tartaruga'
  | 'caranguejo'
  | 'submarino'
  | 'tesouro'
  | 'estrela'
  | 'sereia'
  | 'ancora'
  | 'baleia'
  | 'cavalo'
  | 'aguaviva';

export const ALL_WALL_ART_THEMES: readonly WallArtTheme[] = [
  'peixe',
  'sol',
  'barco',
  'polvo',
  'tartaruga',
  'caranguejo',
  'submarino',
  'tesouro',
  'estrela',
  'sereia',
  'ancora',
  'baleia',
  'cavalo',
  'aguaviva',
];

interface RedrawEntry {
  tex: THREE.CanvasTexture;
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  canvas: HTMLCanvasElement;
}

export class TextureLibrary {
  readonly maxAniso: number;
  readonly sharedTextures = new Set<THREE.Texture>();
  private readonly sharedRedraws: RedrawEntry[] = [];
  private readonly dynamicRedraws = new Set<RedrawEntry>();

  readonly paintTex: THREE.CanvasTexture;
  readonly paintBump: THREE.CanvasTexture;
  readonly corrTex: THREE.CanvasTexture;
  readonly corrBump: THREE.CanvasTexture;
  readonly plasticBump: THREE.CanvasTexture;
  readonly clayBump: THREE.CanvasTexture;
  readonly evaBump: THREE.CanvasTexture;
  readonly sandTex: THREE.CanvasTexture;
  readonly sandBump: THREE.CanvasTexture;
  readonly woodTex: THREE.CanvasTexture;
  readonly wallTex: THREE.CanvasTexture;
  readonly tapeTex: THREE.CanvasTexture;
  readonly doodleTex: THREE.CanvasTexture;
  readonly contactTex: THREE.CanvasTexture;

  readonly wallArtMap = new Map<WallArtTheme, THREE.CanvasTexture>();
  private readonly biomePaperCache = new Map<
    string,
    { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }
  >();

  constructor(maxAniso: number) {
    this.maxAniso = maxAniso;
    const rng = mulberry32(20261112);

    this.paintTex = this.makeTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = '#f4f2ee';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 150; i++) {
          g.globalAlpha = rr(rng, 0.05, 0.16);
          g.fillStyle = rng() < 0.5 ? '#ffffff' : '#b9b4ac';
          const y = rng() * h;
          const len = rr(rng, 60, 300);
          const th = rr(rng, 3, 14);
          g.save();
          g.translate(rng() * w, y);
          g.rotate(rr(rng, -0.05, 0.05));
          g.fillRect(-len / 2, -th / 2, len, th);
          g.restore();
        }
        g.globalAlpha = 0.06;
        g.strokeStyle = '#7a746a';
        for (let x = 6; x < w; x += 15) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x + rr(rng, -2, 2), h);
          g.lineWidth = rr(rng, 1, 3);
          g.stroke();
        }
        g.globalAlpha = 1;
        this.speckle(rng, g, w, h, 260, ['#ffffff', '#a89f92', '#8d857a'], 0.05, 0.2, 0.5, 2.2);
        for (let i = 0; i < 12; i++) {
          g.globalAlpha = rr(rng, 0.08, 0.2);
          g.fillStyle = '#c8bfae';
          g.beginPath();
          g.ellipse(rng() * w, rng() * h, rr(rng, 6, 26), rr(rng, 3, 10), rng() * 3, 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      },
      { wrap: true, shared: true },
    );
    this.paintBump = this.bumpFrom(this.paintTex, 1.4, true);

    this.corrTex = this.makeTex(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = '#c9a06b';
        g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x++) {
          const s = 0.5 + 0.5 * Math.sin((x / 16) * Math.PI * 2);
          g.fillStyle = `rgba(${(90 + s * 120) | 0},${(60 + s * 95) | 0},${(30 + s * 60) | 0},.9)`;
          g.fillRect(x, 14, 1, h - 28);
        }
        g.fillStyle = '#b98f5c';
        g.fillRect(0, 0, w, 14);
        g.fillRect(0, h - 14, w, 14);
        g.fillStyle = 'rgba(70,45,20,.5)';
        g.fillRect(0, 13, w, 2);
        g.fillRect(0, h - 15, w, 2);
        this.speckle(rng, g, w, h, 160, ['#e0bd8a', '#8a6437', '#6e4d26'], 0.08, 0.25, 0.5, 1.6);
      },
      { wrap: true, shared: true },
    );
    this.corrBump = this.bumpFrom(this.corrTex, 1.6, true);

    this.plasticBump = this.makeTex(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 120; i++) {
          const x = rng() * w;
          const y = rng() * h;
          const s = rr(rng, 14, 60);
          g.globalAlpha = rr(rng, 0.1, 0.35);
          g.fillStyle = rng() < 0.5 ? '#cfcfcf' : '#3a3a3a';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + rr(rng, -s, s), y + rr(rng, -s, s));
          g.lineTo(x + rr(rng, -s, s), y + rr(rng, -s, s));
          g.closePath();
          g.fill();
        }
        g.globalAlpha = 0.6;
        g.lineWidth = 1.4;
        for (let i = 0; i < 40; i++) {
          g.strokeStyle = rng() < 0.5 ? '#ffffff' : '#2a2a2a';
          let x = rng() * w;
          let y = rng() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 3; k++) {
            x += rr(rng, -50, 50);
            y += rr(rng, -50, 50);
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      },
      { srgb: false, wrap: true, shared: true },
    );

    this.clayBump = this.makeTex(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        this.speckle(rng, g, w, h, 900, ['#8f8f8f', '#717171', '#969696'], 0.15, 0.4, 0.4, 1.4);
        g.globalAlpha = 0.14;
        g.strokeStyle = '#5c5c5c';
        g.lineWidth = 1.5;
        for (let i = 0; i < 7; i++) {
          const x = rng() * w;
          const y = rng() * h;
          for (let r = 3; r < 15; r += 3) {
            g.beginPath();
            g.ellipse(x, y, r * 1.3, r, rng(), 0, rr(rng, 3, 6));
            g.stroke();
          }
        }
        g.globalAlpha = 1;
      },
      { srgb: false, wrap: true, shared: true },
    );

    this.evaBump = this.makeTex(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        this.speckle(rng, g, w, h, 600, ['#8a8a8a', '#767676'], 0.2, 0.5, 0.4, 1);
      },
      { srgb: false, wrap: true, shared: true },
    );

    this.sandTex = this.makeTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = '#e8d9b8';
        g.fillRect(0, 0, w, h);
        this.speckle(
          rng,
          g,
          w,
          h,
          2400,
          ['#c9b183', '#f6ecd4', '#a98d5f', '#8f7a52', '#fff8e8'],
          0.25,
          0.7,
          0.5,
          1.8,
        );
        for (let i = 0; i < 10; i++) {
          g.globalAlpha = 0.08;
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.ellipse(rng() * w, rng() * h, rr(rng, 20, 60), rr(rng, 10, 30), rng() * 3, 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      },
      { wrap: true, repeat: [2, 1], shared: true },
    );
    this.sandBump = this.bumpFrom(this.sandTex, 1.5, true);

    this.woodTex = this.makeTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = '#c69a63';
        g.fillRect(0, 0, w, h);
        const plank = h / 4;
        for (let p = 0; p < 4; p++) {
          const y = p * plank;
          g.fillStyle = `rgba(${(140 + rr(rng, -20, 20)) | 0},${(95 + rr(rng, -15, 15)) | 0},${(50 + rr(rng, -10, 10)) | 0},.35)`;
          g.fillRect(0, y, w, plank);
          g.strokeStyle = 'rgba(80,50,20,.55)';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y);
          g.stroke();
          g.lineWidth = 1;
          for (let i = 0; i < 16; i++) {
            g.strokeStyle = `rgba(90,58,25,${rr(rng, 0.08, 0.25)})`;
            const yy = y + rng() * plank;
            g.beginPath();
            g.moveTo(0, yy);
            for (let x = 0; x <= w; x += 32) {
              g.lineTo(x, yy + Math.sin(x * 0.02 + i) * 3);
            }
            g.stroke();
          }
          for (let i = 0; i < 3; i++) {
            g.strokeStyle = 'rgba(70,42,15,.4)';
            g.beginPath();
            g.ellipse(rng() * w, y + rng() * plank, rr(rng, 4, 9), rr(rng, 2, 4), 0, 0, 7);
            g.stroke();
          }
        }
      },
      { wrap: true, repeat: [16, 4], shared: true },
    );

    this.wallTex = this.makeTex(
      512,
      512,
      (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#f9eed7');
        gr.addColorStop(1, '#ecd7b2');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        const lg = g.createRadialGradient(w * 0.5, h * 0.25, 10, w * 0.5, h * 0.25, w * 0.65);
        lg.addColorStop(0, 'rgba(255,250,235,.48)');
        lg.addColorStop(1, 'rgba(255,250,235,0)');
        g.fillStyle = lg;
        g.fillRect(0, 0, w, h);
        this.speckle(rng, g, w, h, 500, ['#e2cba2', '#fff6e2'], 0.05, 0.15, 0.5, 1.5);
      },
      { wrap: true, repeat: [5, 1], shared: true },
    );

    this.tapeTex = this.makeTex(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = '#e9dcc3';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) {
          g.globalAlpha = rr(rng, 0.06, 0.18);
          g.fillStyle = rng() < 0.5 ? '#fff6e0' : '#cdbd9c';
          g.fillRect(0, rng() * h, w, rr(rng, 1, 3));
        }
        g.globalAlpha = 1;
      },
      { shared: true },
    );

    this.doodleTex = this.makeTex(
      512,
      512,
      (g, w, h) => this.drawDoodles(g, w, h),
      { shared: true, redraw: true },
    );

    this.contactTex = this.makeTex(
      256,
      256,
      (g, w, h) => {
        const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
        gr.addColorStop(0, 'rgba(45,28,10,.48)');
        gr.addColorStop(0.7, 'rgba(45,28,10,.2)');
        gr.addColorStop(1, 'rgba(45,28,10,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      },
      { shared: true },
    );

    ALL_WALL_ART_THEMES.forEach((theme, idx) => {
      const tex = this.makeTex(
        256,
        256,
        (g, w, h) => this.drawChildArt(g, w, h, theme, idx + 17),
        { shared: true, redraw: true },
      );
      this.wallArtMap.set(theme, tex);
    });
  }

  getBiomePaper(biome: BiomeDef): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const cached = this.biomePaperCache.get(biome.id);
    if (cached) return cached;
    const rng = mulberry32(
      biome.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 1337),
    );
    const map = this.makeTex(
      512,
      512,
      (g, w, h) => {
        if (biome.paperTopTint) {
          const gr = g.createLinearGradient(0, 0, 0, h);
          gr.addColorStop(0, biome.paperTopTint);
          gr.addColorStop(0.45, biome.paperBase);
          gr.addColorStop(1, biome.paperDark);
          g.fillStyle = gr;
        } else {
          g.fillStyle = biome.paperBase;
        }
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 165; i++) {
          const x = rng() * w;
          const y = rng() * h;
          const s = rr(rng, 20, 90);
          g.globalAlpha = rr(rng, 0.06, 0.2);
          g.fillStyle = rng() < 0.5 ? biome.paperLight : biome.paperDark;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + rr(rng, -s, s), y + rr(rng, -s, s));
          g.lineTo(x + rr(rng, -s, s), y + rr(rng, -s, s));
          g.closePath();
          g.fill();
        }
        g.globalAlpha = 0.28;
        g.strokeStyle = biome.paperCrease;
        g.lineWidth = 1.2;
        for (let i = 0; i < 44; i++) {
          let x = rng() * w;
          let y = rng() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            x += rr(rng, -70, 70);
            y += rr(rng, -70, 70);
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalAlpha = 0.45;
        g.strokeStyle = biome.paperDark;
        for (let i = 0; i < 28; i++) {
          let x = rng() * w;
          let y = rng() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 3; k++) {
            x += rr(rng, -60, 60);
            y += rr(rng, -60, 60);
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
        this.speckle(
          rng,
          g,
          w,
          h,
          biome.paperStars ? 160 : 70,
          biome.paperStars ? ['#a8f5ff', '#ffffff', '#ffe89e', '#d6a8ff'] : ['#c9e0ff', '#ffffff'],
          biome.paperStars ? 0.25 : 0.1,
          biome.paperStars ? 0.85 : 0.35,
          0.6,
          biome.paperStars ? 2.6 : 1.8,
        );
      },
      { shared: true },
    );
    const bump = this.bumpFrom(map, 1.7, true);
    const entry = { map, bump };
    this.biomePaperCache.set(biome.id, entry);
    return entry;
  }

  createLabelTexture(
    title: string,
    creator: string,
    fishHex: string,
    seed: number,
  ): { tex: THREE.CanvasTexture; unregister: () => void } {
    const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
      const r2 = mulberry32(seed);
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#fffdf4';
      g.beginPath();
      g.moveTo(8, 14);
      for (let x = 8; x <= w - 8; x += 26) g.lineTo(x, 10 + rr(r2, -4, 4));
      g.lineTo(w - 6, h - 12);
      for (let x = w - 8; x >= 8; x -= 26) g.lineTo(x, h - 10 + rr(r2, -4, 4));
      g.closePath();
      g.fill();
      g.strokeStyle = '#d9c39a';
      g.lineWidth = 3;
      g.stroke();

      g.fillStyle = '#1c4fa1';
      const fontSize = title.length > 14 ? 58 : title.length > 11 ? 66 : 74;
      g.font = `700 ${fontSize}px "Patrick Hand","Comic Sans MS",cursive`;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillText(title, 30, h * 0.41);

      g.fillStyle = '#6f6252';
      g.font = '30px "Patrick Hand","Comic Sans MS",cursive';
      g.fillText('por ' + creator, 32, h * 0.78);

      g.fillStyle = fishHex;
      g.save();
      g.translate(w - 86, h * 0.46);
      g.beginPath();
      g.ellipse(0, 0, 32, 19, 0, 0, 7);
      g.fill();
      g.beginPath();
      g.moveTo(-28, 0);
      g.lineTo(-50, -15);
      g.lineTo(-50, 15);
      g.closePath();
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(13, -5, 6, 0, 7);
      g.fill();
      g.fillStyle = '#333';
      g.beginPath();
      g.arc(14, -5, 3, 0, 7);
      g.fill();
      g.restore();

      g.fillStyle = '#d94f3d';
      g.font = '32px "Patrick Hand",cursive';
      g.fillText('♥', w - 58, h * 0.8);
    };
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    draw(ctx, 512, 160);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    const entry: RedrawEntry = { tex, draw, canvas };
    this.dynamicRedraws.add(entry);
    return { tex, unregister: () => this.dynamicRedraws.delete(entry) };
  }

  createStickerTexture(
    fishCount: number,
    bg: string,
    border: string,
  ): { tex: THREE.CanvasTexture; unregister: () => void } {
    const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
      g.clearRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      g.fillStyle = bg;
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = w * 0.44 + Math.sin(i * 2.6) * 6;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = border;
      g.lineWidth = 5;
      g.stroke();
      g.fillStyle = '#1c4fa1';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '44px "Patrick Hand","Comic Sans MS",cursive';
      g.fillText(`${fishCount} peixinhos!`, 0, -10);
      g.font = '28px "Patrick Hand",cursive';
      g.fillStyle = '#2f6fd0';
      g.fillText('° o O ° o', 0, 34);
      g.restore();
    };
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    draw(canvas.getContext('2d')!, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    const entry: RedrawEntry = { tex, draw, canvas };
    this.dynamicRedraws.add(entry);
    return { tex, unregister: () => this.dynamicRedraws.delete(entry) };
  }

  redrawFonts(): void {
    for (const r of this.sharedRedraws) {
      r.draw(r.canvas.getContext('2d')!, r.canvas.width, r.canvas.height);
      r.tex.needsUpdate = true;
    }
    for (const r of this.dynamicRedraws) {
      r.draw(r.canvas.getContext('2d')!, r.canvas.width, r.canvas.height);
      r.tex.needsUpdate = true;
    }
  }

  private speckle(
    rng: () => number,
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    n: number,
    colors: string[],
    aMin: number,
    aMax: number,
    rMin: number,
    rMax: number,
  ): void {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = rr(rng, aMin, aMax);
      g.fillStyle = pick(rng, colors);
      const r = rr(rng, rMin, rMax);
      g.beginPath();
      g.arc(rng() * w, rng() * h, r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  private makeTex(
    w: number,
    h: number,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    opts: {
      srgb?: boolean;
      wrap?: boolean;
      repeat?: [number, number];
      redraw?: boolean;
      shared?: boolean;
    } = {},
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    const t = new THREE.CanvasTexture(c);
    if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.maxAniso;
    if (opts.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    if (opts.redraw) this.sharedRedraws.push({ tex: t, draw, canvas: c });
    if (opts.shared) this.sharedTextures.add(t);
    return t;
  }

  private bumpFrom(
    tex: THREE.CanvasTexture,
    strength = 1,
    shared = false,
  ): THREE.CanvasTexture {
    const c = tex.image as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    const d = g.getImageData(0, 0, c.width, c.height);
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const og = out.getContext('2d')!;
    const od = og.createImageData(c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const l = clamp(
        128 + (0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2] - 128) * strength,
        0,
        255,
      );
      od.data[i] = od.data[i + 1] = od.data[i + 2] = l;
      od.data[i + 3] = 255;
    }
    og.putImageData(od, 0, 0);
    const t = new THREE.CanvasTexture(out);
    t.anisotropy = this.maxAniso;
    t.wrapS = tex.wrapS;
    t.wrapT = tex.wrapT;
    t.repeat.copy(tex.repeat);
    if (shared) this.sharedTextures.add(t);
    return t;
  }

  private drawDoodles(g: CanvasRenderingContext2D, w: number, h: number): void {
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const crayon = (col: string, fn: () => void) => {
      g.strokeStyle = col;
      for (const o of [
        [0, 0, 0.9],
        [2, 1, 0.4],
      ]) {
        g.globalAlpha = o[2];
        g.lineWidth = 7;
        g.save();
        g.translate(o[0], o[1]);
        fn();
        g.restore();
      }
      g.globalAlpha = 1;
    };
    crayon('#fff8e8', () => {
      g.beginPath();
      g.ellipse(w * 0.32, h * 0.4, 86, 48, 0, 0, 7);
      g.stroke();
      g.beginPath();
      g.moveTo(w * 0.32 - 80, h * 0.4);
      g.lineTo(w * 0.32 - 130, h * 0.4 - 36);
      g.lineTo(w * 0.32 - 130, h * 0.4 + 36);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.arc(w * 0.32 + 40, h * 0.4 - 12, 7, 0, 7);
      g.stroke();
    });
    crayon('#ffe9a8', () => {
      for (const [bx, by, br] of [
        [w * 0.66, h * 0.24, 16],
        [w * 0.74, h * 0.4, 22],
        [w * 0.62, h * 0.58, 12],
      ]) {
        g.beginPath();
        g.arc(bx, by, br, 0, 7);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(w * 0.1, h * 0.78);
      for (let x = 0; x <= w * 0.8; x += 18) {
        g.lineTo(w * 0.1 + x, h * 0.78 + Math.sin(x * 0.12) * 10);
      }
      g.stroke();
    });
    crayon('#fff8e8', () => {
      const sx = w * 0.84;
      const sy = h * 0.72;
      g.beginPath();
      for (let i = 0; i <= 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 12 : 30;
        g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      g.closePath();
      g.stroke();
    });
    g.fillStyle = '#ffe9a8';
    g.globalAlpha = 0.9;
    g.font = '54px "Patrick Hand","Comic Sans MS",cursive';
    g.textAlign = 'left';
    g.save();
    g.translate(w * 0.12, h * 0.2);
    g.rotate(-0.08);
    g.fillText('o mar!', 0, 0);
    g.restore();
    g.globalAlpha = 1;
  }

  private drawChildArt(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: WallArtTheme,
    seed: number,
  ): void {
    const r2 = mulberry32(seed);
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fffdf4';
    g.fillRect(6, 6, w - 12, h - 12);
    g.strokeStyle = '#e2d2ae';
    g.lineWidth = 4;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const crayon = (col: string, fn: () => void, lw = 8) => {
      g.strokeStyle = col;
      g.fillStyle = col;
      g.lineWidth = lw;
      for (const o of [
        [0, 0, 0.9],
        [1.5, 1, 0.35],
      ]) {
        g.globalAlpha = o[2];
        g.save();
        g.translate(o[0], o[1]);
        fn();
        g.restore();
      }
      g.globalAlpha = 1;
    };
    const cx = w / 2;
    const cy = h / 2 - 6;

    if (theme === 'peixe') {
      crayon('#2f6fd0', () => {
        g.beginPath();
        g.ellipse(cx, cy, 54, 32, 0, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - 48, cy);
        g.lineTo(cx - 84, cy - 26);
        g.lineTo(cx - 84, cy + 26);
        g.closePath();
        g.stroke();
        g.beginPath();
        g.arc(cx + 24, cy - 8, 6, 0, 7);
        g.stroke();
      });
      crayon(
        '#ff8c1a',
        () => {
          g.beginPath();
          g.moveTo(cx - 10, cy - 28);
          g.lineTo(cx + 4, cy - 2);
          g.lineTo(cx - 14, cy + 26);
          g.stroke();
        },
        6,
      );
    } else if (theme === 'sol') {
      crayon('#ffb020', () => {
        g.beginPath();
        g.arc(cx, cy, 34, 0, 7);
        g.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
          g.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
          g.stroke();
        }
      });
    } else if (theme === 'barco') {
      crayon('#8a5527', () => {
        g.beginPath();
        g.moveTo(cx - 56, cy + 18);
        g.lineTo(cx + 56, cy + 18);
        g.lineTo(cx + 34, cy + 44);
        g.lineTo(cx - 34, cy + 44);
        g.closePath();
        g.stroke();
        g.beginPath();
        g.moveTo(cx, cy + 18);
        g.lineTo(cx, cy - 48);
        g.stroke();
      });
      crayon('#ff6a2a', () => {
        g.beginPath();
        g.moveTo(cx, cy - 48);
        g.lineTo(cx + 44, cy - 6);
        g.lineTo(cx, cy - 6);
        g.closePath();
        g.stroke();
      });
      crayon(
        '#2f6fd0',
        () => {
          g.beginPath();
          g.moveTo(20, cy + 58);
          for (let x = 0; x < w - 40; x += 14) {
            g.lineTo(20 + x, cy + 58 + Math.sin(x * 0.25) * 6);
          }
          g.stroke();
        },
        6,
      );
    } else if (theme === 'polvo') {
      crayon('#b06fe0', () => {
        g.beginPath();
        g.arc(cx, cy - 14, 36, Math.PI, 0);
        g.stroke();
        for (let i = 0; i < 5; i++) {
          const x = cx - 32 + i * 16;
          g.beginPath();
          g.moveTo(x, cy - 10);
          g.quadraticCurveTo(x + 8, cy + 30, x - 4, cy + 52);
          g.stroke();
        }
        g.beginPath();
        g.arc(cx - 12, cy - 20, 4, 0, 7);
        g.stroke();
        g.beginPath();
        g.arc(cx + 12, cy - 20, 4, 0, 7);
        g.stroke();
      });
    } else if (theme === 'tartaruga') {
      crayon(
        '#3fae4c',
        () => {
          g.beginPath();
          g.ellipse(cx, cy, 46, 32, 0, 0, 7);
          g.stroke();
          g.beginPath();
          g.arc(cx + 52, cy - 4, 12, 0, 7);
          g.stroke();
          for (const [dx, dy] of [
            [-30, 26],
            [30, 26],
            [-30, -26],
            [30, -26],
          ]) {
            g.beginPath();
            g.arc(cx + dx, cy + dy, 9, 0, 7);
            g.stroke();
          }
          g.beginPath();
          g.moveTo(cx - 20, cy - 10);
          g.lineTo(cx + 20, cy + 10);
          g.moveTo(cx + 20, cy - 10);
          g.lineTo(cx - 20, cy + 10);
          g.stroke();
        },
        6,
      );
    } else if (theme === 'caranguejo') {
      crayon('#ff6a2a', () => {
        g.beginPath();
        g.ellipse(cx, cy, 38, 26, 0, 0, 7);
        g.stroke();
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(cx + s * 52, cy - 18, 12, 0, 7);
          g.stroke();
          g.beginPath();
          g.moveTo(cx + s * 30, cy + 18);
          g.lineTo(cx + s * 52, cy + 40);
          g.stroke();
          g.beginPath();
          g.moveTo(cx + s * 10, cy + 24);
          g.lineTo(cx + s * 22, cy + 48);
          g.stroke();
        }
        g.beginPath();
        g.arc(cx - 10, cy - 6, 4, 0, 7);
        g.stroke();
        g.beginPath();
        g.arc(cx + 10, cy - 6, 4, 0, 7);
        g.stroke();
      });
    } else if (theme === 'submarino') {
      crayon('#ffd23f', () => {
        g.beginPath();
        g.ellipse(cx, cy, 58, 28, 0, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - 10, cy - 28);
        g.lineTo(cx - 10, cy - 48);
        g.lineTo(cx + 18, cy - 48);
        g.stroke();
        for (const dx of [-24, 0, 24]) {
          g.beginPath();
          g.arc(cx + dx, cy, 8, 0, 7);
          g.stroke();
        }
      });
      crayon(
        '#2f6fd0',
        () => {
          for (const [bx, by] of [
            [cx + 66, cy - 20],
            [cx + 78, cy - 36],
          ]) {
            g.beginPath();
            g.arc(bx, by, 7, 0, 7);
            g.stroke();
          }
        },
        6,
      );
    } else if (theme === 'tesouro') {
      crayon('#8a5527', () => {
        g.strokeRect(cx - 44, cy - 10, 88, 48);
        g.beginPath();
        g.moveTo(cx - 44, cy - 10);
        g.quadraticCurveTo(cx, cy - 44, cx + 44, cy - 10);
        g.stroke();
      });
      crayon(
        '#e9b23c',
        () => {
          g.beginPath();
          g.moveTo(cx, cy - 10);
          g.lineTo(cx, cy + 38);
          g.stroke();
          g.strokeRect(cx - 8, cy + 4, 16, 14);
        },
        6,
      );
      crayon(
        '#d94f3d',
        () => {
          g.beginPath();
          g.moveTo(cx - 60, cy - 40);
          g.lineTo(cx - 40, cy - 20);
          g.moveTo(cx - 40, cy - 40);
          g.lineTo(cx - 60, cy - 20);
          g.stroke();
        },
        6,
      );
    } else if (theme === 'estrela') {
      crayon('#ff8c42', () => {
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r3 = i % 2 ? 20 : 52;
          g.lineTo(cx + Math.cos(a) * r3, cy + Math.sin(a) * r3);
        }
        g.closePath();
        g.stroke();
        g.beginPath();
        g.arc(cx - 10, cy - 4, 3, 0, 7);
        g.stroke();
        g.beginPath();
        g.arc(cx + 10, cy - 4, 3, 0, 7);
        g.stroke();
      });
    } else if (theme === 'sereia') {
      crayon('#ff7fb0', () => {
        g.beginPath();
        g.arc(cx, cy - 34, 16, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx, cy - 18);
        g.quadraticCurveTo(cx + 18, cy + 8, cx, cy + 30);
        g.stroke();
        g.beginPath();
        g.moveTo(cx, cy + 30);
        g.quadraticCurveTo(cx - 24, cy + 44, cx - 34, cy + 60);
        g.moveTo(cx, cy + 30);
        g.quadraticCurveTo(cx + 24, cy + 44, cx + 34, cy + 60);
        g.stroke();
      });
      crayon(
        '#3fae4c',
        () => {
          g.beginPath();
          g.moveTo(cx - 34, cy + 60);
          g.lineTo(cx - 10, cy + 52);
          g.moveTo(cx + 34, cy + 60);
          g.lineTo(cx + 10, cy + 52);
          g.stroke();
        },
        6,
      );
    } else if (theme === 'ancora') {
      crayon('#1c4fa1', () => {
        g.beginPath();
        g.arc(cx, cy - 42, 12, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx, cy - 30);
        g.lineTo(cx, cy + 44);
        g.moveTo(cx - 26, cy - 14);
        g.lineTo(cx + 26, cy - 14);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - 44, cy + 16);
        g.quadraticCurveTo(cx, cy + 66, cx + 44, cy + 16);
        g.stroke();
      });
    } else if (theme === 'baleia') {
      crayon('#4da9e8', () => {
        g.beginPath();
        g.ellipse(cx - 6, cy + 6, 56, 32, 0, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx + 48, cy + 2);
        g.lineTo(cx + 78, cy - 22);
        g.lineTo(cx + 72, cy + 22);
        g.closePath();
        g.stroke();
        g.beginPath();
        g.arc(cx - 30, cy - 2, 5, 0, 7);
        g.stroke();
      });
      crayon(
        '#7fb4ff',
        () => {
          g.beginPath();
          g.moveTo(cx - 16, cy - 26);
          g.quadraticCurveTo(cx - 24, cy - 52, cx - 6, cy - 58);
          g.moveTo(cx - 16, cy - 26);
          g.quadraticCurveTo(cx - 4, cy - 50, cx + 14, cy - 54);
          g.stroke();
        },
        6,
      );
    } else if (theme === 'cavalo') {
      crayon('#ff9a3c', () => {
        g.beginPath();
        g.arc(cx, cy - 32, 16, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(cx + 14, cy - 32);
        g.lineTo(cx + 34, cy - 28);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - 4, cy - 16);
        g.bezierCurveTo(cx - 22, cy + 6, cx + 14, cy + 28, cx - 12, cy + 50);
        g.bezierCurveTo(cx - 24, cy + 56, cx - 30, cy + 44, cx - 18, cy + 38);
        g.stroke();
      });
    } else if (theme === 'aguaviva') {
      crayon('#c76dff', () => {
        g.beginPath();
        g.arc(cx, cy - 18, 38, Math.PI, 0);
        g.closePath();
        g.stroke();
        for (let i = -2; i <= 2; i++) {
          const x = cx + i * 14;
          g.beginPath();
          g.moveTo(x, cy - 16);
          g.quadraticCurveTo(x + (i % 2 ? 10 : -10), cy + 20, x, cy + 54);
          g.stroke();
        }
      });
    }

    g.fillStyle = '#6f6252';
    g.font = '26px "Patrick Hand","Comic Sans MS",cursive';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const names: Record<WallArtTheme, string> = {
      peixe: 'meu peixe',
      sol: 'sol do mar',
      barco: 'barquinho',
      polvo: 'polvo amigo',
      tartaruga: 'tartaruga',
      caranguejo: 'caranguejo',
      submarino: 'submarino',
      tesouro: 'tesouro!',
      estrela: 'estrela',
      sereia: 'sereia',
      ancora: 'âncora',
      baleia: 'baleia azul',
      cavalo: 'cavalinho',
      aguaviva: 'água-viva',
    };
    g.fillText(names[theme], cx, h - 20);
    g.fillStyle = 'rgba(231,211,174,.9)';
    g.save();
    g.translate(w / 2, 12);
    g.rotate((r2() - 0.5) * 0.2);
    g.fillRect(-30, -8, 60, 20);
    g.restore();
  }

  dispose(): void {
    for (const t of this.sharedTextures) t.dispose();
    this.sharedTextures.clear();
    this.biomePaperCache.clear();
    this.wallArtMap.clear();
  }
}

export class MaterialCache {
  private readonly clayMap = new Map<number, THREE.MeshStandardMaterial>();
  private readonly evaMap = new Map<number, THREE.MeshStandardMaterial>();
  readonly sharedMaterials = new Set<THREE.Material>();

  readonly corrMat: THREE.MeshStandardMaterial;
  readonly woodMat: THREE.MeshStandardMaterial;
  readonly wallMat: THREE.MeshStandardMaterial;
  readonly tapeMat: THREE.MeshStandardMaterial;
  readonly bubbleMat: THREE.MeshPhysicalMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly eyeWhiteMat: THREE.MeshStandardMaterial;
  readonly pupilMat: THREE.MeshStandardMaterial;
  readonly glintMat: THREE.MeshBasicMaterial;
  readonly doodleMat: THREE.MeshStandardMaterial;
  readonly contactMat: THREE.MeshBasicMaterial;
  readonly knotMat: THREE.MeshStandardMaterial;
  readonly wireMat: THREE.MeshStandardMaterial;
  readonly smileMat: THREE.MeshStandardMaterial;

  private readonly tex: TextureLibrary;

  constructor(tex: TextureLibrary) {
    this.tex = tex;
    const reg = <T extends THREE.Material>(m: T): T => {
      this.sharedMaterials.add(m);
      return m;
    };

    this.corrMat = reg(
      new THREE.MeshStandardMaterial({
        map: tex.corrTex,
        bumpMap: tex.corrBump,
        bumpScale: 0.03,
        roughness: 0.92,
      }),
    );
    this.woodMat = reg(new THREE.MeshStandardMaterial({ map: tex.woodTex, roughness: 0.8 }));
    this.wallMat = reg(new THREE.MeshStandardMaterial({ map: tex.wallTex, roughness: 1 }));
    this.tapeMat = reg(
      new THREE.MeshStandardMaterial({
        map: tex.tapeTex,
        transparent: true,
        opacity: 0.86,
        roughness: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.bubbleMat = reg(
      new THREE.MeshPhysicalMaterial({
        color: 0xd4ecff,
        roughness: 0.06,
        transparent: true,
        opacity: 0.56,
        clearcoat: 1,
        envMapIntensity: 1.5,
        depthWrite: false,
      }),
    );
    this.goldMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xe9b23c, roughness: 0.42, metalness: 0.38 }),
    );
    this.eyeWhiteMat = this.clay(0xfffdf5);
    this.pupilMat = reg(new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.35 }));
    this.glintMat = reg(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.doodleMat = reg(
      new THREE.MeshStandardMaterial({
        map: tex.doodleTex,
        transparent: true,
        roughness: 0.95,
        alphaTest: 0.03,
        depthWrite: false,
      }),
    );
    this.contactMat = reg(
      new THREE.MeshBasicMaterial({
        map: tex.contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.knotMat = reg(new THREE.MeshStandardMaterial({ color: 0xdde6ee, roughness: 0.4 }));
    this.wireMat = reg(new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.8 }));
    this.smileMat = this.clay(0xb23a48);
  }

  clay(color: number): THREE.MeshStandardMaterial {
    let m = this.clayMap.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.92,
        bumpMap: this.tex.clayBump,
        bumpScale: 0.032,
      });
      this.clayMap.set(color, m);
      this.sharedMaterials.add(m);
    }
    return m;
  }

  eva(color: number): THREE.MeshStandardMaterial {
    let m = this.evaMap.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.82,
        bumpMap: this.tex.evaBump,
        bumpScale: 0.024,
        side: THREE.DoubleSide,
      });
      this.evaMap.set(color, m);
      this.sharedMaterials.add(m);
    }
    return m;
  }

  dispose(): void {
    for (const m of this.sharedMaterials) m.dispose();
    this.sharedMaterials.clear();
    this.clayMap.clear();
    this.evaMap.clear();
  }
}
