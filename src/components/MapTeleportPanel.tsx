import { difficulties,timeLimits } from '../game/world/progression';
import React, { useEffect } from 'react';
import { MAPS } from '../game/data';
import { MapId, UiSnapshot } from '../game/types';
import { gothicConfirm, GothicToast } from './GothicControls';

interface Props {
  snap: UiSnapshot;
  onClose: () => void;
  onTeleport: (mapId: MapId, x?: number, y?: number, difficulty?: number) => boolean;
  onSweep: (index:number) => string;
  remaining: number;
  onEnterTower: (floor?: number) => void;
}

const MAP_LIST: MapId[] = [
  'cronus',
  'treeheart',
  'swamp',
  'gobi',
  'icefield',
  'abyss',
  'volcano',
  'frostpeak',
  'citadel',
  'sanctum',
  'throne',
];

const BOSS_DROP_SUMMARY: Record<string, string> = {
  boss_pumpkin: '魔魂晶石×2~3、灵魂晶石、凯隆/莎菲/双防幻兽蛋、75魔石',
  boss_lich: '灵魂晶石×2~3、XO副宠蛋、魅影冥龙/奇迹龙蛋、三宠卷轴、140魔石',
  boss_spider: '灵魂晶石×2~4、幸运草×2~3、三宠契约卷轴(高爆)、奇迹龙蛋、185魔石',
  boss_barlog: '灵魂晶石×3~5、极品XO蛋×2~3、奇迹之龙蛋、烈焰年兽蛋、280魔石',
  boss_ice_dragon: '灵魂晶石×4~6、魔魂晶石×5~7、极品XO蛋×2~4、烈焰年兽蛋(高爆)、420魔石',
  boss_demon_emperor: '灵魂晶石×6~9、极品XO蛋×3~5、必爆奇迹龙蛋 + 烈焰年兽蛋×1~2、800魔石',
  boss_ignis: '灵魂晶石×6~10、极品XO蛋×3~5、烈焰年兽蛋×1~2、战力宝石×2~3、神装秘匣',
  boss_frostqueen: '灵魂晶石×7~11、极品XO蛋×4~6、奇迹之龙蛋×2、战力宝石×2~4、神装秘匣×2',
  boss_dracula: '灵魂晶石×8~12、魅影冥龙蛋×2、年兽蛋×1~2、战力宝石×3~4、神装秘匣×2~3',
  boss_lucifer: '灵魂晶石×9~14、奇迹龙蛋×2~3、年兽蛋×2、战力宝石×3~5、绝版技能书×1~2',
  boss_chaos: '灵魂晶石×12~18、极品XO蛋×6~9、奇迹龙/年兽蛋×2~4、战力宝石×4~6、神装秘匣×3~4',
};

export const MapTeleportPanel: React.FC<Props> = ({ snap, onClose, onTeleport, onEnterTower, onSweep, remaining }) => {
  const [choices,choose] = React.useState<Partial<Record<MapId,number>>>({});
  const [message,show] = React.useState('');
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => show(''), 2800);
    return () => clearTimeout(t);
  }, [message]);
  const slain = new Set(snap.hero.slainBossIds || []);
  const maxFloor = snap.hero.towerMaxFloor || 0;
  const nextFloor = maxFloor + 1;
  const nextRecBp = 32 + (nextFloor - 1) * 24;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4,2,8,0.74)',
        zIndex: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="gothic-panel"
        style={{
          width: 'min(980px, 96%)',
          maxHeight: '93%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="gothic-header"
          style={{ padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 18, fontWeight: 900, color: '#fef08a', letterSpacing: '0.1em' }}>
              🗺 亚特大陆 · 十大关卡征程 & 野外 BOSS 追踪
            </span>
            <span style={{ fontSize: 12, color: '#d4a44e' }}>
              已首杀世界 BOSS：{slain.size} / {snap.bossStates.length}
            </span>
          </div>
          <button className="gothic-btn" onClick={onClose}>
            ✕ 关闭 [Esc]
          </button>
        </div>

        <GothicToast text={message} onDismiss={() => show('')} top={56} />

        <div className="gothic-scroll" style={{ padding: 12, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Infinite Magic Tower Featured Dungeon Banner */}
          <div
            className="gothic-card gothic-card-active"
            style={{
              padding: '12px 15px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              background: 'linear-gradient(95deg, rgba(68,20,108,0.68), rgba(20,12,38,0.92), rgba(120,38,18,0.52))',
              borderColor: '#c084fc',
            }}
          >
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16, fontWeight: 900, color: '#fde047' }}>🗼 无限魔塔 · 幻境爬塔副本</span>
                <span style={{ fontSize: 11, fontWeight: 800, padding: '1px 7px', borderRadius: 4, background: 'rgba(168,85,247,0.35)', border: '1px solid #c084fc', color: '#f3e8ff' }}>
                  最高纪录：第 {maxFloor} 层
                </span>
                <span style={{ fontSize: 11, color: '#fbbf24' }}>下层推荐战力 {nextRecBp}+</span>
              </div>
              <div style={{ fontSize: 11.5, color: '#dfd2b5', marginTop: 4 }}>
                每层镇守精英与魔塔领主，首通必奖海量魔石（{130 + nextFloor * 55} 魔石+）、灵魂晶石、爵位值；每 2/3/5 层加赠战力宝石、XO 蛋与绝版技能书！
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              {maxFloor >= 1 && (
                <button
                  className="gothic-btn"
                  onClick={() => {
                    onEnterTower(maxFloor);
                    onClose();
                  }}
                >
                  ↺ 重刷第 {maxFloor} 层
                </button>
              )}
              <button
                className="gothic-btn gothic-btn-crimson"
                style={{ padding: '8px 16px', fontSize: 13 }}
                onClick={() => {
                  onEnterTower(nextFloor);
                  onClose();
                }}
              >
                🗼 挑战第 {nextFloor} 层
              </button>
            </div>
          </div>

          {/* 6-Region Stage Roadmap Grid */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#d4a44e', marginBottom: 8 }}>
              ✦ 十大野外关卡 & 主城星界传送（当前战力：<strong style={{ color: '#fde047' }}>{snap.hero.battlePower}</strong>）
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(215px, 100%), 1fr))', gap: 10 }}>
              {MAP_LIST.map((mid) => {
                const m = MAPS[mid];
                const isHere = snap.mapId === mid;
                const run = snap.stages.find(s => s.id === mid);
                const runClearedNow = !!(run && run.defeated === run.total);
                const cleared = !!(run && (run.cleared || runClearedNow));
                const index=snap.stages.findIndex(s=>s.id===mid);
                const tier=choices[mid]??run?.difficulty??0;
                const locked=run&&!run.unlocked;
                const bpReady = snap.hero.battlePower >= m.recommendedBp;

                return (
                  <div
                    key={mid}
                    className={`gothic-card ${isHere ? 'gothic-card-active' : ''}`}
                    style={{
                      padding: 11,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      backgroundImage: `linear-gradient(180deg, rgba(14,10,20,0.78), rgba(10,7,14,0.95)), url('${m.tileAsset}')`,
                      backgroundSize: 'cover',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 14.5, fontWeight: 900, color: '#fef08a' }}>
                        {m.stageNum > 0 ? `[第${m.stageNum}关] ` : ''}
                        {m.name}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          padding: '1px 6px',
                          borderRadius: 3,
                          background: m.isSafeZone
                            ? '#14532d'
                            : cleared
                            ? '#1d4ed8'
                            : bpReady
                            ? '#854d0e'
                            : '#7f1d1d',
                          color: '#fef08a',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {m.isSafeZone ? '安全区' : cleared ? '✓ 已通关' : `战力 ${m.recommendedBp}+`}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#d6c7a8', lineHeight: 1.45, flex: 1 }}>
                      {m.subtitle}
                      {run && (
                        <div>
                          {runClearedNow && !isHere ? '可随时重进再战' : `剩余 ${run.total - run.defeated}/${run.total}`} · 推荐战力 {m.recommendedBp}
                        </div>
                      )}
                    </div>
                    {run && !locked && <>
                      <div className="tiers">{difficulties.map((name,k)=>
                        <button key={name} className={'gothic-btn '+(tier===k?'gothic-btn-gold':'')}
                          disabled={k===1?!cleared:k===2&&!run.stars[1]}
                          onClick={()=>choose({...choices,[mid]:k})}>{name}<br/>{'★'.repeat(run.stars[k])}{'☆'.repeat(3-run.stars[k])}</button>)}</div>
                      <small style={{color:'#e5c998'}}>三星 · {timeLimits[index]*(1+tier*.5)} 秒内无死亡，余血 ≥50%</small>
                      {run.stars.includes(3)&&<button className="gothic-btn" disabled={!remaining}
                        onClick={()=>show(onSweep(index))}>扫荡 · 今日剩余 {remaining}/3</button>}
                    </>}
                    <button disabled={!!locked}
                      className={`gothic-btn ${isHere && !runClearedNow ? '' : 'gothic-btn-gold'}`}
                      onClick={async () => {
                        if(run && tier!==run.difficulty && run.defeated && !runClearedNow &&
                          !(await gothicConfirm({title:'切换关卡难度',message:'切换难度会重置本关未完成的进度，确认切换？',confirmText:'确认切换',danger:true})))return;
                        if(onTeleport(mid,undefined,undefined,tier))onClose();
                      }}
                    >
                      {locked ? "请先通关第 "+index+" 关" : run && tier!==run.difficulty ? "挑战"+difficulties[tier] : isHere ? (runClearedNow ? '↻ 重新挑战本关' : '✦ 传送回本图入口') : `⚡ 传送至 ${m.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Current stage bosses */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#fb7185', marginBottom: 8 }}>
              ☠ 关卡 BOSS · 每局只出现一次，清空本关后可重新挑战
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {snap.bossStates.map((bs) => {
                const locked=snap.stages.some(s=>s.id===bs.mapId&&!s.unlocked);
                const isSlain = slain.has(bs.templateId);
                const tierColor =
                  bs.bossTier === 'mythic'
                    ? '#fb7185'
                    : bs.bossTier === 'elite'
                    ? '#fbbf24'
                    : bs.bossTier === 'superior'
                    ? '#c084fc'
                    : '#4ade80';
                const tierName =
                  bs.bossTier === 'mythic'
                    ? '神话 BOSS'
                    : bs.bossTier === 'elite'
                    ? '精品 BOSS'
                    : bs.bossTier === 'superior'
                    ? '上品 BOSS'
                    : '良品 BOSS';

                return (
                  <div
                    key={bs.templateId}
                    className="gothic-card"
                    style={{
                      padding: '9px 13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      borderColor: bs.alive ? tierColor + '99' : undefined,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, fontWeight: 900, color: tierColor }}>[{tierName}]</span>
                        <span style={{ fontSize: 14, fontWeight: 900, color: '#fef08a' }}>{bs.name}</span>
                        <span style={{ fontSize: 11.5, color: '#b8a88a' }}>
                          {MAPS[bs.mapId].name} · 战力 {bs.battlePower}
                        </span>
                        {isSlain && (
                          <span style={{ fontSize: 10.5, color: '#4ade80', fontWeight: 800 }}>✓ 已首杀</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: '#bfb093', marginTop: 2 }}>
                        主要爆落：{BOSS_DROP_SUMMARY[bs.templateId]}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 900,
                          color: bs.alive ? '#4ade80' : '#fb923c',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {bs.alive ? '● 存活' : '本局已击败'}
                      </span>
                      <button
                        disabled={locked} className={`gothic-btn ${bs.alive ? 'gothic-btn-crimson' : ''}`}
                        onClick={() => {
                          onTeleport(bs.mapId, Math.max(120, bs.spawnX - 240), bs.spawnY);
                          onClose();
                        }}
                      >
                        {locked?'尚未解锁':bs.alive ? '⚔ 前往挑战' : '返回关卡'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
