import { ChevronDown, Map as MapIcon, Menu, Pause, X } from 'lucide-react';
import '../styles/combat-bar.css';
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
  const [panel, setPanel] = useState<'profile' | 'menu' | 'map' | null>(null);
  const expanded = panel === 'map';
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
    if (mapId === 'cronus' || tower) return null;
    const isBossMode = stageGuide.kind === 'slay_boss';

    return (
      <div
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
          width: 'min(230px, 100%)',
          minWidth: 0,
          padding: '4px 8px',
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
            fontSize: 10.5,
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
            height: 8,
            background: '#09050a',
            border: '1px solid rgba(212,164,78,0.45)',
            borderRadius: 3,
            overflow: 'hidden',
            marginTop: 3,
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
              fontSize: 8,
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
    <div ref={barRef} className="combat-bar">
      {detail}
      <button type="button" className="combat-vitals" aria-expanded={panel === 'profile'}
        aria-label={`角色、幻兽和任务，生命 ${Math.ceil(hero.hp)}/${hero.maxHp}，魔力 ${Math.ceil(hero.mp)}/${hero.maxMp}`}
        onClick={()=>setPanel(panel === 'profile' ? null : 'profile')}>
        <img src={classDef.portrait} alt="" />
        <span className="combat-meters">
          <span><b>Lv.{hero.level}</b> {Math.ceil(hero.hp)}/{hero.maxHp}</span>
          <i><i style={{width: `${hpPct}%`}} /></i>
          <i><i style={{width: `${mpPct}%`}} /></i>
        </span>
        <ChevronDown size={13}/>
        {activeQuest?.completed && <i className="hb-dot"/>}
      </button>
      <div className="combat-actions">
        <button type="button" aria-label="打开小地图" title="小地图与自动寻路" onClick={()=>setPanel('map')}>
          <MapIcon size={16}/><span>{tower?.trial || mapDef.name}{progress && <small>{progress}</small>}</span>
        </button>
        <button type="button" aria-label="暂停" title="暂停" onClick={()=>{closePanel();onPause()}}>
          <Pause size={16} fill="currentColor"/>
        </button>
        <button type="button" aria-expanded={panel === 'menu'} onClick={()=>setPanel(panel === 'menu' ? null : 'menu')}>
          {panel === 'menu' ? <X size={17}/> : <Menu size={17}/>}菜单
          {(hasReward || readyEggsCount>0) && <i className="hb-dot"/>}
        </button>
      </div>
      <div className="combat-target">
        {renderTargetBar()}
        {renderTowerHud()}
        {bossBanner && <div className="boss-banner" style={{color:bossBanner.color}}>{bossBanner.text}</div>}
      </div>
      <div className="combat-right-stack">
        <section className="combat-minimap" aria-label="常驻小地图">
          <div className="combat-minimap-head">
            <span>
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
                title="放大地图"
                onClick={(e) => {
                  e.stopPropagation();
                  setPanel('map');
                }}
              >
                放大
              </button>
            </div>
          </div>
          <div className="combat-minimap-canvas">
            {renderMinimapBox('100%', '100%', true)}
          </div>
        </section>
        <div className="combat-info">
          {stats && <div className="hb-mini">{stats}</div>}
          {renderComboMeter()}
        </div>
      </div>
      {panel === 'menu' && <section className="combat-drawer combat-menu gothic-panel" aria-label="游戏菜单">
        {renderStageStepper()}
        {renderStageGuideBar()}
        <div>
          {action('关卡 / 魔塔',()=>onOpenModal('map'))}
          {action('幻兽',()=>onOpenModal('eudemon'),readyEggsCount>0)}
          {action('冒险手册',()=>onBook(0),hasReward)}
          {action('锻造 / 背包',()=>onOpenModal('forge'))}
          {action('孵化所',()=>onOpenModal('hatchery'))}
          {action('幻化升星',()=>onOpenModal('evolution'))}
          {action('爵位',()=>onOpenModal('nobility'))}
          {action('联机',()=>onBook(7))}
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
      {panel === 'profile' && <section className="combat-drawer combat-profile gothic-panel" aria-label="角色详情">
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
              onClick={() => {closePanel(); onOpenModal('nobility')}}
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
            <div style={{fontSize: 11,marginTop: 4}}>魔力 {Math.ceil(hero.mp)}/{hero.maxMp} · 经验 {expPct.toFixed(0)}%</div>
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
                  onClick={() => {closePanel(); onOpenModal('eudemon')}}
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
        {activeQuest && (
          <button
            type="button"
            onClick={()=>{closePanel();onQuestClick()}}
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

        {!simple && <div className="combat-log">
        {chatLog.slice(-10).map((msg) => (
          <div key={msg.id} style={{ fontSize: 11, lineHeight: 1.4, color: channelColor[msg.channel] || '#e8d9b8' }}>
            <span style={{ color: '#786c5a', marginRight: 5 }}>[{msg.time}]</span>
            {msg.text}
          </div>
        ))}

        </div>}
      </section>}
    </div>
  );

  if (isMobile) {
    return (
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
        {combatBar}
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

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
      {combatBar}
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
