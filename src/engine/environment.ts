import * as THREE from 'three';
import { disposeObjectTree, mulberry32, pick, rr, shadowed } from './math';
import { ALL_WALL_ART_THEMES, type MaterialCache, type TextureLibrary } from './textures';

export interface WorkshopEnvironment {
  staticGroup: THREE.Group;
  propsGroup: THREE.Group;
  dust: THREE.Points;
  dustBase: [number, number, number][];
  rebuildProps: (spanWidth: number, seed: number, arcDepth?: number, zOffset?: number) => void;
  updateDust: (realT: number) => void;
  dispose: () => void;
}

export function createWorkshopEnvironment(
  tex: TextureLibrary,
  mats: MaterialCache,
): WorkshopEnvironment {
  const staticGroup = new THREE.Group();
  const propsGroup = new THREE.Group();

  // Wide sunlit wooden craft table supporting up to 16 aquariums
  const table = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(420, 120), mats.woodMat), false, true);
  table.rotation.x = -Math.PI / 2;
  table.position.set(0, 0, 16);
  staticGroup.add(table);

  // Warm cream workshop back wall
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(440, 66), mats.wallMat);
  wall.position.set(0, 20, -24);
  staticGroup.add(wall);

  // Subtle wooden baseboard along the back wall
  const trim = new THREE.Mesh(new THREE.BoxGeometry(440, 0.9, 0.35), mats.clay(0xb98d58));
  trim.position.set(0, 0.45, -23.82);
  staticGroup.add(trim);

  // Floating golden dust motes
  const dustN = 160;
  const dustBase: [number, number, number][] = [];
  const dustPos = new Float32Array(dustN * 3);
  const dRng = mulberry32(991177);
  for (let i = 0; i < dustN; i++) {
    const x = rr(dRng, -145, 145);
    const y = rr(dRng, 1.8, 12.5);
    const z = rr(dRng, -12, 22);
    dustBase.push([x, y, z]);
    dustPos.set([x, y, z], i * 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe6b8,
    size: 0.085,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  staticGroup.add(dust);

  const sharedGeos = new Set<THREE.BufferGeometry>();
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeos.add(g);
    return g;
  };
  const artGeo = regGeo(new THREE.PlaneGeometry(1, 1));
  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.36, 0);
  flagShape.lineTo(0.36, 0);
  flagShape.lineTo(0, -0.72);
  flagShape.closePath();
  const flagGeo = regGeo(new THREE.ShapeGeometry(flagShape));
  const scrapGeo = regGeo(new THREE.PlaneGeometry(1, 1));
  const potGeo = regGeo(new THREE.CylinderGeometry(0.54, 0.48, 0.94, 16));
  const paintTopGeo = regGeo(new THREE.CylinderGeometry(0.49, 0.49, 0.06, 16));
  const dripGeo = regGeo(new THREE.SphereGeometry(0.09, 7, 7));
  const glueGeo = regGeo(new THREE.CylinderGeometry(0.29, 0.29, 0.98, 14));
  const glueBandGeo = regGeo(new THREE.CylinderGeometry(0.296, 0.296, 0.38, 14));
  const glueCapGeo = regGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.32, 14));
  const tapeRollGeo = regGeo(new THREE.TorusGeometry(0.48, 0.25, 10, 22));
  const pencilBodyGeo = regGeo(new THREE.CylinderGeometry(0.085, 0.085, 2.05, 6));
  const pencilTipGeo = regGeo(new THREE.ConeGeometry(0.085, 0.28, 6));
  const graphiteGeo = regGeo(new THREE.ConeGeometry(0.028, 0.1, 6));

  const wallArtMats = new Map<string, THREE.MeshStandardMaterial>();
  for (const theme of ALL_WALL_ART_THEMES) {
    const t = tex.wallArtMap.get(theme);
    if (t) {
      wallArtMats.set(theme, new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    }
  }
  const allSharedMats = new Set<THREE.Material>([
    ...mats.sharedMaterials,
    ...wallArtMats.values(),
  ]);

  const rebuildProps = (spanWidth: number, seed: number, arcDepth = 5.5, zOffset = -4.5) => {
    disposeObjectTree(propsGroup, sharedGeos, allSharedMats, tex.sharedTextures);
    propsGroup.clear();

    const rng = mulberry32(seed + 4242);
    const halfSpan = Math.max(24, spanWidth * 0.5 + 16);

    // Child crayon drawings spanning the back wall
    const stepArt = spanWidth > 140 ? 6.2 : 4.8;
    let artIdx = 0;
    for (let x = -halfSpan; x <= halfSpan; x += stepArt) {
      const theme = ALL_WALL_ART_THEMES[artIdx % ALL_WALL_ART_THEMES.length];
      const mat = wallArtMats.get(theme);
      if (mat) {
        const s = rr(rng, 2.4, 3.2);
        const m = new THREE.Mesh(artGeo, mat);
        m.scale.set(s, s, 1);
        m.position.set(x + rr(rng, -0.5, 0.5), artIdx % 2 === 0 ? rr(rng, 11.4, 12.6) : rr(rng, 13.0, 14.2), -23.62);
        m.rotation.z = rr(rng, -0.09, 0.09);
        propsGroup.add(m);
      }
      if (artIdx % 3 === 0) {
        const theme2 = ALL_WALL_ART_THEMES[(artIdx + 5) % ALL_WALL_ART_THEMES.length];
        const mat2 = wallArtMats.get(theme2);
        if (mat2) {
          const s2 = rr(rng, 2.1, 2.6);
          const m2 = new THREE.Mesh(artGeo, mat2);
          m2.scale.set(s2, s2, 1);
          m2.position.set(x + rr(rng, -0.8, 0.8), rr(rng, 7.8, 8.8), -23.64);
          m2.rotation.z = rr(rng, -0.1, 0.1);
          propsGroup.add(m2);
        }
      }
      artIdx++;
    }

    // Continuous sagging pennant bunting string across the wall
    const totalBuntW = halfSpan * 2 + 8;
    const swags = Math.max(3, Math.round(totalBuntW / 24));
    const swagW = totalBuntW / swags;
    const flagColors = [0xff7fb0, 0x7ed321, 0xffd23f, 0x6fc7ff, 0xff8c1a, 0xb06fe0];
    let flagCounter = 0;
    for (let s = 0; s < swags; s++) {
      const x0 = -totalBuntW / 2 + s * swagW;
      const x1 = x0 + swagW;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x0, 16.4, -23.5),
        new THREE.Vector3((x0 + x1) / 2, 15.1, -23.5),
        new THREE.Vector3(x1, 16.4, -23.5),
      );
      const stringGeo = new THREE.TubeGeometry(curve, 18, 0.02, 5, false);
      propsGroup.add(new THREE.Mesh(stringGeo, mats.clay(0x8a5527)));

      const nFlags = 11;
      for (let i = 1; i < nFlags; i++) {
        const u = i / nFlags;
        const pt = curve.getPoint(u);
        const f = new THREE.Mesh(flagGeo, mats.eva(flagColors[flagCounter++ % flagColors.length]));
        f.position.copy(pt);
        f.position.z += 0.02;
        f.rotation.z = (u - 0.5) * 0.22;
        propsGroup.add(f);
      }
    }

    // Craft table props on the outer flanks & along the front edge (never blocking any aquarium!)
    const paintColors = [0x2f6fd0, 0xff6f24, 0x1f9d97, 0xd94f3d, 0x3fae4c, 0x8e4fd0];
    const pencilColors = [0xffd23f, 0xff7fb0, 0x6fc7ff, 0x7ed321, 0xff8c42];
    const scrapColors = [0xff7fb0, 0x7ed321, 0xffd23f, 0x6fc7ff, 0xff9a3c];

    const addPaintPot = (x: number, z: number, col: number) => {
      const pg = new THREE.Group();
      const pot = shadowed(new THREE.Mesh(potGeo, mats.clay(0xf2ede4)));
      pot.position.y = 0.47;
      pg.add(pot);
      const top = new THREE.Mesh(paintTopGeo, mats.clay(col));
      top.position.y = 0.94;
      pg.add(top);
      const drip = shadowed(new THREE.Mesh(dripGeo, mats.clay(col)));
      drip.scale.set(0.7, 1.8, 0.7);
      drip.position.set(0.5, 0.7, 0.1);
      pg.add(drip);
      pg.position.set(x, 0, z);
      pg.rotation.y = rr(rng, 0, Math.PI * 2);
      propsGroup.add(pg);
    };

    const addGlueStick = (x: number, z: number) => {
      const gg = new THREE.Group();
      const body = shadowed(new THREE.Mesh(glueGeo, mats.clay(0xf6f2e8)));
      body.position.y = 0.49;
      gg.add(body);
      const band = new THREE.Mesh(glueBandGeo, mats.clay(pick(rng, [0x7ed321, 0x4da9e8, 0xff7fb0])));
      band.position.y = 0.49;
      gg.add(band);
      const cap = shadowed(new THREE.Mesh(glueCapGeo, mats.clay(0xff8c1a)));
      cap.position.y = 1.12;
      gg.add(cap);
      gg.position.set(x, 0, z);
      gg.rotation.y = rr(rng, 0, 3);
      propsGroup.add(gg);
    };

    const addPencil = (x: number, z: number, col: number) => {
      const pg = new THREE.Group();
      pg.add(shadowed(new THREE.Mesh(pencilBodyGeo, mats.clay(col))));
      const tip = shadowed(new THREE.Mesh(pencilTipGeo, mats.clay(0xe8caa0)));
      tip.position.y = 1.16;
      pg.add(tip);
      const gr = new THREE.Mesh(graphiteGeo, mats.pupilMat);
      gr.position.y = 1.32;
      pg.add(gr);
      pg.rotation.z = Math.PI / 2 + 0.03;
      pg.rotation.y = rr(rng, -0.8, 0.8);
      pg.position.set(x, 0.09, z);
      propsGroup.add(pg);
    };

    const addBrush = (x: number, z: number, tipCol: number) => {
      const bg = new THREE.Group();
      bg.add(shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 1.55, 9), mats.clay(0xd94f3d))));
      const fer = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.28, 9), mats.goldMat));
      fer.position.y = 0.92;
      bg.add(fer);
      const br = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.4, 9), mats.clay(0x8a5527)));
      br.position.y = 1.25;
      bg.add(br);
      const pt = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.16, 7), mats.clay(tipCol));
      pt.position.y = 1.44;
      bg.add(pt);
      bg.rotation.z = Math.PI / 2 - 0.05;
      bg.rotation.y = rr(rng, -0.7, 0.7);
      bg.position.set(x, 0.11, z);
      propsGroup.add(bg);
    };

    // Scatter cozy craft clusters following the curved front edge of the aquariums
    const propCount = Math.max(4, Math.min(20, Math.round(spanWidth / 14)));
    for (let i = 0; i <= propCount; i++) {
      const u = propCount > 0 ? i / propCount : 0.5;
      const baseX = -spanWidth * 0.5 - 3.5 + u * (spanWidth + 7);
      const uArc = Math.min(1.05, Math.abs(u * 2 - 1));
      const aqZ = uArc * uArc * arcDepth + zOffset;
      const frontZ = aqZ + rr(rng, 4.8, 7.6);
      const kind = i % 4;
      const col = pick(rng, paintColors);
      if (kind === 0) {
        addPaintPot(baseX, frontZ, col);
        addBrush(baseX + rr(rng, 0.9, 1.6), frontZ + rr(rng, 0.7, 1.4), col);
      } else if (kind === 1) {
        addGlueStick(baseX, frontZ);
        const tr = shadowed(new THREE.Mesh(tapeRollGeo, mats.clay(0xe7d3ae)));
        tr.rotation.x = Math.PI / 2;
        tr.position.set(baseX - rr(rng, 0.8, 1.3), 0.25, frontZ + rr(rng, 0.8, 1.3));
        propsGroup.add(tr);
      } else if (kind === 2) {
        addPencil(baseX, frontZ, pick(rng, pencilColors));
        addPencil(baseX + 0.8, frontZ + 0.9, pick(rng, pencilColors));
      } else {
        addPaintPot(baseX, frontZ, col);
      }

      // Colorful flat EVA scraps
      for (let k = 0; k < 2; k++) {
        const sc = shadowed(new THREE.Mesh(scrapGeo, mats.eva(pick(rng, scrapColors))), false, true);
        sc.scale.set(rr(rng, 0.65, 1.2), rr(rng, 0.45, 0.85), 1);
        sc.rotation.x = -Math.PI / 2;
        sc.rotation.z = rr(rng, 0, Math.PI);
        sc.position.set(baseX + rr(rng, -2.2, 2.2), 0.014 + k * 0.004, frontZ + rr(rng, -1.2, 1.8));
        propsGroup.add(sc);
      }
    }
  };

  const updateDust = (realT: number) => {
    const dp = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustN; i++) {
      dp.setY(i, dustBase[i][1] + 0.35 * Math.sin(realT * 0.3 + i));
      dp.setX(i, dustBase[i][0] + 0.28 * Math.sin(realT * 0.16 + i * 1.7));
    }
    dp.needsUpdate = true;
  };

  const dispose = () => {
    disposeObjectTree(propsGroup, sharedGeos, allSharedMats, tex.sharedTextures);
    disposeObjectTree(staticGroup, sharedGeos, allSharedMats, tex.sharedTextures);
    for (const g of sharedGeos) g.dispose();
    for (const m of wallArtMats.values()) m.dispose();
    dustGeo.dispose();
    dustMat.dispose();
  };

  return { staticGroup, propsGroup, dust, dustBase, rebuildProps, updateDust, dispose };
}
