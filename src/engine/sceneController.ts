import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AppSettings,
  AquariumSummary,
  FishMotionState,
  HoverInfo,
  RecordingConfig,
  RecordingStatus,
} from '../types';
import {
  buildAquarium,
  createSharedGeometries,
  disposeAquarium,
  pullPattern,
  summarizeAquarium,
  type AquariumInstance,
  type FishInstance,
  type SharedGeometries,
} from './aquariumBuilder';
import { AquariumAudio } from './audio';
import { BIOMES, CREATORS } from './biomes';
import { createWorkshopEnvironment, type WorkshopEnvironment } from './environment';
import {
  clamp,
  detectSoftwareWebGL,
  easeInOutSine,
  frac,
  mulberry32,
  pick,
  rr,
  shuffle,
} from './math';
import { VideoRecorder } from './recorder';
import { MaterialCache, TextureLibrary } from './textures';

export interface SceneCallbacks {
  onReady: () => void;
  onError: (msg: string) => void;
  onContextLost: (lost: boolean) => void;
  onGalleryChange: (summaries: AquariumSummary[], focusedIndex: number) => void;
  onFocusChange: (focusedIndex: number) => void;
  onStatusesChange: (statuses: Map<number, { status: FishMotionState; label: string }>) => void;
  onHover: (info: HoverInfo | null) => void;
  onPull: (x: number, y: number) => void;
  onToast: (msg: string) => void;
  onRecordingStatus: (status: RecordingStatus) => void;
  onEnsureSoundOn: () => void;
}

// Pre-allocated scratch helpers (zero GC inside the animation loop)
const UP = new THREE.Vector3(0, 1, 0);
const _vAttach = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _tmpWorld = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _lightColor = new THREE.Color();

export class AquariumSceneController {
  private readonly container: HTMLElement;
  private readonly callbacks: SceneCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly reducedMotion: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly tex: TextureLibrary;
  private readonly mats: MaterialCache;
  private readonly geos: SharedGeometries;
  private readonly env: WorkshopEnvironment;

  readonly audio: AquariumAudio;
  readonly recorder: VideoRecorder;

  private readonly hemi: THREE.HemisphereLight;
  private readonly key: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly rim: THREE.DirectionalLight;
  private readonly interiorLights: THREE.PointLight[] = [];

  private aquariums: AquariumInstance[] = [];
  private fishById = new Map<number, FishInstance>();
  private fishHitRoots: THREE.Object3D[] = [];
  private colorOverrides = new Map<number, string>();

  private tourPosCurve: THREE.CatmullRomCurve3 | null = null;
  private tourLookCurve: THREE.CatmullRomCurve3 | null = null;
  private tourStops = 1;
  private tourClock = 0;
  private gallerySpan = 40;

  private settings: AppSettings;
  private focusedIndex = 0;
  private userIdleTimer = 0;
  private dragging = false;
  private isRecordingViewport = false;
  private savedViewport: {
    dpr: number;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    enabled: boolean;
  } | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2(-2, -2);
  private pointerClient = { x: 0, y: 0 };
  private pointerIn = false;
  private downInfo: { x: number; y: number; t: number } | null = null;
  private hoverFishId = -1;
  private lastHoverCheck = 0;

  private readonly clock = new THREE.Clock();
  private animT = 0;
  private realT = 0;
  private statusAcc = 0;
  private frameCount = 0;
  private frameId = 0;
  private disposed = false;
  private nextFishId = 1;
  private readonly fog: THREE.Fog;
  private envRT: THREE.WebGLRenderTarget;

  constructor(container: HTMLElement, initial: AppSettings, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = { ...initial };
    this.isSoftwareGl = detectSoftwareWebGL();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      throw new Error('Não foi possível iniciar o WebGL neste navegador.');
    }

    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'grab';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf2e3cb);
    this.fog = new THREE.Fog(0xf2e3cb, 42, 145);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    const w = container.clientWidth || 1280;
    const h = container.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 480);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.65;
    this.controls.minPolarAngle = 0.62;
    this.controls.maxPolarAngle = 1.44;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 120;
    this.controls.zoomSpeed = 0.85;

    this.controls.addEventListener('start', this.onControlsStart);
    this.controls.addEventListener('end', this.onControlsEnd);

    // Balanced 3-point warm/cool studio lighting rig
    this.hemi = new THREE.HemisphereLight(0xfff2df, 0x8a6a4f, 0.58);
    this.scene.add(this.hemi);

    this.key = new THREE.DirectionalLight(0xfff1dc, 2.35);
    this.key.position.set(10, 16, 14);
    this.key.castShadow = !this.isSoftwareGl;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.left = -22;
    this.key.shadow.camera.right = 22;
    this.key.shadow.camera.top = 18;
    this.key.shadow.camera.bottom = -6;
    this.key.shadow.camera.near = 2;
    this.key.shadow.camera.far = 65;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.025;
    this.scene.add(this.key);
    this.scene.add(this.key.target);

    this.fill = new THREE.DirectionalLight(0xcfe4ff, 0.68);
    this.fill.position.set(-14, 7, 12);
    this.scene.add(this.fill);

    this.rim = new THREE.DirectionalLight(0xffe9c9, 1.05);
    this.rim.position.set(-6, 12, -16);
    this.scene.add(this.rim);

    // Pool of 4 interior PointLights that smoothly track the 4 nearest aquariums
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xffc98a, 0, 14, 1.8);
      this.scene.add(pl);
      this.interiorLights.push(pl);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.tex = new TextureLibrary(maxAniso);
    this.mats = new MaterialCache(this.tex);
    this.geos = createSharedGeometries();

    this.env = createWorkshopEnvironment(this.tex, this.mats);
    this.scene.add(this.env.staticGroup);
    this.scene.add(this.env.propsGroup);

    this.audio = new AquariumAudio();
    this.recorder = new VideoRecorder(
      {
        getCanvas: () => this.renderer.domElement,
        enterRecordingViewport: (rw, rh) => this.enterRecViewport(rw, rh),
        exitRecordingViewport: () => this.exitRecViewport(),
        onStatus: (s) => this.callbacks.onRecordingStatus(s),
        onToast: (m) => this.callbacks.onToast(m),
        ensureSoundOn: () => this.callbacks.onEnsureSoundOn(),
      },
      this.audio,
    );
    this.audio.setRecordingGuard(() => this.recorder.active);
    this.audio.setMusicVolume(initial.musicVol);
    this.audio.setMusicStyle(initial.musicStyle);
    this.audio.setSound(initial.sound);

    // Redraw handwritten CanvasTextures once Patrick Hand finishes loading
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!this.disposed) this.tex.redrawFonts();
      });
    }

    this.rebuildGallery(initial.aquariumCount, initial.seed, true);
    this.applyLightingAndScene();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.clock.start();
    this.scheduleNextFrame();
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('webglcontextlost', this.onContextLost, false);
    el.addEventListener('webglcontextrestored', this.onContextRestored, false);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointerdown', this.onUnlockAudio, { passive: true });
    window.addEventListener('keydown', this.onUnlockAudio);
    document.addEventListener('visibilitychange', this.audio.handleVisibilityChange);
  }

  private onUnlockAudio = (): void => {
    this.audio.unlock();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.tex.redrawFonts();
  };

  private onControlsStart = (): void => {
    this.dragging = true;
    this.userIdleTimer = 8.5;
    this.clearHover();
  };

  private onControlsEnd = (): void => {
    this.dragging = false;
    this.userIdleTimer = 8.5;
    this.renderer.domElement.style.cursor = 'grab';
  };

  private onPointerMove = (e: PointerEvent): void => {
    const r = this.renderer.domElement.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    this.pointerNDC.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    this.pointerClient.x = e.clientX;
    this.pointerClient.y = e.clientY;
    this.pointerIn = true;
  };

  private onPointerLeave = (): void => {
    this.pointerIn = false;
    this.clearHover();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.downInfo) return;
    const dx = e.clientX - this.downInfo.x;
    const dy = e.clientY - this.downInfo.y;
    const quick = performance.now() - this.downInfo.t < 450;
    this.downInfo = null;
    if (dx * dx + dy * dy < 49 && quick && !this.isRecordingViewport) {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.fishHitRoots, true);
      if (hits.length > 0) {
        const gid = hits[0].object.userData.fishGlobalId as number | undefined;
        if (gid !== undefined) {
          this.tugFish(gid, e.clientX, e.clientY);
        }
      }
    }
  };

  private clearHover(): void {
    if (this.hoverFishId !== -1) {
      this.hoverFishId = -1;
      this.callbacks.onHover(null);
      this.renderer.domElement.style.cursor = this.dragging ? 'grabbing' : 'grab';
    }
  }

  private onResize = (): void => {
    if (this.isRecordingViewport || this.disposed) return;
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.rebuildTourCurves();
  };

  rebuildGallery(count: number, seed: number, snapCamera = false): void {
    // Dispose existing aquariums cleanly
    for (const aq of this.aquariums) {
      this.scene.remove(aq.root);
      disposeAquarium(aq, this.geos.set, this.mats.sharedMaterials, this.tex.sharedTextures);
    }
    this.aquariums = [];
    this.fishById.clear();
    this.fishHitRoots = [];
    this.colorOverrides.clear();
    this.nextFishId = 1;
    this.clearHover();

    const safeCount = clamp(Math.round(count), 3, 16);
    const rng = mulberry32(seed);
    const heroIdx = Math.floor((safeCount - 1) / 2);
    const isDefaultSeed = seed === 202612;
    const otherBiomes = shuffle(
      rng,
      isDefaultSeed ? BIOMES.slice(1) : BIOMES,
    );
    const biomeOrder = isDefaultSeed
      ? Array.from({ length: safeCount }, (_, i) =>
          i === heroIdx
            ? BIOMES[0]
            : otherBiomes[(i > heroIdx ? i - 1 : i) % otherBiomes.length],
        )
      : shuffle(rng, BIOMES);
    const creatorOrder = shuffle(rng, isDefaultSeed ? CREATORS.slice(1) : CREATORS);
    const usedNames = new Set<string>();

    const spacing = safeCount > 10 ? 15.2 : 15.8;
    const totalSpan = (safeCount - 1) * spacing;
    this.gallerySpan = Math.max(20, totalSpan + 14);
    const arcDepth = Math.min(18, safeCount * 1.1);
    const zOffset = -4.5;

    for (let i = 0; i < safeCount; i++) {
      const biome = biomeOrder[i % biomeOrder.length];
      const title =
        isDefaultSeed && i === heroIdx ? 'Meu Aquário' : pick(rng, biome.titles);
      const creator =
        isDefaultSeed && i === heroIdx
          ? CREATORS[0]
          : creatorOrder[(i > heroIdx && isDefaultSeed ? i - 1 : i) % creatorOrder.length];

      const aq = buildAquarium({
        index: i,
        title,
        creator,
        biome,
        rng,
        tex: this.tex,
        mats: this.mats,
        geos: this.geos,
        nextFishGlobalId: () => this.nextFishId++,
        usedNames,
        warmEnabled: this.settings.warm,
        bubblesEnabled: this.settings.bubbles,
      });

      const u = safeCount > 1 ? (i / (safeCount - 1)) * 2 - 1 : 0; // -1..1
      const x = u * (totalSpan / 2);
      const z = u * u * arcDepth + zOffset + rr(rng, -0.35, 0.35);
      // Gentle inward-facing arc toward the front viewer (+Z)
      const yaw = -u * Math.min(0.42, 0.036 * safeCount) + rr(rng, -0.035, 0.035);

      aq.root.position.set(x, 0, z);
      aq.root.rotation.y = yaw;
      aq.root.updateMatrixWorld(true);

      aq.worldCenter.set(0, aq.height * 0.48, 0).applyMatrix4(aq.root.matrixWorld);
      aq.worldFrontNormal.set(0, 0, 1).applyAxisAngle(UP, yaw).normalize();

      this.scene.add(aq.root);
      this.aquariums.push(aq);

      for (const f of aq.fishes) {
        this.fishById.set(f.globalId, f);
        this.fishHitRoots.push(f.rig.group);
      }
    }

    this.env.rebuildProps(this.gallerySpan, seed, arcDepth, zOffset);
    this.fog.near = Math.max(55, this.gallerySpan * 0.36);
    this.fog.far = Math.max(165, this.gallerySpan * 1.25);

    this.focusedIndex = Math.min(this.focusedIndex, safeCount - 1);
    if (snapCamera) {
      this.focusedIndex = Math.floor((safeCount - 1) / 2);
    }

    this.rebuildTourCurves();
    this.tourClock = this.stopToTourClock(this.focusedIndex);

    if (snapCamera) {
      this.computeCameraGoal(this.focusedIndex, 0, _camGoalPos, _camGoalLook);
      this.camera.position.copy(_camGoalPos);
      this.controls.target.copy(_camGoalLook);
      this.controls.update();
    }

    this.callbacks.onGalleryChange(
      this.aquariums.map(summarizeAquarium),
      this.focusedIndex,
    );
  }

  private getIdealDist(aq: AquariumInstance, aspect: number): number {
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const portrait = aspect < 0.85;
    const hNeed = ((aq.height * 0.56) + (portrait ? 2.1 : 1.0)) / tanV;
    const wNeed = (aq.width * 0.62) / (tanV * Math.max(0.5, aspect));
    return Math.max(hNeed, wNeed) * 1.12;
  }

  private rebuildTourCurves(): void {
    const n = this.aquariums.length;
    if (n === 0) return;
    this.tourStops = n;
    const aspect = this.camera.aspect || 1.6;
    const posPts: THREE.Vector3[] = [];
    const lookPts: THREE.Vector3[] = [];

    for (let i = 0; i < n; i++) {
      const aq = this.aquariums[i];
      const dist = this.getIdealDist(aq, aspect);
      const look = aq.worldCenter.clone();
      if (aspect < 0.85) look.y -= 1.0;
      else look.y -= 0.25;
      const pos = look
        .clone()
        .addScaledVector(aq.worldFrontNormal, dist)
        .add(new THREE.Vector3(0, 1.35, 0));
      posPts.push(pos);
      lookPts.push(look);
    }

    if (n === 1) {
      posPts.push(posPts[0].clone().add(new THREE.Vector3(0.01, 0, 0)));
      lookPts.push(lookPts[0].clone());
    }

    this.tourPosCurve = new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.45);
    this.tourLookCurve = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal', 0.45);
  }

  private stopToTourClock(idx: number): number {
    // Each stop takes 1.0 unit of tourClock (dwell + glide to next)
    return idx;
  }

  /**
   * Maps a continuous tourClock value into a smooth ping-pong parameter u in [0, 1]
   * with a serene dwell at each aquarium and an eased glide between aquariums.
   */
  private sampleTourSpline(clockVal: number, outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const n = this.tourStops;
    if (!this.tourPosCurve || !this.tourLookCurve || n <= 1) {
      if (this.aquariums[0]) {
        outLook.copy(this.aquariums[0].worldCenter);
        outPos.copy(outLook).add(new THREE.Vector3(0, 1.4, 17));
      }
      return;
    }

    const cycle = (n - 1) * 2;
    const m = ((clockVal % cycle) + cycle) % cycle;
    const segFloat = m <= n - 1 ? m : cycle - m; // 0 .. n-1
    const segIdx = Math.min(n - 2, Math.floor(segFloat));
    const local = segFloat - segIdx; // 0..1

    // Dwell 48% of the beat around each stop, glide smoothly across the middle 52%
    const dwell = 0.24;
    let shaped = local;
    if (local < dwell) {
      shaped = 0;
    } else if (local > 1 - dwell) {
      shaped = 1;
    } else {
      shaped = easeInOutSine((local - dwell) / (1 - dwell * 2));
    }

    const u = clamp((segIdx + shaped) / (n - 1), 0, 1);
    this.tourPosCurve.getPoint(u, outPos);
    this.tourLookCurve.getPoint(u, outLook);
  }

  private computeCameraGoal(
    focusIdx: number,
    time: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): void {
    const aq = this.aquariums[clamp(focusIdx, 0, Math.max(0, this.aquariums.length - 1))];
    if (!aq) return;
    const aspect = this.camera.aspect || 1.6;
    const dist = this.getIdealDist(aq, aspect);
    outLook.copy(aq.worldCenter);
    outLook.y -= aspect < 0.85 ? 1.0 : 0.25;
    outPos
      .copy(outLook)
      .addScaledVector(aq.worldFrontNormal, dist)
      .add(new THREE.Vector3(0, 1.35, 0));

    // Gentle figure-8 breathing parallax drift
    const motionMul = this.reducedMotion ? 0.2 : 1.0;
    const t = time * 0.28 * this.settings.cameraSpeed;
    _rightVec.crossVectors(UP, aq.worldFrontNormal).normalize();
    outPos.addScaledVector(_rightVec, Math.sin(t) * 1.15 * motionMul);
    outPos.y += Math.sin(t * 1.7 + 0.8) * 0.34 * motionMul;
    outPos.addScaledVector(aq.worldFrontNormal, Math.cos(t * 1.1) * 0.45 * motionMul);
    outLook.addScaledVector(_rightVec, Math.sin(t * 0.8 + 0.5) * 0.28 * motionMul);
  }

  focusAquarium(index: number): void {
    if (this.aquariums.length === 0) return;
    const safe = ((index % this.aquariums.length) + this.aquariums.length) % this.aquariums.length;
    this.focusedIndex = safe;
    this.tourClock = this.stopToTourClock(safe);
    this.userIdleTimer = 0; // immediately glide smoothly to the selected aquarium
    this.callbacks.onFocusChange(safe);
  }

  updateSettings(next: AppSettings): void {
    const prev = this.settings;
    this.settings = { ...next };

    if (prev.aquariumCount !== next.aquariumCount || prev.seed !== next.seed) {
      this.rebuildGallery(next.aquariumCount, next.seed, false);
    }
    if (
      prev.light !== next.light ||
      prev.warm !== next.warm ||
      prev.bubbles !== next.bubbles
    ) {
      this.applyLightingAndScene();
    }
    if (prev.sound !== next.sound) {
      this.audio.setSound(next.sound);
    }
    if (prev.musicStyle !== next.musicStyle) {
      this.audio.setMusicStyle(next.musicStyle);
    }
    if (prev.musicVol !== next.musicVol) {
      this.audio.setMusicVolume(next.musicVol);
    }
    if (prev.cameraMode !== next.cameraMode) {
      this.userIdleTimer = 0;
      if (next.cameraMode === 'tour') {
        this.tourClock = this.stopToTourClock(this.focusedIndex);
      }
    }
  }

  setFocusedBoxColor(hex: string): void {
    const aq = this.aquariums[this.focusedIndex];
    if (!aq) return;
    aq.paintedMat.color.set(hex);
    aq.boxColorHex = hex;
    this.colorOverrides.set(aq.index, hex);
    this.callbacks.onGalleryChange(
      this.aquariums.map(summarizeAquarium),
      this.focusedIndex,
    );
  }

  private applyLightingAndScene(): void {
    const v = this.settings.light;
    this.key.intensity = 2.35 * v;
    this.fill.intensity = 0.68 * v;
    this.rim.intensity = 1.05 * (0.6 + 0.4 * v);
    this.hemi.intensity = 0.58 * (0.7 + 0.3 * v);
    this.renderer.toneMappingExposure = 0.92 + 0.14 * v;

    for (const aq of this.aquariums) {
      aq.fairyGroup.visible = this.settings.warm;
      aq.bubblesGroup.visible = this.settings.bubbles;
    }
  }

  tugFish(globalId: number, clientX?: number, clientY?: number): void {
    const f = this.fishById.get(globalId);
    if (!f) return;
    f.tugV += 5.2;
    f.flash = 1;
    this.audio.pluck(290 + (f.localIndex % 6) * 58 + (f.aquariumIndex % 3) * 22, 0.38);

    let x = clientX;
    let y = clientY;
    if (x === undefined || y === undefined) {
      f.rig.group.getWorldPosition(_tmpWorld);
      _tmpWorld.project(this.camera);
      x = (_tmpWorld.x * 0.5 + 0.5) * this.container.clientWidth;
      y = (-_tmpWorld.y * 0.5 + 0.5) * this.container.clientHeight;
    }
    this.callbacks.onPull(x, y - 26);
  }

  tugAllFocused(): void {
    const aq = this.aquariums[this.focusedIndex];
    if (!aq) return;
    aq.fishes.forEach((f, idx) => {
      window.setTimeout(() => {
        if (!this.disposed) this.tugFish(f.globalId);
      }, idx * 85);
    });
  }

  randomizeMotions(): void {
    for (const f of this.fishById.values()) {
      f.phase = Math.random() * 20;
      f.rate = 0.8 + Math.random() * 0.45;
      f.swayF = 0.5 + Math.random() * 0.6;
      f.swayP = Math.random() * 6;
      f.swayMul = 0.7 + Math.random() * 0.7;
    }
    this.audio.pluck(660, 0.28);
    this.callbacks.onToast('Novos movimentos sorteados!');
  }

  restartAnim(): void {
    this.animT = 0;
    for (const f of this.fishById.values()) {
      f.tug = 0;
      f.tugV = 0;
      f.flash = 0;
      f.prevL = f.Lmax;
      f.vel = 0;
    }
    this.audio.chirp(false);
    this.callbacks.onToast('Animação reiniciada');
  }

  takePhoto(): void {
    this.renderer.render(this.scene, this.camera);
    this.renderer.domElement.toBlob((blob) => {
      if (!blob) {
        this.callbacks.onToast('Não foi possível salvar a foto.');
        return;
      }
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = `aquario-de-papelao-${this.focusedIndex + 1}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.callbacks.onToast('Foto da maquete salva!');
    }, 'image/png');
    this.audio.pluck(880, 0.24);
  }

  startRecording(cfg: RecordingConfig): void {
    void this.recorder.start(cfg);
  }

  stopRecording(): void {
    this.recorder.stop();
  }

  private enterRecViewport(w: number, h: number): void {
    this.isRecordingViewport = true;
    this.savedViewport = {
      dpr: this.renderer.getPixelRatio(),
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
      enabled: this.controls.enabled,
    };
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = false;
    this.userIdleTimer = 0;
    this.rebuildTourCurves();
    this.renderer.render(this.scene, this.camera);
  }

  private exitRecViewport(): void {
    if (!this.savedViewport) return;
    this.isRecordingViewport = false;
    const cw = this.container.clientWidth || 1280;
    const ch = this.container.clientHeight || 720;
    this.renderer.setPixelRatio(this.savedViewport.dpr);
    this.renderer.setSize(cw, ch);
    this.camera.aspect = cw / ch;
    this.camera.position.copy(this.savedViewport.pos);
    this.controls.target.copy(this.savedViewport.target);
    this.controls.enabled = this.savedViewport.enabled;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.savedViewport = null;
    this.rebuildTourCurves();
  }

  private updateFish(f: FishInstance, sdt: number, dt: number): void {
    const t = this.animT * f.rate + f.phase;
    f.tugV += (-30 * f.tug - 5.2 * f.tugV) * sdt;
    f.tug = clamp(f.tug + f.tugV * sdt, -0.25, 1.55);

    const p = pullPattern(f.pullStyle, f.localIndex, t);
    const L = clamp(f.Lmax - p * (f.Lmax - f.Lmin) - f.tug, 0.9, f.Lmax + 0.12);
    f.vel = sdt > 1e-5 ? f.vel * 0.85 + ((f.prevL - L) / sdt) * 0.15 : f.vel * 0.9;
    f.prevL = L;

    const theta =
      f.swayA * f.swayMul * this.settings.sway * Math.sin(t * f.swayF + f.swayP) +
      0.018 * Math.sin(t * 1.25);
    const zOff = 0.11 * Math.sin(t * 0.58 + f.localIndex);

    const g = f.rig.group;
    g.position.set(
      f.anchor.x + Math.sin(theta) * L,
      f.anchor.y - Math.cos(theta) * L,
      f.anchor.z + zOff,
    );
    g.rotation.set(
      f.basePitch + 0.045 * Math.sin(t * 0.9 + f.localIndex),
      f.baseYaw + 0.14 * Math.sin(t * 0.48 + f.localIndex * 2),
      theta * 0.9 + 0.035 * Math.sin(t * 1.6),
    );

    const act = 0.42 + Math.min(1.4, Math.abs(f.vel)) * 0.88;
    const { rig } = f;

    if (rig.tailPivot) {
      const wagSpeed = f.speciesId === 'seahorse' ? 9.5 : f.speciesId === 'betta' ? 2.1 : 2.7;
      const wagAmp = f.speciesId === 'seahorse' ? 0.45 : f.speciesId === 'manta' ? 0.18 : 0.32;
      rig.tailPivot.rotation.y = wagAmp * Math.sin(t * wagSpeed + f.localIndex) * act;
    }
    if (rig.fins.length >= 2) {
      rig.fins[0].rotation.z = 0.3 * Math.sin(t * 3 + 1) * act;
      rig.fins[1].rotation.z = -0.3 * Math.sin(t * 3 + 2.2) * act;
    }
    if (rig.dorsal) {
      rig.dorsal.rotation.z = 0.05 * Math.sin(t * 2.2 + f.localIndex);
    }
    if (rig.wings) {
      const flap = 0.42 * Math.sin(t * 1.9 + f.localIndex) * act;
      rig.wings[0].rotation.x = flap;
      rig.wings[1].rotation.x = -flap;
    }
    if (rig.bell) {
      const pulse = Math.sin(t * 2.2 + f.localIndex);
      rig.bell.scale.set(1 + pulse * 0.09, 1 - pulse * 0.08, 1 + pulse * 0.09);
    }
    if (rig.tentacles) {
      for (let i = 0; i < rig.tentacles.length; i++) {
        rig.tentacles[i].rotation.z = 0.18 * Math.sin(t * 2.0 + i * 0.9);
        rig.tentacles[i].rotation.x = 0.12 * Math.cos(t * 1.7 + i * 1.1);
      }
    }
    if (rig.lurePivot) {
      rig.lurePivot.rotation.z = 0.12 * Math.sin(t * 2.4);
      if (rig.lureMat) {
        rig.lureMat.emissiveIntensity = 1.9 + 0.65 * Math.sin(t * 3.2);
      }
    }
    if (f.speciesId === 'pufferfish') {
      const puff = 1 + Math.max(0, f.tug) * 0.22;
      rig.bodyRoot.scale.setScalar(puff);
    }

    // Update nylon thread cylinder connecting ceiling knot to top of fish
    _vAttach
      .set(0, rig.topAttachY * f.scale, 0)
      .applyQuaternion(g.quaternion)
      .add(g.position);
    _vDir.copy(_vAttach).sub(f.anchor);
    const len = Math.max(0.05, _vDir.length());
    f.thread.position.copy(f.anchor).addScaledVector(_vDir, 0.5);
    f.thread.quaternion.setFromUnitVectors(UP, _vDir.normalize());
    f.thread.scale.set(this.settings.thread, len, this.settings.thread);

    f.flash *= Math.exp(-3 * dt);
    f.tMat.opacity = 0.44 + f.flash * 0.52;
  }

  private updateCamera(dt: number): void {
    const mode = this.settings.cameraMode;
    if (this.dragging) {
      this.controls.update();
      return;
    }

    if (this.userIdleTimer > 0) {
      this.userIdleTimer = Math.max(0, this.userIdleTimer - dt);
      this.controls.update();
      this.detectFocusedAquarium();
      return;
    }

    if (mode === 'free' || this.aquariums.length === 0) {
      this.controls.update();
      this.detectFocusedAquarium();
      return;
    }

    const motionMul = this.reducedMotion ? 0.22 : 1.0;

    if (mode === 'tour') {
      // Advance along the dwell-and-glide spline (~11 seconds per aquarium at 1.0x)
      const rate = 0.088 * this.settings.cameraSpeed * motionMul;
      this.tourClock += dt * rate;
      this.sampleTourSpline(this.tourClock, _camGoalPos, _camGoalLook);

      // Add ultra-gentle organic breathing sway on top of the tour glide
      const bt = this.realT * 0.26 * this.settings.cameraSpeed;
      _camGoalPos.x += Math.sin(bt) * 0.72 * motionMul;
      _camGoalPos.y += Math.sin(bt * 1.65 + 0.6) * 0.26 * motionMul;
      _camGoalPos.z += Math.cos(bt * 1.05) * 0.32 * motionMul;
      _camGoalLook.x += Math.sin(bt * 0.75 + 0.4) * 0.22 * motionMul;
    } else if (mode === 'float') {
      this.computeCameraGoal(this.focusedIndex, this.realT, _camGoalPos, _camGoalLook);
    } else if (mode === 'overview') {
      const span = this.gallerySpan;
      const panSpeed = Math.max(0.055, 0.14 * (75 / Math.max(75, span)));
      const t = this.realT * panSpeed * this.settings.cameraSpeed * motionMul;
      const halfTravel = Math.max(10, span * 0.4 - 18);
      const swayX = Math.sin(t) * halfTravel;
      const uArc = clamp(Math.abs(swayX) / Math.max(1, span * 0.5), 0, 1);
      const arcDepth = Math.min(18, this.aquariums.length * 1.1);
      const zCurve = uArc * uArc * arcDepth - 4.5;
      const dist = clamp(26 + Math.min(span, 110) * 0.24, 30, 52);
      _camGoalLook.set(swayX * 0.9, 3.6, zCurve);
      _camGoalPos.set(swayX, 8.2 + Math.sin(t * 1.5) * 0.85, zCurve + dist);
    }

    const dampLambda = this.isRecordingViewport ? 3.2 : 2.1;
    const alpha = 1 - Math.exp(-dampLambda * dt);
    this.camera.position.lerp(_camGoalPos, alpha);
    this.controls.target.lerp(_camGoalLook, alpha);
    this.camera.lookAt(this.controls.target);

    if (mode !== 'float') {
      this.detectFocusedAquarium();
    }
  }

  private detectFocusedAquarium(): void {
    if (this.aquariums.length === 0) return;
    let bestIdx = this.focusedIndex;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.aquariums.length; i++) {
      const d = this.aquariums[i].worldCenter.distanceToSquared(this.controls.target);
      if (d < bestDistSq) {
        bestDistSq = d;
        bestIdx = i;
      }
    }
    if (bestIdx !== this.focusedIndex) {
      this.focusedIndex = bestIdx;
      this.callbacks.onFocusChange(bestIdx);
    }
  }

  private updatePooledLights(dt: number): void {
    // Keep shadow key-light centered on the focused aquarium for crisp shadows
    const focused = this.aquariums[this.focusedIndex];
    if (focused) {
      const a = 1 - Math.exp(-3 * dt);
      this.key.target.position.lerp(focused.worldCenter, a);
      this.key.position.set(
        this.key.target.position.x + 10,
        16,
        this.key.target.position.z + 14,
      );
    }

    // Assign our 4 pooled PointLights to the 4 aquariums closest to the camera
    const ranked = this.aquariums
      .map((aq, idx) => ({
        aq,
        idx,
        dSq: aq.worldCenter.distanceToSquared(this.camera.position),
      }))
      .sort((a, b) => a.dSq - b.dSq);

    const warmMul = this.settings.warm ? 1 : 0.35;
    for (let i = 0; i < this.interiorLights.length; i++) {
      const pl = this.interiorLights[i];
      const entry = ranked[i];
      if (!entry) {
        pl.intensity = 0;
        continue;
      }
      const { aq } = entry;
      const flicker = this.settings.warm
        ? 0.9 + 0.1 * Math.sin(this.animT * 3 + aq.index * 2.1)
        : 1;
      const distFade = clamp(1 - Math.sqrt(entry.dSq) / 70, 0.15, 1);
      const targetIntensity = 12.5 * this.settings.light * warmMul * flicker * distFade;
      pl.intensity = THREE.MathUtils.damp(pl.intensity, targetIntensity, 4, dt);
      _lightColor.setHex(aq.biome.fairyEmissive);
      pl.color.lerp(_lightColor, 1 - Math.exp(-5 * dt));

      // Place inside upper-front of the aquarium
      _tmpWorld.set(0, aq.height * 0.72, aq.depth * 0.18).applyMatrix4(aq.root.matrixWorld);
      pl.position.lerp(_tmpWorld, 1 - Math.exp(-8 * dt));
    }
  }

  private updateHover(): void {
    if (this.isRecordingViewport || !this.pointerIn || this.dragging) {
      this.clearHover();
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.fishHitRoots, true);
    if (hits.length > 0) {
      const gid = hits[0].object.userData.fishGlobalId as number | undefined;
      if (gid !== undefined) {
        const f = this.fishById.get(gid);
        if (f) {
          this.hoverFishId = gid;
          const aq = this.aquariums[f.aquariumIndex];
          this.callbacks.onHover({
            name: f.name,
            speciesName: f.speciesName,
            aquariumTitle: aq ? aq.title : '',
            x: this.pointerClient.x,
            y: this.pointerClient.y,
          });
          this.renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
    }
    this.clearHover();
  }

  private updateStatuses(): void {
    let changed = false;
    const map = new Map<number, { status: FishMotionState; label: string }>();
    for (const f of this.fishById.values()) {
      let status: FishMotionState;
      let label: string;
      if (!this.settings.playing || this.settings.speed === 0) {
        status = 'paused';
        label = 'pausado';
      } else if (f.vel > 0.08) {
        status = 'up';
        label = 'subindo';
      } else if (f.vel < -0.08) {
        status = 'down';
        label = 'descendo';
      } else {
        status = 'hold';
        label = 'paradinho';
      }
      if (status !== f.status) {
        f.status = status;
        f.statusLabel = label;
        changed = true;
      }
      map.set(f.globalId, { status, label });
    }
    if (changed) {
      this.callbacks.onStatusesChange(map);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl && !this.recorder.active) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    this.realT += dt;
    const sdt = this.settings.playing ? dt * this.settings.speed : 0;
    this.animT += sdt;

    for (let a = 0; a < this.aquariums.length; a++) {
      const aq = this.aquariums[a];
      for (let i = 0; i < aq.fishes.length; i++) {
        this.updateFish(aq.fishes[i], sdt, dt);
      }
      for (let i = 0; i < aq.plants.length; i++) {
        const pl = aq.plants[i];
        pl.group.rotation.z = pl.amp * Math.sin(this.animT * 0.8 + pl.phase);
      }
      if (aq.crab) {
        const c = aq.crab;
        const cx = c.centerX + c.walkAmp * Math.sin(this.animT * c.speed + c.phase);
        const dir = Math.cos(this.animT * c.speed + c.phase);
        c.group.position.x = cx;
        c.group.position.y = c.floorY + 0.24 + Math.abs(Math.sin(this.animT * 6 + c.phase)) * 0.02 * Math.abs(dir);
        const targetYaw = dir >= 0 ? -0.15 : Math.PI + 0.15;
        const dy = Math.atan2(Math.sin(targetYaw - c.yaw), Math.cos(targetYaw - c.yaw));
        c.yaw += dy * Math.min(1, dt * 4);
        c.group.rotation.y = c.yaw;
        for (let i = 0; i < c.legs.length; i++) {
          c.legs[i].rotation.z = 0.25 - (i % 3) * 0.15 + Math.sin(this.animT * 9 + i) * 0.12 * Math.abs(dir);
        }
        c.pincers[0].rotation.z = -1.2 + (frac(this.animT / 3.1 + c.phase) < 0.09 ? 0.5 : 0);
        c.pincers[1].rotation.z = -1.2 + (frac(this.animT / 3.1 + c.phase + 0.5) < 0.09 ? 0.5 : 0);
      }
      if (aq.propeller) {
        aq.propeller.rotation.x += sdt * 2.4;
      }
      aq.plasticMat.opacity = 0.25 + 0.055 * Math.sin(this.animT * 0.9 + aq.index);
    }

    this.mats.bubbleMat.opacity = 0.45 + 0.12 * Math.sin(this.animT * 1.3);
    this.env.updateDust(this.realT);
    this.updateCamera(dt);
    this.updatePooledLights(dt);
    this.updateHover();

    this.renderer.render(this.scene, this.camera);
    this.recorder.step(dt);

    this.statusAcc += dt;
    if (this.statusAcc > 0.2) {
      this.statusAcc = 0;
      this.updateStatuses();
    }

    this.frameCount++;
    if (this.frameCount === 3) {
      this.callbacks.onReady();
    }

    this.scheduleNextFrame();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerdown', this.onUnlockAudio);
    window.removeEventListener('keydown', this.onUnlockAudio);
    document.removeEventListener('visibilitychange', this.audio.handleVisibilityChange);

    this.controls.removeEventListener('start', this.onControlsStart);
    this.controls.removeEventListener('end', this.onControlsEnd);
    this.controls.dispose();

    this.recorder.dispose();
    this.audio.dispose();

    for (const aq of this.aquariums) {
      this.scene.remove(aq.root);
      disposeAquarium(aq, this.geos.set, this.mats.sharedMaterials, this.tex.sharedTextures);
    }
    this.env.dispose();
    this.geos.dispose();
    this.mats.dispose();
    this.tex.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (el.parentNode === this.container) {
      this.container.removeChild(el);
    }
  }
}
