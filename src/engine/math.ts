import * as THREE from 'three';

export type Rng = () => number;

export const clamp = (v: number, a: number, b: number): number =>
  Math.min(b, Math.max(a, v));

export const clamp01 = (v: number): number => clamp(v, 0, 1);

export const frac = (v: number): number => v - Math.floor(v);

export const easeInOutSine = (u: number): number =>
  0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));

export const easeOutCubic = (u: number): number =>
  1 - Math.pow(1 - clamp01(u), 3);

export const easeInOutCubic = (u: number): number => {
  const t = clamp01(u);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rr = (rng: Rng, a: number, b: number): number =>
  a + rng() * (b - a);

export const ri = (rng: Rng, a: number, b: number): number =>
  Math.floor(rr(rng, a, b + 1));

export function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function pickWeighted<T>(
  rng: Rng,
  items: readonly T[],
  weights: readonly number[],
): T {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += weights[i];
  let r = rng() * sum;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function shuffle<T>(rng: Rng, arr: readonly T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function vhash(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Adds organic handcrafted irregularity to a BufferGeometry while keeping
 * coincident vertices welded by hashing their rounded positions.
 */
export function weldJitter<T extends THREE.BufferGeometry>(
  geo: T,
  amt: number,
  seedOffset = 0,
): T {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const rx = Math.round(x * 1000) / 1000 + seedOffset;
    const ry = Math.round(y * 1000) / 1000 + seedOffset * 1.7;
    const rz = Math.round(z * 1000) / 1000 + seedOffset * 2.3;
    p.setXYZ(
      i,
      x + (vhash(rx, ry, rz) - 0.5) * amt,
      y + (vhash(ry, rz, rx) - 0.5) * amt,
      z + (vhash(rz, rx, ry) - 0.5) * amt,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

export function shadowed<T extends THREE.Object3D>(
  mesh: T,
  cast = true,
  recv = true,
): T {
  mesh.castShadow = cast;
  mesh.receiveShadow = recv;
  return mesh;
}

export function hexToCss(hex: number): string {
  return '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function disposeObjectTree(
  root: THREE.Object3D,
  sharedGeos: Set<THREE.BufferGeometry>,
  sharedMats: Set<THREE.Material>,
  sharedTex: Set<THREE.Texture>,
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      if (obj.geometry && !sharedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || sharedMats.has(m)) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && !sharedTex.has(std.map)) std.map.dispose();
        if (std.bumpMap && !sharedTex.has(std.bumpMap)) std.bumpMap.dispose();
        m.dispose();
      }
    }
  });
}
