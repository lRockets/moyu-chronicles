import { ChevronDown, Eye, EyeOff, Map as MapIcon, Menu, Pause, X } from 'lucide-react';
import '../styles/combat-bar.css';
import { useSkillGesture, type SkillInput } from './skillGesture';
import React, { useState } from 'react';
import { EUDEMON_SPECIES, HERO_CLASSES, MAPS, NOBILITY_TIERS } from '../game/data';
import { getActiveSkin } from '../game/skins';
import { toStageLocal, type OrientationMode, type StageRotation } from '../game/orientation';
import { UiSnapshot } from '../game/types';
import { MobileSkillCluster, MobileUtilityDock, VirtualJoystick } from './MobileControls';
import type { TourHudHint } from './SpotlightTour';

interface Props extends SkillInput {
  snap: UiSnapshot;
  isMobile: boolean;
  isPortraitPlay?: boolean;
  rotation?: StageRotation;
  orientationMode?: OrientationMode;
  onChangeOrientation?: (mode: OrientationMode) => void;
  onFlipSoftRotation?: () => void;
  onJoystickMove: (dx: number, dy: number) => void;
  onHoldAttack: (holding: boolean) => void;
  onCastPetSynergy: () => void;
  onDash: () => void;
  onCycleTarget: () => void;
  onToggleMount: () => void;
  onQuestClick: () => void;
  onFollowGuide: () => void;
  onUseItem: (itemId: string) => void;
  onToggleAuto: () => void;
  onPickupAll: () => void;
  onToggleMute: () => void;
  onToggleBgm: () => void;
  onToggleFullscreen: () => void;
  onExitGame: () => void;
  onBook: (page: number) => void;
  onHome: () => void;
  onPause: () => void;
  onOpenHotkeys: () => void;
  hasReward: boolean;
  stats: string;
  onDeployPet: (id: string) => void;
  onFusePet: (id: string) => void;
  onRecallPet: (id: string) => void;
  onAdvanceTower: () => void;
  onExitTower: () => void;
  onOpenModal: (modal: 'eudemon' | 'hatchery' | 'evolution' | 'forge' | 'map' | 'nobility' | 'settings') => void;
  onMinimapClick: (worldX: number, worldY: number) => void;
  tourHudHint?: TourHudHint | null;
  onStartTour?: () => void;
}

export const GameHUD: React.FC<Props> = React.memo(({
  snap,
  isMobile,
  isPortraitPlay = false,
  rotation = 0,
  orientationMode = 'auto',
  onChangeOrientation,
  onFlipSoftRotation,
  onJoystickMove,
  onHoldAttack,
  onCastSkill,
  onAim,
  onCastPetSynergy,
  onDash,
  onCycleTarget,
  onToggleMount,
  onQuestClick,
  onFollowGuide,
  onUseItem,
  onToggleAuto,
  onPickupAll,
  onToggleMute,
  onToggleBgm,
  onToggleFullscreen,
  onExitGame, onBook, onHome, onPause, onOpenHotkeys, hasReward, stats,
  onDeployPet,
  onFusePet,
  onRecallPet,
  onAdvanceTower,
  onExitTower,
  onOpenModal,
  onMinimapClick,
  tourHudHint = null,
  onStartTour,
}) => {
  const cfg = snap.settings;
  const [panel, setPanel] = useState<'menu' | 'map' | null>(null);
  const [leftExpanded, setLeftExpanded] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(true);
  const [pureView, setPureView] = useState(false);
  const effectivePureView = tourHudHint ? false : pureView;
  const effectiveLeftExpanded = tourHudHint === 'expand-left' ? true : leftExpanded;
  const effectiveMinimapOpen = tourHudHint === 'open-minimap' ? true : minimapOpen;
  const effectivePanel = tourHudHint === 'open-menu' ? 'menu' : panel;
  const expanded = effectivePanel === 'map';
  const simple = cfg.simple;
  const closePanel = () => setPanel(null);
  const barRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!panel) return;
    const dismiss = (event: PointerEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setPanel(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.code === 'Escape') event.stopImmediatePropagation();
      if (!['Enter', 'Space', 'Tab', 'ShiftLeft', 'ShiftRight'].includes(event.code)) setPanel(null);
    };
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [panel]);
  const { hero, eudemons, hatchSlots, bag, selectedTarget, chatLog, mapId, bossBanner, activeQuest, stageGuide, tower } = snap;
  const classDef = HERO_CLASSES[hero.classId];
  const activeSkin = getActiveSkin(hero.classId, snap.activeSkinId);
  const mapDef = MAPS[mapId];
  const nobTier = NOBILITY_TIERS[hero.nobilityRank || 0] || NOBILITY_TIERS[0];
  const comboColor =
    hero.comboCount >= 100
      ? '#f43f5e'
      : hero.comboCount >= 50
      ? '#fbbf24'
      : hero.comboCount >= 25
      ? '#c084fc'
      : hero.comboCount >= 10
      ? '#38bdf8'
      : '#e2e8f0';
  const gesture = useSkillGesture({ onCastSkill, onAim }, hero.facing, rotation);
  const now = snap.clock;
  const isXpActive = now < hero.xpActiveUntil;
  const xpReady = hero.xpEnergy >= 100;
  const dashCd = Math.max(0, (hero.dashCdUntil - now) / 1000);

  const activePets = eudemons.filter((p) => p.state === 'deployed' || p.state === 'fused');
  const readyEggsCount = hatchSlots.filter((s) => Date.now() >= s.startedAt + s.durationMs).length;

  const stage = snap.stages.find(s => s.id === mapId);
  const progress = stage && (stage.defeated === stage.total ? '已通关' : '剩余 '+(stage.total-stage.defeated)+'/'+stage.total);
  const hpPct = Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hero.mp / Math.max(1, hero.maxMp)) * 100));
  const expPct = Math.max(0, Math.min(100, (hero.exp / Math.max(1, hero.maxExp)) * 100));

  const hpPotCount = bag.find((b) => b.itemId === 'hp_potion')?.count || 0;
  const mpPotCount = bag.find((b) => b.itemId === 'mp_potion')?.count || 0;

  const channelColor: Record<string, string> = {
    system: '#fde68a',
    loot: '#c084fc',
    boss: '#fb7185',
    eudemon: '#38bdf8',
    combat: '#fb923c',
  };

  const minimapBg =
    mapId === 'cronus'
      ? 'radial-gradient(circle, #2a2138, #110d17)'
      : mapId === 'treeheart'
      ? 'radial-gradient(circle, #102a25, #071211)'
      : mapId === 'swamp'
      ? 'radial-gradient(circle, #211230, #0d0716)'
      : mapId === 'icefield' || mapId === 'frostpeak'
      ? 'radial-gradient(circle, #0e2842, #06101c)'
      : mapId === 'sanctum'
      ? 'radial-gradient(circle, #12234a, #070e22)'
      : mapId === 'citadel'
      ? 'radial-gradient(circle, #380e1d, #16040b)'
      : mapId === 'abyss' || mapId === 'throne' || mapId === 'tower'
      ? 'radial-gradient(circle, #2e0d24, #0d0414)'
      : 'radial-gradient(circle, #381814, #140808)';

  const renderStageStepper = () => {
    if(simple||tower)return null;
    const curStageIdx = snap.stages.findIndex((s) => s.id === mapId);
    const recStageIdx = stageGuide.recommendedStageId
      ? snap.stages.findIndex((s) => s.id === stageGuide.recommendedStageId)
      : snap.stages.length - 1;
    const anchorIdx = curStageIdx >= 0 ? curStageIdx : Math.max(0, recStageIdx);
    const windowSize = 5;
    const startIdx = Math.max(0, Math.min(snap.stages.length - windowSize, anchorIdx - 2));
    const visibleStages = snap.stages.slice(startIdx, startIdx + windowSize);

    return (
      <div
        className="stage-stepper stage-stepper-compact"
        role="button"
        tabIndex={0}
        onClick={() => {
          closePanel();
          onOpenModal('map');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            closePanel();
            onOpenModal('map');
          }
        }}
        title="关卡进度路线（点击打开十大关卡与魔塔）"
      >
        <span
          className={`stage-node ${mapId === 'cronus' ? 'stage-node-active' : 'stage-node-home'}`}
          title="卡诺萨城（安全区）"
        >
          城
        </span>
        {startIdx > 0 && <span className="stage-ellipsis">‹</span>}
        {visibleStages.map((st, idx) => {
          const num = startIdx + idx + 1;
          const isCurrent = st.id === mapId;
          const isRec = !isCurrent && st.id === stageGuide.recommendedStageId;
          const isCleared = Boolean(st.cleared);
          const def = MAPS[st.id];
          const label = num === 10 ? '王' : String(num);
          const cls = isCurrent
            ? 'stage-node-active'
            : isRec
            ? 'stage-node-next'
            : isCleared
            ? 'stage-node-cleared'
            : 'stage-node-locked';
          const statusTip = isCurrent
            ? '当前所在'
            : isCleared
            ? '已通关'
            : isRec
            ? '推荐下一关'
            : `推荐战力 ${def.recommendedBp}+`;

          return (
            <React.Fragment key={st.id}>
              <span className={`stage-connector ${isCleared || isCurrent ? 'stage-connector-lit' : ''}`} />
              <span
                className={`stage-node ${cls}`}
                title={`第${num}关 · ${def.name}（${statusTip}）`}
              >
                {label}
              </span>
            </React.Fragment>
          );
        })}
        {startIdx + windowSize < snap.stages.length && <span className="stage-ellipsis">›</span>}
      </div>
    );
  };

  const renderStageGuideBar = () => {
    if ((mapId === 'cronus' && tourHudHint !== 'show-guide-bar') || tower) return null;
    const isBossMode = stageGuide.kind === 'slay_boss';

    return (
      <div
        data-tour="stage-guide"
        className={`stage-guide-banner stage-guide-compact ${
          isBossMode ? 'stage-guide-boss' : stageGuide.kind === 'stage_clear' ? 'stage-guide-clear' : ''
        }`}
        style={{ borderColor: stageGuide.accentColor }}
      >
        <span className="stage-guide-text">{stageGuide.mobileText}</span>
        <button
          type="button"
          className="stage-guide-go"
          style={{
            borderColor: stageGuide.accentColor,
            color: isBossMode ? '#fecdd3' : '#fef08a',
          }}
          onClick={()=>{closePanel(); onFollowGuide()}}
        >
          {stageGuide.actionLabel}
        </button>
      </div>
    );
  };

  const renderTowerHud = () =>
    tower && (
      <div
        className="gothic-panel"
        style={{
          padding: '4px 9px',
          borderColor: tower.floorCleared ? '#fde047' : '#c084fc',
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          flexWrap: 'wrap', justifyContent: 'center', maxWidth: '100%',
          pointerEvents: 'auto',
          background: 'linear-gradient(90deg, rgba(46,16,78,0.92), rgba(16,10,28,0.94))',
        }}
      >
        <span style={{ fontSize: 10.5, fontWeight: 900, color: '#fde047', whiteSpace: 'nowrap' }}>
          {tower.trial || '🗼 魔塔第 '+tower.floor+' 层'}
        </span>
        <span style={{ fontSize: 9.5, color: '#e9d5ff', whiteSpace: 'nowrap' }}>
          {tower.floorCleared ? '✦ 本层已清空！' : `剩余敌人：${tower.remainingEnemies}`}
        </span>
        {tower.floorCleared ? (
          <button
            type="button"
            className="gothic-btn gothic-btn-gold"
            style={{ padding: '2px 8px', fontSize: 10 }}
            onClick={onAdvanceTower}
          >
            ⚡ 下一层 (第{tower.floor + 1}层)
          </button>
        ) : (
          <span style={{ fontSize: 9, color: '#fbbf24', whiteSpace: 'nowrap' }}>
            {tower.trial?'':'最高 '+tower.maxFloor+' 层'}
          </span>
        )}
        <button
          type="button"
          className="gothic-btn"
          style={{ padding: '2px 6px', fontSize: 9.5 }}
          onClick={onExitTower}
        >
          回城
        </button>
      </div>
    );

  const renderComboMeter = () =>
    hero.comboCount >= 2 && (
      <div
        style={{
          pointerEvents: 'none',
          textAlign: 'right',
          padding: '3px 8px',
          borderRadius: 6,
          background: 'linear-gradient(90deg, rgba(10,6,18,0.18), rgba(14,8,24,0.82))',
          borderRight: `3px solid ${comboColor}`,
        }}
      >
        <div
          style={{
            fontSize: 17,
            fontWeight: 900,
            lineHeight: 1,
            color: comboColor,
            textShadow: `0 0 12px ${comboColor}aa, 0 2px 3px #000`,
            fontStyle: 'italic',
          }}
        >
          {hero.comboCount}{' '}
          <span style={{ fontSize: 10, fontStyle: 'normal', letterSpacing: '0.08em' }}>COMBO</span>
        </div>
        {snap.comboBonusPct > 0 && (
          <div style={{ fontSize: 9, fontWeight: 800, color: '#fde047', marginTop: 2 }}>
            {hero.comboCount >= 100 ? '★战神连斩 ' : ''}伤害+{snap.comboBonusPct}%
          </div>
        )}
        <div style={{ width: 68, height: 3, background: 'rgba(255,255,255,0.18)', borderRadius: 2, marginLeft: 'auto', marginTop: 3, overflow: 'hidden' }}>
          <div
            style={{
              width: `${Math.min(100, (hero.comboTimer / 4.2) * 100)}%`,
              height: '100%',
              background: comboColor,
            }}
          />
        </div>
      </div>
    );

  const renderTargetBar = () =>
    selectedTarget && (
      <div
        className="gothic-panel"
        style={{
          width: isMobile ? 'min(238px, 100%)' : 'min(266px, 100%)',
          minWidth: 0,
          padding: '5px 9px 6px',
          borderColor: selectedTarget.isTreasureGoblin
            ? '#fde047'
            : selectedTarget.isBoss
            ? '#ef4444'
            : '#967236',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 11.5,
            lineHeight: 1.25,
            gap: 6,
          }}
        >
          <span
            style={{
              fontWeight: 900,
              color: selectedTarget.isTreasureGoblin
                ? '#fde047'
                : selectedTarget.isBoss
                ? '#fde047'
                : '#fca5a5',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {selectedTarget.isTreasureGoblin
              ? `💰 黄金宝藏地精 (逃跑 ${Math.max(0, selectedTarget.escapeTimer || 0).toFixed(1)}s)`
              : selectedTarget.isBoss
              ? `${selectedTarget.enraged ? '🔥[狂暴] ' : '☠ '}[${
                  selectedTarget.bossTier === 'mythic'
                    ? '神话'
                    : selectedTarget.bossTier === 'elite'
                    ? '精品'
                    : selectedTarget.bossTier === 'superior'
                    ? '上品'
                    : '良品'
                }] ${selectedTarget.name}`
              : `${selectedTarget.name} Lv.${selectedTarget.level}`}
          </span>
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 800,
              color: hero.battlePower >= selectedTarget.battlePower ? '#4ade80' : '#f87171',
              whiteSpace: 'nowrap',
            }}
          >
            战{selectedTarget.battlePower}
            {!isMobile &&
              (hero.battlePower - selectedTarget.battlePower <= -12
                ? ' (压制!)'
                : hero.battlePower - selectedTarget.battlePower >= 15
                ? ' (碾压)'
                : '')}
          </span>
        </div>
        <div
          style={{
            height: isMobile ? 16 : 17,
            background: '#09050a',
            border: '1px solid rgba(212,164,78,0.48)',
            borderRadius: 4,
            overflow: 'hidden',
            marginTop: 4,
            position: 'relative',
          }}
        >
          <div
            style={{
              width: `${Math.max(0, (selectedTarget.hp / selectedTarget.maxHp) * 100)}%`,
              height: '100%',
              background: selectedTarget.isBoss
                ? 'linear-gradient(90deg, #991b1b, #ef4444, #f59e0b)'
                : 'linear-gradient(90deg, #991b1b, #dc2626)',
              transition: 'width 0.1s',
            }}
          />
          <span
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10.5,
              lineHeight: 1,
              fontWeight: 800,
              fontVariantNumeric: 'tabular-nums',
              color: '#fff',
              textShadow: '0 1px 2px #000',
              whiteSpace: 'nowrap',
            }}
          >
            {Math.ceil(selectedTarget.hp).toLocaleString()} / {selectedTarget.maxHp.toLocaleString()}
          </span>
        </div>
        {selectedTarget.isBoss && selectedTarget.maxStagger ? (
          <div style={{ marginTop: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, lineHeight: 1.2, fontWeight: 800, color: selectedTarget.broken ? '#fde047' : '#fbbf24' }}>
              <span>{selectedTarget.broken ? '💥 韧性击破 · 易伤 +35%!' : '🛡 首领霸体 (-18%伤 · 破韧易伤+35%)'}</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{selectedTarget.broken ? '破防中' : `${Math.round(selectedTarget.stagger || 0)}/${selectedTarget.maxStagger}`}</span>
            </div>
            <div style={{ height: 5, background: '#0c0812', borderRadius: 2.5, overflow: 'hidden', marginTop: 2 }}>
              <div
                style={{
                  width: selectedTarget.broken ? '100%' : `${Math.min(100, ((selectedTarget.stagger || 0) / selectedTarget.maxStagger) * 100)}%`,
                  height: '100%',
                  background: selectedTarget.broken
                    ? 'linear-gradient(90deg, #fde047, #ffffff, #f59e0b)'
                    : 'linear-gradient(90deg, #b45309, #f59e0b, #fde047)',
                  transition: 'width 0.1s',
                }}
              />
            </div>
          </div>
        ) : null}
        {selectedTarget.isBoss && selectedTarget.heroDamageShare !== undefined && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 3,
              fontSize: 8.5,
              fontWeight: 800,
              color: selectedTarget.leadingRace ? '#4ade80' : '#fb7185',
            }}
          >
            <span>
              {selectedTarget.leadingRace ? '🏆 归属领先：你' : `⚠ 归属争夺：${selectedTarget.topRivalName || '宿敌'}`}
            </span>
            <span>
              你 {selectedTarget.heroDamageShare}% vs 最强对手 {100 - selectedTarget.heroDamageShare}%
            </span>
          </div>
        )}
      </div>
    );

  // Shared combat HUD for touch, rotated and desktop layouts.
  const renderMinimapBox = (wPx: number | string, hPx: number | string, compactDots = false) => (
      <div
        onClick={(e) => {
          e.stopPropagation();
          const local = toStageLocal(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), rotation);
          closePanel();
          onMinimapClick(
            (local.x / Math.max(1, local.width)) * mapDef.width,
            (local.y / Math.max(1, local.height)) * mapDef.height
          );
        }}
        title="点击小地图任意位置自动前往"
        style={{
          width: wPx,
          maxWidth: '100%',
          maxHeight: '100%',
          height: hPx,
          background: minimapBg,
          border: '1px solid #9a7432',
          borderRadius: 4,
          position: 'relative',
          overflow: 'hidden',
          cursor: 'crosshair',
        }}
      >
        {snap.minimapPets.map((pet, i) => (
          <div key={'pet'+i} style={{position:'absolute',left: (pet.x/mapDef.width)*100+'%',top:(pet.y/mapDef.height)*100+'%',width: compactDots ? 3.5 : 4,height: compactDots ? 3.5 : 4,background:'#4ade80',borderRadius:'50%',transform:'translate(-50%, -50%)'}}/>
        ))}
        {mapDef.portals.map((p) => (
          <div key={p.id} style={{ position: 'absolute', left: `${(p.x / mapDef.width) * 100}%`, top: `${(p.y / mapDef.height) * 100}%`, width: compactDots ? 5.5 : 6.5, height: compactDots ? 5.5 : 6.5, borderRadius: '50%', background: p.color, boxShadow: `0 0 4px ${p.color}`, transform: 'translate(-50%, -50%)' }} />
        ))}
        {snap.minimapMonsters.map((m, i) => (
          <div key={i} style={{ position: 'absolute', left: `${(m.x / mapDef.width) * 100}%`, top: `${(m.y / mapDef.height) * 100}%`, width: m.isBoss || m.isGoblin ? (compactDots ? 6 : 7.5) : (compactDots ? 3 : 3.5), height: m.isBoss || m.isGoblin ? (compactDots ? 6 : 7.5) : (compactDots ? 3 : 3.5), borderRadius: '50%', background: m.isGoblin ? '#fde047' : m.isBoss ? '#fbbf24' : '#ef4444', boxShadow: m.isBoss || m.isGoblin ? '0 0 5px #fbbf24' : undefined, transform: 'translate(-50%, -50%)' }} />
        ))}
        {snap.minimapRivals.map((r, i) => (
          <div key={`mr_${i}`} style={{ position: 'absolute', left: `${(r.x / mapDef.width) * 100}%`, top: `${(r.y / mapDef.height) * 100}%`, width: compactDots ? 4.5 : 5, height: compactDots ? 4.5 : 5, borderRadius: '50%', background: r.hostile ? '#f43f5e' : '#22d3ee', transform: 'translate(-50%, -50%)' }} />
        ))}
        <div style={{ position: 'absolute', left: `${(hero.x / mapDef.width) * 100}%`, top: `${(hero.y / mapDef.height) * 100}%`, width: compactDots ? 6 : 7, height: compactDots ? 6 : 7, borderRadius: '50%', background: '#fff', border: '1.5px solid #fbbf24', boxShadow: '0 0 6px #fde047', transform: 'translate(-50%, -50%)' }} />
      </div>
    );

  const boss=snap.minimapMonsters.find(m=>m.isBoss);
  const bearing=boss?['东','东南','南','西南','西','西北','北','东北'][(8+Math.round(Math.atan2(boss.y-hero.y,boss.x-hero.x)*4/Math.PI))%8]:'';
  const detail=expanded&&<div className="hb-mask" style={{pointerEvents:'auto'}} onClick={closePanel}>
    <div className="gothic-panel map-detail" onClick={ev=>ev.stopPropagation()}>
      <div>{tower?.trial||mapDef.name} · {progress || snap.minimapMonsters.length+' 名敌人'} {boss&&' · 首领在'+bearing+'方'}</div>
      {renderMinimapBox(420,225)}
      <div>点击地图前往 <button className="gothic-btn" onClick={()=>{closePanel(); onOpenModal('map')}}>关卡 / 魔塔</button>
        <button className="gothic-btn" onClick={closePanel}>收起</button></div>
    </div>
  </div>;
  const soft = rotation !== 0 || orientationMode === 'soft_landscape';
  const action = (label: string, run: () => void, badge = false) => (
    <button type="button" className="gothic-btn" onClick={() => { closePanel(); run(); }}>
      {label}{badge && <i className="hb-dot"/>}
    </button>
  );

  const combatBar = (
    <div ref={barRef} className={`combat-bar${isMobile ? ' is-mobile-hud' : ''}${effectivePureView ? ' is-pure-view' : ''}`}>
      {detail}
      <aside data-tour="hero-stack" className={`combat-left-stack${effectiveLeftExpanded && !effectivePureView ? '' : ' is-collapsed'}`} aria-label="角色状态与任务">
        {/* Always-Visible Hero Identity, Vitals, Nobility & Currency Card */}
        <section className="combat-hero-card">
          <div className="combat-hero-top">
            <div
              className="combat-hero-avatar"
              role="button"
              tabIndex={0}
              title={leftExpanded ? '点击收起左侧详情' : '点击展开左侧详情'}
              onClick={() => setLeftExpanded((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLeftExpanded((v) => !v);
                }
              }}
            >
              <img src={activeSkin.portrait} alt={hero.name} />
              <span className="combat-hero-lv">{hero.level}</span>
              {!leftExpanded && activeQuest?.completed && <i className="hb-dot" />}
            </div>

            <div className="combat-hero-meta">
              <div className="combat-hero-row1">
                <span className="combat-hero-name" title={hero.name}>{hero.name}</span>
                <span className="combat-hero-bp">战力 {hero.battlePower}</span>
                <button
                  type="button"
                  className="combat-left-toggle combat-hero-skin-btn"
                  title="打开角色皮肤幻化衣橱"
                  onClick={() => { closePanel(); onBook(15); }}
                  style={{ fontSize: 10, padding: '0 5px', width: 'auto', color: '#fde047' }}
                >
                  幻化
                </button>
                <button
                  type="button"
                  className="combat-left-toggle"
                  aria-expanded={leftExpanded}
                  aria-label={leftExpanded ? '收起左侧面板' : '展开左侧面板'}
                  title={leftExpanded ? '收起左侧详情' : '展开左侧详情'}
                  onClick={() => {
                    if (pureView) setPureView(false);
                    setLeftExpanded((v) => !v);
                  }}
                >
                  <ChevronDown size={13} />
                </button>
              </div>

              {effectiveLeftExpanded && !effectivePureView && (
                <div className="combat-hero-row2">
                  <button
                    type="button"
                    className="combat-nobility-btn"
                    onClick={() => { closePanel(); onOpenModal('nobility'); }}
                    title="点击进入帝国爵位圣殿（捐献晋升加战力与爆率）"
                    style={{ borderColor: `${nobTier.color}66`, color: nobTier.color }}
                  >
                    {nobTier.badge} {hero.nobilityTitle} ▸
                  </button>
                  <span className="combat-currency-ms" title="魔石">◈ {hero.magicStones}</span>
                  <span className="combat-currency-gold" title="金币">🪙 {hero.gold.toLocaleString()}</span>
                </div>
              )}
            </div>
          </div>

          <div className="combat-hero-bars">
            <div className="combat-bar-meter combat-bar-hp">
              <div className="combat-bar-fill" style={{ width: `${hpPct}%` }} />
              <span>
                生命 {Math.ceil(hero.hp)} / {hero.maxHp}
                {snap.heroWard ? ` (+🛡${snap.heroWard})` : ''}
              </span>
            </div>
            <div className="combat-bar-subrow">
              <div className="combat-bar-meter combat-bar-mp">
                <div className="combat-bar-fill" style={{ width: `${mpPct}%` }} />
                <span>魔力 {Math.ceil(hero.mp)}/{hero.maxMp}</span>
              </div>
              <div className="combat-bar-meter combat-bar-exp">
                <div className="combat-bar-fill" style={{ width: `${expPct}%` }} />
                <span>经验 {expPct.toFixed(0)}%</span>
              </div>
            </div>
            {hero.classId === 'necromancer' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#5eead4',
                  padding: '2px 4px 0',
                }}
              >
                <span>💀 亡灵军团：{snap.summonCount || 0} / {isXpActive ? 6 : 4}</span>
                <span style={{ color: '#c084fc' }}>☠ 可引爆残骸：{snap.corpseCount || 0}</span>
              </div>
            )}
          </div>
        </section>

        {effectiveLeftExpanded && !effectivePureView && (
          <div className="combat-left-details">
            {/* Always-Visible Active Eudemons Quick-Control Strip */}
            <div className="combat-pets-stack">
              {Array.from({ length: hero.maxDeployCount }).map((_, idx) => {
                const pet = activePets[idx];
                if (!pet) {
                  return (
                    <button
                      type="button"
                      key={`empty_${idx}`}
                      onClick={() => { closePanel(); onOpenModal('eudemon'); }}
                      className="combat-pet-empty"
                    >
                      <span>✦ 幻兽位 {idx + 1}（空闲）</span>
                      <b>点击出征 →</b>
                    </button>
                  );
                }

                const sp = EUDEMON_SPECIES[pet.speciesId];
                const petHpPct = Math.max(0, Math.min(100, (pet.hp / Math.max(1, pet.maxHp)) * 100));
                const isFused = pet.state === 'fused';

                return (
                  <div key={pet.id} className={`combat-pet-card${isFused ? ' is-fused' : ''}`}>
                    <div className="combat-pet-avatar">
                      <img src={sp?.portrait} alt={pet.name} />
                      <span>{isFused ? '合体' : '出征'}</span>
                    </div>
                    <div className="combat-pet-body">
                      <div className="combat-pet-head">
                        <span className="combat-pet-name">{pet.name}</span>
                        <span className="combat-pet-star">{pet.stars.toFixed(1)}★{pet.isThunder ? '⚡' : ''}</span>
                      </div>
                      <div className="combat-pet-hpbar">
                        <div style={{ width: `${petHpPct}%` }} />
                      </div>
                      <div className="combat-pet-foot">
                        <span>Lv.{pet.level} · F{idx + 1}</span>
                        <div className="combat-pet-btns">
                          {isFused ? (
                            <button type="button" className="gothic-btn" onClick={() => onDeployPet(pet.id)}>解体</button>
                          ) : (
                            <button type="button" className="gothic-btn gothic-btn-arcane" onClick={() => onFusePet(pet.id)}>合体</button>
                          )}
                          <button type="button" className="gothic-btn" onClick={() => onRecallPet(pet.id)}>召回</button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Always-Visible Main Quest Tracker */}
            {activeQuest && (
              <button
                type="button"
                onClick={() => { closePanel(); onQuestClick(); }}
                className={`combat-quest-card${activeQuest.completed ? ' is-done' : ''}`}
              >
                <div className="combat-quest-head">
                  <span>📜 主线 · {activeQuest.def.title}</span>
                  <b>{activeQuest.completed ? '✦ 点击领奖' : activeQuest.progressText}</b>
                </div>
                <div className="combat-quest-desc">{activeQuest.def.description}</div>
                <div className="combat-quest-reward">
                  奖励：◈ {activeQuest.def.rewardMs} 魔石 {activeQuest.def.rewardItems ? '+ 珍稀道具' : ''}
                </div>
              </button>
            )}

            {/* Always-Visible Semi-Transparent Live Combat & Loot Log (Desktop, click-through) */}
            {!simple && !isMobile && chatLog.length > 0 && (
              <div className="combat-live-log" aria-label="实时战报">
                {chatLog.slice(-6).map((msg) => (
                  <div key={msg.id} style={{ color: channelColor[msg.channel] || '#e8d9b8' }}>
                    <span>[{msg.time}]</span>
                    {msg.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>
      <div className="combat-actions" data-tour="top-actions">
        <button type="button" aria-label="打开小地图" title="小地图与自动寻路" onClick={()=>setPanel('map')}>
          <MapIcon size={isMobile ? 14 : 15}/><span>{tower?.trial || mapDef.name}{progress && <small>{progress}</small>}</span>
        </button>
        <button
          type="button"
          aria-pressed={pureView}
          aria-label={pureView ? '恢复完整界面' : '纯净视野'}
          title={pureView ? '恢复完整界面' : '纯净视野（收起外围面板）'}
          onClick={() => {
            closePanel();
            setPureView((v) => !v);
          }}
        >
          {pureView ? <EyeOff size={isMobile ? 14 : 15} /> : <Eye size={isMobile ? 14 : 15} />}
          {!isMobile && <span style={{ fontSize: 11 }}>{pureView ? '还原' : '纯净'}</span>}
        </button>
        <button type="button" aria-label="暂停" title="暂停" onClick={()=>{closePanel();onPause()}}>
          <Pause size={isMobile ? 14 : 15} fill="currentColor"/>
        </button>
        {!isMobile && (
          <button type="button" aria-label="快捷键图鉴" title="快捷键图鉴 [? / K]" onClick={()=>{closePanel();onOpenHotkeys()}}>
            <span style={{ fontWeight: 900, fontSize: 13 }}>?</span>
          </button>
        )}
        <button type="button" aria-expanded={effectivePanel === 'menu'} onClick={()=>setPanel(panel === 'menu' ? null : 'menu')}>
          {effectivePanel === 'menu' ? <X size={isMobile ? 15 : 16}/> : <Menu size={isMobile ? 15 : 16}/>}菜单
          {(hasReward || readyEggsCount>0) && <i className="hb-dot"/>}
        </button>
      </div>
      <div className="combat-target">
        {!effectivePureView && renderStageGuideBar()}
        {renderTargetBar()}
        {renderTowerHud()}
        {bossBanner && <div className="boss-banner" style={{color:bossBanner.color}}>{bossBanner.text}</div>}
      </div>
      {!effectivePureView && (
        <div className="combat-right-stack">
          <section data-tour="minimap" className={`combat-minimap${effectiveMinimapOpen ? '' : ' is-minimized'}`} aria-label="常驻小地图">
            <div className="combat-minimap-head">
              <span
                role="button"
                tabIndex={0}
                title="点击放大地图"
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setPanel('map');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPanel('map');
                  }
                }}
              >
                {snap.minimapMonsters.length > 0 ? `${snap.minimapMonsters.length} 敌` : '安全区'}
                {boss && ` · 首领${bearing}`}
              </span>
              <div>
                <button
                  type="button"
                  title="关卡 / 魔塔传送"
                  onClick={(e) => {
                    e.stopPropagation();
                    closePanel();
                    onOpenModal('map');
                  }}
                >
                  关卡
                </button>
                <button
                  type="button"
                  aria-expanded={minimapOpen}
                  title={minimapOpen ? '收起小地图' : '展开小地图'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMinimapOpen((v) => !v);
                  }}
                >
                  {minimapOpen ? '▴' : '▾'}
                </button>
              </div>
            </div>
            {effectiveMinimapOpen && (
              <div className="combat-minimap-canvas">
                {renderMinimapBox('100%', '100%', true)}
              </div>
            )}
          </section>
          <div className="combat-info">
            {stats && <div className="hb-mini">{stats}</div>}
            {renderComboMeter()}
          </div>
        </div>
      )}
      {effectivePanel === 'menu' && <section data-tour="menu-drawer" className="combat-drawer combat-menu gothic-panel" aria-label="游戏菜单">
        {renderStageStepper()}
        <div>
          {action('关卡 / 魔塔',()=>onOpenModal('map'))}
          {action('幻兽',()=>onOpenModal('eudemon'),readyEggsCount>0)}
          {action('冒险手册',()=>onBook(0),hasReward)}
          {action('锻造 / 背包',()=>onOpenModal('forge'))}
          {action('孵化所',()=>onOpenModal('hatchery'))}
          {action('幻化升星',()=>onOpenModal('evolution'))}
          {action('爵位',()=>onOpenModal('nobility'))}
          {action('联机',()=>onBook(7))}
          {onStartTour && action('🎓 新手引导', onStartTour)}
          {action('回城',onHome)}
          {action('设置与存档',()=>onOpenModal('settings'))}
          {action('战斗设置',()=>onBook(8))}
          {action('全屏',onToggleFullscreen)}
          {action(snap.bgmMuted?'开启音乐':'关闭音乐',onToggleBgm)}
          {action(snap.soundMuted?'开启音效':'关闭音效',onToggleMute)}
          {isMobile && onChangeOrientation && action(soft?'切回竖屏':'强制横屏',()=>onChangeOrientation(soft?'portrait':'soft_landscape'))}
          {rotation!==0 && onFlipSoftRotation && action('翻转横屏',onFlipSoftRotation)}
          {action('退出游戏',onExitGame)}
        </div>
      </section>}
    </div>
  );

  if (isMobile) {
    const isSafeZone = mapDef.isSafeZone;
    return (
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
        {combatBar}
        {/* BOTTOM-LEFT: Compact Translucent 360° Virtual Joystick */}
        <div
          data-tour="mobile-joystick"
          style={{
            position: 'absolute',
            bottom: 'max(4px, var(--safe-bottom, 0px))',
            left: isPortraitPlay ? 'max(2px, var(--safe-left, 0px))' : 'max(4px, var(--safe-left, 0px))',
            opacity: (cfg.opacity / 100) * (isSafeZone ? 0.58 : 0.72),
            transform: isPortraitPlay
              ? `translate(${cfg.stickX}px, -${cfg.stickY}px) scale(0.80)`
              : `translate(${cfg.stickX}px, -${cfg.stickY}px) scale(0.76)`,
            transformOrigin: 'left bottom',
            pointerEvents: 'auto',
          }}
        >
          <VirtualJoystick onMove={onJoystickMove} rotation={rotation} />
        </div>

        {/* Safe Zone auto-hides combat utility dock & skill wheel to keep Cronus City open */}
        {!isSafeZone && (
          <>
            {/* BOTTOM-CENTER: Slim Translucent Utility Dock */}
            <div
              style={{
                position: 'absolute',
                bottom: isPortraitPlay
                  ? 'calc(max(6px, var(--safe-bottom, 0px)) + 168px)'
                  : 'max(5px, var(--safe-bottom, 0px))',
                left: isPortraitPlay
                  ? '50%'
                  : 'calc((100% + max(8px, var(--safe-left, 0px)) - max(8px, var(--safe-right, 0px)) - 70px) / 2)',
                transform: isPortraitPlay ? 'translateX(-50%) scale(0.88)' : 'translateX(-50%) scale(0.84)',
                transformOrigin: 'center bottom',
                pointerEvents: 'auto',
              }}
            >
              <MobileUtilityDock
                snap={snap}
                onUseItem={onUseItem}
                onToggleAuto={onToggleAuto}
                onPickupAll={onPickupAll}
                onCycleTarget={onCycleTarget}
                onToggleMount={onToggleMount}
              />
            </div>

            {/* BOTTOM-RIGHT: Compact Scaled 7-Orb Combat Skill Wheel (clears minimap with breathing room) */}
            <div
              data-tour="mobile-skills"
              style={{
                position: 'absolute',
                bottom: 'max(2px, var(--safe-bottom, 0px))',
                right: isPortraitPlay ? 'max(4px, var(--safe-right, 0px))' : 'max(4px, var(--safe-right, 0px))',
                opacity: (cfg.opacity / 100) * 0.9,
                transform: isPortraitPlay
                  ? `translate(-${cfg.insetX}px, -${cfg.insetY}px) scale(${(cfg.scale / 100) * 0.82})`
                  : `translate(-${cfg.insetX}px, -${cfg.insetY}px) scale(${(cfg.scale / 100) * 0.76})`,
                transformOrigin: 'right bottom',
                pointerEvents: 'none',
              }}
            >
              <MobileSkillCluster
                snap={snap}
                rotation={rotation}
                onHoldAttack={onHoldAttack}
                onCastSkill={onCastSkill}
                onAim={onAim}
                onCastPetSynergy={onCastPetSynergy}
                onDash={onDash}
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
      {combatBar}
      {/* BOTTOM-CENTER: SLEEK TRANSLUCENT DUAL-ORB 魔域 HUD + LIVE BUFF STRIP */}
      <div className="combat-bottom-dock">
        {!pureView && snap.activeBuffs && snap.activeBuffs.length > 0 && (
          <div className="combat-buff-strip" aria-label="当前生效增益">
            {snap.activeBuffs.map((b) => (
              <div key={b.id} className="gothic-skill-wrap">
                <span className="combat-buff-pill" style={{ borderColor: `${b.color}99`, color: b.color }}>
                  <span>{b.icon}</span>
                  <span>{b.label}</span>
                  {b.remainSec !== undefined && <span style={{ color: '#fef08a' }}>{b.remainSec}s</span>}
                </span>
                <div className="gothic-tooltip-pop">
                  <div className="gothic-tooltip-title" style={{ color: b.color }}>
                    <span>{b.icon} {b.label}</span>
                    {b.remainSec !== undefined && <span>剩余 {b.remainSec}s</span>}
                  </div>
                  <div className="gothic-tooltip-desc">{b.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: 0,
            pointerEvents: 'auto',
          }}
        >
        <div className="orb-shell" style={{ zIndex: 3, marginRight: -12 }}>
          <div className="orb-glass">
            <div className="orb-liquid orb-liquid-hp" style={{ height: `${hpPct}%` }} />
            <div className="orb-gloss" />
            <div className="orb-text">
              <span style={{ fontSize: 9.5, color: '#fecaca', letterSpacing: '0.08em' }}>生命</span>
              <span>{Math.ceil(hero.hp)}</span>
              <span style={{ fontSize: 9.5, opacity: 0.85 }}>/ {hero.maxHp}</span>
            </div>
          </div>
        </div>

        <div
          className="gothic-panel combat-dock-panel"
          style={{
            padding: '8px 18px 7px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            zIndex: 2,
            minWidth: 530,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 900, color: xpReady || isXpActive ? '#fde047' : '#fb923c', whiteSpace: 'nowrap' }}>
              {isXpActive ? '🔥 XP觉醒爆发中!' : xpReady ? '⚡ XP已蓄满 [Space]' : 'XP 怒气'}
            </span>
            <div style={{ flex: 1, height: 9, background: '#08050b', border: '1px solid #9a7432', borderRadius: 4, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, isXpActive ? ((hero.xpActiveUntil - now) / Math.max(12000, snap.xpDurationMs || 12000)) * 100 : hero.xpEnergy))}%`,
                  height: '100%',
                  background: isXpActive ? 'linear-gradient(90deg, #f59e0b, #fef08a, #ef4444)' : 'linear-gradient(90deg, #991b1b, #ef4444, #fbbf24)',
                  transition: 'width 0.12s',
                }}
              />
            </div>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a', minWidth: 34, textAlign: 'right' }}>
              {isXpActive ? `${Math.ceil((hero.xpActiveUntil - now) / 1000)}s` : `${Math.floor(hero.xpEnergy)}%`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
            <div data-tour="combat-skills" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {classDef.skills.map((sk, idx) => {
              const cdRemain = Math.max(0, ((hero.skillCds[sk.id] || 0) - now) / 1000);
              const disabled = sk.isXp ? !xpReady : cdRemain > 0 || hero.mp < sk.mpCost;
              return (
                <div key={sk.id} className="gothic-skill-wrap">
                  <button
                    {...gesture(idx)}
                    className={`gothic-btn ${sk.isXp && xpReady ? 'xp-ready-btn gothic-btn-crimson' : ''}`}
                    style={{
                      width: sk.isXp ? 60 : 52,
                      height: 50,
                      padding: 2,
                      flexDirection: 'column',
                      gap: 2,
                      position: 'relative',
                      overflow: 'hidden',
                      borderColor: sk.isXp ? '#fbbf24' : sk.color,
                      opacity: disabled && !sk.isXp ? 0.65 : 1,
                    }}
                  >
                    <span style={{ position: 'absolute', top: 2, left: 4, fontSize: 9, color: '#e5d4b0', opacity: 0.85 }}>{sk.key}</span>
                    <span style={{ fontSize: 11.5, fontWeight: 900, color: sk.isXp ? '#fef08a' : sk.color, marginTop: 6 }}>{sk.shortName}</span>
                    <span style={{ fontSize: 8.5, color: idx === 2 && hero.skillMastery > 0 ? '#fde047' : '#b8a88a' }}>
                      {sk.isXp ? 'XP满释放' : idx === 2 && hero.skillMastery > 0 ? `奥义Lv.${hero.skillMastery}` : `${sk.mpCost}MP`}
                    </span>
                    {cdRemain > 0 && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13.5, fontWeight: 900, color: '#fef08a' }}>
                        {cdRemain.toFixed(1)}
                      </div>
                    )}
                  </button>
                  <div className="gothic-tooltip-pop">
                    <div className="gothic-tooltip-title" style={{ color: sk.color }}>
                      <span>{sk.name}</span>
                      <span style={{ fontSize: 10.5, color: '#fde68a' }}>[{sk.key}]</span>
                    </div>
                    <div className="gothic-tooltip-meta">
                      {sk.isXp ? '消耗：100% XP 怒气' : `魔力 ${sk.mpCost} · 冷却 ${sk.cooldown}s`}
                      {idx === 2 && hero.skillMastery > 0 ? ` · 奥义 Lv.${hero.skillMastery}` : ''}
                    </div>
                    <div className="gothic-tooltip-desc">{sk.description}</div>
                  </div>
                </div>
              );
            })}

            {snap.petSynergy && (
              <div className="gothic-skill-wrap">
                <button
                  onClick={onCastPetSynergy}
                  className={`gothic-btn ${snap.petSynergy.cdRemain <= 0 ? 'gothic-btn-gold' : ''}`}
                  style={{
                    width: 56,
                    height: 50,
                    padding: 2,
                    flexDirection: 'column',
                    gap: 1,
                    position: 'relative',
                    overflow: 'hidden',
                    borderColor: snap.petSynergy.skill.color,
                    opacity: snap.petSynergy.cdRemain > 0 ? 0.65 : 1,
                  }}
                >
                  <span style={{ position: 'absolute', top: 1, left: 4, fontSize: 8.5, color: '#fde68a' }}>V</span>
                  <span style={{ fontSize: 10.5, fontWeight: 900, color: snap.petSynergy.skill.color, marginTop: 6 }}>
                    {snap.petSynergy.skill.shortName}
                  </span>
                  <span style={{ fontSize: 8.5, color: '#fef08a' }}>🐉协战技</span>
                  {snap.petSynergy.cdRemain > 0 && (
                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.74)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 900, color: '#fde047' }}>
                      {snap.petSynergy.cdRemain.toFixed(0)}
                    </div>
                  )}
                </button>
                <div className="gothic-tooltip-pop">
                  <div className="gothic-tooltip-title" style={{ color: snap.petSynergy.skill.color }}>
                    <span>🐉 {snap.petSynergy.skill.name}</span>
                    <span>[V]</span>
                  </div>
                  <div className="gothic-tooltip-meta">
                    {snap.petSynergy.petName} ({snap.petSynergy.petStars.toFixed(1)}★) · 冷却 {snap.petSynergy.skill.cooldown}s
                  </div>
                  <div className="gothic-tooltip-desc">{snap.petSynergy.skill.description}</div>
                </div>
              </div>
            )}

            <div className="gothic-skill-wrap">
              <button
                className="gothic-btn gothic-btn-arcane"
                onClick={onDash}
                style={{ width: 46, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }}
              >
                <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8, color: '#bae6fd' }}>Shft</span>
                <span style={{ fontSize: 14, marginTop: 4 }}>💨</span>
                <span style={{ fontSize: 9.5 }}>闪避</span>
                {dashCd > 0 && (
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, color: '#7dd3fc' }}>
                    {dashCd.toFixed(1)}
                  </div>
                )}
              </button>
              <div className="gothic-tooltip-pop">
                <div className="gothic-tooltip-title"><span>💨 无敌闪避突进</span><span>[Shift]</span></div>
                <div className="gothic-tooltip-desc">朝当前方向疾速突进并获得 0.3s 无敌帧，成功躲开 BOSS 红圈额外回复 12% XP 怒气。</div>
              </div>
            </div>

            <div style={{ width: 1, height: 38, background: 'rgba(212,164,78,0.35)', margin: '0 2px' }} />
            </div>

            <div data-tour="combat-utils" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <button className="gothic-btn" onClick={() => onUseItem('hp_potion')} style={{ width: 42, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }} title="圣血魔药 (Q)">
              <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8.5, color: '#fca5a5' }}>Q</span>
              <span style={{ fontSize: 15 }}>🧪</span>
              <span style={{ fontSize: 9.5, color: '#fca5a5' }}>{snap.potionSeconds ? snap.potionSeconds+'s' : '×'+hpPotCount}</span>
            </button>

            <button className="gothic-btn" onClick={() => onUseItem('mp_potion')} style={{ width: 42, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }} title="星蓝魔药 (E)">
              <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8.5, color: '#93c5fd' }}>E</span>
              <span style={{ fontSize: 15 }}>💧</span>
              <span style={{ fontSize: 9.5, color: '#93c5fd' }}>×{mpPotCount}</span>
            </button>

            <button
              className={`gothic-btn ${snap.mountedPetName ? 'gothic-btn-gold' : ''}`}
              onClick={onToggleMount}
              style={{ width: 44, height: 50, flexDirection: 'column', padding: 2, position: 'relative', opacity: snap.canMount || snap.mountedPetName ? 1 : 0.55 }}
              title="骑乘10★或神兽坐骑 (+38%移速，快捷键 R)"
            >
              <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8.5 }}>R</span>
              <span style={{ fontSize: 14 }}>🐎</span>
              <span style={{ fontSize: 9.5 }}>{snap.mountedPetName ? '下马' : '骑乘'}</span>
            </button>

            <button
              className={`gothic-btn ${snap.autoBattle ? 'gothic-btn-gold' : ''}`}
              onClick={onToggleAuto}
              style={{ width: 46, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }}
              title="自动寻怪躲圈放技能挂机 (Z)"
            >
              <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8.5 }}>Z</span>
              <span style={{ fontSize: 13 }}>{snap.autoBattle ? '⚔' : '🤖'}</span>
              <span style={{ fontSize: 9.5 }}>{snap.autoBattle ? '挂机' : '自动'}</span>
            </button>

            <button className="gothic-btn" onClick={onPickupAll} style={{ width: 42, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }} title="一键拾取宝石 (F)">
              <span style={{ position: 'absolute', top: 1, left: 3, fontSize: 8.5 }}>F</span>
              <span style={{ fontSize: 14 }}>💎</span>
              <span style={{ fontSize: 9.5 }}>拾取</span>
            </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 9.5, color: '#d4a44e', fontWeight: 700 }}>EXP</span>
            <div style={{ flex: 1, height: 5, background: '#09060d', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ width: `${expPct}%`, height: '100%', background: 'linear-gradient(90deg, #a16207, #facc15)' }} />
            </div>
            <span style={{ fontSize: 9.5, color: '#a89a82' }}>{expPct.toFixed(0)}%</span>
          </div>
        </div>

        <div className="orb-shell" style={{ zIndex: 3, marginLeft: -12 }}>
          <div className="orb-glass">
            <div className="orb-liquid orb-liquid-mp" style={{ height: `${mpPct}%` }} />
            <div className="orb-gloss" />
            <div className="orb-text">
              <span style={{ fontSize: 9.5, color: '#bae6fd', letterSpacing: '0.08em' }}>魔力</span>
              <span>{Math.ceil(hero.mp)}</span>
              <span style={{ fontSize: 9.5, opacity: 0.85 }}>/ {hero.maxMp}</span>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
});
