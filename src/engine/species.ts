import * as THREE from 'three';
import type { SpeciesId } from '../types';
import { rr, shadowed, weldJitter, type Rng } from './math';
import type { MaterialCache } from './textures';

export interface SpeciesPalette {
  body: number;
  accent: number;
  fin: number;
  detail?: number;
}

export interface SpeciesMeta {
  id: SpeciesId;
  name: string;
  names: readonly string[];
  palettes: readonly SpeciesPalette[];
  baseScale: number;
  swayRange: [number, number];
  pullStyle: number;
}

export const ALL_SPECIES: readonly SpeciesMeta[] = [
  {
    id: 'clownfish',
    name: 'Peixe-Palhaço',
    names: ['Tangerina', 'Pipoca', 'Nemozinho', 'Laranjinha', 'Coruja', 'Pitanga'],
    palettes: [
      { body: 0xff6f24, accent: 0xfff8ee, fin: 0xff944d, detail: 0x2f251e },
      { body: 0xff5a36, accent: 0xfffdf7, fin: 0xff855e, detail: 0x382820 },
      { body: 0xff9f1c, accent: 0xfff8eb, fin: 0xffbf57, detail: 0x3a2a1d },
    ],
    baseScale: 0.92,
    swayRange: [0.06, 0.11],
    pullStyle: 1,
  },
  {
    id: 'angelfish',
    name: 'Peixe-Acará',
    names: ['Véu', 'Brisa', 'Estrela', 'Lírio', 'Pluma', 'Cristal'],
    palettes: [
      { body: 0xffd23f, accent: 0x2e2a36, fin: 0xffe485 },
      { body: 0xf4f0e8, accent: 0x2f6fd0, fin: 0x9ac6ff },
      { body: 0xffe5b4, accent: 0xe05a6d, fin: 0xffa6b2 },
      { body: 0xd9f2ec, accent: 0x1f8a85, fin: 0x7fd9d0 },
    ],
    baseScale: 1.0,
    swayRange: [0.05, 0.09],
    pullStyle: 3,
  },
  {
    id: 'pufferfish',
    name: 'Baiacu',
    names: ['Fofão', 'Bolota', 'Pompom', 'Pingo', 'Bambu', 'Bolinha'],
    palettes: [
      { body: 0xf7cf6d, accent: 0xfff3d1, fin: 0xe8a838, detail: 0xb87c24 },
      { body: 0x9ad483, accent: 0xf0fae6, fin: 0x6cb854, detail: 0x4b8736 },
      { body: 0xf5a9b8, accent: 0xfff0f3, fin: 0xe0788e, detail: 0xb55368 },
    ],
    baseScale: 0.88,
    swayRange: [0.04, 0.08],
    pullStyle: 0,
  },
  {
    id: 'tang',
    name: 'Peixe-Cirurgião',
    names: ['Céu', 'Safira', 'Azulão', 'Cometa', 'Vento', 'Marinho'],
    palettes: [
      { body: 0x2d7ef7, accent: 0x1e2547, fin: 0xffd23f },
      { body: 0x3ec4c7, accent: 0x184f5c, fin: 0xffe066 },
      { body: 0xffd23f, accent: 0xff9f1c, fin: 0xfff099 },
    ],
    baseScale: 0.96,
    swayRange: [0.1, 0.16],
    pullStyle: 2,
  },
  {
    id: 'butterflyfish',
    name: 'Peixe-Borboleta',
    names: ['Sol', 'Girassol', 'Mel', 'Canário', 'Aurora', 'Raio'],
    palettes: [
      { body: 0xffd43b, accent: 0x332c28, fin: 0xffa928, detail: 0xfff9db },
      { body: 0xfff2cc, accent: 0xff7b29, fin: 0xffb347, detail: 0x332c28 },
      { body: 0xffe066, accent: 0x2b6cb0, fin: 0x63b3ed, detail: 0x1f2937 },
    ],
    baseScale: 0.94,
    swayRange: [0.07, 0.12],
    pullStyle: 4,
  },
  {
    id: 'betta',
    name: 'Peixe-Betta',
    names: ['Ametista', 'Rubi', 'Seda', 'Rosinha', 'Veludo', 'Orquídea'],
    palettes: [
      { body: 0xff6fa8, accent: 0x8e4fd0, fin: 0xff94c2 },
      { body: 0x45b8d9, accent: 0x2549b8, fin: 0x7de2ff },
      { body: 0xd9385a, accent: 0x6b1d45, fin: 0xff6b8b },
      { body: 0x8f5ce6, accent: 0xff7fb0, fin: 0xc299ff },
    ],
    baseScale: 0.95,
    swayRange: [0.06, 0.1],
    pullStyle: 3,
  },
  {
    id: 'seahorse',
    name: 'Cavalo-Marinho',
    names: ['Pirueta', 'Cavalinho', 'Zé', 'Espiral', 'Soneca', 'Limão'],
    palettes: [
      { body: 0xffb347, accent: 0xffe0a3, fin: 0xff8533 },
      { body: 0x7ed35b, accent: 0xd9f7b5, fin: 0x49a637 },
      { body: 0xff85b3, accent: 0xffd6e7, fin: 0xe6538c },
      { body: 0x66c7e6, accent: 0xd1f4ff, fin: 0x359ec2 },
    ],
    baseScale: 0.92,
    swayRange: [0.04, 0.08],
    pullStyle: 0,
  },
  {
    id: 'anglerfish',
    name: 'Peixe-Lanterna',
    names: ['Farol', 'Pisca', 'Lua', 'Vagalume', 'Fagulha', 'Brilho'],
    palettes: [
      { body: 0x5c4b8a, accent: 0x9d86d4, fin: 0x45356e, detail: 0xfff08a },
      { body: 0x3d6e85, accent: 0x7ac2db, fin: 0x2c5063, detail: 0x99f6ff },
      { body: 0x7d3f6b, accent: 0xc47cb0, fin: 0x5e2c50, detail: 0xffe07d },
    ],
    baseScale: 0.92,
    swayRange: [0.04, 0.07],
    pullStyle: 3,
  },
  {
    id: 'jellyfish',
    name: 'Água-Viva',
    names: ['Nuvem', 'Geleia', 'Bailarina', 'Sino', 'Gotinha', 'Serena'],
    palettes: [
      { body: 0xff9ec7, accent: 0xffd6e8, fin: 0xe673a8 },
      { body: 0x8be9fd, accent: 0xd6f9ff, fin: 0x52c7e0 },
      { body: 0xc799ff, accent: 0xebd9ff, fin: 0x9f66e6 },
      { body: 0xffc785, accent: 0xfff0d6, fin: 0xf29f4b },
    ],
    baseScale: 0.95,
    swayRange: [0.07, 0.12],
    pullStyle: 1,
  },
  {
    id: 'manta',
    name: 'Arraia',
    names: ['Asa', 'Planador', 'Flecha', 'Ondinha', 'Nilo', 'Manto'],
    palettes: [
      { body: 0x4d73a8, accent: 0xd9e8ff, fin: 0x375682 },
      { body: 0x3c918e, accent: 0xd1f5f0, fin: 0x296b69 },
      { body: 0x6f5ba3, accent: 0xe8dfff, fin: 0x51407d },
    ],
    baseScale: 1.0,
    swayRange: [0.08, 0.14],
    pullStyle: 2,
  },
];

export const SPECIES_BY_ID: Record<SpeciesId, SpeciesMeta> = ALL_SPECIES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<SpeciesId, SpeciesMeta>,
);

export interface BuiltFishRig {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  topAttachY: number;
  tailPivot?: THREE.Object3D;
  fins: THREE.Object3D[];
  dorsal?: THREE.Object3D;
  wings?: [THREE.Object3D, THREE.Object3D];
  bell?: THREE.Object3D;
  tentacles?: THREE.Object3D[];
  lurePivot?: THREE.Object3D;
  lureMat?: THREE.MeshStandardMaterial;
}

function addEyes(
  parent: THREE.Object3D,
  mats: MaterialCache,
  ex: number,
  ey: number,
  ez: number,
  radius: number,
  blushColor: number,
): void {
  for (const side of [-1, 1]) {
    const ew = shadowed(new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), mats.eyeWhiteMat));
    ew.position.set(ex, ey, side * ez);
    parent.add(ew);
    const pp = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.5, 10, 8), mats.pupilMat);
    pp.position.set(ex + radius * 0.3, ey, side * (ez + radius * 0.62));
    parent.add(pp);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.18, 6, 6), mats.glintMat);
    gl.position.set(ex + radius * 0.45, ey + radius * 0.25, side * (ez + radius * 0.92));
    parent.add(gl);
    const blush = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.44, 8, 6),
      mats.clay(blushColor),
    );
    blush.scale.set(1, 0.7, 0.35);
    blush.position.set(ex - radius * 0.55, ey - radius * 1.35, side * (ez + radius * 0.18));
    parent.add(blush);
  }
}

function addSmile(
  parent: THREE.Object3D,
  mats: MaterialCache,
  x: number,
  y: number,
  z: number,
  size = 0.09,
): void {
  const geo = new THREE.TorusGeometry(size, size * 0.28, 6, 12, Math.PI * 0.9);
  geo.rotateZ(Math.PI);
  geo.rotateY(Math.PI / 2);
  const mouth = new THREE.Mesh(geo, mats.smileMat);
  mouth.position.set(x, y, z);
  parent.add(mouth);
}

function addPectoralFins(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  scale = 1,
): THREE.Object3D[] {
  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0);
  pShape.quadraticCurveTo(-0.3 * scale, 0.12 * scale, -0.34 * scale, -0.12 * scale);
  pShape.quadraticCurveTo(-0.15 * scale, -0.2 * scale, 0, 0);
  const pGeo = new THREE.ExtrudeGeometry(pShape, {
    depth: 0.055 * scale,
    bevelEnabled: true,
    bevelThickness: 0.014 * scale,
    bevelSize: 0.014 * scale,
    bevelSegments: 2,
  });
  pGeo.translate(0, 0, -0.0275 * scale);
  const fins: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(x, y, side * z);
    piv.rotation.y = side * 0.55;
    parent.add(piv);
    piv.add(shadowed(new THREE.Mesh(pGeo, mat)));
    fins.push(piv);
  }
  return fins;
}

function addThreadLoop(
  parent: THREE.Object3D,
  mat: THREE.Material,
  y: number,
  x = 0,
): void {
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.02, 7, 12), mat);
  loop.position.set(x, y - 0.05, 0);
  parent.add(loop);
}

function addSpots(
  parent: THREE.Object3D,
  rng: Rng,
  mat: THREE.Material,
  rx: number,
  ry: number,
  rz: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    let u = 0;
    let v = 0;
    let tries = 0;
    do {
      u = rr(rng, -0.6, 0.48);
      v = rr(rng, -0.46, 0.46);
      tries++;
    } while (u * u + v * v > 0.7 && tries < 8);
    const px = u * rx;
    const py = v * ry;
    const pz = side * rz * Math.sqrt(Math.max(0.08, 1 - u * u - v * v));
    const sp = new THREE.Mesh(new THREE.SphereGeometry(rr(rng, 0.05, 0.09), 8, 6), mat);
    sp.scale.set(1, 1, 0.38);
    sp.position.set(px, py, pz * 0.98);
    sp.lookAt(px * 2, py * 2, pz * 3);
    parent.add(sp);
  }
}

export function buildSpeciesMesh(
  speciesId: SpeciesId,
  pal: SpeciesPalette,
  rng: Rng,
  mats: MaterialCache,
): BuiltFishRig {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const bodyMat = mats.clay(pal.body);
  const accentMat = mats.clay(pal.accent);
  const finMat = mats.clay(pal.fin);
  const detailMat = mats.clay(pal.detail ?? pal.accent);
  const blushCol = pal.body === 0xff6fa8 || pal.body === 0xff85b3 ? 0xe04f87 : 0xff9aa8;
  const seed = rng() * 100;

  if (speciesId === 'clownfish') {
    const rx = 0.86;
    const ry = 0.56;
    const rz = 0.38;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.56, 22, 16), 0.028, seed), bodyMat),
    );
    body.scale.set(1.52, 1, 0.68);
    bodyRoot.add(body);

    for (const sx of [-0.46, -0.04, 0.38]) {
      const k = Math.sqrt(Math.max(0.08, 1 - (sx / rx) * (sx / rx)));
      const tGeo = new THREE.TorusGeometry(1, 0.095, 8, 22);
      tGeo.rotateY(Math.PI / 2);
      const st = shadowed(new THREE.Mesh(tGeo, accentMat));
      st.scale.set(1, ry * k * 1.03, rz * k * 1.06);
      st.position.x = sx;
      bodyRoot.add(st);
      if (sx === -0.04 || sx === 0.38) {
        const edge = new THREE.Mesh(tGeo, detailMat);
        edge.scale.set(0.35, ry * k * 1.045, rz * k * 1.075);
        edge.position.x = sx - 0.055;
        bodyRoot.add(edge);
      }
    }

    addEyes(bodyRoot, mats, rx * 0.58, ry * 0.28, rz * 0.72, 0.16, blushCol);
    addSmile(bodyRoot, mats, rx * 0.98, -0.07, 0, 0.085);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.bezierCurveTo(-0.22, 0.32, -0.5, 0.38, -0.54, 0.16);
    tailShape.quadraticCurveTo(-0.58, 0, -0.54, -0.16);
    tailShape.bezierCurveTo(-0.5, -0.38, -0.22, -0.32, 0, 0);
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.045);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.88, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    const dShape = new THREE.Shape();
    dShape.moveTo(-0.34, 0);
    dShape.quadraticCurveTo(-0.18, 0.36, 0, 0.18);
    dShape.quadraticCurveTo(0.18, 0.38, 0.32, 0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.04);
    const dorsal = shadowed(new THREE.Mesh(dGeo, finMat));
    dorsal.position.set(0, ry * 0.84, 0);
    bodyRoot.add(dorsal);

    const fins = addPectoralFins(bodyRoot, finMat, 0.1, -0.08, rz * 0.82, 0.95);
    const topAttachY = ry + 0.36;
    addThreadLoop(bodyRoot, finMat, topAttachY);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'angelfish') {
    const rx = 0.68;
    const ry = 0.72;
    const rz = 0.22;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.68, 22, 16), 0.022, seed), bodyMat),
    );
    body.scale.set(1.0, 1.06, 0.32);
    bodyRoot.add(body);

    for (const sx of [-0.34, 0.0, 0.32]) {
      const k = Math.sqrt(Math.max(0.08, 1 - (sx / rx) * (sx / rx)));
      const tGeo = new THREE.TorusGeometry(1, 0.075, 8, 22);
      tGeo.rotateY(Math.PI / 2);
      const st = shadowed(new THREE.Mesh(tGeo, accentMat));
      st.scale.set(1, ry * k * 1.03, rz * k * 1.15);
      st.position.x = sx;
      bodyRoot.add(st);
    }

    // Sweeping tall dorsal & anal veil fins
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.36, 0);
    dShape.quadraticCurveTo(-0.48, 0.85, -0.82, 1.18);
    dShape.quadraticCurveTo(-0.1, 0.68, 0.22, 0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.03);
    const dorsal = shadowed(new THREE.Mesh(dGeo, finMat));
    dorsal.position.set(0.02, ry * 0.76, 0);
    bodyRoot.add(dorsal);

    const aShape = new THREE.Shape();
    aShape.moveTo(-0.36, 0);
    aShape.quadraticCurveTo(-0.48, -0.82, -0.78, -1.12);
    aShape.quadraticCurveTo(-0.1, -0.62, 0.18, 0);
    aShape.closePath();
    const aGeo = new THREE.ExtrudeGeometry(aShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    aGeo.translate(0, 0, -0.03);
    const anal = shadowed(new THREE.Mesh(aGeo, finMat));
    anal.position.set(0.02, -ry * 0.76, 0);
    bodyRoot.add(anal);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.52, 0.36);
    tailShape.quadraticCurveTo(-0.32, 0, -0.52, -0.36);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.0275);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.88, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    addEyes(bodyRoot, mats, rx * 0.45, ry * 0.24, rz * 0.78, 0.145, blushCol);
    addSmile(bodyRoot, mats, rx * 0.96, -0.05, 0, 0.07);
    const fins = addPectoralFins(bodyRoot, accentMat, 0.1, -0.08, rz * 0.9, 0.78);
    const topAttachY = ry + 0.52;
    addThreadLoop(bodyRoot, finMat, topAttachY, -0.08);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'pufferfish') {
    const r = 0.62;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(r, 22, 18), 0.025, seed), bodyMat),
    );
    body.scale.set(1.06, 0.96, 0.96);
    bodyRoot.add(body);

    const belly = shadowed(
      new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.01, 20, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45),
        accentMat,
      ),
    );
    belly.scale.set(1.05, 0.96, 0.95);
    bodyRoot.add(belly);

    // Cute radial blunt clay spines
    const spineGeo = new THREE.ConeGeometry(0.065, 0.18, 6);
    spineGeo.translate(0, 0.07, 0);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 16);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);
      if (sx > 0.58 && Math.abs(sy) < 0.45) continue; // leave face clear
      dir.set(sx, sy, sz).normalize();
      const sp = shadowed(new THREE.Mesh(spineGeo, detailMat));
      sp.position.set(sx * r * 1.0, sy * r * 0.92, sz * r * 0.92);
      sp.quaternion.setFromUnitVectors(up, dir);
      bodyRoot.add(sp);
    }

    addEyes(bodyRoot, mats, r * 0.68, r * 0.28, r * 0.52, 0.19, blushCol);
    // Surprised tiny 'o' mouth
    const oMouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.028, 8, 14), mats.smileMat);
    oMouth.rotation.y = Math.PI / 2;
    oMouth.position.set(r * 1.04, -0.06, 0);
    bodyRoot.add(oMouth);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.34, 0.22);
    tailShape.quadraticCurveTo(-0.38, 0, -0.34, -0.22);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.03);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-r * 1.02, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    const dorsal = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 6), finMat));
    dorsal.scale.set(1.2, 1, 0.45);
    dorsal.position.set(-0.08, r * 0.96, 0);
    bodyRoot.add(dorsal);

    const fins = addPectoralFins(bodyRoot, finMat, 0.08, -0.06, r * 0.92, 0.78);
    const topAttachY = r + 0.24;
    addThreadLoop(bodyRoot, finMat, topAttachY, 0);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'tang') {
    const rx = 0.94;
    const ry = 0.52;
    const rz = 0.3;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.54, 22, 16), 0.024, seed), bodyMat),
    );
    body.scale.set(1.72, 0.96, 0.55);
    bodyRoot.add(body);

    // Sweeping dorsal saddle band
    const saddle = shadowed(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
        accentMat,
      ),
    );
    saddle.scale.set(1.52, 0.98, 0.57);
    saddle.position.set(-0.04, 0.02, 0);
    bodyRoot.add(saddle);

    // Sharp V-forked tail
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.56, 0.4);
    tailShape.lineTo(-0.34, 0);
    tailShape.lineTo(-0.56, -0.4);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.0375);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.88, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    const dShape = new THREE.Shape();
    dShape.moveTo(-0.52, 0);
    dShape.quadraticCurveTo(-0.12, 0.34, 0.34, 0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.03);
    const dorsal = shadowed(new THREE.Mesh(dGeo, finMat));
    dorsal.position.set(-0.04, ry * 0.86, 0);
    bodyRoot.add(dorsal);

    addEyes(bodyRoot, mats, rx * 0.56, ry * 0.24, rz * 0.72, 0.16, blushCol);
    addSmile(bodyRoot, mats, rx * 0.98, -0.06, 0, 0.08);
    const fins = addPectoralFins(bodyRoot, finMat, 0.16, -0.08, rz * 0.84, 0.88);
    const topAttachY = ry + 0.32;
    addThreadLoop(bodyRoot, finMat, topAttachY);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'butterflyfish') {
    const rx = 0.74;
    const ry = 0.62;
    const rz = 0.24;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.62, 22, 16), 0.022, seed), bodyMat),
    );
    body.scale.set(1.2, 1.0, 0.38);
    bodyRoot.add(body);

    // Cute elongated snout
    const snout = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 10), detailMat));
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(rx * 1.02, -0.02, 0);
    bodyRoot.add(snout);

    // Dark vertical eye-mask bar
    const k = Math.sqrt(Math.max(0.1, 1 - 0.5 * 0.5));
    const maskGeo = new THREE.TorusGeometry(1, 0.08, 8, 20);
    maskGeo.rotateY(Math.PI / 2);
    const mask = shadowed(new THREE.Mesh(maskGeo, accentMat));
    mask.scale.set(1, ry * k * 1.04, rz * k * 1.12);
    mask.position.x = 0.36;
    bodyRoot.add(mask);

    // Ringed eyespot near the back on both sides
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), detailMat);
      ring.scale.set(1, 1, 0.3);
      ring.position.set(-0.36, 0.22, side * rz * 0.85);
      bodyRoot.add(ring);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), accentMat);
      dot.scale.set(1, 1, 0.35);
      dot.position.set(-0.36, 0.22, side * rz * 0.96);
      bodyRoot.add(dot);
    }

    const dShape = new THREE.Shape();
    dShape.moveTo(-0.46, 0);
    dShape.quadraticCurveTo(-0.56, 0.48, -0.22, 0.44);
    dShape.quadraticCurveTo(0.1, 0.36, 0.34, 0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.03);
    const dorsal = shadowed(new THREE.Mesh(dGeo, finMat));
    dorsal.position.set(-0.05, ry * 0.84, 0);
    bodyRoot.add(dorsal);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.bezierCurveTo(-0.2, 0.28, -0.4, 0.34, -0.44, 0);
    tailShape.bezierCurveTo(-0.4, -0.34, -0.2, -0.28, 0, 0);
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.03);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.92, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    addEyes(bodyRoot, mats, rx * 0.5, ry * 0.22, rz * 0.84, 0.14, blushCol);
    const fins = addPectoralFins(bodyRoot, finMat, 0.14, -0.1, rz * 0.88, 0.82);
    const topAttachY = ry + 0.42;
    addThreadLoop(bodyRoot, finMat, topAttachY);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'betta') {
    const rx = 0.78;
    const ry = 0.42;
    const rz = 0.28;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.46, 20, 14), 0.022, seed), bodyMat),
    );
    body.scale.set(1.7, 0.92, 0.6);
    bodyRoot.add(body);

    addSpots(bodyRoot, rng, accentMat, rx, ry, rz, 6);

    // Huge half-moon ruffled veil tail
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.bezierCurveTo(-0.22, 0.56, -0.68, 0.78, -0.92, 0.44);
    tailShape.quadraticCurveTo(-0.78, 0.22, -0.96, 0);
    tailShape.quadraticCurveTo(-0.78, -0.22, -0.92, -0.44);
    tailShape.bezierCurveTo(-0.68, -0.78, -0.22, -0.56, 0, 0);
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.03);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.78, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    // Flowing crown dorsal
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.5, 0);
    dShape.quadraticCurveTo(-0.64, 0.58, -0.28, 0.48);
    dShape.quadraticCurveTo(-0.08, 0.64, 0.1, 0.42);
    dShape.quadraticCurveTo(0.28, 0.26, 0.3, 0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.0275);
    const dorsal = shadowed(new THREE.Mesh(dGeo, accentMat));
    dorsal.position.set(-0.08, ry * 0.78, 0);
    bodyRoot.add(dorsal);

    // Sweeping lower curtain fin
    const vShape = new THREE.Shape();
    vShape.moveTo(-0.48, 0);
    vShape.quadraticCurveTo(-0.62, -0.56, -0.18, -0.48);
    vShape.quadraticCurveTo(0.16, -0.34, 0.28, 0);
    vShape.closePath();
    const vGeo = new THREE.ExtrudeGeometry(vShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    vGeo.translate(0, 0, -0.0275);
    const ventral = shadowed(new THREE.Mesh(vGeo, accentMat));
    ventral.position.set(-0.1, -ry * 0.76, 0);
    bodyRoot.add(ventral);

    addEyes(bodyRoot, mats, rx * 0.58, ry * 0.26, rz * 0.72, 0.15, blushCol);
    addSmile(bodyRoot, mats, rx * 0.96, -0.05, 0, 0.075);
    const fins = addPectoralFins(bodyRoot, finMat, 0.18, -0.08, rz * 0.84, 1.0);
    const topAttachY = ry + 0.54;
    addThreadLoop(bodyRoot, accentMat, topAttachY, -0.06);
    return { group, bodyRoot, topAttachY, tailPivot, fins, dorsal };
  }

  if (speciesId === 'seahorse') {
    // Upright S-curved TubeGeometry body with curled tail
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 0.62, 0),
      new THREE.Vector3(-0.08, 0.34, 0),
      new THREE.Vector3(0.14, 0.02, 0),
      new THREE.Vector3(0.02, -0.38, 0),
      new THREE.Vector3(-0.16, -0.68, 0),
      new THREE.Vector3(0.04, -0.82, 0),
      new THREE.Vector3(0.18, -0.68, 0),
      new THREE.Vector3(0.08, -0.58, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 26, 0.17, 10, false);
    const pos = tubeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / 11);
      const t = ring / 26;
      const center = curve.getPointAt(t);
      // Taper gently toward the curled tail, fuller at the belly (t ~ 0.32)
      const bellyBoost = 1 + 0.55 * Math.exp(-Math.pow((t - 0.32) / 0.18, 2));
      const tailTaper = t > 0.45 ? Math.max(0.28, 1 - (t - 0.45) * 1.35) : 1;
      const factor = bellyBoost * tailTaper;
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * factor,
        center.y + (pos.getY(i) - center.y) * factor,
        center.z + (pos.getZ(i) - center.z) * factor * 0.85,
      );
    }
    tubeGeo.computeVertexNormals();
    bodyRoot.add(shadowed(new THREE.Mesh(tubeGeo, bodyMat)));

    // Head sphere
    const head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), bodyMat));
    head.position.set(0.12, 0.72, 0);
    bodyRoot.add(head);

    // Tubular snout
    const snout = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.36, 10), accentMat));
    snout.rotation.z = -Math.PI / 2 - 0.15;
    snout.position.set(0.42, 0.66, 0);
    bodyRoot.add(snout);

    // Tiny spiky crown coronet
    for (let i = 0; i < 3; i++) {
      const spike = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), finMat));
      spike.position.set(0.0 + i * 0.09, 0.98 + (i === 1 ? 0.04 : 0), 0);
      spike.rotation.z = (1 - i) * 0.32;
      bodyRoot.add(spike);
    }

    // Belly ridges
    for (let i = 0; i < 3; i++) {
      const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), accentMat);
      ridge.scale.set(0.7, 0.45, 1.3);
      ridge.position.set(0.32 - i * 0.04, 0.12 - i * 0.16, 0);
      bodyRoot.add(ridge);
    }

    // Tiny fast-fluttering dorsal fin on the back
    const dShape = new THREE.Shape();
    dShape.moveTo(0, 0.16);
    dShape.quadraticCurveTo(-0.26, 0.24, -0.28, 0);
    dShape.quadraticCurveTo(-0.24, -0.22, 0, -0.14);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    dGeo.translate(0, 0, -0.02);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.1, 0.08, 0);
    tailPivot.add(shadowed(new THREE.Mesh(dGeo, finMat)));
    bodyRoot.add(tailPivot);

    addEyes(bodyRoot, mats, 0.22, 0.78, 0.19, 0.1, blushCol);
    const fins: THREE.Object3D[] = [];
    const topAttachY = 1.08;
    addThreadLoop(bodyRoot, finMat, topAttachY, 0.09);
    return { group, bodyRoot, topAttachY, tailPivot, fins };
  }

  if (speciesId === 'anglerfish') {
    const rx = 0.78;
    const ry = 0.58;
    const rz = 0.5;
    const body = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.6, 20, 16), 0.032, seed), bodyMat),
    );
    body.scale.set(1.3, 0.96, 0.84);
    bodyRoot.add(body);

    addSpots(bodyRoot, rng, accentMat, rx, ry, rz, 5);

    // Cheerful cute underbite jaw + 3 rounded clay teeth
    const jaw = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), accentMat));
    jaw.scale.set(1.0, 0.42, 0.95);
    jaw.position.set(rx * 0.68, -ry * 0.34, 0);
    bodyRoot.add(jaw);

    for (const tz of [-0.14, 0, 0.14]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), mats.eyeWhiteMat);
      tooth.position.set(rx * 0.92 - Math.abs(tz) * 0.35, -ry * 0.16, tz);
      tooth.rotation.z = -0.2;
      bodyRoot.add(tooth);
    }

    // Curved fishing-rod esca lure + glowing emissive bulb
    const lurePivot = new THREE.Group();
    lurePivot.position.set(rx * 0.25, ry * 0.82, 0);
    bodyRoot.add(lurePivot);

    const rodCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.28, 0.52, 0),
      new THREE.Vector3(0.76, 0.46, 0),
      new THREE.Vector3(0.92, 0.18, 0),
    ]);
    lurePivot.add(new THREE.Mesh(new THREE.TubeGeometry(rodCurve, 14, 0.025, 6, false), accentMat));

    const lureMat = new THREE.MeshStandardMaterial({
      color: pal.detail ?? 0xfff08a,
      emissive: pal.detail ?? 0xffe066,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lureMat);
    bulb.position.set(0.92, 0.14, 0);
    lurePivot.add(bulb);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.44, 0.32);
    tailShape.quadraticCurveTo(-0.34, 0, -0.44, -0.32);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.04);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-rx * 0.9, 0, 0);
    tailPivot.add(shadowed(new THREE.Mesh(tailGeo, finMat)));
    bodyRoot.add(tailPivot);

    addEyes(bodyRoot, mats, rx * 0.54, ry * 0.32, rz * 0.68, 0.17, 0xff9ec7);
    const fins = addPectoralFins(bodyRoot, finMat, 0.05, -0.1, rz * 0.88, 0.9);
    const topAttachY = ry + 0.3;
    addThreadLoop(bodyRoot, accentMat, topAttachY, -0.08);
    return { group, bodyRoot, topAttachY, tailPivot, fins, lurePivot, lureMat };
  }

  if (speciesId === 'jellyfish') {
    // Scalloped dome bell via LatheGeometry
    const pts = [
      new THREE.Vector2(0.0, 0.52),
      new THREE.Vector2(0.24, 0.48),
      new THREE.Vector2(0.46, 0.32),
      new THREE.Vector2(0.56, 0.08),
      new THREE.Vector2(0.6, -0.06),
      new THREE.Vector2(0.52, -0.12),
    ];
    const bellGeo = new THREE.LatheGeometry(pts, 20);
    const bPos = bellGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const y = bPos.getY(i);
      if (y < 0) {
        const a = Math.atan2(bPos.getZ(i), bPos.getX(i));
        bPos.setY(i, y + Math.sin(a * 8) * 0.045);
      }
    }
    bellGeo.computeVertexNormals();

    const bell = new THREE.Group();
    const bellMat = new THREE.MeshStandardMaterial({
      color: pal.body,
      emissive: pal.accent,
      emissiveIntensity: 0.22,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    bell.add(shadowed(new THREE.Mesh(bellGeo, bellMat)));

    // Cute polka dots on dome
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), accentMat);
      dot.position.set(Math.cos(a) * 0.36, 0.34, Math.sin(a) * 0.36);
      bell.add(dot);
    }

    // Sweet front-facing eyes & smile on dome
    for (const sx of [-0.16, 0.16]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mats.eyeWhiteMat);
      ew.position.set(sx, 0.12, 0.48);
      bell.add(ew);
      const pp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.pupilMat);
      pp.position.set(sx, 0.12, 0.55);
      bell.add(pp);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.clay(0xff7fb0));
      bl.scale.set(1, 0.6, 0.35);
      bl.position.set(sx * 1.35, 0.02, 0.49);
      bell.add(bl);
    }
    const sm = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.018, 6, 10, Math.PI),
      mats.smileMat,
    );
    sm.rotation.z = Math.PI;
    sm.position.set(0, 0.04, 0.52);
    bell.add(sm);
    bodyRoot.add(bell);

    // Wavy swaying ribbon tentacles
    const tentacles: THREE.Object3D[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rad = i % 2 === 0 ? 0.28 : 0.16;
      const len = i % 2 === 0 ? 0.92 : 0.72;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.08, -len * 0.33, 0.05),
        new THREE.Vector3(-0.08, -len * 0.66, -0.05),
        new THREE.Vector3(0.04, -len, 0.04),
      ]);
      const tMesh = shadowed(
        new THREE.Mesh(
          new THREE.TubeGeometry(tCurve, 12, 0.036, 6, false),
          i % 2 === 0 ? finMat : accentMat,
        ),
      );
      const piv = new THREE.Group();
      piv.position.set(Math.cos(a) * rad, -0.06, Math.sin(a) * rad);
      piv.add(tMesh);
      bodyRoot.add(piv);
      tentacles.push(piv);
    }

    const topAttachY = 0.58;
    addThreadLoop(bodyRoot, accentMat, topAttachY, 0);
    return { group, bodyRoot, topAttachY, fins: [], bell, tentacles };
  }

  // Manta / Stingray
  const core = shadowed(
    new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.46, 18, 14), 0.02, seed), bodyMat),
  );
  core.scale.set(1.65, 0.42, 1.0);
  bodyRoot.add(core);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 10), accentMat);
  belly.scale.set(1.5, 0.26, 0.92);
  belly.position.y = -0.08;
  bodyRoot.add(belly);

  // Two hinged flapping wing pivots
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.42, 0);
  wingShape.quadraticCurveTo(0.08, 0.88, -0.26, 0.92);
  wingShape.quadraticCurveTo(-0.42, 0.42, -0.58, 0);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, 0.04, 0);

  const leftWing = new THREE.Group();
  leftWing.position.set(0, 0.01, -0.24);
  const lwMesh = shadowed(new THREE.Mesh(wingGeo, bodyMat));
  lwMesh.scale.z = -1;
  leftWing.add(lwMesh);
  bodyRoot.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0, 0.01, 0.24);
  rightWing.add(shadowed(new THREE.Mesh(wingGeo, bodyMat)));
  bodyRoot.add(rightWing);

  // Cute dorsal spots on wings
  for (const wPiv of [leftWing, rightWing]) {
    const s = wPiv === rightWing ? 1 : -1;
    for (const [sx, sz] of [
      [0.05, 0.35],
      [-0.18, 0.48],
      [-0.22, 0.22],
    ]) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), accentMat);
      sp.scale.set(1, 0.3, 1);
      sp.position.set(sx, 0.065, s * sz);
      wPiv.add(sp);
    }
  }

  // Slender whip tail
  const whip = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.075, 1.05, 8), finMat));
  whip.rotation.z = Math.PI / 2;
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.68, 0, 0);
  whip.position.x = -0.5;
  tailPivot.add(whip);
  bodyRoot.add(tailPivot);

  addEyes(bodyRoot, mats, 0.48, 0.14, 0.26, 0.11, blushCol);
  const topAttachY = 0.26;
  addThreadLoop(bodyRoot, accentMat, topAttachY, 0);
  return {
    group,
    bodyRoot,
    topAttachY,
    tailPivot,
    fins: [],
    wings: [leftWing, rightWing],
  };
}
