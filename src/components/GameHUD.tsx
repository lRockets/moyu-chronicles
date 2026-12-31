import { useSkillGesture, type SkillInput } from './skillGesture';
import React, { useState } from 'react';
import { EUDEMON_SPECIES, HERO_CLASSES, MAPS, NOBILITY_TIERS } from '../game/data';
import { toStageLocal, type OrientationMode, type StageRotation } from '../game/orientation';
import { UiSnapshot } from '../game/types';
import { MobileSkillCluster, MobileUtilityDock, VirtualJoystick } from './MobileControls';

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
  hasReward: boolean;
  stats: string;
  onDeployPet: (id: string) => void;
  onFusePet: (id: string) => void;
  onRecallPet: (id: string) => void;
  onAdvanceTower: () => void;
  onExitTower: () => void;
  onOpenModal: (modal: 'eudemon' | 'hatchery' | 'evolution' | 'forge' | 'map' | 'nobility' | 'settings') => void;
  onMinimapClick: (worldX: number, worldY: number) => void;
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
  onExitGame, onBook, onHome, onPause, hasReward, stats,
  onDeployPet,
  onFusePet,
  onRecallPet,
  onAdvanceTower,
  onExitTower,
  onOpenModal,
  onMinimapClick,
}) => {
  const cfg = snap.settings;
  const quick = <>
    <button type="button" className="hb-launch" style={{padding:isMobile?'5px 7px':'6px 8px',fontSize:isMobile?11:12,minHeight:28}}
      onClick={()=>{setMobileMenuOpen(false);onBook(0);}} title="冒险手册 [J]">手册{hasReward && <i className="hb-dot"/>}</button>
    <button className="gothic-btn" style={{padding:'5px 7px',fontSize:11}} onClick={onPause}>暂停</button>
    <button className="gothic-btn" style={{padding:'5px 7px',fontSize:11}} onClick={onHome}>回城</button>
  </>;
  const [expanded,expand]=useState(false);
  const simple=snap.settings.simple;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { hero, eudemons, hatchSlots, bag, selectedTarget, chatLog, mapId, bossBanner, activeQuest, stageGuide, tower } = snap;
  const classDef = HERO_CLASSES[hero.classId];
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

  const renderStageStepper = (compact: boolean) => {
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
        className={`stage-stepper ${compact ? 'stage-stepper-compact' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => {
          setMobileMenuOpen(false);
          onOpenModal('map');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setMobileMenuOpen(false);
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

  const renderStageGuideBar = (compact: boolean) => {
    if (mapId === 'cronus' || bossBanner || tower) return null;
    if (compact && selectedTarget) return null;
    if (!compact && selectedTarget?.isBoss) return null;
    const isBossMode = stageGuide.kind === 'slay_boss';

    return (
      <div
        className={`stage-guide-banner ${compact ? 'stage-guide-compact' : ''} ${
          isBossMode ? 'stage-guide-boss' : stageGuide.kind === 'stage_clear' ? 'stage-guide-clear' : ''
        }`}
        style={{ borderColor: stageGuide.accentColor }}
      >
        <span className="stage-guide-text">{compact ? stageGuide.mobileText : stageGuide.desktopText}</span>
        <button
          type="button"
          className="stage-guide-go"
          style={{
            borderColor: stageGuide.accentColor,
            color: isBossMode ? '#fecdd3' : '#fef08a',
          }}
          onClick={onFollowGuide}
        >
          {stageGuide.actionLabel}
        </button>
      </div>
    );
  };

  const renderTowerHud = (compact: boolean) =>
    tower && (
      <div
        className="gothic-panel"
        style={{
          padding: compact ? '4px 9px' : '6px 14px',
          borderColor: tower.floorCleared ? '#fde047' : '#c084fc',
          display: 'flex',
          alignItems: 'center',
          gap: compact ? 7 : 12,
          pointerEvents: 'auto',
          background: 'linear-gradient(90deg, rgba(46,16,78,0.92), rgba(16,10,28,0.94))',
        }}
      >
        <span style={{ fontSize: compact ? 10.5 : 12.5, fontWeight: 900, color: '#fde047', whiteSpace: 'nowrap' }}>
          {tower.trial || '🗼 魔塔第 '+tower.floor+' 层'}
        </span>
        <span style={{ fontSize: compact ? 9.5 : 11, color: '#e9d5ff', whiteSpace: 'nowrap' }}>
          {tower.floorCleared ? '✦ 本层已清空！' : `剩余敌人：${tower.remainingEnemies}`}
        </span>
        {tower.floorCleared ? (
          <button
            type="button"
            className="gothic-btn gothic-btn-gold"
            style={{ padding: compact ? '2px 8px' : '4px 10px', fontSize: compact ? 10 : 11.5 }}
            onClick={onAdvanceTower}
          >
            ⚡ 下一层 (第{tower.floor + 1}层)
          </button>
        ) : (
          <span style={{ fontSize: compact ? 9 : 10.5, color: '#fbbf24', whiteSpace: 'nowrap' }}>
            {tower.trial?'':'最高 '+tower.maxFloor+' 层'}
          </span>
        )}
        <button
          type="button"
          className="gothic-btn"
          style={{ padding: compact ? '2px 6px' : '3px 8px', fontSize: compact ? 9.5 : 10.5 }}
          onClick={onExitTower}
        >
          回城
        </button>
      </div>
    );

  const renderComboMeter = (compact: boolean) =>
    hero.comboCount >= 2 && (
      <div
        style={{
          pointerEvents: 'none',
          textAlign: 'right',
          padding: compact ? '3px 8px' : '5px 12px',
          borderRadius: 6,
          background: 'linear-gradient(90deg, rgba(10,6,18,0.18), rgba(14,8,24,0.82))',
          borderRight: `3px solid ${comboColor}`,
        }}
      >
        <div
          style={{
            fontSize: compact ? 17 : 26,
            fontWeight: 900,
            lineHeight: 1,
            color: comboColor,
            textShadow: `0 0 12px ${comboColor}aa, 0 2px 3px #000`,
            fontStyle: 'italic',
          }}
        >
          {hero.comboCount}{' '}
          <span style={{ fontSize: compact ? 10 : 12, fontStyle: 'normal', letterSpacing: '0.08em' }}>COMBO</span>
        </div>
        {snap.comboBonusPct > 0 && (
          <div style={{ fontSize: compact ? 9 : 10.5, fontWeight: 800, color: '#fde047', marginTop: 2 }}>
            {hero.comboCount >= 100 ? '★战神连斩 ' : ''}伤害+{snap.comboBonusPct}%
          </div>
        )}
        <div style={{ width: compact ? 68 : 96, height: 3, background: 'rgba(255,255,255,0.18)', borderRadius: 2, marginLeft: 'auto', marginTop: 3, overflow: 'hidden' }}>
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

  const renderTargetBar = (compact: boolean) =>
    selectedTarget && (
      <div
        className="gothic-panel"
        style={{
          width: compact
            ? isPortraitPlay
              ? 'min(340px, 100%)'
              : 'min(235px, calc(var(--stage-w, 100vw) - 445px))'
            : selectedTarget.isBoss
            ? 'min(360px, calc(var(--stage-w, 100vw) - 520px))'
            : 'min(275px, calc(var(--stage-w, 100vw) - 520px))',
          minWidth: compact ? 168 : 220,
          padding: compact ? '4px 8px' : '7px 11px',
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
            fontSize: compact ? 10.5 : 12.5,
            gap: 4,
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
              fontSize: compact ? 9.5 : 11,
              fontWeight: 800,
              color: hero.battlePower >= selectedTarget.battlePower ? '#4ade80' : '#f87171',
              whiteSpace: 'nowrap',
            }}
          >
            战{selectedTarget.battlePower}
            {!compact &&
              (hero.battlePower - selectedTarget.battlePower <= -12
                ? ' (压制!)'
                : hero.battlePower - selectedTarget.battlePower >= 15
                ? ' (碾压)'
                : '')}
          </span>
        </div>
        <div
          style={{
            height: compact ? 8 : 11,
            background: '#09050a',
            border: '1px solid rgba(212,164,78,0.45)',
            borderRadius: 3,
            overflow: 'hidden',
            marginTop: compact ? 3 : 5,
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
              fontSize: compact ? 8 : 9.5,
              fontWeight: 800,
              color: '#fff',
              textShadow: '0 1px 2px #000',
            }}
          >
            {Math.ceil(selectedTarget.hp).toLocaleString()} / {selectedTarget.maxHp.toLocaleString()}
          </span>
        </div>
        {selectedTarget.isBoss && selectedTarget.heroDamageShare !== undefined && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 3,
              fontSize: compact ? 8.5 : 10,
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

  // ==================== MOBILE ARPG HUD (LANDSCAPE / SOFT-ROTATED / PORTRAIT) ====================
  const renderMinimapBox = (wPx: number, hPx: number) => (
      <div
        onClick={(e) => {
          const local = toStageLocal(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), rotation);
          expand(false);
          onMinimapClick(
            (local.x / Math.max(1, local.width)) * mapDef.width,
            (local.y / Math.max(1, local.height)) * mapDef.height
          );
        }}
        style={{
          width: wPx,maxWidth:"100%",maxHeight:"100%",
          height: hPx,
          background: minimapBg,
          border: '1px solid #9a7432',
          borderRadius: 3,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {!expanded && <button className="zoom-trigger" aria-label="放大小地图" onClick={ev=>{ev.stopPropagation();expand(true)}}>＋</button>}
        {mapDef.portals.map((p) => (
          <div key={p.id} style={{ position: 'absolute', left: `${(p.x / mapDef.width) * 100}%`, top: `${(p.y / mapDef.height) * 100}%`, width: 6, height: 6, borderRadius: '50%', background: p.color, transform: 'translate(-50%, -50%)' }} />
        ))}
        {snap.minimapMonsters.map((m, i) => (
          <div key={i} style={{ position: 'absolute', left: `${(m.x / mapDef.width) * 100}%`, top: `${(m.y / mapDef.height) * 100}%`, width: m.isBoss || m.isGoblin ? 7 : 3, height: m.isBoss || m.isGoblin ? 7 : 3, borderRadius: '50%', background: m.isGoblin ? '#fde047' : m.isBoss ? '#fbbf24' : '#ef4444', transform: 'translate(-50%, -50%)' }} />
        ))}
        {snap.minimapRivals.map((r, i) => (
          <div key={`mr_${i}`} style={{ position: 'absolute', left: `${(r.x / mapDef.width) * 100}%`, top: `${(r.y / mapDef.height) * 100}%`, width: 5, height: 5, borderRadius: '50%', background: r.hostile ? '#f43f5e' : '#22d3ee', transform: 'translate(-50%, -50%)' }} />
        ))}
        <div style={{ position: 'absolute', left: `${(hero.x / mapDef.width) * 100}%`, top: `${(hero.y / mapDef.height) * 100}%`, width: 6, height: 6, borderRadius: '50%', background: '#fff', border: '1px solid #fbbf24', transform: 'translate(-50%, -50%)' }} />
      </div>
    );

  const boss=snap.minimapMonsters.find(m=>m.isBoss);
  const bearing=boss?['东','东南','南','西南','西','西北','北','东北'][(8+Math.round(Math.atan2(boss.y-hero.y,boss.x-hero.x)*4/Math.PI))%8]:'';
  const detail=expanded&&<div className="hb-mask" style={{pointerEvents:'auto'}} onClick={()=>expand(false)}>
    <div className="gothic-panel map-detail" onClick={ev=>ev.stopPropagation()}>
      <div>{tower?.trial||mapDef.name} · {progress || snap.minimapMonsters.length+' 名敌人'} {boss&&' · 首领在'+bearing+'方'}</div>
      {renderMinimapBox(420,225)}
      <div>白点代表自己，点击地图前往 <button className="gothic-btn" onClick={()=>expand(false)}>缩小</button></div>
    </div>
  </div>;
  if(isMobile){
    const isSoftLandscape=rotation!==0;
    return (
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
        {detail}
        {/* TOP-LEFT: Compact Hero Plate + Active Pet Pills + Compact Quest Pill */}
        <div
          style={{
            position: 'absolute',
            top: 'max(6px, var(--safe-top, 0px))',
            left: isPortraitPlay ? 'max(6px, var(--safe-left, 0px))' : 'max(8px, var(--safe-left, 0px))',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            pointerEvents: 'auto',
            width: isPortraitPlay ? 'min(192px, 50% - 10px)' : 214,
          }}
        >
          <div className="gothic-panel" style={{ padding: '5px 7px', display: 'flex', gap: 7, alignItems: 'center' }}>
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <img
                src={classDef.portrait}
                alt={hero.name}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '1.5px solid #eab308',
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  bottom: -3,
                  right: -3,
                  background: '#7f1d1d',
                  border: '1px solid #fde047',
                  borderRadius: 8,
                  padding: '0 4px',
                  fontSize: 9,
                  fontWeight: 900,
                  color: '#fef08a',
                }}
              >
                {hero.level}
              </span>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3 }}>
                <span style={{ fontSize: 11, fontWeight: 900, color: '#fffbeb', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {hero.name}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#fde047',
                    background: 'rgba(153,27,27,0.85)',
                    border: '1px solid #fbbf24',
                    borderRadius: 3,
                    padding: '0 4px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  战{hero.battlePower}
                </span>
              </div>

              <div style={{ height: 9.5, background: '#09050a', border: '1px solid rgba(239,68,68,0.45)', borderRadius: 3, overflow: 'hidden', marginTop: 3, position: 'relative' }}>
                <div style={{ width: `${hpPct}%`, height: '100%', background: 'linear-gradient(90deg, #991b1b, #ef4444)' }} />
                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, lineHeight: 1, fontWeight: 800, color: '#fff', textShadow: '0 1px 1px #000' }}>
                  {Math.ceil(hero.hp)}/{hero.maxHp}
                </span>
              </div>

              <div style={{ height: 5.5, background: '#09050a', border: '1px solid rgba(56,189,248,0.4)', borderRadius: 3, overflow: 'hidden', marginTop: 2 }}>
                <div style={{ width: `${mpPct}%`, height: '100%', background: 'linear-gradient(90deg, #1d4ed8, #38bdf8)' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, fontSize: 9.5, color: '#fbbf24', fontWeight: 700 }}>
                <span>◈{hero.magicStones}魔石</span>
                <span style={{ color: '#d4a44e' }}>EXP {expPct.toFixed(0)}%</span>
              </div>
            </div>
          </div>

          {/* Active Pet Pills */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {Array.from({ length: hero.maxDeployCount }).map((_, idx) => {
              const pet = activePets[idx];
              if (!pet) {
                return (
                  <button
                    key={`m_empty_${idx}`}
                    type="button"
                    className="gothic-card"
                    onClick={() => onOpenModal('eudemon')}
                    style={{ padding: '2px 6px', fontSize: 9.5, color: '#bfb093', cursor: 'pointer' }}
                  >
                    +宠{idx + 1}
                  </button>
                );
              }
              const sp = EUDEMON_SPECIES[pet.speciesId];
              const isFused = pet.state === 'fused';
              const petHpPct = Math.max(0, Math.min(100, (pet.hp / Math.max(1, pet.maxHp)) * 100));
              return (
                <button
                  key={pet.id}
                  type="button"
                  className="gothic-card"
                  onClick={() => (isFused ? onDeployPet(pet.id) : onFusePet(pet.id))}
                  style={{
                    padding: '2px 5px 2px 3px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                    borderColor: isFused ? '#38bdf8' : '#d4a44e',
                  }}
                >
                  <img src={sp?.portrait} alt={pet.name} style={{ width: 22, height: 22, borderRadius: 4, objectFit: 'cover' }} />
                  <div style={{ textAlign: 'left', minWidth: 48 }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: isFused ? '#7dd3fc' : '#fef08a', lineHeight: 1.1 }}>
                      {isFused ? '合' : '战'} {pet.stars.toFixed(1)}★
                    </div>
                    <div style={{ height: 3.5, background: '#08050b', borderRadius: 2, overflow: 'hidden', marginTop: 2 }}>
                      <div style={{ width: `${petHpPct}%`, height: '100%', background: isFused ? '#38bdf8' : '#4ade80' }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Compact Clickable Quest Pill */}
          {!simple && activeQuest && (
            <button
              type="button"
              onClick={onQuestClick}
              className={`gothic-card ${activeQuest.completed ? 'gothic-card-active' : ''}`}
              style={{
                padding: '4px 7px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                background: activeQuest.completed ? 'rgba(120,53,15,0.72)' : 'rgba(14,10,20,0.82)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 9.5, fontWeight: 900, color: activeQuest.completed ? '#fde047' : '#f5e6c4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  📜 {activeQuest.def.title} ({activeQuest.progressText})
                </div>
                <div style={{ fontSize: 8.5, color: '#bfb093', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeQuest.completed ? `点击领取 +${activeQuest.def.rewardMs}魔石!` : activeQuest.def.description}
                </div>
              </div>
              <span style={{ fontSize: 9.5, fontWeight: 900, color: activeQuest.completed ? '#4ade80' : '#fbbf24', flexShrink: 0 }}>
                {activeQuest.completed ? '领奖' : '前往▸'}
              </span>
            </button>
          )}
        </div>

        {/* TOP-CENTER: Stage Stepper + Contextual Guide Strip + Target HP Bar + Tower HUD + Banner */}
        <div
          style={{
            position: 'absolute',
            top: isPortraitPlay
              ? 'calc(max(6px, var(--safe-top, 0px)) + 180px)'
              : 'max(6px, var(--safe-top, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            width: isPortraitPlay ? 'calc(100% - 16px)' : undefined,
            maxWidth: isPortraitPlay
              ? 374
              : 'min(360px, calc(var(--stage-w, 100vw) - 448px))',
            zIndex: 15,
          }}
        >
          {renderStageStepper(true)}
          {renderTargetBar(true)}
          {renderTowerHud(true)}
          {renderStageGuideBar(true)}
          {bossBanner && (
            <div
              className="gothic-panel boss-banner"
              style={{
                padding: '3px 10px',
                borderColor: bossBanner.color,
                color: '#fef08a',
                fontWeight: 900,
                fontSize: 10.5,
                lineHeight: 1.3,
                background: 'linear-gradient(90deg, rgba(60,8,12,0.94), rgba(118,22,18,0.96), rgba(60,8,12,0.94))',
                maxWidth: '100%',
                textAlign: 'center',
              }}
            >
              {bossBanner.text}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Quick Actions + Minimap + Collapsible Feature Drawer */}
        <div
          style={{
            position: 'absolute',
            top: 'max(6px, var(--safe-top, 0px))',
            right: isPortraitPlay ? 'max(6px, var(--safe-right, 0px))' : 'max(8px, var(--safe-right, 0px))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: isPortraitPlay ? 4 : 5,
            pointerEvents: 'auto',
            zIndex: 20,
          }}
        >
          {isPortraitPlay ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, width:'min(164px, 50vw - 10px)' }}>
              <div style={{ display: 'flex', gap: 4, width: '100%' }}>
                <button
                  type="button"
                  className="gothic-btn gothic-btn-gold"
                  style={{ flex: 1, padding: '4px 6px', fontSize: 10.5, position: 'relative' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenModal('eudemon');
                  }}
                >
                  🐉 幻兽
                  {readyEggsCount > 0 && (
                    <span style={{ position: 'absolute', top: -4, right: -4, background: '#ef4444', color: '#fff', fontSize: 8.5, borderRadius: 7, padding: '0 4px' }}>
                      {readyEggsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`gothic-btn ${mobileMenuOpen ? 'gothic-btn-crimson' : 'gothic-btn-arcane'}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: 10.5 }}
                  onClick={() => setMobileMenuOpen((v) => !v)}
                >
                  {mobileMenuOpen ? '✕ 收起' : '☰ 更多'}
                </button>
              </div>
              <div className="gothic-panel" style={{ padding: 4, width: '100%' }}>
                <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fef08a', display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tower?.trial || progress || mapDef.name.split(' ')[0]}</span>
                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenModal('map');
                      }}
                      style={{ background: 'none', border: 'none', color: '#fbbf24', fontSize: 11, fontWeight: 900, cursor: 'pointer', padding: 0,minWidth:36,height:30 }}
                    >
                      关卡▾
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenModal('settings');
                      }}
                      style={{ background: 'none', border: 'none', color: '#e5d4b0', fontSize: 18, cursor: 'pointer', padding: 0,minWidth:32,height:32 }}
                      title="设置与存档"
                    >
                      ⚙
                    </button>
                  </div>
                </div>
                {renderMinimapBox(152, 42)}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <button
                  type="button"
                  className="gothic-btn gothic-btn-gold"
                  style={{ padding: '6px 10px', fontSize: 11, position: 'relative' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenModal('eudemon');
                  }}
                >
                  🐉 幻兽
                  {readyEggsCount > 0 && (
                    <span style={{ position: 'absolute', top: -4, right: -4, background: '#ef4444', color: '#fff', fontSize: 9, borderRadius: 7, padding: '0 4px' }}>
                      {readyEggsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`gothic-btn ${mobileMenuOpen ? 'gothic-btn-crimson' : 'gothic-btn-arcane'}`}
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={() => setMobileMenuOpen((v) => !v)}
                >
                  {mobileMenuOpen ? '✕ 收起' : '☰ 更多'}
                </button>
                <button
                  type="button"
                  className="gothic-btn gothic-btn-crimson"
                  style={{ padding: '6px 8px', fontSize: 11 }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExitGame();
                  }}
                >
                  退出游戏
                </button>
              </div>

              <div className="gothic-panel" style={{ padding: 4, width: 114 }}>
                <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fef08a', display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tower?.trial || progress || mapDef.name.split(' ')[0]}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenModal('map');
                    }}
                    style={{ background: 'none', border: 'none', color: '#fbbf24', fontSize: 9.5, fontWeight: 900, cursor: 'pointer', padding: 0 }}
                  >
                    关卡▾
                  </button>
                </div>
                {renderMinimapBox(102, 52)}
                <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>
                  <button
                    type="button"
                    className="gothic-btn"
                    style={{ flex: 1, padding: '3px 5px', fontSize: 9.5 }}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenModal('map');
                    }}
                  >
                    🗺 关卡/魔塔
                  </button>
                  <button
                    type="button"
                    className="gothic-btn"
                    style={{ padding: '3px 6px', fontSize: 10 }}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenModal('settings');
                    }}
                    title="设置与存档"
                  >
                    ⚙
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="hb-actions">{quick}</div>
          {stats && <div className="hb-mini" style={{position:'absolute',right:0,top:'100%',whiteSpace:'nowrap'}}>{stats}</div>}
          {mobileMenuOpen && (
            <div
              className="gothic-panel"
              style={{
                padding: 8,
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 6,
                width: 204,
                maxHeight: 'calc(var(--stage-h, 100dvh) - 168px)',
                overflowY: 'auto',
                background: 'rgba(12, 8, 20, 0.96)',
              }}
            >
              <button
                type="button"
                className="gothic-btn gothic-btn-crimson"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenModal('evolution');
                }}
              >
                ✦ 幻化升星
              </button>
              <button
                type="button"
                className="gothic-btn gothic-btn-arcane"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenModal('hatchery');
                }}
              >
                🥚 孵化所
              </button>
              <button
                type="button"
                className="gothic-btn"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenModal('forge');
                }}
              >
                ⚒ 锻造/背包
              </button>
              <button
                type="button"
                className="gothic-btn gothic-btn-gold"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenModal('nobility');
                }}
              >
                👑 爵位殿堂
              </button>
              <button
                type="button"
                className="gothic-btn gothic-btn-arcane"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenModal('map');
                }}
              >
                🗼 无限魔塔
              </button>
              <button
                type="button"
                className="gothic-btn"
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onToggleFullscreen();
                }}
              >
                ⛶ 切换全屏
              </button>
              {onChangeOrientation && (
                <button
                  type="button"
                  className="gothic-btn gothic-btn-gold"
                  style={{ padding: '7px 8px', fontSize: 11 }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onChangeOrientation(
                      isSoftLandscape || orientationMode === 'soft_landscape' ? 'portrait' : 'soft_landscape'
                    );
                  }}
                >
                  {isSoftLandscape ? '📱 切回竖屏' : '🔄 强制横屏'}
                </button>
              )}
              {isSoftLandscape && onFlipSoftRotation && (
                <button
                  type="button"
                  className="gothic-btn"
                  style={{ padding: '7px 8px', fontSize: 11 }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onFlipSoftRotation();
                  }}
                >
                  ↻ 翻转横屏
                </button>
              )}
              {isPortraitPlay && (
                <button
                  type="button"
                  className="gothic-btn gothic-btn-crimson"
                  style={{ padding: '7px 8px', fontSize: 11 }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExitGame();
                  }}
                >
                  🚪 退出游戏
                </button>
              )}
            </div>
          )}
        </div>

        {/* Non-Blocking 2-Line Floating Drop/System Ticker above Floating Joystick */}
        <div
          style={{
            position: 'absolute',
            bottom: isPortraitPlay
              ? 'calc(max(6px, var(--safe-bottom, 0px)) + 236px)'
              : 'calc(max(8px, var(--safe-bottom, 0px)) + 150px)',
            left: 'max(10px, var(--safe-left, 0px))',
            width: isPortraitPlay ? 'min(260px, calc(100% - 20px))' : 215,
            background: 'rgba(8, 6, 12, 0.56)',
            border: '1px solid rgba(158, 121, 58, 0.25)',
            borderRadius: 4,
            padding: '3px 6px',
            pointerEvents: 'none',
            display: simple?'none':'flex',
            flexDirection: 'column',
            gap: 1,
          }}
        >
          {chatLog.slice(-2).map((msg) => (
            <div
              key={msg.id}
              style={{
                fontSize: 9.5,
                lineHeight: 1.3,
                color: channelColor[msg.channel] || '#e8d9b8',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {msg.text}
            </div>
          ))}
        </div>

        {/* BOTTOM-LEFT: Dynamic Floating 360° Virtual Joystick */}
        <div
          style={{
            position: 'absolute',
            bottom: 'max(4px, var(--safe-bottom, 0px))',
            left: isPortraitPlay ? 'max(2px, var(--safe-left, 0px))' : 'max(4px, var(--safe-left, 0px))',
            opacity: cfg.opacity / 100,
            transform: isPortraitPlay
              ? `translate(${cfg.stickX}px, -${cfg.stickY}px) scale(0.84)`
              : `translate(${cfg.stickX}px, -${cfg.stickY}px)`,
            transformOrigin: 'left bottom',
            pointerEvents: 'auto',
          }}
        >
          <VirtualJoystick onMove={onJoystickMove} rotation={rotation} />
        </div>

        {/* Mobile Combo Counter */}
        <div
          style={{
            position: 'absolute',
            top: isPortraitPlay
              ? 'calc(max(6px, var(--safe-top, 0px)) + 204px)'
              : 'calc(max(6px, var(--safe-top, 0px)) + 98px)',
            right: 'max(10px, var(--safe-right, 0px))',
          }}
        >
          {renderComboMeter(true)}
        </div>

        {/* BOTTOM-CENTER: Separated Utility Dock (Potions / Auto / Pickup / Lock / Mount) */}
        <div
          style={{
            position: 'absolute',
            bottom: isPortraitPlay
              ? 'calc(max(6px, var(--safe-bottom, 0px)) + 182px)'
              : 'max(8px, var(--safe-bottom, 0px))',
            left: isPortraitPlay
              ? '50%'
              : 'calc((100% + max(8px, var(--safe-left, 0px)) - max(8px, var(--safe-right, 0px)) - 76px) / 2)',
            transform: 'translateX(-50%)',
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

        {/* BOTTOM-RIGHT: Clean Spacious 7-Orb Combat Skill Wheel */}
        <div
          style={{
            position: 'absolute',
            bottom: 'max(4px, var(--safe-bottom, 0px))',
            right: isPortraitPlay ? 'max(4px, var(--safe-right, 0px))' : 'max(8px, var(--safe-right, 0px))',
            opacity: cfg.opacity / 100,
            transform: isPortraitPlay
              ? `translate(-${cfg.insetX}px, -${cfg.insetY}px) scale(${(cfg.scale / 100) * 0.86})`
              : `translate(-${cfg.insetX}px, -${cfg.insetY}px) scale(${cfg.scale / 100})`,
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
      </div>
    );
  }

  // ==================== DESKTOP CLASSIC DUAL-ORB 魔域 HUD ====================
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
        {detail}
      {/* TOP-LEFT: HERO + ACTIVE EUDEMONS + MAIN QUEST TRACKER */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          pointerEvents: 'auto',
          width: 292,
        }}
      >
        <div className="gothic-panel" style={{ padding: '9px 11px', display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <img
              src={classDef.portrait}
              alt={hero.name}
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid #eab308',
                boxShadow: '0 0 12px rgba(251,191,36,0.4)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: -3,
                right: -3,
                background: '#7f1d1d',
                border: '1px solid #fde047',
                borderRadius: 10,
                padding: '0 6px',
                fontSize: 11,
                fontWeight: 900,
                color: '#fef08a',
              }}
            >
              {hero.level}
            </div>
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <span style={{ fontSize: 14, fontWeight: 900, color: '#fffbeb', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {hero.name}
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 900,
                  color: '#fde047',
                  background: 'linear-gradient(90deg, rgba(153,27,27,0.85), rgba(120,53,15,0.85))',
                  border: '1px solid #fbbf24',
                  borderRadius: 4,
                  padding: '1px 7px',
                  whiteSpace: 'nowrap',
                }}
              >
                战力 {hero.battlePower}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal('nobility')}
              title="点击进入帝国爵位圣殿（捐献晋升加战力与爆率）"
              style={{
                background: 'rgba(120,53,15,0.28)',
                border: `1px solid ${nobTier.color}66`,
                borderRadius: 4,
                padding: '1px 6px',
                fontSize: 10.5,
                fontWeight: 800,
                color: nobTier.color,
                marginTop: 3,
                cursor: 'pointer',
              }}
            >
              {nobTier.badge} {hero.nobilityTitle} ▸
            </button>
            <div style={{ display: 'flex', gap: 10, marginTop: 5, fontSize: 11, fontWeight: 700 }}>
              <span style={{ color: '#fbbf24' }}>◈ {hero.magicStones} 魔石</span>
              <span style={{ color: '#e5d4a1' }}>🪙 {hero.gold.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Active Eudemon Quick-Control Slots */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {Array.from({ length: hero.maxDeployCount }).map((_, idx) => {
            const pet = activePets[idx];
            if (!pet) {
              return (
                <button
                  key={`empty_${idx}`}
                  onClick={() => onOpenModal('eudemon')}
                  className="gothic-card"
                  style={{
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: '#9e8f75',
                    fontSize: 11.5,
                    cursor: 'pointer',
                  }}
                >
                  <span>✦ 幻兽契约位 {idx + 1}（空闲）</span>
                  <span style={{ color: '#fbbf24', fontWeight: 700 }}>点击出征 →</span>
                </button>
              );
            }

            const sp = EUDEMON_SPECIES[pet.speciesId];
            const petHpPct = Math.max(0, Math.min(100, (pet.hp / Math.max(1, pet.maxHp)) * 100));
            const isFused = pet.state === 'fused';

            return (
              <div
                key={pet.id}
                className="gothic-card"
                style={{
                  padding: '6px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  borderColor: isFused ? '#38bdf8' : 'rgba(212,164,78,0.55)',
                  boxShadow: isFused ? '0 0 12px rgba(56,189,248,0.28)' : undefined,
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <img
                    src={sp?.portrait}
                    alt={pet.name}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 5,
                      objectFit: 'cover',
                      border: `1.5px solid ${isFused ? '#38bdf8' : '#fbbf24'}`,
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      left: -4,
                      fontSize: 9,
                      fontWeight: 900,
                      padding: '0 4px',
                      borderRadius: 3,
                      background: isFused ? '#0284c7' : '#b45309',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.45)',
                    }}
                  >
                    {isFused ? '合体' : '出征'}
                  </span>
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                    <span style={{ fontWeight: 800, color: '#fef08a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {pet.name}
                    </span>
                    <span style={{ color: '#fbbf24', fontWeight: 800, fontSize: 11 }}>
                      {pet.stars.toFixed(1)}★{pet.isThunder ? '⚡' : ''}
                    </span>
                  </div>

                  <div style={{ height: 6.5, background: '#09060d', border: '1px solid rgba(212,164,78,0.35)', borderRadius: 3, overflow: 'hidden', marginTop: 3 }}>
                    <div
                      style={{
                        width: `${petHpPct}%`,
                        height: '100%',
                        background: isFused ? 'linear-gradient(90deg, #0284c7, #38bdf8)' : 'linear-gradient(90deg, #16a34a, #4ade80)',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }}>
                    <span style={{ fontSize: 10, color: '#9e8f75' }}>Lv.{pet.level} · F{idx + 1}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {isFused ? (
                        <button className="gothic-btn" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => onDeployPet(pet.id)}>
                          解体
                        </button>
                      ) : (
                        <button className="gothic-btn gothic-btn-arcane" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => onFusePet(pet.id)}>
                          合体
                        </button>
                      )}
                      <button className="gothic-btn" style={{ padding: '1px 5px', fontSize: 10 }} onClick={() => onRecallPet(pet.id)}>
                        召回
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Quest Tracker Card */}
        {!simple && activeQuest && (
          <button
            type="button"
            onClick={onQuestClick}
            className={`gothic-card ${activeQuest.completed ? 'gothic-card-active' : ''}`}
            style={{
              padding: '8px 10px',
              textAlign: 'left',
              cursor: 'pointer',
              background: activeQuest.completed
                ? 'linear-gradient(90deg, rgba(120,53,15,0.72), rgba(153,27,27,0.55))'
                : 'rgba(14,10,20,0.86)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, fontWeight: 900, color: activeQuest.completed ? '#fde047' : '#fbbf24' }}>
                📜 主线 · {activeQuest.def.title}
              </span>
              <span style={{ fontSize: 11, fontWeight: 900, color: activeQuest.completed ? '#4ade80' : '#7dd3fc' }}>
                {activeQuest.completed ? '✦ 点击领奖' : activeQuest.progressText}
              </span>
            </div>
            <div style={{ fontSize: 11, color: '#dfd2b5', marginTop: 3, lineHeight: 1.35 }}>
              {activeQuest.def.description}
            </div>
            <div style={{ fontSize: 10, color: '#facc15', marginTop: 3 }}>
              奖励：◈ {activeQuest.def.rewardMs} 魔石 {activeQuest.def.rewardItems ? '+ 珍稀道具' : ''}
            </div>
          </button>
        )}
      </div>

      {/* TOP-CENTER: TARGET / BOSS HP BAR + MAGIC TOWER BAR + STAGE GUIDE + BANNER */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          maxWidth: 'min(580px, calc(var(--stage-w, 100vw) - 560px))',
          zIndex: 15,
        }}
      >
        {renderTargetBar(false)}
        {renderTowerHud(false)}
        {renderStageGuideBar(false)}
        {bossBanner && (
          <div
            className="gothic-panel boss-banner"
            style={{
              padding: '6px 18px',
              borderColor: bossBanner.color,
              color: '#fef08a',
              fontWeight: 900,
              fontSize: 13,
              lineHeight: 1.35,
              letterSpacing: '0.04em',
              background: 'linear-gradient(90deg, rgba(60,8,12,0.94), rgba(118,22,18,0.96), rgba(60,8,12,0.94))',
              boxShadow: `0 0 24px ${bossBanner.color}88`,
              maxWidth: '100%',
              textAlign: 'center',
            }}
          >
            {bossBanner.text}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: STAGE STEPPER + GOTHIC MINIMAP + FEATURE BUTTONS */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 7,
          pointerEvents: 'auto',
        }}
      >
        {renderStageStepper(false)}
        <div className="gothic-panel" style={{ padding: 8, width: 210 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
            <span style={{ fontSize: 12, fontWeight: 900, color: '#fef08a' }}>{tower?.trial||mapDef.name}</span>
            <span style={{ fontSize: 10.5, color: '#b8a88a' }}>
              {progress || '('+ Math.round(hero.x/10)+', '+Math.round(hero.y/10)+')'}
            </span>
          </div>

          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              onMinimapClick(
                ((e.clientX - rect.left) / rect.width) * mapDef.width,
                ((e.clientY - rect.top) / rect.height) * mapDef.height
              );
            }}
            title="点击小地图快速跑图"
            style={{
              width: 190,
              height: 112,
              background: minimapBg,
              border: '1px solid #9a7432',
              borderRadius: 4,
              position: 'relative',
              cursor: 'crosshair',
              overflow: 'hidden',
            }}
          >
            {!expanded && <button className="zoom-trigger" aria-label="放大小地图" onClick={ev=>{ev.stopPropagation();expand(true)}}>＋</button>}
        {mapDef.portals.map((p) => (
              <div key={p.id} style={{ position: 'absolute', left: `${(p.x / mapDef.width) * 100}%`, top: `${(p.y / mapDef.height) * 100}%`, width: 8, height: 8, borderRadius: '50%', background: p.color, boxShadow: `0 0 6px ${p.color}`, transform: 'translate(-50%, -50%)' }} />
            ))}
            {mapDef.npcs.map((n) => (
              <div key={n.id} style={{ position: 'absolute', left: `${(n.x / mapDef.width) * 100}%`, top: `${(n.y / mapDef.height) * 100}%`, width: 6, height: 6, borderRadius: '50%', background: '#38bdf8', transform: 'translate(-50%, -50%)' }} />
            ))}
            {snap.minimapMonsters.map((m, i) => (
              <div key={i} style={{ position: 'absolute', left: `${(m.x / mapDef.width) * 100}%`, top: `${(m.y / mapDef.height) * 100}%`, width: m.isBoss || m.isGoblin ? 9 : 4, height: m.isBoss || m.isGoblin ? 9 : 4, borderRadius: '50%', background: m.isGoblin ? '#fde047' : m.isBoss ? '#fbbf24' : '#ef4444', boxShadow: m.isBoss || m.isGoblin ? '0 0 8px #fde047' : undefined, border: m.isBoss ? '1px solid #dc2626' : undefined, transform: 'translate(-50%, -50%)' }} />
            ))}
            {snap.minimapRivals.map((r, i) => (
              <div key={`dr_${i}`} style={{ position: 'absolute', left: `${(r.x / mapDef.width) * 100}%`, top: `${(r.y / mapDef.height) * 100}%`, width: 6, height: 6, borderRadius: '50%', background: r.hostile ? '#f43f5e' : '#22d3ee', boxShadow: r.hostile ? '0 0 6px #f43f5e' : undefined, transform: 'translate(-50%, -50%)' }} />
            ))}
            {snap.minimapPets.map((p, i) => (
              <div key={i} style={{ position: 'absolute', left: `${(p.x / mapDef.width) * 100}%`, top: `${(p.y / mapDef.height) * 100}%`, width: 5, height: 5, borderRadius: '50%', background: '#4ade80', transform: 'translate(-50%, -50%)' }} />
            ))}
            <button className="zoom-trigger" aria-label="放大小地图" onClick={ev=>{ev.stopPropagation();expand(true)}}>＋</button>
            <div style={{ position: 'absolute', left: `${(hero.x / mapDef.width) * 100}%`, top: `${(hero.y / mapDef.height) * 100}%`, width: 7, height: 7, borderRadius: '50%', background: '#ffffff', border: '1.5px solid #fbbf24', boxShadow: '0 0 6px #fff', transform: 'translate(-50%, -50%)' }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, gap: 4 }}>
            <button className="gothic-btn" style={{ flex: 1, padding: '4px 5px', fontSize: 10.5 }} onClick={() => onOpenModal('map')}>
              🗺 关卡/BOSS
            </button>
            <button className="gothic-btn" style={{ padding: '4px 6px', fontSize: 11 }} onClick={onToggleBgm} title="暗黑BGM开关">
              {snap.bgmMuted ? '🔕' : '🎵'}
            </button>
            <button className="gothic-btn" style={{ padding: '4px 6px', fontSize: 11 }} onClick={onToggleMute} title="战斗音效开关">
              {snap.soundMuted ? '🔇' : '🔊'}
            </button>
            <button className="gothic-btn" style={{ padding: '4px 6px', fontSize: 11 }} onClick={() => onOpenModal('settings')} title="设置与存档">
              ⚙
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, width: 210 }}>
          <button
            className="gothic-btn gothic-btn-gold"
            onClick={() => onOpenModal('eudemon')}
            title="幻兽军团 / 孵化所 [H] / 幻化升星 [U]"
            style={{ position: 'relative', padding: '7px 6px' }}
          >
            🐉 幻兽 [P]
            {readyEggsCount > 0 && (
              <span style={{ position: 'absolute', top: -5, right: -5, background: '#ef4444', color: '#fff', fontSize: 10, borderRadius: 9, padding: '0 5px', border: '1px solid #fde047' }}>
                {readyEggsCount}
              </span>
            )}
          </button>
          <button className="gothic-btn" onClick={() => onOpenModal('forge')} style={{ padding: '7px 6px' }}>
            ⚒ 锻造 [B]
          </button>
          <button className="gothic-btn gothic-btn-crimson" onClick={() => onOpenModal('nobility')} style={{ padding: '7px 6px' }}>
            👑 爵位 [N]
          </button>
          <button className="gothic-btn gothic-btn-arcane" onClick={() => onOpenModal('map')} style={{ padding: '7px 6px' }}>
            🗼 魔塔 [M]
          </button>
          <button
            type="button"
            className="gothic-btn"
            style={{ gridColumn: '1 / -1', padding: '7px 6px' }}
            onClick={onExitGame}
            title="保存进度并返回选角页"
          >
            退出游戏 [Esc]
          </button>
        </div>

        <div className="hb-actions" style={{width:210,justifyContent:'space-between'}}>{quick}
          <button className="gothic-btn" onClick={()=>onBook(7)}>联机</button>
        </div>
        {stats && <div className="hb-mini">{stats}</div>}
        {/* Desktop Combo Counter */}
        <div style={{ marginTop: 6 }}>{renderComboMeter(false)}</div>
      </div>

      {/* BOTTOM-LEFT: CLASSIC WORLD LOG */}
      <div
        className="gothic-scroll"
        style={{
          position: 'absolute',
          bottom: 118,
          left: 12,
          width: 288,
          maxHeight: 128,
          background: 'rgba(8, 6, 14, 0.84)',
          border: '1px solid rgba(158, 121, 58, 0.38)',
          borderRadius: 5,
          padding: '7px 9px',
          pointerEvents: 'auto',
          overflowY: 'auto',
          display: simple?'none':'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        {chatLog.slice(-10).map((msg) => (
          <div key={msg.id} style={{ fontSize: 11, lineHeight: 1.4, color: channelColor[msg.channel] || '#e8d9b8' }}>
            <span style={{ color: '#786c5a', marginRight: 5 }}>[{msg.time}]</span>
            {msg.text}
          </div>
        ))}
      </div>

      {/* BOTTOM-CENTER: CLASSIC DUAL-ORB 魔域 HUD */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: '50%',
          transform: 'translateX(-50%)',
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
          className="gothic-panel"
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
                  width: `${isXpActive ? ((hero.xpActiveUntil - now) / 12000) * 100 : hero.xpEnergy}%`,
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
            {classDef.skills.map((sk, idx) => {
              const cdRemain = Math.max(0, ((hero.skillCds[sk.id] || 0) - now) / 1000);
              const disabled = sk.isXp ? !xpReady : cdRemain > 0 || hero.mp < sk.mpCost;
              return (
                <button
                  key={sk.id}
                  {...gesture(idx)}
                  title={`${sk.name} (${sk.description})`}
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
              );
            })}

            {snap.petSynergy && (
              <button
                onClick={onCastPetSynergy}
                title={`幻兽协战奥义【${snap.petSynergy.skill.name}】(${snap.petSynergy.petName} ${snap.petSynergy.petStars.toFixed(1)}★)：${snap.petSynergy.skill.description} [快捷键 V]`}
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
            )}

            <button
              className="gothic-btn gothic-btn-arcane"
              onClick={onDash}
              style={{ width: 46, height: 50, flexDirection: 'column', padding: 2, position: 'relative' }}
              title="无敌闪避突进，躲避BOSS红圈大招 (快捷键 Shift)"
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

            <div style={{ width: 1, height: 38, background: 'rgba(212,164,78,0.35)', margin: '0 2px' }} />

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
  );
});
