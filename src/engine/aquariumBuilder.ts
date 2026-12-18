import * as THREE from 'three';
import type { AquariumSummary, FishMotionState, FishSummary, SpeciesId } from '../types';
import type { BiomeDef } from './biomes';
import {
  clamp,
  clamp01,
  disposeObjectTree,
  easeInOutSine,
  easeOutCubic,
  frac,
  hexToCss,
  pick,
  pickWeighted,
  ri,
  rr,
  shadowed,
  vhash,
  weldJitter,
  type Rng,
} from './math';
import { ALL_SPECIES, buildSpeciesMesh, type BuiltFishRig } from './species';
import type { MaterialCache, TextureLibrary } from './textures';

export interface SharedGeometries {
  set: Set<THREE.BufferGeometry>;
  thread: THREE.CylinderGeometry;
  knot: THREE.SphereGeometry;
  bubble: THREE.SphereGeometry;
  rock: THREE.IcosahedronGeometry;
  coin: THREE.CylinderGeometry;
  fairyBead: THREE.SphereGeometry;
  crabLeg: THREE.CylinderGeometry;
  crabSmile: THREE.TorusGeometry;
  star: THREE.ExtrudeGeometry;
  tape: THREE.PlaneGeometry;
  dispose: () => void;
}

export function createSharedGeometries(): SharedGeometries {
  const set = new Set<THREE.BufferGeometry>();
  const reg = <T extends THREE.BufferGeometry>(g: T): T => {
    set.add(g);
    return g;
  };
  const starShape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.13 : 0.32;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i) starShape.lineTo(px, py);
    else starShape.moveTo(px, py);
  }
  const crabSmile = new THREE.TorusGeometry(0.07, 0.02, 6, 12, Math.PI);
  crabSmile.rotateZ(Math.PI);
  crabSmile.rotateY(Math.PI / 2);

  return {
    set,
    thread: reg(new THREE.CylinderGeometry(0.016, 0.016, 1, 6, 1, true)),
    knot: reg(new THREE.SphereGeometry(0.042, 7, 7)),
    bubble: reg(new THREE.SphereGeometry(1, 10, 8)),
    rock: reg(weldJitter(new THREE.IcosahedronGeometry(1, 1), 0.28, 7)),
    coin: reg(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 10)),
    fairyBead: reg(new THREE.SphereGeometry(0.07, 8, 7)),
    crabLeg: reg(new THREE.CylinderGeometry(0.028, 0.02, 0.4, 6)),
    crabSmile: reg(crabSmile),
    star: reg(
      new THREE.ExtrudeGeometry(starShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      }),
    ),
    tape: reg(new THREE.PlaneGeometry(1, 1)),
    dispose: () => {
      for (const g of set) g.dispose();
      set.clear();
    },
  };
}

export interface FishInstance {
  globalId: number;
  aquariumIndex: number;
  localIndex: number;
  name: string;
  speciesId: SpeciesId;
  speciesName: string;
  bodyHex: string;
  accentHex: string;
  rig: BuiltFishRig;
  scale: number;
  baseYaw: number;
  basePitch: number;
  swayA: number;
  pullStyle: number;
  anchor: THREE.Vector3;
  thread: THREE.Mesh;
  tMat: THREE.MeshBasicMaterial;
  Lmax: number;
  Lmin: number;
  phase: number;
  rate: number;
  swayF: number;
  swayP: number;
  swayMul: number;
  tug: number;
  tugV: number;
  flash: number;
  prevL: number;
  vel: number;
  status: FishMotionState;
  statusLabel: string;
  initial: {
    phase: number;
    rate: number;
    swayF: number;
    swayP: number;
    swayMul: number;
  };
}

export interface PlantInstance {
  group: THREE.Group;
  phase: number;
  amp: number;
}

export interface CrabInstance {
  group: THREE.Group;
  legs: THREE.Object3D[];
  pincers: THREE.Object3D[];
  centerX: number;
  walkAmp: number;
  speed: number;
  phase: number;
  yaw: number;
  floorY: number;
}

export interface AquariumInstance {
  index: number;
  title: string;
  creator: string;
  biome: BiomeDef;
  width: number;
  height: number;
  depth: number;
  boxColorHex: string;
  root: THREE.Group;
  paintedMat: THREE.MeshStandardMaterial;
  plasticMat: THREE.MeshPhysicalMaterial;
  fairyGroup: THREE.Group;
  fairyBeadMat: THREE.MeshStandardMaterial;
  bubblesGroup: THREE.Group;
  fishes: FishInstance[];
  plants: PlantInstance[];
  crab: CrabInstance | null;
  propeller: THREE.Object3D | null;
  worldCenter: THREE.Vector3;
  worldFrontNormal: THREE.Vector3;
  unregisterTextures: () => void;
}

function addTape(
  parent: THREE.Object3D,
  geos: SharedGeometries,
  mats: MaterialCache,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rz: number,
  rx = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geos.tape, mats.tapeMat);
  m.scale.set(w, h, 1);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  m.renderOrder = 2;
  parent.add(m);
  return m;
}

function buildCenterpiece(
  kind: 'chest' | 'submarine' | 'sandcastle' | 'volcano' | 'arch',
  x: number,
  z: number,
  floorY: number,
  ry: number,
  rng: Rng,
  geos: SharedGeometries,
  mats: MaterialCache,
  bubblesGroup: THREE.Group,
): { group: THREE.Group; propeller: THREE.Object3D | null } {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = ry;
  let propeller: THREE.Object3D | null = null;
  const seed = rng() * 50;

  if (kind === 'chest') {
    const base = shadowed(
      new THREE.Mesh(weldJitter(new THREE.BoxGeometry(1.15, 0.62, 0.72, 3, 2, 2), 0.03, seed), mats.clay(0x7a4a22)),
    );
    base.position.y = 0.31;
    g.add(base);
    for (const sx of [-0.36, 0, 0.36]) {
      const st = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.65, 0.75), mats.goldMat));
      st.position.set(sx, 0.31, 0);
      g.add(st);
    }
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.62, -0.36);
    lidPivot.rotation.x = -0.55;
    g.add(lidPivot);
    const lidGeo = new THREE.CylinderGeometry(0.37, 0.37, 1.15, 14);
    lidGeo.rotateZ(Math.PI / 2);
    const lid = shadowed(new THREE.Mesh(lidGeo, mats.clay(0x8a5527)));
    lid.position.set(0, 0, 0.36);
    lidPivot.add(lid);
    for (const sx of [-0.36, 0.36]) {
      const ringGeo = new THREE.TorusGeometry(0.375, 0.035, 7, 18);
      ringGeo.rotateY(Math.PI / 2);
      const ring = shadowed(new THREE.Mesh(ringGeo, mats.goldMat));
      ring.position.set(sx, 0, 0.36);
      lidPivot.add(ring);
    }
    const lock = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.21, 0.08), mats.goldMat));
    lock.position.set(0, 0.5, 0.38);
    g.add(lock);
    const keyhole = new THREE.Mesh(new THREE.CircleGeometry(0.035, 8), mats.pupilMat);
    keyhole.position.set(0, 0.53, 0.425);
    g.add(keyhole);
    for (let i = 0; i < 6; i++) {
      const c = shadowed(new THREE.Mesh(geos.coin, mats.goldMat));
      if (i < 5) {
        c.position.set(rr(rng, -0.35, 0.35), 0.6 + rr(rng, 0, 0.06), rr(rng, -0.2, 0.2));
        c.rotation.set(rr(rng, -0.4, 0.4), rr(rng, 0, 3), rr(rng, -0.4, 0.4));
      } else {
        c.position.set(-0.85, 0.03, 0.55);
        c.rotation.z = 0.1;
      }
      g.add(c);
    }
  } else if (kind === 'submarine') {
    const hullColor = pick(rng, [0xffd23f, 0xff6b4a, 0x56cfe1]);
    const trimColor = hullColor === 0xffd23f ? 0xd94f3d : 0xffd23f;
    const hull = shadowed(
      new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.46, 18, 14), 0.02, seed), mats.clay(hullColor)),
    );
    hull.scale.set(1.85, 0.92, 0.92);
    hull.position.y = 0.42;
    g.add(hull);
    const tower = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.42, 12), mats.clay(trimColor)));
    tower.position.set(0.05, 0.92, 0);
    g.add(tower);
    const periV = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), mats.clay(0x4a5568)));
    periV.position.set(0.05, 1.28, 0);
    g.add(periV);
    const periH = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), mats.clay(0x4a5568)));
    periH.rotation.z = Math.PI / 2;
    periH.position.set(0.14, 1.46, 0);
    g.add(periH);
    for (const px of [-0.36, 0, 0.36]) {
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 14), mats.goldMat);
        rim.position.set(px, 0.46, side * 0.41);
        g.add(rim);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), mats.clay(0x9be7ff));
        glass.position.set(px, 0.46, side * 0.42);
        if (side < 0) glass.rotation.y = Math.PI;
        g.add(glass);
      }
    }
    propeller = new THREE.Group();
    propeller.position.set(-0.92, 0.42, 0);
    for (let i = 0; i < 3; i++) {
      const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 0.09), mats.clay(trimColor)));
      b.rotation.x = (i / 3) * Math.PI * 2;
      b.position.y = Math.cos(b.rotation.x) * 0.14;
      b.position.z = Math.sin(b.rotation.x) * 0.14;
      propeller.add(b);
    }
    g.add(propeller);
  } else if (kind === 'sandcastle') {
    const sandC = mats.clay(0xe3c38d);
    const roofC = mats.clay(pick(rng, [0xff6f91, 0x4da9e8, 0xff9a3c, 0x9b6fe0]));
    const keep = shadowed(new THREE.Mesh(weldJitter(new THREE.BoxGeometry(1.1, 0.8, 0.72, 2, 2, 2), 0.025, seed), sandC));
    keep.position.y = 0.4;
    g.add(keep);
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.18, 10, 0, Math.PI), mats.clay(0x5c4328));
    door.position.set(0, 0.02, 0.37);
    g.add(door);
    for (const [tx, th, tr] of [
      [-0.58, 1.15, 0.24],
      [0.58, 1.1, 0.24],
      [0, 1.48, 0.28],
    ]) {
      const tower = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(tr * 0.94, tr, th, 12), sandC));
      tower.position.set(tx, th / 2, tx === 0 ? -0.04 : 0.08);
      g.add(tower);
      const roof = shadowed(new THREE.Mesh(new THREE.ConeGeometry(tr * 1.18, 0.42, 12), roofC));
      roof.position.set(tx, th + 0.2, tx === 0 ? -0.04 : 0.08);
      g.add(roof);
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 3), mats.eva(0xffd23f));
      flag.rotation.z = -Math.PI / 2;
      flag.position.set(tx + 0.08, th + 0.44, tx === 0 ? -0.04 : 0.08);
      g.add(flag);
    }
  } else if (kind === 'volcano') {
    const cone = shadowed(
      new THREE.Mesh(weldJitter(new THREE.CylinderGeometry(0.32, 1.02, 1.38, 14, 4), 0.09, seed), mats.clay(0x6b5b52)),
    );
    cone.position.y = 0.69;
    g.add(cone);
    const rim = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 7, 14), mats.clay(0x52453e)));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.36;
    g.add(rim);
    const lava = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 12),
      new THREE.MeshStandardMaterial({
        color: 0xff8c24,
        emissive: 0xff5a1f,
        emissiveIntensity: 1.9,
        roughness: 0.4,
      }),
    );
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = 1.34;
    g.add(lava);
    // Glued bubble column rising from crater
    for (let k = 0; k < 5; k++) {
      const b = new THREE.Mesh(geos.bubble, mats.bubbleMat);
      b.scale.setScalar(0.06 + k * 0.028);
      b.position.set(x + Math.sin(k * 1.4) * 0.14, floorY + 1.65 + k * 0.58, z + Math.cos(k) * 0.08);
      b.renderOrder = 2;
      bubblesGroup.add(b);
    }
  } else {
    // Mossy boulder arch
    const rMat1 = mats.clay(0x7c8570);
    const rMat2 = mats.clay(0x9a9c88);
    const left = shadowed(new THREE.Mesh(geos.rock, rMat1));
    left.scale.set(0.46, 0.72, 0.44);
    left.position.set(-0.62, 0.55, 0);
    g.add(left);
    const right = shadowed(new THREE.Mesh(geos.rock, rMat2));
    right.scale.set(0.48, 0.68, 0.42);
    right.position.set(0.62, 0.52, 0);
    g.add(right);
    const top = shadowed(new THREE.Mesh(geos.rock, rMat1));
    top.scale.set(0.95, 0.34, 0.46);
    top.position.set(0, 1.18, 0);
    top.rotation.z = 0.05;
    g.add(top);
    const moss = new THREE.Mesh(geos.star, mats.clay(0xff8c42));
    moss.position.set(0.32, 1.44, 0.16);
    moss.rotation.set(-Math.PI / 2 + 0.35, 0, 0.4);
    g.add(moss);
  }

  return { group: g, propeller };
}

function buildCrab(
  centerX: number,
  z: number,
  floorY: number,
  walkAmp: number,
  rng: Rng,
  geos: SharedGeometries,
  mats: MaterialCache,
): CrabInstance {
  const crab = new THREE.Group();
  crab.position.set(centerX, floorY + 0.24, z);
  const crabMat = mats.clay(pick(rng, [0xff6a2a, 0xe84a4a, 0xff8c52]));
  const crabBody = shadowed(
    new THREE.Mesh(weldJitter(new THREE.SphereGeometry(0.32, 16, 12), 0.02, rng() * 20), crabMat),
  );
  crabBody.scale.set(1.2, 0.72, 0.95);
  crab.add(crabBody);

  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const leg = shadowed(new THREE.Mesh(geos.crabLeg, crabMat));
      leg.position.set(-0.12 + i * 0.14, -0.12, side * 0.26);
      leg.rotation.x = side * 0.9;
      leg.rotation.z = 0.25 - i * 0.15;
      crab.add(leg);
      legs.push(leg);
    }
  }
  const pincers: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 6), crabMat));
    arm.position.set(0.34, 0.02, side * 0.24);
    arm.rotation.z = -1.1;
    arm.rotation.x = side * 0.35;
    crab.add(arm);
    const claw = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), crabMat));
    claw.scale.set(1.35, 0.9, 0.75);
    claw.position.set(0.48, 0.1, side * 0.32);
    crab.add(claw);
    const pin = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 7), crabMat));
    pin.position.set(0.6, 0.16, side * 0.32);
    pin.rotation.z = -1.2;
    crab.add(pin);
    pincers.push(pin);
  }
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), crabMat);
    stalk.position.set(0.2, 0.26, side * 0.1);
    crab.add(stalk);
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 7), mats.eyeWhiteMat);
    ew.position.set(0.2, 0.36, side * 0.1);
    crab.add(ew);
    const pp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 6), mats.pupilMat);
    pp.position.set(0.235, 0.37, side * 0.1);
    crab.add(pp);
  }
  const smile = new THREE.Mesh(geos.crabSmile, mats.smileMat);
  smile.position.set(0.37, -0.02, 0);
  crab.add(smile);

  return {
    group: crab,
    legs,
    pincers,
    centerX,
    walkAmp,
    speed: rr(rng, 0.26, 0.4),
    phase: rr(rng, 0, Math.PI * 2),
    yaw: 0,
    floorY,
  };
}

function buildCoral(
  x: number,
  z: number,
  floorY: number,
  color: number,
  h: number,
  rng: Rng,
  mats: MaterialCache,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  const m = mats.clay(color);
  const trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, h * 0.55, 7), m));
  trunk.position.y = h * 0.27;
  g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const br = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, h * 0.5, 6), m));
    const a = (i / 4) * Math.PI * 2 + rr(rng, -0.3, 0.3);
    br.position.set(Math.cos(a) * 0.12, h * 0.6, Math.sin(a) * 0.12);
    br.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    g.add(br);
    const tip = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 7), m));
    tip.position.set(
      Math.cos(a) * 0.12 + Math.sin(br.rotation.z) * -h * 0.25,
      h * 0.6 + h * 0.24,
      Math.sin(a) * 0.12 + Math.sin(br.rotation.x) * h * 0.25,
    );
    g.add(tip);
  }
  return g;
}

export function buildAquarium(opts: {
  index: number;
  title: string;
  creator: string;
  biome: BiomeDef;
  rng: Rng;
  tex: TextureLibrary;
  mats: MaterialCache;
  geos: SharedGeometries;
  nextFishGlobalId: () => number;
  usedNames: Set<string>;
  warmEnabled: boolean;
  bubblesEnabled: boolean;
  overrideColor?: string;
}): AquariumInstance {
  const { index, title, creator, biome, rng, tex, mats, geos } = opts;

  const W = rr(rng, 10.4, 13.0);
  const H = rr(rng, 6.9, 8.2);
  const D = rr(rng, 4.7, 5.4);
  const T = 0.35;
  const FLOOR = T + 0.02;

  const root = new THREE.Group();
  const boxColor = opts.overrideColor
    ? new THREE.Color(opts.overrideColor)
    : new THREE.Color(pick(rng, biome.boxColors));
  const boxColorHex = '#' + boxColor.getHexString();

  const paintedMat = new THREE.MeshStandardMaterial({
    map: tex.paintTex,
    bumpMap: tex.paintBump,
    bumpScale: 0.02,
    color: boxColor,
    roughness: 0.86,
  });

  const biomePaper = tex.getBiomePaper(biome);
  const paperMat = new THREE.MeshStandardMaterial({
    map: biomePaper.map,
    bumpMap: biomePaper.bump,
    bumpScale: 0.055,
    roughness: 0.72,
  });

  const sandMat = new THREE.MeshStandardMaterial({
    map: tex.sandTex,
    bumpMap: tex.sandBump,
    bumpScale: 0.03,
    color: new THREE.Color(biome.sandTint),
    roughness: 0.95,
  });

  const plasticMat = new THREE.MeshPhysicalMaterial({
    color: biome.plasticColor,
    roughness: 0.14,
    transparent: true,
    opacity: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.25,
    bumpMap: tex.plasticBump,
    bumpScale: 0.055,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.2,
  });

  const seed = rng() * 200;
  const cardboardPanel = (
    w: number,
    h: number,
    d: number,
    faces: Record<number, THREE.Material> = {},
  ) => {
    const seg = (v: number) => clamp(Math.round(v * 1.1), 2, 7);
    const geo = weldJitter(new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)), 0.045, seed + w);
    const mArr: THREE.Material[] = [
      paintedMat,
      paintedMat,
      paintedMat,
      paintedMat,
      paintedMat,
      paintedMat,
    ];
    for (const k in faces) mArr[Number(k)] = faces[Number(k)];
    return shadowed(new THREE.Mesh(geo, mArr));
  };

  const backPanel = cardboardPanel(W, H, T, { 4: paperMat });
  backPanel.position.set(0, H / 2, -D / 2 + T / 2);
  root.add(backPanel);

  const leftPanel = cardboardPanel(T, H, D, {
    0: paintedMat,
    4: mats.corrMat,
    2: mats.corrMat,
    3: mats.corrMat,
  });
  leftPanel.position.set(-W / 2 + T / 2, H / 2, 0);
  leftPanel.rotation.z = rr(rng, -0.005, 0.006);
  root.add(leftPanel);

  const rightPanel = cardboardPanel(T, H, D, {
    1: paintedMat,
    4: mats.corrMat,
    2: mats.corrMat,
    3: mats.corrMat,
  });
  rightPanel.position.set(W / 2 - T / 2, H / 2, 0);
  rightPanel.rotation.z = rr(rng, -0.006, 0.005);
  root.add(rightPanel);

  const bottomPanel = cardboardPanel(W, T, D, {
    4: mats.corrMat,
    0: mats.corrMat,
    1: mats.corrMat,
  });
  bottomPanel.position.set(0, T / 2, 0);
  root.add(bottomPanel);

  const flap = cardboardPanel(W + 0.3, T, D * 0.86, {
    4: mats.corrMat,
    0: mats.corrMat,
    1: mats.corrMat,
  });
  flap.position.set(0, H + T / 2, -0.3);
  flap.rotation.x = -0.06;
  root.add(flap);

  const frameTop = cardboardPanel(W + 0.48, 0.54, 0.22, { 3: mats.corrMat });
  frameTop.position.set(0, H - 0.27, D / 2 + 0.06);
  frameTop.rotation.z = rr(rng, -0.005, 0.005);
  root.add(frameTop);

  const frameBottom = cardboardPanel(W + 0.48, 0.6, 0.22, { 2: mats.corrMat });
  frameBottom.position.set(0, 0.3, D / 2 + 0.06);
  frameBottom.rotation.z = rr(rng, -0.005, 0.005);
  root.add(frameBottom);

  const frameLeft = cardboardPanel(0.54, H + 0.12, 0.22, { 0: mats.corrMat });
  frameLeft.position.set(-W / 2 + 0.26, H / 2, D / 2 + 0.06);
  frameLeft.rotation.z = rr(rng, -0.005, 0.006);
  root.add(frameLeft);

  const frameRight = cardboardPanel(0.54, H + 0.12, 0.22, { 1: mats.corrMat });
  frameRight.position.set(W / 2 - 0.26, H / 2, D / 2 + 0.06);
  frameRight.rotation.z = rr(rng, -0.006, 0.005);
  root.add(frameRight);

  // Corner & top masking tape strips
  addTape(root, geos, mats, -W / 2 + 0.3, H - 0.3, D / 2 + 0.19, 0.9, 0.3, Math.PI / 4);
  addTape(root, geos, mats, W / 2 - 0.3, H - 0.28, D / 2 + 0.19, 0.85, 0.28, -Math.PI / 4.3);
  addTape(root, geos, mats, -W / 2 + 0.28, 0.34, D / 2 + 0.19, 0.8, 0.28, -Math.PI / 4);
  addTape(root, geos, mats, W / 2 - 0.3, 0.32, D / 2 + 0.19, 0.9, 0.3, Math.PI / 3.8);
  addTape(root, geos, mats, -W * 0.18, H + 0.05, -D / 2 + 0.45, 1.1, 0.34, 0.08, -Math.PI / 2);
  addTape(root, geos, mats, W * 0.22, H + 0.06, -D / 2 + 0.5, 1.0, 0.32, -0.1, -Math.PI / 2);

  // Crayon doodles on sides & top
  const doodleR = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), mats.doodleMat);
  doodleR.position.set(W / 2 + 0.02, H * 0.55, 0.2);
  doodleR.rotation.y = Math.PI / 2;
  root.add(doodleR);

  const doodleL = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), mats.doodleMat);
  doodleL.position.set(-W / 2 - 0.02, H * 0.56, -0.3);
  doodleL.rotation.y = -Math.PI / 2;
  root.add(doodleL);

  const doodleTop = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), mats.doodleMat);
  doodleTop.position.set(W * 0.24, H + T + 0.02, -0.5);
  doodleTop.rotation.x = -Math.PI / 2 + 0.06;
  doodleTop.rotation.z = rr(rng, -0.4, 0.5);
  root.add(doodleTop);

  // Contact shadow grounding
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(W + 3.2, D + 3.2), mats.contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  root.add(contact);

  // Crumpled cellophane backdrop sheets
  const crumpledSheet = (w2: number, h2: number, amp: number, s2: number) => {
    const geo = new THREE.PlaneGeometry(w2, h2, 18, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(
        i,
        Math.sin(x * 1.7 + s2) * Math.cos(y * 2.3 + s2 * 2) * amp +
          (vhash(x * 3.1, y * 2.7, s2) - 0.5) * amp * 1.4,
      );
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, plasticMat);
    m.renderOrder = 1;
    return m;
  };
  const sheet1 = crumpledSheet(W - 0.72, H - 0.62, 0.1, seed + 3.3);
  sheet1.position.set(0, H / 2, -D / 2 + T + 0.1);
  sheet1.rotation.z = 0.015;
  root.add(sheet1);

  const sheet2 = crumpledSheet(W - 1.4, H - 1.2, 0.13, seed + 8.1);
  sheet2.position.set(0.2, H / 2 + 0.2, -D / 2 + T + 0.23);
  sheet2.rotation.z = -0.028;
  root.add(sheet2);

  // Glued plastic bubbles
  const bubblesGroup = new THREE.Group();
  bubblesGroup.visible = opts.bubblesEnabled;
  root.add(bubblesGroup);
  const bubbleCount = ri(rng, 16, 24);
  for (let i = 0; i < bubbleCount; i++) {
    const b = new THREE.Mesh(geos.bubble, mats.bubbleMat);
    b.scale.setScalar(rr(rng, 0.06, 0.16));
    b.position.set(
      rr(rng, -W / 2 + 0.85, W / 2 - 0.85),
      rr(rng, 1.4, H - 0.9),
      -D / 2 + T + rr(rng, 0.3, 0.48),
    );
    b.renderOrder = 2;
    bubblesGroup.add(b);
  }
  for (let c = 0; c < 3; c++) {
    const bx = rr(rng, -W / 2 + 1.2, W / 2 - 1.2);
    const by = rr(rng, 2.0, H * 0.48);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(geos.bubble, mats.bubbleMat);
      b.scale.setScalar(0.065 + k * 0.032);
      b.position.set(bx + Math.sin(k) * 0.08, by + k * 0.4, -D / 2 + T + 0.42);
      b.renderOrder = 2;
      bubblesGroup.add(b);
    }
  }

  // Sandy floor
  const sand = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(W - 0.72, D - 0.72), sandMat), false, true);
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = FLOOR;
  root.add(sand);

  // EVA foam seaweed clusters
  const plants: PlantInstance[] = [];
  const blade = (h: number, w2: number, color: number, s2: number) => {
    const geo = new THREE.PlaneGeometry(w2, h, 1, 9);
    geo.translate(0, h / 2, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = y / h;
      p.setX(i, p.getX(i) + Math.sin(y * 1.4 + s2) * 0.16 * k);
      p.setZ(i, Math.sin(y * 2.1 + s2 * 2) * 0.08 * k);
    }
    geo.computeVertexNormals();
    return shadowed(new THREE.Mesh(geo, mats.eva(color)));
  };
  const plantCluster = (x: number, z: number, n: number, hMin: number, hMax: number, w2: number) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR, z);
    for (let i = 0; i < n; i++) {
      const b = blade(rr(rng, hMin, hMax), w2 * rr(rng, 0.75, 1.25), pick(rng, biome.kelpColors), rr(rng, 0, 9));
      b.position.set(rr(rng, -0.28, 0.28), 0, rr(rng, -0.22, 0.22));
      b.rotation.y = rr(rng, 0, Math.PI * 2);
      b.rotation.z = rr(rng, -0.15, 0.15);
      g.add(b);
    }
    root.add(g);
    plants.push({ group: g, phase: rr(rng, 0, 6), amp: rr(rng, 0.025, 0.048) });
  };
  const isKelp = biome.id === 'kelp-forest';
  const hScale = (H / 7.5) * (isKelp ? 1.12 : 1.0);
  plantCluster(-W * 0.4, -D * 0.28, isKelp ? 7 : 5, 2.8 * hScale, 4.1 * hScale, 0.34);
  plantCluster(-W * 0.35, D * 0.14, 4, 2.1 * hScale, 3.1 * hScale, 0.3);
  plantCluster(W * 0.4, -D * 0.26, isKelp ? 7 : 5, 2.8 * hScale, 4.0 * hScale, 0.34);
  plantCluster(W * 0.35, D * 0.16, 4, 2.0 * hScale, 3.0 * hScale, 0.3);
  plantCluster(rr(rng, -0.8, 0.4), -D * 0.34, isKelp ? 8 : 6, 3.5 * hScale, 4.7 * hScale, 0.42);
  if (isKelp || rng() < 0.7) {
    plantCluster(rr(rng, -W * 0.22, -W * 0.08), -D * 0.34, 4, 2.2 * hScale, 3.2 * hScale, 0.3);
  }

  // Procedural centerpiece prop
  const centerKinds: readonly ('chest' | 'submarine' | 'sandcastle' | 'volcano' | 'arch')[] =
    biome.id === 'deep-sea'
      ? ['submarine', 'volcano', 'chest']
      : biome.id === 'kelp-forest'
        ? ['arch', 'chest', 'sandcastle']
        : ['chest', 'sandcastle', 'submarine', 'volcano', 'arch'];
  const centerKind = index === 0 ? 'chest' : pick(rng, centerKinds);
  const cpSide = rng() < 0.5 ? 1 : -1;
  const cpX = cpSide * rr(rng, W * 0.2, W * 0.29);
  const cpZ = rr(rng, -D * 0.18, -D * 0.04);
  const { group: cpGroup, propeller } = buildCenterpiece(
    centerKind,
    cpX,
    cpZ,
    FLOOR,
    -cpSide * rr(rng, 0.25, 0.55),
    rng,
    geos,
    mats,
    bubblesGroup,
  );
  root.add(cpGroup);

  // Pebbles & boulders
  const pebbleCount = ri(rng, 18, 26);
  for (let i = 0; i < pebbleCount; i++) {
    const x = rr(rng, -W / 2 + 0.7, W / 2 - 0.7);
    const z = rr(rng, -D / 2 + 0.65, D / 2 - 0.65);
    if (Math.abs(x - cpX) < 1.15 && Math.abs(z - cpZ) < 0.9) continue;
    const r = shadowed(new THREE.Mesh(geos.rock, mats.clay(pick(rng, biome.rockColors))));
    const s = rr(rng, 0.1, 0.25);
    r.scale.set(s, s * 0.6, s * rr(rng, 0.8, 1.1));
    r.position.set(x, FLOOR + s * 0.28, z);
    r.rotation.set(rr(rng, 0, 3), rr(rng, 0, 3), rr(rng, 0, 3));
    root.add(r);
  }
  for (const [bx, bz, bs] of [
    [-W * 0.37, -D * 0.06, 0.56],
    [W * 0.38, -D * 0.08, 0.48],
    [rr(rng, 0.4, 1.4), -D * 0.34, 0.5],
  ]) {
    const r = shadowed(new THREE.Mesh(geos.rock, mats.clay(pick(rng, biome.rockColors))));
    r.scale.set(bs, bs * 0.62, bs * 0.85);
    r.position.set(bx, FLOOR + bs * 0.3, bz);
    r.rotation.y = rr(rng, 0, 3);
    root.add(r);
  }

  // Corals
  const coralSpots: [number, number][] = [
    [-W * 0.26, D * 0.18],
    [W * 0.2, -D * 0.28],
    [-W * 0.34, D * 0.28],
    [W * 0.28, D * 0.24],
  ];
  const coralN = ri(rng, 2, 4);
  for (let i = 0; i < coralN; i++) {
    const [cx, cz] = coralSpots[i];
    if (Math.abs(cx - cpX) < 1.1 && Math.abs(cz - cpZ) < 0.85) continue;
    root.add(buildCoral(cx, cz, FLOOR, pick(rng, biome.coralColors), rr(rng, 0.78, 1.28), rng, mats));
  }

  // Fluted shells & starfish
  const shellColors = [0xffe8d6, 0xffc9d8, 0xf6e3c2];
  for (let i = 0; i < 3; i++) {
    const sx = rr(rng, -W * 0.36, W * 0.36);
    const sz = rr(rng, D * 0.2, D * 0.32);
    const geo = new THREE.CircleGeometry(0.25, 12, 0, Math.PI);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const a = Math.atan2(p.getY(j), p.getX(j));
      p.setZ(j, Math.sin(a * 5) * 0.04);
    }
    geo.computeVertexNormals();
    const sh = shadowed(
      new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: pick(rng, shellColors),
          roughness: 0.85,
          side: THREE.DoubleSide,
          bumpMap: tex.clayBump,
          bumpScale: 0.028,
        }),
      ),
    );
    sh.position.set(sx, FLOOR + 0.05, sz);
    sh.rotation.set(-Math.PI / 2 + 0.3, 0, rr(rng, 0, Math.PI * 2));
    root.add(sh);
  }
  const star = shadowed(new THREE.Mesh(geos.star, mats.clay(pick(rng, [0xff8c42, 0xff6f91, 0xffd23f]))));
  star.position.set(rr(rng, -W * 0.33, -W * 0.16), FLOOR + 0.06, D * 0.3);
  star.rotation.set(-Math.PI / 2, 0, rr(rng, 0, Math.PI));
  root.add(star);

  // Optional animated clay crab
  let crab: CrabInstance | null = null;
  if (index === 0 || rng() < 0.65) {
    const crabX = -cpSide * rr(rng, 0.2, W * 0.12);
    crab = buildCrab(crabX, D * 0.28, FLOOR, rr(rng, 0.85, 1.35), rng, geos, mats);
    root.add(crab.group);
  }

  // Fairy lights wire & emissive beads (actual dynamic PointLights are pooled in SceneController!)
  const fairyGroup = new THREE.Group();
  fairyGroup.visible = opts.warmEnabled;
  root.add(fairyGroup);
  const wireGeo = new THREE.CylinderGeometry(0.008, 0.008, W * 0.76, 5);
  wireGeo.rotateZ(Math.PI / 2);
  const wire = new THREE.Mesh(wireGeo, mats.wireMat);
  wire.position.set(0, H - 0.12, D * 0.3);
  fairyGroup.add(wire);
  const fairyBeadMat = new THREE.MeshStandardMaterial({
    color: biome.fairyColor,
    emissive: biome.fairyEmissive,
    emissiveIntensity: 2.3,
    roughness: 0.38,
  });
  for (const fracX of [-0.28, 0, 0.28]) {
    const bx = W * fracX;
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4), mats.wireMat);
    hang.position.set(bx, H - 0.19, D * 0.3);
    fairyGroup.add(hang);
    const bead = new THREE.Mesh(geos.fairyBead, fairyBeadMat);
    bead.position.set(bx, H - 0.28, D * 0.3);
    fairyGroup.add(bead);
  }

  // Procedurally generate 4 to 7 distinct fish hanging on nylon threads
  const fishCount = W > 11.8 ? ri(rng, 5, 6) : ri(rng, 4, 5);
  const speciesPool = ALL_SPECIES.map((s) => s.id);
  const weights = speciesPool.map((id) => biome.speciesWeights[id]);
  const chosenSpecies: SpeciesId[] = [];
  for (let i = 0; i < fishCount; i++) {
    let sp = pickWeighted(rng, speciesPool, weights);
    // Encourage species diversity inside each aquarium (allow duplicate only occasionally)
    let tries = 0;
    while (chosenSpecies.includes(sp) && tries < 6) {
      sp = pickWeighted(rng, speciesPool, weights);
      tries++;
    }
    chosenSpecies.push(sp);
  }

  const fishes: FishInstance[] = [];
  const innerW = W - 2.35;
  const stepX = fishCount > 1 ? innerW / (fishCount - 1) : 0;

  for (let i = 0; i < fishCount; i++) {
    const spId = chosenSpecies[i];
    const meta = ALL_SPECIES.find((s) => s.id === spId)!;
    const pal = pick(rng, meta.palettes);

    // Pick a fresh name
    let name = pick(rng, meta.names);
    if (opts.usedNames.has(name)) {
      const alt = meta.names.find((n) => !opts.usedNames.has(n));
      if (alt) name = alt;
    }
    opts.usedNames.add(name);

    const rig = buildSpeciesMesh(spId, pal, rng, mats);
    const scale = meta.baseScale * rr(rng, 0.84, 1.06) * clamp(W / 11.8, 0.88, 1.08);
    rig.group.scale.setScalar(scale);

    const globalId = opts.nextFishGlobalId();
    rig.group.traverse((o) => {
      o.userData.fishGlobalId = globalId;
    });
    root.add(rig.group);

    const baseX = fishCount > 1 ? -innerW / 2 + i * stepX + rr(rng, -0.26, 0.26) : 0;
    const baseZ = rr(rng, -D * 0.22, D * 0.2);
    const yLow = rr(rng, 2.25, H * 0.44);
    const yHigh = clamp(yLow + rr(rng, 1.35, 2.65), yLow + 1.1, H - 1.65);

    const facingRight = rng() < 0.56;
    const baseYaw =
      spId === 'jellyfish'
        ? rr(rng, -0.2, 0.2)
        : (facingRight ? 0 : Math.PI) + rr(rng, -0.24, 0.24);
    const basePitch = spId === 'manta' ? 0.34 : 0;

    const tapeY = H - 0.02 + (baseZ + 0.3) * 0.06;
    const anchor = new THREE.Vector3(baseX, tapeY - 0.04, baseZ);
    addTape(root, geos, mats, baseX, tapeY, baseZ, 0.28, 0.28, rr(rng, -0.4, 0.4), Math.PI / 2);

    const knot = new THREE.Mesh(geos.knot, mats.knotMat);
    knot.position.copy(anchor);
    root.add(knot);

    const tMat = new THREE.MeshBasicMaterial({
      color: 0xf6fbff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const thread = new THREE.Mesh(geos.thread, tMat);
    thread.renderOrder = 5;
    root.add(thread);

    const Lmax = Math.max(1.4, anchor.y - yLow);
    const Lmin = Math.max(0.95, Math.min(Lmax - 0.65, anchor.y - yHigh));
    const phase = index * 3.1 + i * 2.1 + rr(rng, 0, 1.4);
    const swayF = rr(rng, 0.48, 0.88);
    const swayP = rr(rng, 0, Math.PI * 2);

    fishes.push({
      globalId,
      aquariumIndex: index,
      localIndex: i,
      name,
      speciesId: spId,
      speciesName: meta.name,
      bodyHex: hexToCss(pal.body),
      accentHex: hexToCss(pal.accent),
      rig,
      scale,
      baseYaw,
      basePitch,
      swayA: rr(rng, meta.swayRange[0], meta.swayRange[1]),
      pullStyle: meta.pullStyle,
      anchor,
      thread,
      tMat,
      Lmax,
      Lmin,
      phase,
      rate: rr(rng, 0.88, 1.15),
      swayF,
      swayP,
      swayMul: 1,
      tug: 0,
      tugV: 0,
      flash: 0,
      prevL: Lmax,
      vel: 0,
      status: 'hold',
      statusLabel: 'paradinho',
      initial: { phase, rate: 1, swayF, swayP, swayMul: 1 },
    });
  }

  // Handwritten paper label & scalloped sticker on the bottom front frame
  const labelFishHex = fishes[0]?.bodyHex ?? '#ff6a2a';
  const labelInfo = tex.createLabelTexture(title, creator, labelFishHex, Math.floor(seed) + index * 13);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1.0),
    new THREE.MeshStandardMaterial({
      map: labelInfo.tex,
      transparent: true,
      roughness: 0.9,
      alphaTest: 0.05,
    }),
  );
  label.position.set(-W * 0.24, 0.65, D / 2 + 0.2);
  label.rotation.z = rr(rng, -0.04, 0.05);
  root.add(label);
  addTape(root, geos, mats, -W * 0.24 - 1.38, 1.02, D / 2 + 0.22, 0.52, 0.2, 0.48);
  addTape(root, geos, mats, -W * 0.24 + 1.38, 0.28, D / 2 + 0.22, 0.52, 0.2, -0.4);

  const stickerInfo = tex.createStickerTexture(fishCount, biome.stickerBg, biome.stickerBorder);
  const sticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.98),
    new THREE.MeshStandardMaterial({
      map: stickerInfo.tex,
      transparent: true,
      roughness: 0.9,
      alphaTest: 0.05,
    }),
  );
  sticker.position.set(W * 0.34, 0.76, D / 2 + 0.2);
  sticker.rotation.z = rr(rng, -0.15, 0.14);
  root.add(sticker);

  return {
    index,
    title,
    creator,
    biome,
    width: W,
    height: H,
    depth: D,
    boxColorHex,
    root,
    paintedMat,
    plasticMat,
    fairyGroup,
    fairyBeadMat,
    bubblesGroup,
    fishes,
    plants,
    crab,
    propeller,
    worldCenter: new THREE.Vector3(),
    worldFrontNormal: new THREE.Vector3(0, 0, 1),
    unregisterTextures: () => {
      labelInfo.unregister();
      stickerInfo.unregister();
    },
  };
}

export function disposeAquarium(
  aq: AquariumInstance,
  sharedGeos: Set<THREE.BufferGeometry>,
  sharedMats: Set<THREE.Material>,
  sharedTex: Set<THREE.Texture>,
): void {
  aq.unregisterTextures();
  disposeObjectTree(aq.root, sharedGeos, sharedMats, sharedTex);
}

export function summarizeAquarium(aq: AquariumInstance): AquariumSummary {
  const uniqueSpecies = new Set(aq.fishes.map((f) => f.speciesId));
  const fishes: FishSummary[] = aq.fishes.map((f) => ({
    globalId: f.globalId,
    aquariumIndex: f.aquariumIndex,
    localIndex: f.localIndex,
    name: f.name,
    speciesId: f.speciesId,
    speciesName: f.speciesName,
    bodyHex: f.bodyHex,
    accentHex: f.accentHex,
    status: f.status,
    statusLabel: f.statusLabel,
  }));
  return {
    index: aq.index,
    title: aq.title,
    creator: aq.creator,
    biomeId: aq.biome.id,
    biomeName: aq.biome.name,
    boxColorHex: aq.boxColorHex,
    speciesCount: uniqueSpecies.size,
    fishCount: aq.fishes.length,
    fishes,
  };
}

export function pullPattern(style: number, idx: number, t: number): number {
  let p = 0.5;
  switch (style) {
    case 0:
      p = 0.5 + 0.5 * Math.sin(t * 0.52);
      break;
    case 1: {
      const u = frac(t / 4.6);
      p = u < 0.3 ? easeOutCubic(u / 0.3) : 1 - easeInOutSine((u - 0.3) / 0.7);
      break;
    }
    case 2:
      p = 0.5 + 0.5 * Math.sin(t * 0.68);
      break;
    case 3: {
      const u = frac(t / 7.4);
      p =
        u < 0.34
          ? 0
          : u < 0.5
            ? easeInOutSine((u - 0.34) / 0.16)
            : u < 0.68
              ? 1
              : u < 0.9
                ? 1 - easeInOutSine((u - 0.68) / 0.22)
                : 0;
      break;
    }
    default: {
      const base = 0.42 + 0.16 * Math.sin(t * 2.0) + 0.1 * Math.sin(t * 3.5 + 1.3);
      const u = frac(t / 2.7);
      const pulse =
        u < 0.12 ? easeOutCubic(u / 0.12) : u < 0.55 ? 1 - easeInOutSine((u - 0.12) / 0.43) : 0;
      p = clamp01(base + 0.28 * pulse);
    }
  }
  return clamp01(p + 0.008 * Math.sin(t * 6.5 + idx * 3));
}
