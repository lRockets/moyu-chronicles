import { useGameUpdates } from './updates';
import { adventure, clockDay, difficulties, trials, fieldEvents } from './game/world/progression';
import { act, hints, isGuideDismissed, refreshDay } from './game/quests/journal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterCreate } from './components/CharacterCreate';
import { CombatRecapCard } from './components/CombatRecapCard';
import type { EudemonTab } from './components/EudemonPanel';
import { GameHUD } from './components/GameHUD';
import { gothicConfirm, GothicConfirmHost, HotkeyHelpModal } from './components/GothicControls';
import { RotateOverlay } from './components/RotateOverlay';
import { SpotlightTour, type TourHudHint } from './components/SpotlightTour';
import { sound } from './game/audio';
import { MoyuGameEngine } from './game/gameEngine';
import {
  detectViewportMetrics,
  getStageContainerStyle,
  loadOrientationPrefs,
  saveOrientationPrefs,
  toStageLocal,
  type OrientationMode,
  type OrientationPrefs,
  type ViewportMetrics,
} from './game/orientation';
import { MoyuRenderer } from './game/renderer';
import { CharacterSlotSummary, HatchReveal, HeroClassId, MapNpc, UiSnapshot } from './game/types';

const EudemonPanel = React.lazy(() => import('./components/EudemonPanel').then((m) => ({ default: m.EudemonPanel })));
const ForgeInventoryPanel = React.lazy(() => import('./components/ForgeInventoryPanel').then((m) => ({ default: m.ForgeInventoryPanel })));
const MapTeleportPanel = React.lazy(() => import('./components/MapTeleportPanel').then((m) => ({ default: m.MapTeleportPanel })));
const NobilityModal = React.lazy(() => import('./components/NobilityModal').then((m) => ({ default: m.NobilityModal })));
const OfflineRewardModal = React.lazy(() => import('./components/OfflineRewardModal').then((m) => ({ default: m.OfflineRewardModal })));
const SettingsModal = React.lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const Handbook = React.lazy(() => import('./components/Handbook').then((m) => ({ default: m.Handbook })));

function formatCombatStats(e: MoyuGameEngine) {
  const m = e.meter;
  return `DPS ${m.dps} · 伤害 ${m.damage} · 幻兽 ${Math.round((m.pets / (m.damage || 1)) * 100)}%`;
}

type ActiveModal =
  | null
  | { kind: 'eudemon'; tab: EudemonTab }
  | { kind: 'forge' }
  | { kind: 'map' }
  | { kind: 'nobility' }
  | { kind: 'book'; page: number }
  | { kind: 'pause' }
  | { kind: 'hotkeys' }
  | { kind: 'settings' };

function readViewport(prefs: OrientationPrefs): ViewportMetrics {
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return detectViewportMetrics(window.innerWidth, window.innerHeight, hasTouch, prefs.mode, prefs.softRotation);
}

export default function App() {
  const [session, setSession] = useState<MoyuGameEngine | null>(null);
  const [saveError, setSaveError] = useState('');
  const [loadingPct, setLoadingPct] = useState<number | null>(null);
  const [saveSlots, setSaveSlots] = useState<Array<CharacterSlotSummary | null>>(() =>
    MoyuGameEngine.getSaveSlots()
  );

  const [snap, setSnap] = useState<UiSnapshot | null>(null);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [hatchReveal, setHatchReveal] = useState<HatchReveal | null>(null);
  const [orientPrefs, setOrientPrefs] = useState<OrientationPrefs>(() => loadOrientationPrefs());
  const [vp, setVp] = useState<ViewportMetrics>(() => readViewport(loadOrientationPrefs()));
  const [exitOpen, setExitOpen] = useState(false);
  const [manualTourOpen, setManualTourOpen] = useState(false);
  const [tourHudHint, setTourHudHint] = useState<TourHudHint | null>(null);

  const panelRef = useRef(false);
  const exitOpenRef = useRef(false);
  const tourActiveRef = useRef(false);
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MoyuGameEngine | null>(null);
  const updates = useGameUpdates(engineRef);
  const rendererRef = useRef<MoyuRenderer | null>(null);
  const orientPrefsRef = useRef<OrientationPrefs>(orientPrefs);
  const vpRef = useRef<ViewportMetrics>(vp);
  const zoomRef = useRef<number>(vp.zoom);
  vpRef.current = vp;
  zoomRef.current = vp.zoom;
  orientPrefsRef.current = orientPrefs;
  exitOpenRef.current = exitOpen;

  const updateOrientPrefs = useCallback((updater: (prev: OrientationPrefs) => OrientationPrefs) => {
    setOrientPrefs((prev) => {
      const next = updater(prev);
      orientPrefsRef.current = next;
      saveOrientationPrefs(next);
      const nextVp = readViewport(next);
      vpRef.current = nextVp;
      zoomRef.current = nextVp.zoom;
      setVp(nextVp);
      return next;
    });
  }, []);

  const setOrientationMode = useCallback(
    (mode: OrientationMode) => {
      updateOrientPrefs((prev) => ({ ...prev, mode }));
    },
    [updateOrientPrefs]
  );

  const flipSoftRotation = useCallback(() => {
    updateOrientPrefs((prev) => ({
      ...prev,
      softRotation: prev.softRotation === 90 ? -90 : 90,
    }));
  }, [updateOrientPrefs]);

  useEffect(() => {
    if (!rendererRef.current) {
      rendererRef.current = new MoyuRenderer();
    }
    const onResize = () => {
      const next = readViewport(orientPrefsRef.current);
      vpRef.current = next;
      zoomRef.current = next.zoom;
      setVp(next);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const requestLandscapeFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        return;
      }
      const orient = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      if (orient?.lock) {
        await orient.lock('landscape').catch(() => {});
      }
    } catch {
      // ignore unsupported fullscreen/orientation APIs
    }
  }, []);

  const enterLandscapeMode = useCallback(() => {
    let settled = false;
    const applyFallbackIfPortrait = () => {
      if (settled) return;
      if (window.innerHeight > window.innerWidth) {
        settled = true;
        setOrientationMode('soft_landscape');
      }
    };

    // Always arm the fallback timer immediately so a hanging or unsupported
    // fullscreen/orientation API (WeChat, iOS Safari, portrait-locked WebViews)
    // can never strand the user on the RotateOverlay.
    const timer = window.setTimeout(applyFallbackIfPortrait, 240);

    const tryNative = async () => {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        const orient = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
        if (orient?.lock) {
          await orient.lock('landscape');
        }
      } catch {
        // Native lock rejected or unsupported -> immediately fall back if still portrait
        window.clearTimeout(timer);
        applyFallbackIfPortrait();
      }
    };
    void tryNative();
  }, [setOrientationMode]);

  const bootEngine = useCallback(async (engine: MoyuGameEngine) => {
    const previous = engineRef.current;
    if (previous) {
      previous.onUiUpdate = undefined;
      previous.onSaveStatus = undefined;
    }
    engineRef.current = engine;
    setSession(null);
    setSaveError('');
    setHatchReveal(null);
    setModal(null);
    if (!rendererRef.current) {
      rendererRef.current = new MoyuRenderer();
    }

    setLoadingPct(0);
    await rendererRef.current.startPreload(
      (done, total) => {
        if (engineRef.current === engine) setLoadingPct(Math.round((done / Math.max(1, total)) * 100));
      },
      engine.mapId,
      engine.hero.classId
    );
    if (engineRef.current !== engine) return;
    setLoadingPct(null);
    engine.onSaveStatus = ok => setSaveError(ok ? '' : '保存失败，请检查浏览器存储空间并在设置中导出备份');

    engine.onUiUpdate = (nextSnap) => setSnap(nextSnap);
    engine.onNpcInteract = (npc: MapNpc) => {
      if (npc.action === 'hatchery') setModal({ kind: 'eudemon', tab: 'hatchery' });
      else if (npc.action === 'evolution') setModal({ kind: 'eudemon', tab: 'evolution' });
      else if (npc.action === 'forge') setModal({ kind: 'forge' });
      else if (npc.action === 'teleport') setModal({ kind: 'map' });
    };
    engine.onHatchReveal = (reveal) => setHatchReveal(reveal);

    setSession(engine);
    engine.emitUiSnapshot(true);
  }, []);

  const handleStartNewInSlot = useCallback(
    async (slotIndex: number, classId: HeroClassId, name: string, skipConfirm = false) => {
      sound.unlock();
      if (!skipConfirm && MoyuGameEngine.hasSlotData(slotIndex)) {
        const old = MoyuGameEngine.loadSlot(slotIndex);
        const label = old ? `「${old.hero.name}」Lv.${old.hero.level}` : '无法读取的存档';
        const ok = await gothicConfirm({
          title: '覆盖已有角色存档',
          message: `该职业已有${label}。重开新角色将永久覆盖该记录，确定继续吗？`,
          confirmText: '覆盖并重开',
          danger: true,
        });
        if (!ok) return;
      }
      const engine = new MoyuGameEngine(classId, name, undefined, slotIndex);
      if (!engine.saveGame()) {
        setSaveError('新角色保存失败，请检查浏览器存储权限和剩余空间');
        return;
      }
      setSaveSlots(MoyuGameEngine.getSaveSlots());
      bootEngine(engine);
    },
    [bootEngine]
  );

  const handleLoadSlot = useCallback(
    (slotIndex: number) => {
      sound.unlock();
      const saved = MoyuGameEngine.loadSlot(slotIndex);
      if (!saved) {
        setSaveError('无法读取该存档，请检查存档或浏览器存储权限');
        setSaveSlots(MoyuGameEngine.getSaveSlots());
        return;
      }

      if (saved.hero.classId === 'warrior' && saved.journal?.settings?.warrior3d) {
        try {
          if (localStorage.getItem('moyu_warrior_style_a_v1') !== '1') {
            saved.journal.settings.warrior3d = false;
            localStorage.setItem('moyu_warrior_style_a_v1', '1');
          }
        } catch {
          // ignore storage access errors
        }
      }

      const engine = new MoyuGameEngine(saved.hero.classId, saved.hero.name, saved, slotIndex);
      bootEngine(engine);
    },
    [bootEngine]
  );

  const handleDeleteSlot = useCallback((slotIndex: number) => {
    if (!MoyuGameEngine.deleteSlot(slotIndex)) {
      setSaveError('删除失败，请检查浏览器存储权限');
      return;
    }
    setSaveError('');
    setSaveSlots(MoyuGameEngine.getSaveSlots());
  }, []);

  const requestExit = useCallback(() => {
    const current = engineRef.current;
    if (!current || exitOpenRef.current) return;
    current.keysDown.clear();
    current.setJoystick(0, 0);
    current.setHoldingAttack(false);
    setExitOpen(true);
  }, []);

  const leaveGame = useCallback((action: 'switch' | 'exit' | 'delete') => {
    const current = engineRef.current;
    if (!current) return;
    const remove = action === 'delete';
    if (remove ? !MoyuGameEngine.deleteSlot(current.slotIndex) : !current.saveGame()) {
      setExitOpen(false);
      setModal({ kind: 'settings' });
      setSaveError(remove ? '删除失败，请检查浏览器存储权限' : '保存失败，请先导出存档备份');
      return;
    }
    engineRef.current = null;
    rendererRef.current?.dispose();
    rendererRef.current=null;
    setExitOpen(false);
    if (action === 'exit' && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    sound.setBgmTrack('none');
    setModal(null);
    setSnap(null);
    setHatchReveal(null);
    setManualTourOpen(false);
    setTourHudHint(null);
    setSession(null);
    setSaveError('');
    setSaveSlots(MoyuGameEngine.getSaveSlots());
  }, []);

  const handleQuestClick = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const active = engine.getActiveQuestSnapshot();
    if (!active) return;

    if (active.completed) {
      engine.claimActiveQuest();
      return;
    }

    const hint = active.def.actionHint;
    if (hint === 'hatchery') setModal({ kind: 'eudemon', tab: 'hatchery' });
    else if (hint === 'evolution') setModal({ kind: 'eudemon', tab: 'evolution' });
    else if (hint === 'forge') setModal({ kind: 'forge' });
    else if (hint === 'map') setModal({ kind: 'map' });
    else {
      // Directly teleport hero to the target stage!
      if(!engine.travel(hint))setModal({kind:'map'});
    }
  }, []);

  // 60FPS Game Loop & Responsive Canvas Resize with Mobile Zoom
  useEffect(() => {
    if (!session) return;
    const canvas = canvasRef.current;
    const engine = session;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;

    const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    if (!ctx) return;

    let width = vpRef.current.w;
    let height = vpRef.current.h;
    let adaptiveDprCap = 2;
    let slowSeconds = 0;
    let fastSeconds = 0;
    const computeDpr = () => {
      const mobileCaps = [1, 1.25, 1.5];
      const desktopCaps = [1, 1.35, 1.75];
      const caps = vpRef.current.isMobile ? mobileCaps : desktopCaps;
      const targetCap = caps[engine.journal.settings.quality] ?? 1.5;
      return Math.min(window.devicePixelRatio || 1, targetCap, engine.journal.settings.economy ? 1 : engine.journal.settings.adaptive ? adaptiveDprCap : 2);
    };
    const handleResize = () => {
      const dpr = computeDpr();
      width = vpRef.current.w;
      height = vpRef.current.h;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    let rafId = 0;
    let lastTime = performance.now();
    let quality = engine.journal.settings.quality;
    let sample = lastTime, frames = 0, cost = 0, nextFrame = 0, lastTick = 0;

    let hiddenAt: number | null = null;
    const resetInput = () => {
      engine.keysDown.clear();
      engine.setJoystick(0, 0);
      engine.setHoldingAttack(false);
    };
    const frame = (now: number) => {
      if (engineRef.current !== engine || hiddenAt !== null) return;
      rafId = requestAnimationFrame(frame);
      const cfg = engine.journal.settings;
      const deathCinema = !!(engine.death && !exitOpenRef.current && !panelRef.current && !engine.pendingOfflineReward);
      const paused = !!(exitOpenRef.current || panelRef.current || tourActiveRef.current || engine.death || engine.pendingOfflineReward);
      engine.setPaused(paused);
      if (now + 1 < nextFrame) return;
      const step = 1000 / (cfg.economy ? 30 : cfg.fps);
      nextFrame = now - nextFrame > step ? now + step : nextFrame + step;
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const z = zoomRef.current;
      try {
        const start = performance.now();
        if (canvas.width!==Math.round(width*computeDpr()) || quality !== cfg.quality || width !== vpRef.current.w || height !== vpRef.current.h) {
          quality = cfg.quality;
          handleResize();
        }
        if (deathCinema) {
          engine.updateDeathVfx(dt, width / z, height / z);
          if (now - lastTick >= 250) {
            lastTick = now;
            refreshDay(engine.journal, engine.hero);
          }
        } else if (paused) {
          if (now - lastTick < 250) return;
          lastTick = now;
          refreshDay(engine.journal, engine.hero);
          engine.emitUiSnapshot();
        } else {
          engine.update(dt, width / z, height / z);
        }
        renderer.render(ctx, engine, width, height, z);
        if (!paused) {
          frames++;
          cost += performance.now() - start;
        }
        if (now - sample >= 1000) {
          if (frames) {
            engine.fps = Math.round(frames * 1000 / (now - sample));
            engine.frameMs = Math.round(cost * 10 / frames) / 10;
            // Automatically lower DPR on struggling devices to hold smooth frame pacing
            if (engine.frameMs > 18 && adaptiveDprCap > 1) {
              slowSeconds++;
              fastSeconds = 0;
              if (slowSeconds >= 2) {
                adaptiveDprCap = Math.max(1, adaptiveDprCap - 0.25);
                slowSeconds = 0;
                handleResize();
              }
            } else if (engine.frameMs < 9 && adaptiveDprCap < 2) {
              fastSeconds++;
              slowSeconds = 0;
              if (fastSeconds >= 4) {
                adaptiveDprCap = Math.min(2, adaptiveDprCap + 0.25);
                fastSeconds = 0;
                handleResize();
              }
            } else {
              slowSeconds = 0;
            }
          }
          frames = cost = 0;
          sample = now;
        }
      } catch (err) {
        console.error('[GameLoop Error]', err);
      }
    };
    const suspend = () => {
      if (engineRef.current !== engine || hiddenAt !== null) return;
      setExitOpen(false);
      engine.setPaused(true);
      hiddenAt = Date.now();
      cancelAnimationFrame(rafId);
      resetInput();
      engine.saveGame();
      sound.setBgmTrack('none');
    };
    const syncVisibility = () => {
      if (engineRef.current !== engine) return;
      if (document.hidden) return suspend();
      if (hiddenAt === null) return;
      engine.computeOfflineRewards(hiddenAt);
      hiddenAt = null;
      lastTime = performance.now();
      engine.emitUiSnapshot(true);
      rafId = requestAnimationFrame(frame);
    };
    if (document.hidden) suspend();
    else rafId = requestAnimationFrame(frame);
    window.addEventListener('blur', resetInput);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', syncVisibility);
    document.addEventListener('visibilitychange', syncVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('blur', resetInput);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', syncVisibility);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [session]);

  useEffect(() => {
    panelRef.current = !!modal && (modal.kind === 'pause' || !!snap?.settings.pause ||
      (modal.kind === 'book' && modal.page === 7));
    if (!session || !modal) return;
    session.aim = null;
    session.keysDown.clear();
    session.setJoystick(0, 0);
    session.setHoldingAttack(false);
  }, [session, modal, snap?.settings.pause]);

  // Keyboard Controls (Desktop)
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || engine.death || engine.pendingOfflineReward || document.hidden) return;
      if (e.code === 'Escape' && exitOpenRef.current) {
        if (!e.repeat) setExitOpen(false);
        return;
      }
      if (exitOpenRef.current) return;
      if (e.repeat && ['KeyJ','KeyP', 'KeyH', 'KeyU', 'KeyB', 'KeyM', 'KeyN', 'KeyZ', 'KeyR', 'F1', 'F2', 'F3'].includes(e.code)) return;
      if ((e.target as HTMLElement)?.tagName === 'SELECT' || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        return;
      }

      if (e.code === 'Escape') {
        if (e.repeat) return;
        if (modal || hatchReveal) {
          setModal(null);
          setHatchReveal(null);
        } else {
          e.preventDefault();
          requestExit();
        }
        return;
      }

      if (modal?.kind === 'pause') return;
      if (e.code === 'KeyJ') {
        setModal(m => m?.kind === 'book' ? null : { kind: 'book', page: 0 });
        return;
      }
      if (e.code === 'KeyP') {
        setModal((m) => (m?.kind === 'eudemon' && m.tab === 'roster' ? null : { kind: 'eudemon', tab: 'roster' }));
        return;
      }
      if (e.code === 'KeyH') {
        setModal((m) => (m?.kind === 'eudemon' && m.tab === 'hatchery' ? null : { kind: 'eudemon', tab: 'hatchery' }));
        return;
      }
      if (e.code === 'KeyU') {
        setModal((m) => (m?.kind === 'eudemon' && m.tab === 'evolution' ? null : { kind: 'eudemon', tab: 'evolution' }));
        return;
      }
      if (e.code === 'KeyB') {
        setModal((m) => (m?.kind === 'forge' ? null : { kind: 'forge' }));
        return;
      }
      if (e.code === 'KeyM') {
        setModal((m) => (m?.kind === 'map' ? null : { kind: 'map' }));
        return;
      }
      if (e.code === 'KeyN') {
        setModal((m) => (m?.kind === 'nobility' ? null : { kind: 'nobility' }));
        return;
      }
      if (e.key === '?' || e.code === 'KeyK') {
        e.preventDefault();
        setModal((m) => (m?.kind === 'hotkeys' ? null : { kind: 'hotkeys' }));
        return;
      }

      if (modal) return;

      engine.keysDown.add(e.code);

      if (e.code === 'Digit1') engine.castSkill(0);
      else if (e.code === 'Digit2') engine.castSkill(1);
      else if (e.code === 'Digit3') engine.castSkill(2);
      else if (e.code === 'Space') {
        e.preventDefault();
        engine.castSkill(3);
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        engine.performDash();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        engine.cycleTarget();
      } else if (e.code === 'KeyR') {
        engine.toggleMount();
      } else if (e.code === 'KeyV') {
        engine.castPetSynergy();
      } else if (e.code === 'KeyQ') engine.useBagItem('hp_potion');
      else if (e.code === 'KeyE') engine.useBagItem('mp_potion');
      else if (e.code === 'KeyZ') engine.toggleAutoBattle();
      else if (e.code === 'KeyF') engine.pickupAllNearbyLoot();
      else if (e.code === 'F1') {
        e.preventDefault();
        engine.toggleQuickFuse(0);
      } else if (e.code === 'F2') {
        e.preventDefault();
        engine.toggleQuickFuse(1);
      } else if (e.code === 'F3') {
        e.preventDefault();
        engine.toggleQuickFuse(2);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.keysDown.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [session, modal, hatchReveal, requestExit]);

  if (loadingPct !== null) {
    return (
      <div
        style={{
          width: '100vw',
          height: '100dvh',
          background: 'radial-gradient(ellipse at center, #1e1328 0%, #08060a 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div className="gothic-panel" style={{ width: 'min(420px, 92vw)', padding: '24px 26px', textAlign: 'center' }}>
          <div className="gold-title-text" style={{ fontSize: 22, fontWeight: 900, letterSpacing: '0.14em' }}>
            魔 域 · 亚 特 编 年 史
          </div>
          <div style={{ fontSize: 12.5, color: '#cbb994', marginTop: 10 }}>
            正在开启卡诺萨星界传送门，预加载暗黑高清资源… {loadingPct}%
          </div>
          <div
            style={{
              height: 10,
              background: '#09060d',
              border: '1px solid #a17b3b',
              borderRadius: 5,
              overflow: 'hidden',
              marginTop: 12,
            }}
          >
            <div
              style={{
                width: `${loadingPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #991b1b, #f59e0b, #fde047)',
                transition: 'width 0.15s',
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  const warning = saveError && (
    <div role="alert" className="save-warning">{saveError}</div>
  );

  const updateNotice = updates.visible && modal?.kind !== 'settings' && (
    <aside id="release-note" className="gothic-panel" role="status">
      <span>{updates.failed ? '保存失败，已取消刷新。请在设置中导出备份。' :
        '发现新版 ' + updates.available.slice(0,8) + (session?.mapId === 'tower' ? '，更新会结束本次挑战。' : '')}</span>
      <button className="gothic-btn gothic-btn-gold" onClick={updates.apply}>{session?'保存并更新':'立即更新'}</button>
      <button className="gothic-btn" onClick={updates.later}>稍后</button>
    </aside>
  );

  if (!session) {
    return (
      <>
        <GothicConfirmHost />
        {updateNotice}
        {warning}
        <CharacterCreate
          slots={saveSlots}
          compactLandscape={vp.rawH <= 540 && vp.rawW >= vp.rawH}
          compactPortrait={vp.rawH > vp.rawW && vp.rawW < 640}
          onStartNewInSlot={handleStartNewInSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
        />
      </>
    );
  }

  const engine = session;
  const j = engine.journal;
  const stats = [
    j.settings.stats && engine.meter.damage ? formatCombatStats(engine) : '',
    j.settings.monitor ? `${engine.fps} FPS · ${engine.frameMs} ms · ${engine.particles.length} 粒子` : '',
  ].filter(Boolean).join(' ｜ ');
  const restore = (raw: string) => {
    if (engineRef.current !== engine) return '角色已切换，请重新打开设置';
    const next = MoyuGameEngine.importGame(raw, engine.slotIndex);
    if (typeof next === 'string') return next;
    void bootEngine(next);
    return null;
  };
  const showGuide = !isGuideDismissed() && j.guide < 5;
  const dismissGuide = () => {
    setManualTourOpen(false);
    setTourHudHint(null);
    if (showGuide) act(engine, 'guide', 5);
  };
  const stage = engine.stage, result=engine.result;
  const { forge, ...rewards } = hints(engine);
  const autoTourOpen = !modal && !exitOpen && !engine.death && !engine.pendingOfflineReward && !stage && !snap?.tower && showGuide;
  const tourActive = manualTourOpen || autoTourOpen;
  tourActiveRef.current = tourActive;

  return (
    <div className="stage-viewport">
      <GothicConfirmHost />
      <div
        ref={stageRootRef}
        className={`stage-root ${vp.isSoftRotated ? 'stage-soft-rotated' : ''} ${vp.isPortraitPlay ? 'stage-portrait' : ''}`}
        style={getStageContainerStyle(vp)}
      >
        {warning}
        {updateNotice}
        <canvas
          ref={canvasRef}
          className="touch-zone"
          style={{ display: 'block', cursor: 'crosshair' }}
          onPointerDown={(e) => {
            if (modal || exitOpen || tourActive) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const local = toStageLocal(e.clientX, e.clientY, rect, vp.rotation);
            const z = zoomRef.current;
            const wx = local.x / z + engine.cameraX;
            const wy = local.y / z + engine.cameraY;
            engine.handleWorldClick(wx, wy, e.button === 2);
          }}
          onContextMenu={(e) => e.preventDefault()}
        />

        {snap && (
          <GameHUD
            snap={snap}
            isMobile={vp.isMobile}
            isPortraitPlay={vp.isPortraitPlay}
            rotation={vp.rotation}
            orientationMode={orientPrefs.mode}
            onChangeOrientation={setOrientationMode}
            onFlipSoftRotation={flipSoftRotation}
            onJoystickMove={(dx, dy) => engine.setJoystick(dx, dy)}
          onHoldAttack={(holding) => engine.setHoldingAttack(holding)}
          onCastSkill={(i, angle) => engine.castSkill(i, angle)}
          onAim={aim => {engine.aim = aim;}}
          onBook={page=>setModal({kind:'book',page})}
          onHome={()=>act(engine,'home')}
          onPause={()=>setModal({kind:'pause'})}
          onOpenHotkeys={()=>setModal({kind:'hotkeys'})}
          hasReward={Object.values(rewards).some(Boolean)}
          stats={stats}
          onCastPetSynergy={() => engine.castPetSynergy()}
          onDash={() => engine.performDash()}
          onCycleTarget={() => engine.cycleTarget()}
          onToggleMount={() => engine.toggleMount()}
          onQuestClick={handleQuestClick}
          onFollowGuide={() => engine.followStageGuide()}
          onUseItem={(id) => engine.useBagItem(id)}
          onToggleAuto={() => engine.toggleAutoBattle()}
          onPickupAll={() => engine.pickupAllNearbyLoot()}
          onToggleMute={() => {
            sound.toggleMute();
            engine.emitUiSnapshot(true);
          }}
          onToggleBgm={() => {
            sound.toggleBgm();
            engine.emitUiSnapshot(true);
          }}
          onToggleFullscreen={requestLandscapeFullscreen}
          onExitGame={requestExit}
          onDeployPet={(id) => engine.deployEudemon(id)}
          onFusePet={(id) => engine.fuseEudemon(id)}
          onRecallPet={(id) => engine.recallEudemon(id)}
          onAdvanceTower={() => engine.advanceTowerFloor()}
          onExitTower={() => engine.enterMap('cronus')}
          onOpenModal={(m) => {
            if (m === 'eudemon') setModal({ kind: 'eudemon', tab: 'roster' });
            else if (m === 'hatchery') setModal({ kind: 'eudemon', tab: 'hatchery' });
            else if (m === 'evolution') setModal({ kind: 'eudemon', tab: 'evolution' });
            else if (m === 'forge') setModal({ kind: 'forge' });
            else if (m === 'map') setModal({ kind: 'map' });
            else if (m === 'nobility') setModal({ kind: 'nobility' });
            else if (m === 'settings') setModal({ kind: 'settings' });
          }}
          onMinimapClick={(wx, wy) => {
            engine.hero.targetX = wx;
            engine.hero.targetY = wy;
          }}
          tourHudHint={tourActive ? tourHudHint : null}
          onStartTour={() => {
            setModal(null);
            setManualTourOpen(true);
          }}
        />
      )}

      <React.Suspense fallback={null}>
      {snap && modal?.kind === 'eudemon' && (
        <EudemonPanel
          snap={snap}
          tab={modal.tab}
          onTabChange={(tab) => setModal({ kind: 'eudemon', tab })}
          hatchReveal={hatchReveal}
          onClearHatchReveal={() => setHatchReveal(null)}
          onClose={() => setModal(null)}
          onDeploy={(id) => engine.deployEudemon(id)}
          onFuse={(id) => engine.fuseEudemon(id)}
          onRecall={(id) => engine.recallEudemon(id)}
          onUseItem={(id) => engine.useBagItem(id)}
          onStartHatch={(eggId) => engine.startHatchingEgg(eggId)}
          onBatchHatch={() => engine.batchStartHatching()}
          onClaimHatch={(idx, inst) => engine.claimHatchedEgg(idx, inst)}
          onBatchClaim={() => engine.batchClaimHatched()}
          onEvolve={(mId, sId, mode, clov) => engine.evolveEudemon(mId, sId, mode, clov)}
          onBatchEvolve={(mId, mode, clov) => engine.batchEvolveEudemon(mId, mode, clov)}
          onBuyEgg={(spId) => engine.buyEggFromShop(spId)}
          onBuyItem={(itemId, cost) => engine.buyItemFromShop(itemId, cost)}
          onBuyGoldItem={(itemId, count) => engine.buyItemWithGold(itemId, count)}
        />
      )}

      {snap && modal?.kind === 'forge' && (
        <ForgeInventoryPanel
          snap={snap}
          onClose={() => setModal(null)}
          pity={engine.progress.pity}
          blackMarket={engine.getBlackMarketStatus()}
          onForge={(slot, type) => engine.forgeEquipment(slot, type)}
          onUseItem={(id) => engine.useBagItem(id)}
          onOpenAllGearBoxes={() => engine.openAllGearBoxes()}
          onGambleGear={(slot) => engine.gambleBlackMarketGear(slot)}
          onBuyBlackMarket={(kind) => engine.buyBlackMarketItem(kind)}
        />
      )}

      {snap && modal?.kind === 'map' && (
        <MapTeleportPanel
          snap={snap}
          onClose={() => setModal(null)}
          onTeleport={(mid,x,y,d) => engine.travel(mid,x,y,d)}
          onSweep={i=>adventure(engine,'sweep',i)}
          remaining={3-(engine.progress.sweepDay===clockDay()?engine.progress.sweeps:0)}
          onEnterTower={(floor) => engine.enterMagicTower(floor)}
        />
      )}

      {snap && modal?.kind === 'nobility' && (
        <NobilityModal
          snap={snap}
          onDonate={(currency) => engine.donateForNobility(currency)}
          onClose={() => setModal(null)}
        />
      )}

      {snap && modal?.kind === 'settings' && (
        <SettingsModal
          updates={updates}
          inChallenge={engine.mapId==='tower'}
          slotIndex={engine.slotIndex}
          heroName={snap.hero.name}
          heroLevel={snap.hero.level}
          soundMuted={snap.soundMuted}
          bgmMuted={snap.bgmMuted}
          hapticsEnabled={snap.hapticsEnabled}
          orientationMode={orientPrefs.mode}
          softRotation={orientPrefs.softRotation}
          isPortraitDevice={vp.isPortraitPhone}
          onChangeOrientation={setOrientationMode}
          onFlipSoftRotation={flipSoftRotation}
          onToggleSound={() => {
            sound.toggleMute();
            engine.emitUiSnapshot(true);
          }}
          onToggleBgm={() => {
            sound.toggleBgm();
            engine.emitUiSnapshot(true);
          }}
          onToggleHaptics={() => {
            sound.toggleHaptics();
            engine.emitUiSnapshot(true);
          }}
          onToggleFullscreen={requestLandscapeFullscreen}
          onExportSave={() => engine.exportSaveJson()}
          onImport={restore}
          onExitGame={requestExit}
          onSwitchCharacter={() => leaveGame('switch')}
          onResetHero={() => leaveGame('delete')}
          onClose={() => setModal(null)}
        />
      )}
      </React.Suspense>

      {!modal && !engine.death && !engine.pendingOfflineReward && result &&
        <section className="gothic-panel hb-clear">
          <b>{result.first?'首次通关':'挑战完成'} · {result.map} · {difficulties[result.difficulty]} {'★'.repeat(result.stars)}{'☆'.repeat(3-result.stars)}</b>
          <p>{result.seconds.toFixed(1)} 秒 · 倒下 {result.falls} 次 · 经验 +{result.exp.toLocaleString()}</p>
          <p>金币 +{result.gold.toLocaleString()}　魔石 +{result.stones.toLocaleString()}　物品 ×{result.items}</p>
          {!!result.event && <p>{fieldEvents[result.event]}</p>}
          {result.prize && <strong>{result.prize}</strong>}
          {result.recap && <CombatRecapCard recap={result.recap} classId={engine.hero.classId} />}
          <div className="hb-actions">
            {!!engine.groundLoot.length && <button className="gothic-btn" onClick={()=>{engine.pickupAllNearbyLoot(Infinity);engine.saveGame();}}>全部拾取</button>}
            <button className="gothic-btn" onClick={()=>engine.restartStage()}>重新挑战</button>
            {stage?.next && <button className="gothic-btn gothic-btn-gold" onClick={()=>engine.travel(stage.next!)}>下一关</button>}
            <button className="gothic-btn" onClick={()=>act(engine,'home')}>回城</button>
            <button className="gothic-btn" onClick={()=>engine.dismissStageClearNotice()}>关闭</button>
          </div>
        </section>}
      {!modal && !engine.death && !engine.pendingOfflineReward && snap?.towerRecap &&
        <section className="gothic-panel hb-clear">
          <b>🗼 无限魔塔 · 第 {snap.towerRecap.floor} 层通关 {snap.towerRecap.isFirst ? '🌟 首通纪录' : ''}</b>
          <p>{snap.towerRecap.rewards}</p>
          <CombatRecapCard recap={snap.towerRecap.recap} classId={engine.hero.classId} title="🗼 魔塔本层伤害复盘" />
          <div className="hb-actions">
            <button className="gothic-btn gothic-btn-gold" onClick={()=>engine.advanceTowerFloor()}>挑战第 {snap.towerRecap.floor + 1} 层</button>
            <button className="gothic-btn" onClick={()=>act(engine,'home')}>回城</button>
            <button className="gothic-btn" onClick={()=>engine.dismissTowerRecap()}>关闭</button>
          </div>
        </section>}
      {!modal && !engine.death && engine.trial?.finished && <section className="gothic-panel hb-clear">
        <b>{trials[engine.trial.id]} · {engine.trial.seconds.toFixed(1)} 秒</b><p>{engine.trial.message}</p>
        {engine.trial.recap && <CombatRecapCard recap={engine.trial.recap} classId={engine.hero.classId} title="⚔ 试炼伤害复盘" />}
        <div className="hb-actions">
          <button className="gothic-btn gothic-btn-gold" onClick={()=>act(engine,'home')}>回城</button>
        </div>
      </section>}
      <SpotlightTour
        active={tourActive}
        isMobile={vp.isMobile}
        isSafeZone={engine.mapId === 'cronus'}
        stageW={vp.w}
        stageH={vp.h}
        rotation={vp.rotation}
        stageRef={stageRootRef}
        onHudHintChange={setTourHudHint}
        onFinish={dismissGuide}
      />
      <React.Suspense fallback={null}>
      {modal?.kind === 'book' && <Handbook rotation={vp.rotation} e={engine} page={modal.page} close={()=>setModal(null)}
        restore={restore} open={kind=>setModal(kind==='hatchery'||kind==='evolution'?{kind:'eudemon',tab:kind}:{kind})}
        onStartTour={() => { setModal(null); setManualTourOpen(true); }} />}
      </React.Suspense>
      {modal?.kind === 'hotkeys' && <HotkeyHelpModal onClose={() => setModal(null)} />}
      {modal?.kind === 'pause' && <div className="hb-mask"><div className="gothic-panel hb-pop">
        <h2>战斗已暂停</h2><p>单机战斗和技能冷却已暂停。孵化、远征与世界活动照常计时。</p>
        <button className="gothic-btn gothic-btn-gold" onClick={()=>setModal(null)}>继续游戏</button>
        <button className="gothic-btn" onClick={()=>setModal({kind:'book',page:8})}>战斗设置</button>
        <button className="gothic-btn" onClick={requestExit}>退出游戏</button>
      </div></div>}
      {engine.death && !engine.pendingOfflineReward && (
        <div
          key={engine.death.at}
          className={`death-ritual-mask${Date.now() - engine.death.at > 1500 ? ' instant' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="death-ritual-title"
        >
          <div className="death-ritual-card">
            <div className="death-ritual-crest" aria-hidden="true">
              <span />
              <i>✝</i>
              <span />
            </div>
            <div className="death-ritual-sub">亚 特 战 史 · 陨 落 碑 铭</div>
            <h2 id="death-ritual-title" className="death-ritual-title">英 魂 陨 落</h2>
            <p className="death-ritual-epitaph">「{engine.death.epitaph}」</p>

            <div className="death-ritual-plaque">
              <div className="death-ritual-row">
                <span>陨落勇士</span>
                <b>{engine.hero.nobilityTitle} · {engine.hero.name}（Lv.{engine.hero.level} · 战力 {engine.hero.battlePower}）</b>
              </div>
              <div className="death-ritual-row">
                <span>陨落之地</span>
                <b>{engine.death.mapName}</b>
              </div>
              {!!engine.hits.length && <div className="death-ritual-row">
                <span>最近 {engine.hits.length} 击</span><b>共损失 {engine.hits.reduce((sum,x)=>sum+x.damage,0)} 生命 · {Array.from(new Set(engine.hits.map(x=>x.source))).join('、')}</b>
              </div>}
              {!!engine.death.damage && (
                <div className="death-ritual-row">
                  <span>致命一击</span>
                  <b className="death-ritual-dmg">{engine.death.source} · -{engine.death.damage.toLocaleString()}</b>
                </div>
              )}
              <div className="death-ritual-row">
                <span>重燃神佑</span>
                <b>满血满蓝复苏 · 全幻兽归位 · 3 秒圣光无敌</b>
              </div>
            </div>

            <div className="death-ritual-actions">
              <button type="button" className="gothic-btn death-btn-sanctuary" onClick={() => engine.revive(false)}>
                <span>🏰 魂归卡诺萨圣泉</span>
                <small>免费回城复活</small>
              </button>
              <button
                type="button"
                className="gothic-btn gothic-btn-gold death-btn-reignite"
                disabled={!!engine.trial || engine.hero.magicStones < 20}
                onClick={() => engine.revive(true)}
              >
                <span>✦ 圣光原地重燃</span>
                <small>{engine.trial?'试炼中无法原地复活':'消耗 20 魔石（当前 '+engine.hero.magicStones+'）'}</small>
              </button>
            </div>
          </div>
        </div>
      )}
      {exitOpen && (
        <div
          className="hb-mask"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-title"
          aria-describedby="exit-description"
          onClick={() => setExitOpen(false)}
        >
          <div className="gothic-panel exit-dialog" onClick={(e) => e.stopPropagation()}>
            <h2 id="exit-title" className="gold-title-text">退出游戏？</h2>
            <p id="exit-description">
              将保存「{engine.hero.name}」的进度到槽位 {engine.slotIndex + 1}，停止挂机并返回选角页。
              {engine.trial?'当前试炼将结束，已结算的奖励会保留。':engine.mapId === 'tower' && '当前魔塔挑战将结束，已通关的最高层数会保留。'}
            </p>
            <div>
              <button type="button" className="gothic-btn" onClick={() => setExitOpen(false)}>取消</button>
              <button type="button" className="gothic-btn gothic-btn-gold" onClick={() => leaveGame('exit')}>保存并退出</button>
            </div>
          </div>
        </div>
      )}

      {snap?.pendingOfflineReward && (
        <React.Suspense fallback={null}>
          <OfflineRewardModal
            reward={snap.pendingOfflineReward}
            onClaim={() => engine.claimOfflineReward()}
          />
        </React.Suspense>
      )}

      {vp.showRotatePrompt && (
        <RotateOverlay
          onEnterLandscape={enterLandscapeMode}
          onPlayPortrait={() => setOrientationMode('portrait')}
        />
      )}
      </div>
    </div>
  );
}
