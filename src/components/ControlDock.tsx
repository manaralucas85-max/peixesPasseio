import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Download,
  Fish,
  LayoutGrid,
  Music,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MUSIC_STYLES } from '../engine/audio';
import { estimateRecordingText, fmtSize } from '../engine/recorder';
import type {
  AppSettings,
  AquariumSummary,
  CameraMode,
  DockTab,
  RecordingConfig,
  RecordingStatus,
} from '../types';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  settings: AppSettings;
  onPatchSettings: (patch: Partial<AppSettings>) => void;
  aquariums: AquariumSummary[];
  focusedIndex: number;
  onFocusAquarium: (index: number) => void;
  onRegenerateGallery: () => void;
  onTugFish: (globalId: number) => void;
  onTugAll: () => void;
  onRandomizeMotions: () => void;
  onRestartAnim: () => void;
  onResetDefaults: () => void;
  onBoxColorChange: (hex: string) => void;
  onTakePhoto: () => void;
  recConfig: RecordingConfig;
  onPatchRecConfig: (patch: Partial<RecordingConfig>) => void;
  recStatus: RecordingStatus;
  onStartRec: () => void;
  onStopRec: () => void;
}

const TABS: { id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'gallery', label: 'Galeria', icon: LayoutGrid },
  { id: 'fish', label: 'Peixes', icon: Fish },
  { id: 'scene', label: 'Cena', icon: SlidersHorizontal },
  { id: 'music', label: 'Música', icon: Music },
  { id: 'record', label: 'Gravar', icon: Video },
];

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'tour', label: 'Passeio' },
  { id: 'float', label: 'Flutuar' },
  { id: 'overview', label: 'Panorâmica' },
  { id: 'free', label: 'Livre' },
];

export function ControlDock(props: ControlDockProps) {
  const {
    collapsed,
    onToggleCollapsed,
    activeTab,
    onTabChange,
    settings,
    onPatchSettings,
    aquariums,
    focusedIndex,
    onFocusAquarium,
    onRegenerateGallery,
    onTugFish,
    onTugAll,
    onRandomizeMotions,
    onRestartAnim,
    onResetDefaults,
    onBoxColorChange,
    onTakePhoto,
    recConfig,
    onPatchRecConfig,
    recStatus,
    onStartRec,
    onStopRec,
  } = props;

  const focused = aquariums[focusedIndex] ?? null;
  const total = aquariums.length;
  const isBusyRec = recStatus.active || recStatus.starting || recStatus.finalizing;

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(920px,calc(100vw-20px))] pointer-events-none flex flex-col items-center">
      {/* Compact handle & aquarium switcher bar attached to top of dock */}
      <div className="pointer-events-auto flex items-center gap-1.5 craft-surface rounded-t-2xl rounded-b-xl px-2.5 py-1.5 -mb-1.5 z-10">
        <button
          type="button"
          onClick={() => onFocusAquarium(focusedIndex - 1)}
          disabled={total <= 1}
          aria-label="Aquário anterior"
          className="craft-btn rounded-lg p-1.5 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="px-2 text-center min-w-[140px] max-w-[260px]">
          <div className="font-hand text-[17px] leading-tight text-[#1c4fa1] truncate">
            {focused ? focused.title : 'Carregando…'}
          </div>
          {total > 0 && (
            <div className="text-[11px] font-bold text-[#665949] tabular-nums leading-none mt-0.5">
              {focusedIndex + 1} / {total}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onFocusAquarium(focusedIndex + 1)}
          disabled={total <= 1}
          aria-label="Próximo aquário"
          className="craft-btn rounded-lg p-1.5 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="w-px h-6 bg-[#d6be96] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          title={collapsed ? 'Mostrar controles (H)' : 'Ocultar controles (H)'}
          className="craft-btn rounded-lg px-2.5 py-1 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-4 h-4" />
              <span>Controles</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4" />
              <span>Ocultar</span>
            </>
          )}
        </button>
      </div>

      {/* Collapsible main craft-paper tray */}
      {!collapsed && (
        <aside
          aria-label="Mesa de controles"
          className="pointer-events-auto relative w-full craft-surface rounded-2xl pt-3.5 pb-3 px-4 overflow-hidden"
        >
          {/* Decorative masking tape corners */}
          <span
            aria-hidden="true"
            className="craft-tape hidden sm:block absolute top-1.5 left-5 w-14 h-3 -rotate-3 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="craft-tape hidden sm:block absolute top-1.5 right-5 w-14 h-3 rotate-3 pointer-events-none"
          />

          {/* Tabs header row */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b-2 border-dashed border-[#e0c9a2] overflow-x-auto craft-scroll">
            <div className="flex items-center gap-1" role="tablist" aria-label="Seções de controle">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onTabChange(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-hand text-[17px] leading-none whitespace-nowrap shrink-0 cursor-pointer transition-colors border-2 ${
                      active
                        ? 'bg-[#2f6fd0] text-[#fffdf6] border-[#1c4fa1]'
                        : 'bg-transparent text-[#352c24] border-transparent hover:bg-[#fffdf6]/80 hover:border-[#d6be96]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onPatchSettings({ playing: !settings.playing })}
                className="craft-btn rounded-xl px-2.5 py-1 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {settings.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{settings.playing ? 'Pausar' : 'Iniciar'}</span>
              </button>
              <button
                type="button"
                onClick={onTakePhoto}
                title="Salvar foto PNG"
                className="craft-btn rounded-xl px-2.5 py-1 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Foto</span>
              </button>
            </div>
          </div>

          {/* Tab content body */}
          <div className="pt-2.5 max-h-[34vh] overflow-y-auto craft-scroll">
            {activeTab === 'gallery' && (
              <div className="flex flex-col gap-3">
                {/* Aquarium selector strip */}
                <div className="flex items-stretch gap-2 overflow-x-auto craft-scroll pb-1">
                  {aquariums.map((aq) => {
                    const isFocused = aq.index === focusedIndex;
                    return (
                      <button
                        key={aq.index}
                        type="button"
                        onClick={() => onFocusAquarium(aq.index)}
                        className={`flex flex-col text-left rounded-xl px-3 py-2 min-w-[148px] max-w-[180px] shrink-0 cursor-pointer border-2 transition-all ${
                          isFocused
                            ? 'bg-[#fffdf6] border-[#2f6fd0] shadow-sm -translate-y-0.5'
                            : 'bg-[#fffdf6]/70 border-[#e0c9a2] hover:bg-[#fffdf6] hover:border-[#c4a474]'
                        }`}
                      >
                        <div className="flex items-center gap-2 w-full">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-black/15"
                            style={{ backgroundColor: aq.boxColorHex }}
                            aria-hidden="true"
                          />
                          <span className="font-hand text-[17px] leading-tight text-[#1c4fa1] truncate">
                            {aq.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[#665949] truncate mt-0.5">
                          {aq.biomeName}
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#7d6e5c] tabular-nums mt-0.5">
                          {aq.fishCount} peixes · {aq.speciesCount} espécies
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Camera mode, count, speed & regenerate */}
                <div className="grid grid-cols-1 md:grid-cols-[1.35fr_0.9fr_0.9fr_auto] gap-3 items-end">
                  <div>
                    <span className="block text-[11.5px] font-extrabold text-[#665949] mb-1">
                      Movimento da câmera
                    </span>
                    <div className="grid grid-cols-4 gap-1 bg-[#ead9ba] p-1 rounded-xl border border-[#cfaF80]">
                      {CAMERA_MODES.map((m) => {
                        const active = settings.cameraMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => onPatchSettings({ cameraMode: m.id })}
                            className={`py-1 px-1.5 rounded-lg text-[12px] font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#fffdf6] text-[#1c4fa1] shadow-xs'
                                : 'text-[#5b4e40] hover:text-[#1c4fa1]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngCamSpeed">Suavidade / ritmo</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.cameraSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      id="rngCamSpeed"
                      type="range"
                      className="craft-range"
                      min={0.2}
                      max={2.2}
                      step={0.05}
                      value={settings.cameraSpeed}
                      onChange={(e) => onPatchSettings({ cameraSpeed: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngCount">Aquários na mesa</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.aquariumCount}
                      </span>
                    </div>
                    <input
                      id="rngCount"
                      type="range"
                      className="craft-range"
                      min={3}
                      max={16}
                      step={1}
                      value={settings.aquariumCount}
                      onChange={(e) => onPatchSettings({ aquariumCount: Number(e.target.value) })}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={onRegenerateGallery}
                    className="craft-btn craft-btn-primary rounded-xl px-3.5 py-2 text-[16px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Gerar novos</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'fish' && focused && (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[12.5px] font-bold text-[#665949]">
                    <span className="font-hand text-[18px] text-[#1c4fa1] mr-1.5">{focused.title}</span>
                    <span>{focused.biomeName}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>clique no peixe para puxar o fio</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onTugAll}
                      className="craft-btn rounded-xl px-3 py-1 text-[15px] cursor-pointer whitespace-nowrap"
                    >
                      Puxar todos
                    </button>
                    <button
                      type="button"
                      onClick={onRandomizeMotions}
                      className="craft-btn rounded-xl px-3 py-1 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Sortear ritmos</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {focused.fishes.map((f) => {
                    const statusColor =
                      f.status === 'up'
                        ? 'text-[#2d8f3b]'
                        : f.status === 'down'
                          ? 'text-[#d95522]'
                          : 'text-[#665949]';
                    return (
                      <button
                        key={f.globalId}
                        type="button"
                        onClick={() => onTugFish(f.globalId)}
                        className="flex flex-col text-left bg-[#fffdf6] border-2 border-[#e0c9a2] hover:border-[#2f6fd0] rounded-xl px-2.5 py-2 cursor-pointer transition-transform active:scale-95"
                      >
                        <div className="flex items-center gap-1.5 w-full">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 border-2 border-white shadow-xs"
                            style={{ backgroundColor: f.bodyHex }}
                            aria-hidden="true"
                          />
                          <span className="font-extrabold text-[13px] text-[#352c24] truncate">
                            {f.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#665949] truncate mt-0.5">
                          {f.speciesName}
                        </span>
                        <span className={`font-hand text-[13.5px] leading-tight mt-1 ${statusColor}`}>
                          {f.statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'scene' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngSpeed">Velocidade dos fios</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.speed.toFixed(1)}×
                      </span>
                    </div>
                    <input
                      id="rngSpeed"
                      type="range"
                      className="craft-range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={settings.speed}
                      onChange={(e) => onPatchSettings({ speed: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngSway">Balanço lateral</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.sway.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="rngSway"
                      type="range"
                      className="craft-range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={settings.sway}
                      onChange={(e) => onPatchSettings({ sway: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngThread">Espessura dos fios</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.thread.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="rngThread"
                      type="range"
                      className="craft-range"
                      min={0.4}
                      max={2.6}
                      step={0.05}
                      value={settings.thread}
                      onChange={(e) => onPatchSettings({ thread: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                      <label htmlFor="rngLight">Luz da mesa</label>
                      <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                        {settings.light.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="rngLight"
                      type="range"
                      className="craft-range"
                      min={0.4}
                      max={1.8}
                      step={0.05}
                      value={settings.light}
                      onChange={(e) => onPatchSettings({ light: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-[12.5px] font-extrabold text-[#352c24] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.warm}
                        onChange={(e) => onPatchSettings({ warm: e.target.checked })}
                        className="w-4 h-4 accent-[#2d8f3b] cursor-pointer"
                      />
                      <span>Luzinhas internas</span>
                    </label>
                    <label className="flex items-center gap-2 text-[12.5px] font-extrabold text-[#352c24] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.bubbles}
                        onChange={(e) => onPatchSettings({ bubbles: e.target.checked })}
                        className="w-4 h-4 accent-[#2d8f3b] cursor-pointer"
                      />
                      <span>Bolhas coladas</span>
                    </label>
                    {focused && (
                      <label className="flex items-center gap-2 text-[12.5px] font-extrabold text-[#352c24] cursor-pointer">
                        <span>Cor da caixa</span>
                        <input
                          type="color"
                          value={focused.boxColorHex}
                          onChange={(e) => onBoxColorChange(e.target.value)}
                          className="w-8 h-6 rounded border-2 border-[#c4a474] bg-[#fffdf6] cursor-pointer p-0.5"
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPatchSettings({ playing: !settings.playing })}
                      className="craft-btn rounded-xl px-2.5 py-1 text-[15px] flex items-center gap-1 cursor-pointer md:hidden"
                    >
                      {settings.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{settings.playing ? 'Pausar' : 'Iniciar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onRestartAnim}
                      className="craft-btn rounded-xl px-2.5 py-1 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                    <button
                      type="button"
                      onClick={onResetDefaults}
                      className="craft-btn rounded-xl px-2.5 py-1 text-[15px] cursor-pointer whitespace-nowrap"
                    >
                      Padrões
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'music' && (
              <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_auto] gap-3 items-end">
                <div>
                  <label htmlFor="selMusic" className="block text-[11.5px] font-extrabold text-[#665949] mb-1">
                    Estilo da musiquinha
                  </label>
                  <select
                    id="selMusic"
                    className="craft-select w-full"
                    value={settings.musicStyle}
                    onChange={(e) => onPatchSettings({ musicStyle: Number(e.target.value) })}
                  >
                    {MUSIC_STYLES.map((s, i) => (
                      <option key={s.name} value={i}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-[11.5px] font-extrabold text-[#665949]">
                    <label htmlFor="rngVol">Volume</label>
                    <span className="font-hand text-[14px] text-[#1c4fa1] tabular-nums">
                      {Math.round(settings.musicVol * 100)}%
                    </span>
                  </div>
                  <input
                    id="rngVol"
                    type="range"
                    className="craft-range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVol}
                    onChange={(e) => onPatchSettings({ musicVol: Number(e.target.value) })}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onPatchSettings({ sound: !settings.sound })}
                  className={`craft-btn rounded-xl px-3.5 py-2 text-[16px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    settings.sound ? 'craft-btn-primary' : ''
                  }`}
                >
                  {settings.sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  <span>{settings.sound ? 'Som ligado' : 'Som desligado'}</span>
                </button>
              </div>
            )}

            {activeTab === 'record' && (
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label htmlFor="recRes" className="block text-[11px] font-extrabold text-[#665949] mb-0.5">
                      Resolução 16:9
                    </label>
                    <select
                      id="recRes"
                      className="craft-select w-full"
                      disabled={isBusyRec}
                      value={recConfig.resolution}
                      onChange={(e) => onPatchRecConfig({ resolution: e.target.value })}
                    >
                      <option value="1280x720">1280×720 · HD</option>
                      <option value="1920x1080">1920×1080 · Full HD</option>
                      <option value="2560x1440">2560×1440 · QHD</option>
                      <option value="3840x2160">3840×2160 · 4K</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="recFps" className="block text-[11px] font-extrabold text-[#665949] mb-0.5">
                      Quadros/seg
                    </label>
                    <select
                      id="recFps"
                      className="craft-select w-full"
                      disabled={isBusyRec}
                      value={recConfig.fps}
                      onChange={(e) => onPatchRecConfig({ fps: Number(e.target.value) })}
                    >
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="recDur" className="block text-[11px] font-extrabold text-[#665949] mb-0.5">
                      Duração
                    </label>
                    <select
                      id="recDur"
                      className="craft-select w-full"
                      disabled={isBusyRec}
                      value={recConfig.duration}
                      onChange={(e) => onPatchRecConfig({ duration: Number(e.target.value) })}
                    >
                      <option value={15}>15 segundos</option>
                      <option value={30}>30 segundos</option>
                      <option value={60}>1 minuto</option>
                      <option value={120}>2 minutos</option>
                      <option value={180}>3 minutos</option>
                      <option value={300}>5 minutos</option>
                      <option value={600}>10 minutos</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="recFmt" className="block text-[11px] font-extrabold text-[#665949] mb-0.5">
                      Formato
                    </label>
                    <select
                      id="recFmt"
                      className="craft-select w-full"
                      disabled={isBusyRec}
                      value={recConfig.format}
                      onChange={(e) =>
                        onPatchRecConfig({ format: e.target.value === 'webm' ? 'webm' : 'mp4' })
                      }
                    >
                      <option value="mp4">MP4 · H.264 + AAC</option>
                      <option value="webm">WebM · compatível</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#352c24] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isBusyRec}
                        checked={recConfig.includeMusic}
                        onChange={(e) => onPatchRecConfig({ includeMusic: e.target.checked })}
                        className="w-4 h-4 accent-[#2d8f3b] cursor-pointer"
                      />
                      <span>Incluir música</span>
                    </label>
                    <span className="font-hand text-[14.5px] text-[#1c4fa1] tabular-nums">
                      {estimateRecordingText(recConfig)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isBusyRec ? (
                      <button
                        type="button"
                        onClick={onStartRec}
                        className="craft-btn craft-btn-rec rounded-xl px-3.5 py-1.5 text-[16px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Circle className="w-3.5 h-3.5 fill-current" />
                        <span>Gravar {recConfig.format.toUpperCase()}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStopRec}
                        disabled={recStatus.finalizing}
                        className="craft-btn craft-btn-stop rounded-xl px-3.5 py-1.5 text-[16px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Parar e salvar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onTakePhoto}
                      disabled={isBusyRec}
                      className="craft-btn rounded-xl px-3 py-1.5 text-[15px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Foto PNG</span>
                    </button>
                  </div>
                </div>

                {/* Progress & status */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2.5 rounded-full bg-[#e7d3ae] border border-[#c4a474] overflow-hidden">
                    <div
                      className="h-full bg-[#2f6fd0] transition-[width] duration-150"
                      style={{ width: `${(recStatus.progress * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <span className="text-[11.5px] font-bold text-[#352c24] tabular-nums truncate max-w-[55%]">
                    {recStatus.message}
                  </span>
                </div>

                {recStatus.resultUrl && recStatus.resultName && (
                  <div className="flex flex-wrap items-center gap-3 bg-[#fffdf6] border-2 border-[#c4a474] rounded-xl p-2">
                    <video
                      src={recStatus.resultUrl}
                      controls
                      playsInline
                      className="w-40 aspect-video rounded-lg bg-[#17120c] border border-[#d6be96]"
                    />
                    <div className="flex-1 min-w-[160px]">
                      <div className="text-[12px] font-extrabold text-[#2d8f3b] break-all">
                        {recStatus.resultName} · {fmtSize(recStatus.resultSize)}
                        {recStatus.savedToDisk ? ' · gravado no disco' : ''}
                      </div>
                      <a
                        href={recStatus.resultUrl}
                        download={recStatus.resultName}
                        className="craft-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[14.5px] mt-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{recStatus.savedToDisk ? 'Baixar cópia' : 'Baixar vídeo'}</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
