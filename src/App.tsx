import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterCreate } from './components/CharacterCreate';
import { EudemonPanel, EudemonTab } from './components/EudemonPanel';
import { ForgeInventoryPanel } from './components/ForgeInventoryPanel';
import { GameHUD } from './components/GameHUD';
import { MapTeleportPanel } from './components/MapTeleportPanel';
import { NobilityModal } from './components/NobilityModal';
import { OfflineRewardModal } from './components/OfflineRewardModal';
import { RotateOverlay } from './components/RotateOverlay';
import { SettingsModal } from './components/SettingsModal';
import { sound } from './game/audio';
import { MoyuGameEngine } from './game/gameEngine';
import { MoyuRenderer } from './game/renderer';
import { CharacterSlotSummary, HatchReveal, HeroClassId, MapNpc, UiSnapshot } from './game/types';

type ActiveModal =
  | null
  | { kind: 'eudemon'; tab: EudemonTab }
  | { kind: 'forge' }
  | { kind: 'map' }
  | { kind: 'nobility' }
  | { kind: 'settings' };

function detectViewport() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isMobile = h <= 560 || (hasTouch && w <= 1024);
  const isPortraitPhone = h > w && w < 768;
  const zoom = h <= 520 ? 0.78 : h <= 640 ? 0.88 : 1.0;
  return { w, h, isMobile, isPortraitPhone, zoom };
}

export default function App() {
  const [inGame, setInGame] = useState(false);
  const [loadingPct, setLoadingPct] = useState<number | null>(null);
  const [saveSlots, setSaveSlots] = useState<Array<CharacterSlotSummary | null>>(() =>
    MoyuGameEngine.getSaveSlots()
  );
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [snap, setSnap] = useState<UiSnapshot | null>(null);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [hatchReveal, setHatchReveal] = useState<HatchReveal | null>(null);
  const [vp, setVp] = useState(() => detectViewport());
  const [dismissRotate, setDismissRotate] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MoyuGameEngine | null>(null);
  const rendererRef = useRef<MoyuRenderer | null>(null);
  const zoomRef = useRef<number>(vp.zoom);

  useEffect(() => {
    // Background warm preload while user is on Character Create screen
    if (!rendererRef.current) {
      rendererRef.current = new MoyuRenderer();
    }
    const onResize = () => {
      const next = detectViewport();
      zoomRef.current = next.zoom;
      setVp(next);
      if (!next.isPortraitPhone) setDismissRotate(false);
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

  const bootEngine = useCallback(async (engine: MoyuGameEngine) => {
    engineRef.current = engine;
    if (!rendererRef.current) {
      rendererRef.current = new MoyuRenderer();
    }

    setLoadingPct(15);
    await rendererRef.current.startPreload(
      (done, total) => {
        setLoadingPct(Math.round((done / Math.max(1, total)) * 100));
      },
      engine.mapId,
      engine.hero.classId
    );
    setLoadingPct(null);

    engine.onUiUpdate = (nextSnap) => setSnap(nextSnap);
    engine.onNpcInteract = (npc: MapNpc) => {
      if (npc.action === 'hatchery') setModal({ kind: 'eudemon', tab: 'hatchery' });
      else if (npc.action === 'evolution') setModal({ kind: 'eudemon', tab: 'evolution' });
      else if (npc.action === 'forge') setModal({ kind: 'forge' });
      else if (npc.action === 'teleport') setModal({ kind: 'map' });
    };
    engine.onHatchReveal = (reveal) => setHatchReveal(reveal);

    setInGame(true);
    engine.emitUiSnapshot(true);
  }, []);

  const handleStartNewInSlot = useCallback(
    (slotIndex: number, classId: HeroClassId, name: string) => {
      sound.unlock();
      MoyuGameEngine.deleteSlot(slotIndex);
      setActiveSlot(slotIndex);
      const engine = new MoyuGameEngine(classId, name, undefined, slotIndex);
      engine.saveGame();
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
        setSaveSlots(MoyuGameEngine.getSaveSlots());
        return;
      }
      setActiveSlot(slotIndex);
      const engine = new MoyuGameEngine(saved.hero.classId, saved.hero.name, saved, slotIndex);
      bootEngine(engine);
    },
    [bootEngine]
  );

  const handleDeleteSlot = useCallback((slotIndex: number) => {
    MoyuGameEngine.deleteSlot(slotIndex);
    setSaveSlots(MoyuGameEngine.getSaveSlots());
  }, []);

  const handleSwitchCharacter = useCallback(() => {
    engineRef.current?.saveGame();
    sound.setBgmTrack('none');
    setModal(null);
    setInGame(false);
    setSaveSlots(MoyuGameEngine.getSaveSlots());
    engineRef.current = null;
  }, []);

  const handleResetHero = useCallback(() => {
    MoyuGameEngine.deleteSlot(activeSlot);
    sound.setBgmTrack('none');
    setModal(null);
    setInGame(false);
    setSaveSlots(MoyuGameEngine.getSaveSlots());
    engineRef.current = null;
  }, [activeSlot]);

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
      engine.enterMap(hint);
    }
  }, []);

  // 60FPS Game Loop & Responsive Canvas Resize with Mobile Zoom
  useEffect(() => {
    if (!inGame) return;
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !engine || !renderer) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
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

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const z = zoomRef.current;
      try {
        engine.update(dt, width / z, height / z);
        renderer.render(ctx, engine, width, height, z);
      } catch (err) {
        console.error('[GameLoop Error]', err);
      }
    };
    rafId = requestAnimationFrame(frame);

    const onPageLeave = () => {
      engineRef.current?.saveGame();
    };
    window.addEventListener('beforeunload', onPageLeave);
    document.addEventListener('visibilitychange', onPageLeave);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('beforeunload', onPageLeave);
      document.removeEventListener('visibilitychange', onPageLeave);
    };
  }, [inGame]);

  // Keyboard Controls (Desktop)
  useEffect(() => {
    if (!inGame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        return;
      }

      if (e.code === 'Escape') {
        setModal(null);
        setHatchReveal(null);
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
  }, [inGame, modal]);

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

  if (!inGame) {
    return (
      <>
        <CharacterCreate
          slots={saveSlots}
          compactLandscape={vp.h <= 540}
          onStartNewInSlot={handleStartNewInSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
        />
        {vp.isPortraitPhone && !dismissRotate && (
          <RotateOverlay
            onDismiss={() => setDismissRotate(true)}
            onRequestLandscapeFullscreen={requestLandscapeFullscreen}
          />
        )}
      </>
    );
  }

  const engine = engineRef.current!;

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100dvh', overflow: 'hidden', background: '#08060a' }}>
      <canvas
        ref={canvasRef}
        className="touch-zone"
        style={{ display: 'block', cursor: 'crosshair' }}
        onPointerDown={(e) => {
          if (modal) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const z = zoomRef.current;
          const wx = (e.clientX - rect.left) / z + engine.cameraX;
          const wy = (e.clientY - rect.top) / z + engine.cameraY;
          engine.handleWorldClick(wx, wy, e.button === 2);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      {snap && (
        <GameHUD
          snap={snap}
          isMobile={vp.isMobile}
          onJoystickMove={(dx, dy) => engine.setJoystick(dx, dy)}
          onHoldAttack={(holding) => engine.setHoldingAttack(holding)}
          onCastSkill={(i) => engine.castSkill(i)}
          onCastPetSynergy={() => engine.castPetSynergy()}
          onDash={() => engine.performDash()}
          onCycleTarget={() => engine.cycleTarget()}
          onToggleMount={() => engine.toggleMount()}
          onQuestClick={handleQuestClick}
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
          onDeployPet={(id) => engine.deployEudemon(id)}
          onFusePet={(id) => engine.fuseEudemon(id)}
          onRecallPet={(id) => engine.recallEudemon(id)}
          onAdvanceTower={() => engine.advanceTowerFloor()}
          onExitTower={() => engine.enterMap('cronus')}
          onOpenModal={(m) => {
            engine.setJoystick(0, 0);
            engine.setHoldingAttack(false);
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
        />
      )}

      {snap && modal?.kind === 'eudemon' && (
        <EudemonPanel
          snap={snap}
          initialTab={modal.tab}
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
        />
      )}

      {snap && modal?.kind === 'forge' && (
        <ForgeInventoryPanel
          snap={snap}
          onClose={() => setModal(null)}
          onForge={(slot, type) => engine.forgeEquipment(slot, type)}
          onUseItem={(id) => engine.useBagItem(id)}
        />
      )}

      {snap && modal?.kind === 'map' && (
        <MapTeleportPanel
          snap={snap}
          onClose={() => setModal(null)}
          onTeleport={(mid, x, y) => engine.enterMap(mid, x, y)}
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
          slotIndex={activeSlot}
          heroName={snap.hero.name}
          heroLevel={snap.hero.level}
          soundMuted={snap.soundMuted}
          bgmMuted={snap.bgmMuted}
          hapticsEnabled={snap.hapticsEnabled}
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
          onImportSuccess={() => {
            setModal(null);
            handleLoadSlot(activeSlot);
          }}
          onSwitchCharacter={handleSwitchCharacter}
          onResetHero={handleResetHero}
          onClose={() => setModal(null)}
        />
      )}

      {snap?.pendingOfflineReward && (
        <OfflineRewardModal
          reward={snap.pendingOfflineReward}
          onClaim={() => engine.claimOfflineReward()}
        />
      )}

      {vp.isPortraitPhone && !dismissRotate && (
        <RotateOverlay
          onDismiss={() => setDismissRotate(true)}
          onRequestLandscapeFullscreen={requestLandscapeFullscreen}
        />
      )}
    </div>
  );
}
