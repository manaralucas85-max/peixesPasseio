import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { MUSIC_STYLES } from './engine/audio';
import { AquariumSceneController } from './engine/sceneController';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AquariumSummary,
  type DockTab,
  type HoverInfo,
  type PullPopup,
  type RecordingConfig,
  type RecordingStatus,
} from './types';

const INITIAL_REC_CONFIG: RecordingConfig = {
  resolution: '1920x1080',
  fps: 30,
  duration: 15,
  format: 'mp4',
  includeMusic: true,
};

const INITIAL_REC_STATUS: RecordingStatus = {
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

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<AquariumSceneController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const popupIdRef = useRef(1);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [aquariums, setAquariums] = useState<AquariumSummary[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('gallery');

  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [popups, setPopups] = useState<PullPopup[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [recConfig, setRecConfig] = useState<RecordingConfig>(INITIAL_REC_CONFIG);
  const [recStatus, setRecStatus] = useState<RecordingStatus>(INITIAL_REC_STATUS);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  const patchSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.musicStyle !== undefined && patch.musicStyle !== prev.musicStyle) {
          const st = MUSIC_STYLES[patch.musicStyle];
          if (st) showToast(st.name);
        }
        return next;
      });
    },
    [showToast],
  );

  // Mount Three.js controller once inside dedicated ref container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    try {
      const ctrl = new AquariumSceneController(el, DEFAULT_SETTINGS, {
        onReady: () => setReady(true),
        onError: (msg) => setErrorMsg(msg),
        onContextLost: (lost) => setContextLost(lost),
        onGalleryChange: (summaries, focus) => {
          setAquariums(summaries);
          setFocusedIndex(focus);
        },
        onFocusChange: (focus) => setFocusedIndex(focus),
        onStatusesChange: (map) => {
          setAquariums((prev) =>
            prev.map((aq) => ({
              ...aq,
              fishes: aq.fishes.map((f) => {
                const st = map.get(f.globalId);
                return st ? { ...f, status: st.status, statusLabel: st.label } : f;
              }),
            })),
          );
        },
        onHover: (info) => setHoverInfo(info),
        onPull: (x, y) => {
          const id = popupIdRef.current++;
          setPopups((prev) => [...prev.slice(-8), { id, text: 'puxão!', x, y }]);
          window.setTimeout(() => {
            setPopups((prev) => prev.filter((p) => p.id !== id));
          }, 880);
        },
        onToast: showToast,
        onRecordingStatus: (status) => setRecStatus(status),
        onEnsureSoundOn: () => {
          setSettings((prev) => (prev.sound ? prev : { ...prev, sound: true }));
        },
      });
      ctrlRef.current = ctrl;
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Não foi possível iniciar o WebGL.');
    }

    return () => {
      ctrlRef.current?.dispose();
      ctrlRef.current = null;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [showToast]);

  // Sync settings to Three.js controller without recreating canvas
  useEffect(() => {
    ctrlRef.current?.updateSettings(settings);
  }, [settings]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toUpperCase() ?? '';
      if (['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA'].includes(tag)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSettings((prev) => {
          const nextPlaying = !prev.playing;
          ctrlRef.current?.audio.chirp(nextPlaying);
          return { ...prev, playing: nextPlaying };
        });
      } else if (e.code === 'KeyR') {
        ctrlRef.current?.restartAnim();
        setSettings((prev) => ({ ...prev, playing: true }));
      } else if (e.code === 'KeyM') {
        setSettings((prev) => ({ ...prev, sound: !prev.sound }));
      } else if (e.code === 'KeyH') {
        setCollapsed((c) => !c);
      } else if (e.code === 'ArrowLeft') {
        ctrlRef.current?.focusAquarium(focusedIndex - 1);
      } else if (e.code === 'ArrowRight') {
        ctrlRef.current?.focusAquarium(focusedIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedIndex]);

  // Warn before closing tab during active recording
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (recStatus.active || recStatus.finalizing) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [recStatus.active, recStatus.finalizing]);

  const handleRegenerate = useCallback(() => {
    const nextSeed = Math.floor(Math.random() * 900000) + 100000;
    patchSettings({ seed: nextSeed });
    ctrlRef.current?.audio.pluck(587, 0.25);
    showToast('Nova exposição de aquários gerada!');
  }, [patchSettings, showToast]);

  const handleResetDefaults = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    showToast('Tudo de volta aos padrões');
  }, [showToast]);

  const focused = aquariums[focusedIndex] ?? null;
  const isRecording = recStatus.active || recStatus.starting;

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        className={`fixed inset-0 z-0 ${isRecording ? 'recording-stage' : ''}`}
      />

      {/* Subtle atmospheric vignette & paper grain */}
      <div className="fixed inset-0 z-[2] pointer-events-none scene-vignette" />
      <div className="fixed inset-0 z-[3] pointer-events-none scene-grain" />

      {/* Minimal top-left title & live focused aquarium caption (no pill clutter) */}
      <header className="fixed top-4 left-5 z-10 pointer-events-none max-w-[min(560px,68vw)]">
        <h1 className="font-hand text-[clamp(28px,3.8vw,46px)] leading-[1.02] text-[#1c4fa1] [text-shadow:2px_2px_0_rgba(255,253,246,0.92)]">
          Aquário de <span className="text-[#d95522]">Papelão</span>
        </h1>
        {focused && (
          <p className="mt-1 text-[13px] font-bold text-[#4d4135] leading-snug [text-shadow:0_1px_0_rgba(255,253,246,0.9)] truncate">
            <span>{focused.title}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>por {focused.creator}</span>
            <span className="mx-1.5 hidden sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline">{focused.biomeName}</span>
            <span className="mx-1.5 hidden md:inline" aria-hidden="true">·</span>
            <span className="hidden md:inline tabular-nums">
              {focused.fishCount} peixes ({focused.speciesCount} espécies)
            </span>
          </p>
        )}
      </header>

      {/* Static REC indicator during recording */}
      {isRecording && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-30 font-hand text-[17px] bg-[#c63f2e] text-white border-2 border-white rounded-xl px-4 py-1 shadow-lg pointer-events-none whitespace-nowrap"
        >
          REC · YouTube 16:9
        </div>
      )}

      {/* Top-right compact sound button */}
      <button
        type="button"
        onClick={() => patchSettings({ sound: !settings.sound })}
        aria-pressed={settings.sound}
        title="Ligar ou desligar som (M)"
        className={`fixed top-4 right-5 z-20 craft-btn rounded-xl px-3.5 py-1.5 text-[16px] flex items-center gap-2 cursor-pointer whitespace-nowrap ${
          settings.sound ? 'text-[#1c4fa1]' : 'text-[#665949] bg-[#f9efdc]'
        }`}
      >
        <span
          className={`inline-flex items-end gap-[2px] h-3.5 ${settings.sound ? '' : 'eq-muted'}`}
          aria-hidden="true"
        >
          <i className="eq-bar w-[2.5px] h-full bg-current rounded-full block" />
          <i
            className="eq-bar w-[2.5px] h-full bg-current rounded-full block"
            style={{ animationDelay: '0.15s' }}
          />
          <i
            className="eq-bar w-[2.5px] h-full bg-current rounded-full block"
            style={{ animationDelay: '0.3s' }}
          />
          <i
            className="eq-bar w-[2.5px] h-full bg-current rounded-full block"
            style={{ animationDelay: '0.45s' }}
          />
        </span>
        <span className="hidden sm:inline">{settings.sound ? 'Som ligado' : 'Som desligado'}</span>
      </button>

      {/* Collapsible bottom craft-paper control dock */}
      <ControlDock
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={settings}
        onPatchSettings={patchSettings}
        aquariums={aquariums}
        focusedIndex={focusedIndex}
        onFocusAquarium={(idx) => ctrlRef.current?.focusAquarium(idx)}
        onRegenerateGallery={handleRegenerate}
        onTugFish={(gid) => ctrlRef.current?.tugFish(gid)}
        onTugAll={() => ctrlRef.current?.tugAllFocused()}
        onRandomizeMotions={() => ctrlRef.current?.randomizeMotions()}
        onRestartAnim={() => {
          ctrlRef.current?.restartAnim();
          patchSettings({ playing: true });
        }}
        onResetDefaults={handleResetDefaults}
        onBoxColorChange={(hex) => ctrlRef.current?.setFocusedBoxColor(hex)}
        onTakePhoto={() => ctrlRef.current?.takePhoto()}
        recConfig={recConfig}
        onPatchRecConfig={(patch) => setRecConfig((prev) => ({ ...prev, ...patch }))}
        recStatus={recStatus}
        onStartRec={() => ctrlRef.current?.startRecording(recConfig)}
        onStopRec={() => ctrlRef.current?.stopRecording()}
      />

      {/* Hover tooltip over fish */}
      {hoverInfo && !isRecording && (
        <div
          className="fixed z-30 pointer-events-none craft-surface rounded-xl px-3 py-1.5"
          style={{ left: hoverInfo.x + 14, top: hoverInfo.y + 14 }}
        >
          <div className="font-hand text-[17px] leading-tight text-[#1c4fa1]">
            {hoverInfo.name}
          </div>
          <div className="text-[11px] font-bold text-[#665949] leading-tight">
            {hoverInfo.speciesName} · clique para puxar
          </div>
        </div>
      )}

      {/* Floating "puxão!" popups */}
      {popups.map((p) => (
        <div
          key={p.id}
          className="pull-float fixed z-30 pointer-events-none font-hand text-[22px] text-[#d95522] [text-shadow:1px_1px_0_#fffdf6]"
          style={{ left: p.x, top: p.y }}
        >
          {p.text}
        </div>
      ))}

      {/* Toast message */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 top-16 -translate-x-1/2 z-40 pointer-events-none font-hand text-[18px] bg-[#1c4fa1] text-[#fffdf6] px-5 py-1.5 rounded-xl border-2 border-[#fffdf6] shadow-lg transition-all duration-200 ${
          toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
        }`}
      >
        {toastMsg ?? ''}
      </div>

      {/* WebGL context lost overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f2e3cb]/95 text-center px-6">
          <h2 className="font-hand text-3xl text-[#1c4fa1]">Contexto 3D pausado</h2>
          <p className="mt-2 text-sm font-bold text-[#665949] max-w-md">
            O navegador pausou a placa gráfica temporariamente. Aguarde um instante ou recarregue a página.
          </p>
        </div>
      )}

      {/* Loading curtain */}
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center gap-2 bg-[#f2e3cb] transition-opacity duration-500 ${
          ready && !errorMsg ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {errorMsg ? (
          <div className="text-center px-6 max-w-md">
            <h2 className="font-hand text-3xl text-[#c63f2e]">Ops!</h2>
            <p className="mt-2 text-sm font-bold text-[#352c24]">{errorMsg}</p>
          </div>
        ) : (
          <>
            <h2 className="font-hand text-4xl text-[#1c4fa1]">Montando os aquários…</h2>
            <p className="font-hand text-lg text-[#665949]">
              colando as algas de EVA e pendurando os peixinhos
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
