export type SpeciesId =
  | 'clownfish'
  | 'angelfish'
  | 'pufferfish'
  | 'tang'
  | 'butterflyfish'
  | 'betta'
  | 'seahorse'
  | 'anglerfish'
  | 'jellyfish'
  | 'manta';

export type BiomeId =
  | 'sunny-reef'
  | 'tropical-lagoon'
  | 'deep-sea'
  | 'sunset-bay'
  | 'kelp-forest'
  | 'pastel-cove';

export type CameraMode = 'tour' | 'float' | 'overview' | 'free';

export type DockTab = 'gallery' | 'fish' | 'scene' | 'music' | 'record';

export type FishMotionState = 'up' | 'down' | 'hold' | 'paused';

export interface FishSummary {
  globalId: number;
  aquariumIndex: number;
  localIndex: number;
  name: string;
  speciesId: SpeciesId;
  speciesName: string;
  bodyHex: string;
  accentHex: string;
  status: FishMotionState;
  statusLabel: string;
}

export interface AquariumSummary {
  index: number;
  title: string;
  creator: string;
  biomeId: BiomeId;
  biomeName: string;
  boxColorHex: string;
  speciesCount: number;
  fishCount: number;
  fishes: FishSummary[];
}

export interface AppSettings {
  speed: number;
  sway: number;
  thread: number;
  light: number;
  warm: boolean;
  bubbles: boolean;
  playing: boolean;
  sound: boolean;
  musicStyle: number;
  musicVol: number;
  cameraMode: CameraMode;
  cameraSpeed: number;
  aquariumCount: number;
  seed: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  speed: 1,
  sway: 1,
  thread: 1,
  light: 1,
  warm: true,
  bubbles: true,
  playing: true,
  sound: true,
  musicStyle: 0,
  musicVol: 0.78,
  cameraMode: 'tour',
  cameraSpeed: 0.85,
  aquariumCount: 5,
  seed: 202612,
};

export interface HoverInfo {
  name: string;
  speciesName: string;
  aquariumTitle: string;
  x: number;
  y: number;
}

export interface PullPopup {
  id: number;
  text: string;
  x: number;
  y: number;
}

export interface RecordingConfig {
  resolution: string;
  fps: number;
  duration: number;
  format: 'mp4' | 'webm';
  includeMusic: boolean;
}

export interface RecordingStatus {
  active: boolean;
  finalizing: boolean;
  starting: boolean;
  progress: number;
  message: string;
  resultUrl: string | null;
  resultName: string | null;
  resultSize: number;
  savedToDisk: boolean;
  error: string | null;
}

export interface MusicStyleDef {
  name: string;
  bpm: number;
  wave: OscillatorType;
  attack: number;
  decay: number;
  gain: number;
  echo: number;
  perc?: boolean;
  pluck?: boolean;
  harmonic?: number;
  melody: number[];
  bass: number[] | null;
}
