import React, { useMemo, useState } from 'react';
import { EUDEMON_SPECIES, GOLD_SHOP_ITEMS, ITEM_CATALOG, QUALITY_META } from '../game/data';
import { canUseAsSubEudemon, EvolutionMode } from '../game/eudemonSystem';
import { BatchEvolutionResult, RosterPet, EvolutionResult, HatchReveal, UiSnapshot } from '../game/types';

export type EudemonTab = 'roster' | 'hatchery' | 'evolution' | 'shop';

interface Props {
  snap: UiSnapshot;
  tab: EudemonTab;
  onTabChange: (tab: EudemonTab) => void;
  hatchReveal: HatchReveal | null;
  onClearHatchReveal: () => void;
  onClose: () => void;
  onDeploy: (id: string) => string | null;
  onFuse: (id: string) => string | null;
  onRecall: (id: string) => void;
  onUseItem: (itemId: string) => string | null;
  onStartHatch: (eggItemId: string) => string | null;
  onBatchHatch: () => { added: number; message: string };
  onClaimHatch: (slotIdx: number, instantMs?: boolean) => HatchReveal | string;
  onBatchClaim: () => { claimed: number; message: string };
  onEvolve: (
    mainId: string,
    subId: string,
    mode: EvolutionMode,
    useClover: boolean
  ) => EvolutionResult | string;
  onBatchEvolve: (
    mainId: string,
    mode: EvolutionMode,
    useClover: boolean
  ) => BatchEvolutionResult | string;
  onBuyEgg: (speciesId: string) => string | null;
  onBuyItem: (itemId: string, msCost: number) => string | null;
  onBuyGoldItem: (itemId: string, count?: number) => string | null;
}

const ROLE_LABELS: Record<string, { text: string; color: string }> = {
  patk: { text: '物攻型', color: '#f59e0b' },
  matk: { text: '魔攻型', color: '#38bdf8' },
  def: { text: '双防扛伤', color: '#eab308' },
  hybrid: { text: '全能/特殊', color: '#c084fc' },
};

const STAGE_LABELS: Record<number, { text: string; color: string }> = {
  1: { text: '一阶·初生', color: '#cbd5e1' },
  2: { text: '二阶·10★进化', color: '#c084fc' },
  3: { text: '三阶·20★神域完全体', color: '#fde047' },
};

export const EudemonPanel: React.FC<Props> = ({
  snap,
  tab,
  onTabChange: setTab,
  hatchReveal,
  onClearHatchReveal,
  onClose,
  onDeploy,
  onFuse,
  onRecall,
  onUseItem,
  onStartHatch,
  onBatchHatch,
  onClaimHatch,
  onBatchClaim,
  onEvolve,
  onBatchEvolve,
  onBuyEgg,
  onBuyItem,
  onBuyGoldItem,
}) => {
  const [selectedPetId, setSelectedPetId] = useState<string>(snap.eudemons[0]?.id || '');
  const [evoMainId, setEvoMainId] = useState<string>(snap.eudemons[0]?.id || '');
  const [evoSubId, setEvoSubId] = useState<string>('');
  const [evoMode, setEvoMode] = useState<EvolutionMode>('main');
  const [useClover, setUseClover] = useState<boolean>(true);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [lastEvoResult, setLastEvoResult] = useState<EvolutionResult | null>(null);

  const showToast = (text: string, ok = true) => {
    setToast({ text, ok });
  };

  const sortedPets = useMemo(() => {
    const order = { fused: 0, deployed: 1, rest: 2 };
    return [...snap.eudemons].sort((a, b) => {
      if (order[a.state] !== order[b.state]) return order[a.state] - order[b.state];
      return b.starScore - a.starScore;
    });
  }, [snap.eudemons]);

  const selectedPet: RosterPet | undefined =
    snap.eudemons.find((p) => p.id === selectedPetId) || sortedPets[0];

  const mainPet = snap.eudemons.find((p) => p.id === evoMainId) || sortedPets[0];
  const validSubs = useMemo(() => {
    if (!mainPet) return [];
    return snap.eudemons.filter((p) => p.id !== snap.missionPet && canUseAsSubEudemon(mainPet, p));
  }, [snap.eudemons, mainPet, snap.missionPet]);

  const batchEligibleCount = useMemo(
    () => validSubs.filter((p) => p.stars < 8).length,
    [validSubs]
  );

  const subPet = validSubs.find((p) => p.id === evoSubId) || validSubs[0] || null;

  const bagEggs = snap.bag.filter((b) => b.category === 'egg');
  const cloverCount = snap.bag.find((b) => b.itemId === 'lucky_clover')?.count || 0;
  const reviveCount = snap.bag.find((b) => b.itemId === 'pet_revive')?.count || 0;
  const activeCount = snap.eudemons.filter((p) => p.state !== 'rest').length;

  const handleAction = (err: string | null, okMsg: string) => {
    if (err) showToast(err, false);
    else showToast(okMsg, true);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4, 2, 8, 0.72)',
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
          width: 'min(980px, 96vw)',
          height: 'min(670px, 93dvh)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Ornate Header */}
        <div
          className="gothic-header"
          style={{
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 19, fontWeight: 900, color: '#fef08a', letterSpacing: '0.1em' }}>
              🐉 亚特幻兽殿堂
            </span>
            <span style={{ fontSize: 12, color: '#d4a44e' }}>
              出征/合体：{activeCount} / {snap.hero.maxDeployCount} ｜ 幻兽总数：{snap.eudemons.length} ｜ ◈ {snap.hero.magicStones} 魔石
            </span>
          </div>
          <button className="gothic-btn" onClick={onClose}>
            ✕ 关闭 [Esc]
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '10px 16px',
            borderBottom: '1px solid rgba(212,164,78,0.28)',
            background: 'rgba(8,6,12,0.55)',
          }}
        >
          {[
            { id: 'roster', label: '⚔ 幻兽军团 (出征/合体)' },
            { id: 'hatchery', label: `🥚 幻兽孵化所 (${snap.hatchSlots.length}/5)` },
            { id: 'evolution', label: '✦ 幻化升星祭坛' },
            { id: 'shop', label: '◈ 魔石幻兽行' },
          ].map((t) => (
            <button
              key={t.id}
              className={`gothic-btn ${tab === t.id ? 'gothic-btn-gold' : ''}`}
              onClick={() => {
                setTab(t.id as EudemonTab);
                setToast(null);
              }}
              style={{ padding: '7px 14px', fontSize: 12.5 }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {toast && (
          <div
            style={{
              padding: '7px 16px',
              background: toast.ok ? 'rgba(22, 101, 52, 0.45)' : 'rgba(153, 27, 27, 0.5)',
              borderBottom: `1px solid ${toast.ok ? '#4ade80' : '#f87171'}`,
              fontSize: 12.5,
              fontWeight: 700,
              color: toast.ok ? '#bbf7d0' : '#fecaca',
            }}
          >
            {toast.ok ? '✦ ' : '⚠ '}
            {toast.text}
          </div>
        )}

        {/* ==================== TAB 1: ROSTER ==================== */}
        {tab === 'roster' && (
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'minmax(210px, 285px) 1fr', overflow: 'hidden' }}>
            {/* Left List */}
            <div
              className="gothic-scroll"
              style={{
                borderRight: '1px solid rgba(212,164,78,0.28)',
                padding: 10,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              {sortedPets.map((pet) => {
                const sp = EUDEMON_SPECIES[pet.speciesId];
                const isSel = selectedPet?.id === pet.id;
                return (
                  <div
                    key={pet.id}
                    onClick={() => setSelectedPetId(pet.id)}
                    className={`gothic-card ${isSel ? 'gothic-card-active' : ''}`}
                    style={{
                      padding: 8,
                      display: 'flex',
                      gap: 10,
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <img
                      src={sp?.portrait}
                      alt={pet.name}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 5,
                        objectFit: 'cover',
                        border: `1.5px solid ${pet.isDead ? '#64748b' : sp?.primaryColor || '#fbbf24'}`,
                        filter: pet.isDead ? 'grayscale(1)' : 'none',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 900, color: '#fef08a' }}>
                          {pet.name}
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 900, color: '#fbbf24' }}>
                          {pet.stars.toFixed(2)}★
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 5, marginTop: 3, flexWrap: 'wrap', fontSize: 10.5 }}>
                        <span
                          style={{
                            padding: '0 5px',
                            borderRadius: 3,
                            background:
                              pet.state === 'fused'
                                ? '#0369a1'
                                : pet.state === 'deployed'
                                ? '#a16207'
                                : '#272033',
                            color: '#fff',
                            fontWeight: 700,
                          }}
                        >
                          {pet.isDead
                            ? '阵亡'
                            : pet.state === 'fused'
                            ? '合体中'
                            : pet.state === 'deployed'
                            ? '出征中'
                            : '休息'}
                        </span>
                        <span style={{ color: '#b8a88a' }}>Lv.{pet.level}</span>
                        {pet.isThunder && <span style={{ color: '#38bdf8' }}>⚡雷属性</span>}
                        {pet.isSupreme && <span style={{ color: '#f43f5e' }}>★至尊</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Detail Inspector */}
            <div className="gothic-scroll" style={{ padding: 14, overflowY: 'auto' }}>
              {selectedPet ? (() => {
                const sp = EUDEMON_SPECIES[selectedPet.speciesId];
                const role = ROLE_LABELS[sp?.role || 'hybrid'];
                const stage = STAGE_LABELS[selectedPet.evolutionStage];
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                      <img
                        src={sp?.portrait}
                        alt={selectedPet.name}
                        style={{
                          width: 112,
                          height: 112,
                          borderRadius: 8,
                          objectFit: 'cover',
                          border: `2px solid ${sp?.primaryColor || '#fbbf24'}`,
                          boxShadow: `0 0 22px ${sp?.auraColor || '#fbbf24'}55`,
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 22, fontWeight: 900, color: '#fef08a' }}>
                            {selectedPet.name}
                          </span>
                          <span style={{ fontSize: 16, fontWeight: 900, color: '#fbbf24' }}>
                            {selectedPet.stars.toFixed(2)}★ (评分 {selectedPet.starScore})
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                          <span style={{ color: role.color, fontWeight: 800 }}>[{role.text}]</span>
                          <span style={{ color: stage.color, fontWeight: 800 }}>[{stage.text}]</span>
                          <span style={{ color: '#e5d4b0' }}>等级 Lv.{selectedPet.level}</span>
                          <span style={{ color: '#a78bfa' }}>转世幻化：{selectedPet.rebirthCount} 次</span>
                          {selectedPet.isThunder && (
                            <span style={{ color: '#38bdf8', fontWeight: 800 }}>⚡ 雷属性 (+1.00★)</span>
                          )}
                          {selectedPet.isSupreme && (
                            <span style={{ color: '#fb7185', fontWeight: 800 }}>★ 至尊血脉</span>
                          )}
                        </div>
                        <p style={{ fontSize: 12, color: '#bfb093', marginTop: 8, lineHeight: 1.55 }}>
                          {sp?.description}
                        </p>
                      </div>
                    </div>

                    {/* Attribute Grid */}
                    <div
                      className="gothic-card"
                      style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}
                    >
                      {[
                        { label: '生命上限', val: `${Math.ceil(selectedPet.hp)} / ${selectedPet.maxHp}`, col: '#4ade80' },
                        { label: '物理攻击', val: selectedPet.patk, col: '#f59e0b' },
                        { label: '魔法攻击', val: selectedPet.matk, col: '#38bdf8' },
                        { label: '物理防御', val: selectedPet.pdef, col: '#fde047' },
                        { label: '魔法防御', val: selectedPet.mdef, col: '#c084fc' },
                        { label: '幸运值', val: selectedPet.luck, col: '#fb7185' },
                        { label: '主属性成长', val: selectedPet.mainGrowth, col: '#f97316' },
                        { label: '初始属性评分', val: selectedPet.initialScore, col: '#60a5fa' },
                        { label: '专属战斗技能', val: sp?.skillName || '灵击', col: '#fef08a' },
                      ].map((row) => (
                        <div
                          key={row.label}
                          style={{
                            background: 'rgba(8,6,12,0.7)',
                            padding: '7px 10px',
                            borderRadius: 4,
                            border: '1px solid rgba(158,121,58,0.22)',
                          }}
                        >
                          <div style={{ fontSize: 10.5, color: '#9e8f75' }}>{row.label}</div>
                          <div style={{ fontSize: 14, fontWeight: 900, color: row.col, marginTop: 2 }}>{row.val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Action Bar */}
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {selectedPet.isDead ? (
                        <button
                          className="gothic-btn gothic-btn-gold"
                          onClick={() =>
                            handleAction(
                              onUseItem('pet_revive'),
                              '所有阵亡幻兽已复活！'
                            )
                          }
                        >
                          ✨ 使用幻兽圣泉露复活 (持有 {reviveCount})
                        </button>
                      ) : (
                        <>
                          {selectedPet.state !== 'deployed' && (
                            <button
                              className="gothic-btn gothic-btn-gold"
                              onClick={() =>
                                handleAction(onDeploy(selectedPet.id), `${selectedPet.name} 已出征！`)
                              }
                            >
                              ⚔ 幻兽出征 (地图协同作战)
                            </button>
                          )}
                          {selectedPet.state !== 'fused' && (
                            <button
                              className="gothic-btn gothic-btn-arcane"
                              onClick={() =>
                                handleAction(
                                  onFuse(selectedPet.id),
                                  `${selectedPet.name} 合体成功！攻防与战力大幅提升并优先替主人扛伤！`
                                )
                              }
                            >
                              🛡 幻兽合体 (加攻加防 + 替身扛伤)
                            </button>
                          )}
                          {selectedPet.state !== 'rest' && (
                            <button
                              className="gothic-btn"
                              onClick={() => {
                                onRecall(selectedPet.id);
                                showToast(`已召回 ${selectedPet.name} 休息`);
                              }}
                            >
                              ↩ 召回休息
                            </button>
                          )}
                        </>
                      )}
                      <button
                        className="gothic-btn gothic-btn-crimson"
                        onClick={() => {
                          setEvoMainId(selectedPet.id);
                          setTab('evolution');
                        }}
                      >
                        ✦ 前往幻化升星 →
                      </button>
                    </div>
                  </div>
                );
              })() : (
                <div style={{ color: '#9e8f75' }}>暂无幻兽</div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: HATCHERY (孵化所) ==================== */}
        {tab === 'hatchery' && (
          <div className="gothic-scroll" style={{ flex: 1, padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <div style={{ fontSize: 13.5, fontWeight: 900, color: '#fef08a' }}>
                  🔥 圣殿幻兽孵化熔炉（最多 5 槽，破壳随机触发至尊血脉与⚡雷属性！）
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="gothic-btn gothic-btn-arcane"
                    onClick={() => {
                      const r = onBatchHatch();
                      showToast(r.message, r.added > 0);
                    }}
                  >
                    🥚 一键全孵
                  </button>
                  <button
                    className="gothic-btn gothic-btn-gold"
                    onClick={() => {
                      const r = onBatchClaim();
                      showToast(r.message, r.claimed > 0);
                    }}
                  >
                    ✨ 一键全领
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))', gap: 8 }}>
                {[0, 1, 2, 3, 4].map((slotIdx) => {
                  const slot = snap.hatchSlots.find((s) => s.slotIndex === slotIdx);
                  if (!slot) {
                    return (
                      <div
                        key={slotIdx}
                        className="gothic-card"
                        style={{
                          padding: 12,
                          minHeight: 165,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#7c705d',
                          gap: 6,
                          borderStyle: 'dashed',
                        }}
                      >
                        <span style={{ fontSize: 28, opacity: 0.35 }}>🥚</span>
                        <span style={{ fontSize: 11.5 }}>孵化位 #{slotIdx + 1} 空闲</span>
                      </div>
                    );
                  }

                  const sp = EUDEMON_SPECIES[slot.speciesId];
                  const elapsed = Date.now() - slot.startedAt;
                  const pct = Math.min(100, (elapsed / slot.durationMs) * 100);
                  const remainSec = Math.max(0, Math.ceil((slot.durationMs - elapsed) / 1000));
                  const ready = remainSec <= 0;

                  return (
                    <div
                      key={slotIdx}
                      className={`gothic-card ${ready ? 'gothic-card-active' : ''}`}
                      style={{
                        padding: 10,
                        minHeight: 165,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        textAlign: 'center',
                      }}
                    >
                      <img
                        src={sp?.portrait}
                        alt={sp?.name}
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: `2px solid ${ready ? '#fde047' : sp?.primaryColor || '#38bdf8'}`,
                          filter: ready ? 'brightness(1.15)' : 'brightness(0.65)',
                        }}
                      />
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#fef08a' }}>{sp?.name}</div>

                      <div style={{ width: '100%' }}>
                        <div style={{ height: 7, background: '#08050b', borderRadius: 3, overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: ready
                                ? 'linear-gradient(90deg, #f59e0b, #fde047)'
                                : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 10.5, color: ready ? '#4ade80' : '#93c5fd', marginTop: 3 }}>
                          {ready ? '✦ 破壳就绪！' : `剩余 ${remainSec} 秒`}
                        </div>
                      </div>

                      {ready ? (
                        <button
                          className="gothic-btn gothic-btn-gold"
                          style={{ width: '100%' }}
                          onClick={() => {
                            const res = onClaimHatch(slotIdx, false);
                            if (typeof res === 'string') showToast(res, false);
                          }}
                        >
                          ✨ 破壳领取
                        </button>
                      ) : (
                        <button
                          className="gothic-btn gothic-btn-arcane"
                          style={{ width: '100%', fontSize: 10.5 }}
                          onClick={() => {
                            const res = onClaimHatch(slotIdx, true);
                            if (typeof res === 'string') showToast(res, false);
                          }}
                        >
                          ⚡ 20魔石秒孵
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bag Eggs ready to place */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#d4a44e', marginBottom: 8 }}>
                🎒 背包中的幻兽蛋（点击立即放入孵化熔炉）
              </div>
              {bagEggs.length === 0 ? (
                <div className="gothic-card" style={{ padding: 18, textAlign: 'center', color: '#9e8f75', fontSize: 12.5 }}>
                  背包中暂无幻兽蛋。前往【树心城外 / 砺风戈壁】击杀 BOSS 必爆幻兽蛋，或去【魔石幻兽行】选购！
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                  {bagEggs.map((egg) => {
                    const sp = egg.speciesId ? EUDEMON_SPECIES[egg.speciesId] : null;
                    const qMeta = QUALITY_META[egg.quality];
                    return (
                      <div
                        key={egg.itemId}
                        className="gothic-card"
                        style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}
                      >
                        <img
                          src={sp?.portrait}
                          alt={egg.name}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 6,
                            objectFit: 'cover',
                            border: `1.5px solid ${qMeta.color}`,
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: qMeta.color }}>
                            {egg.name} ×{egg.count}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#9e8f75' }}>
                            孵化耗时 {sp?.hatchSeconds}s
                          </div>
                        </div>
                        <button
                          className="gothic-btn gothic-btn-gold"
                          onClick={() => handleAction(onStartHatch(egg.itemId), `已开始孵化 ${egg.name}！`)}
                        >
                          孵化
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: EVOLUTION ALTAR (幻化升星) ==================== */}
        {tab === 'evolution' && (
          <div className="gothic-scroll" style={{ flex: 1, padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr minmax(175px, 210px) 1fr', gap: 10, alignItems: 'stretch' }}>
              {/* Main Pet Selector */}
              <div className="gothic-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#fef08a' }}>① 选择主幻兽（升星对象）</div>
                <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {sortedPets.map((p) => {
                    const sp = EUDEMON_SPECIES[p.speciesId];
                    const active = mainPet?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          setEvoMainId(p.id);
                          setEvoSubId('');
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 4,
                          cursor: 'pointer',
                          background: active ? 'rgba(251,191,36,0.16)' : 'rgba(8,6,12,0.6)',
                          border: `1px solid ${active ? '#fbbf24' : 'rgba(158,121,58,0.25)'}`,
                        }}
                      >
                        <img src={sp?.portrait} alt={p.name} style={{ width: 34, height: 34, borderRadius: 4, objectFit: 'cover' }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#fef08a' }}>{p.name}</div>
                          <div style={{ fontSize: 10.5, color: '#fbbf24' }}>
                            {p.stars.toFixed(2)}★ {p.isThunder ? '⚡' : ''} · 转世 {p.rebirthCount}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Center Alchemy Controls */}
              <div
                className="gothic-card"
                style={{
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'center',
                  background: 'radial-gradient(circle, rgba(120,24,42,0.28), rgba(10,7,16,0.95))',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>✦ 圣殿幻化祭坛 ✦</div>

                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(
                    [
                      { id: 'main', label: '主属性幻化 (主力涨星)' },
                      { id: 'initial', label: '初始属性幻化 (继承高初值)' },
                      { id: 'luck', label: '幸运灵性幻化 (冲雷属性)' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      className={`gothic-btn ${evoMode === m.id ? 'gothic-btn-gold' : ''}`}
                      onClick={() => setEvoMode(m.id)}
                      style={{ fontSize: 11, padding: '6px 8px' }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11.5,
                    color: cloverCount > 0 ? '#4ade80' : '#7c705d',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={useClover && cloverCount > 0}
                    disabled={cloverCount <= 0}
                    onChange={(e) => setUseClover(e.target.checked)}
                  />
                  <span>🍀 幸运草 +60% (余 {cloverCount})</span>
                </label>

                <button
                  className="gothic-btn gothic-btn-crimson"
                  disabled={!mainPet || !subPet}
                  style={{ width: '100%', padding: '9px 10px', fontSize: 13 }}
                  onClick={() => {
                    if (!mainPet || !subPet) return;
                    const res = onEvolve(mainPet.id, subPet.id, evoMode, useClover);
                    if (typeof res === 'string') {
                      showToast(res, false);
                    } else {
                      setLastEvoResult(res);
                      showToast(res.message, true);
                      setEvoSubId('');
                    }
                  }}
                >
                  🔥 立即幻化升星
                </button>

                <button
                  className="gothic-btn gothic-btn-gold"
                  disabled={!mainPet || batchEligibleCount === 0}
                  style={{ width: '100%', padding: '7px 8px', fontSize: 11.5 }}
                  title="自动按星级从低到高连续消耗所有 8★ 以下的休息中副宠（8★ 以上高星宠自动受保护）"
                  onClick={() => {
                    if (!mainPet) return;
                    const res = onBatchEvolve(mainPet.id, evoMode, useClover);
                    if (typeof res === 'string') {
                      showToast(res, false);
                    } else {
                      setLastEvoResult({
                        success: true,
                        mainBeforeStars: res.mainBeforeStars,
                        mainAfterStars: res.mainAfterStars,
                        scoreGain: res.totalScoreGain,
                        evolvedStageUp: res.evolvedStageUp,
                        becameThunder: res.becameThunder,
                        message: res.message,
                      });
                      showToast(res.message, true);
                      setEvoSubId('');
                    }
                  }}
                >
                  ⚡ 一键批量幻化 ({batchEligibleCount}只低星副宠)
                </button>
              </div>

              {/* Sub Pet Selector */}
              <div className="gothic-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#7dd3fc' }}>
                  ② 选择副幻兽（消耗同类或 O型/XO型 休息宠）
                </div>
                {validSubs.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12, color: '#9e8f75', textAlign: 'center', lineHeight: 1.6 }}>
                    暂无可用的休息中副幻兽！
                    <br />
                    请先到【孵化所】孵化同类蛋或【奇异兽 O型/XO型】蛋（副宠需处于「休息」状态）。
                  </div>
                ) : (
                  <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {validSubs.map((p) => {
                      const sp = EUDEMON_SPECIES[p.speciesId];
                      const active = subPet?.id === p.id;
                      return (
                        <div
                          key={p.id}
                          onClick={() => setEvoSubId(p.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 8px',
                            borderRadius: 4,
                            cursor: 'pointer',
                            background: active ? 'rgba(56,189,248,0.18)' : 'rgba(8,6,12,0.6)',
                            border: `1px solid ${active ? '#38bdf8' : 'rgba(158,121,58,0.25)'}`,
                          }}
                        >
                          <img src={sp?.portrait} alt={p.name} style={{ width: 34, height: 34, borderRadius: 4, objectFit: 'cover' }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 12, fontWeight: 800, color: '#e0f2fe' }}>
                              {p.name} {sp?.isUniversalSub ? '(万能副宠)' : ''}
                            </div>
                            <div style={{ fontSize: 10.5, color: '#7dd3fc' }}>
                              {p.stars.toFixed(2)}★ {p.isThunder ? '⚡雷' : ''} · 初评 {p.initialScore}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {lastEvoResult && (
              <div
                className="gothic-card gothic-card-active"
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'linear-gradient(90deg, rgba(120,53,15,0.35), rgba(153,27,27,0.28), rgba(120,53,15,0.35))',
                }}
              >
                <div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047' }}>
                    ✦ 幻化神光降临！评分 +{lastEvoResult.scoreGain}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#fef3c7', marginTop: 3 }}>{lastEvoResult.message}</div>
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#fbbf24' }}>
                  {lastEvoResult.mainBeforeStars.toFixed(2)}★ → {lastEvoResult.mainAfterStars.toFixed(2)}★
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: MAGIC STONE SHOP (魔石幻兽行) ==================== */}
        {tab === 'shop' && (
          <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12.5, color: '#fde68a', display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
              <span>◈ 当前持有魔石：<strong style={{ fontSize: 16, color: '#fbbf24' }}>{snap.hero.magicStones}</strong></span>
              <span>🪙 当前持有金币：<strong style={{ fontSize: 16, color: '#fde047' }}>{snap.hero.gold.toLocaleString()}</strong></span>
            </div>

            <div style={{ fontSize: 13, fontWeight: 900, color: '#d4a44e' }}>🧪 冒险药水补给（金币购买）</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
              {Object.entries(GOLD_SHOP_ITEMS).map(([itemId, unitCost]) => {
                const meta = ITEM_CATALOG[itemId];
                if (!meta) return null;
                const owned = snap.bag.find((b) => b.itemId === itemId)?.count || 0;
                return (
                  <div key={itemId} className="gothic-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 900, color: QUALITY_META[meta.quality].color }}>
                        {meta.icon} {meta.name}
                      </div>
                      <span style={{ fontSize: 11, color: '#d6c7a8' }}>持有 ×{owned}</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#a89a82', lineHeight: 1.4, flex: 1 }}>{meta.description}</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="gothic-btn gothic-btn-gold"
                        style={{ flex: 1, fontSize: 11.5 }}
                        onClick={() => handleAction(onBuyGoldItem(itemId, 1), `成功购得【${meta.name}】×1！`)}
                      >
                        🪙 {unitCost} 买 1 瓶
                      </button>
                      <button
                        className="gothic-btn"
                        style={{ flex: 1, fontSize: 11.5 }}
                        onClick={() => handleAction(onBuyGoldItem(itemId, 10), `成功购得【${meta.name}】×10！`)}
                      >
                        🪙 {(unitCost * 10).toLocaleString()} 买 10 瓶
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ fontSize: 13, fontWeight: 900, color: '#d4a44e', marginTop: 4 }}>🥚 经典幻兽蛋专柜</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))', gap: 10 }}>
              {Object.values(EUDEMON_SPECIES).map((sp) => (
                <div key={sp.id} className="gothic-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <img
                      src={sp.portrait}
                      alt={sp.name}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 6,
                        objectFit: 'cover',
                        border: `1.5px solid ${sp.primaryColor}`,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#fef08a' }}>{sp.name}</div>
                      <div style={{ fontSize: 10.5, color: ROLE_LABELS[sp.role].color }}>
                        {ROLE_LABELS[sp.role].text} · {sp.title}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: '#a89a82', lineHeight: 1.4, flex: 1 }}>{sp.description}</div>
                  <button
                    className="gothic-btn gothic-btn-gold"
                    onClick={() => handleAction(onBuyEgg(sp.id), `购得【${sp.name}蛋】，请前往孵化所孵化！`)}
                  >
                    ◈ {sp.msPrice} 魔石购买
                  </button>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 13, fontWeight: 900, color: '#d4a44e', marginTop: 4 }}>✨ 珍稀契约、战力宝石与绝版技能书</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))', gap: 10 }}>
              {[
                { itemId: 'deploy_scroll', cost: 450 },
                { itemId: 'bp_gem', cost: 260 },
                { itemId: 'skill_book', cost: 380 },
                { itemId: 'gear_box', cost: 290 },
                { itemId: 'lucky_clover', cost: 55 },
                { itemId: 'soul_stone', cost: 110 },
                { itemId: 'magic_soul_stone', cost: 45 },
                { itemId: 'pet_revive', cost: 30 },
              ].map(({ itemId, cost }) => {
                const meta = ITEM_CATALOG[itemId];
                return (
                  <div key={itemId} className="gothic-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 13, fontWeight: 900, color: QUALITY_META[meta.quality].color }}>
                      {meta.icon} {meta.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#a89a82', flex: 1 }}>{meta.description}</div>
                    <button
                      className="gothic-btn gothic-btn-arcane"
                      onClick={() => handleAction(onBuyItem(itemId, cost), `成功购得【${meta.name}】！`)}
                    >
                      ◈ {cost} 魔石购买
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ==================== HATCH REVEAL CELEBRATION OVERLAY ==================== */}
      {hatchReveal && (() => {
        const p = hatchReveal.eudemon;
        const sp = EUDEMON_SPECIES[p.speciesId];
        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.82)',
              zIndex: 60,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={(e) => {
              e.stopPropagation();
              onClearHatchReveal();
            }}
          >
            <div
              className="gothic-panel gothic-card-active"
              style={{
                width: 380,
                padding: 24,
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ fontSize: 12, letterSpacing: '0.28em', color: '#fde047', fontWeight: 800 }}>
                ✦ 幻 兽 破 壳 降 临 ✦
              </div>
              <img
                src={sp?.portrait}
                alt={p.name}
                style={{
                  width: 130,
                  height: 130,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #fde047',
                  boxShadow: `0 0 36px ${sp?.auraColor || '#fbbf24'}`,
                }}
              />
              <div style={{ fontSize: 22, fontWeight: 900, color: '#fffbeb' }}>{p.name}</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#fbbf24' }}>
                初始 {p.stars.toFixed(2)}★ (评分 {p.starScore})
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {p.isSupreme && (
                  <span style={{ padding: '2px 8px', background: '#9f1239', border: '1px solid #fb7185', borderRadius: 4, fontSize: 12, color: '#ffe4e6', fontWeight: 800 }}>
                    ★ 至尊血脉属性
                  </span>
                )}
                {p.isThunder && (
                  <span style={{ padding: '2px 8px', background: '#0369a1', border: '1px solid #38bdf8', borderRadius: 4, fontSize: 12, color: '#e0f2fe', fontWeight: 800 }}>
                    ⚡ 稀有雷属性 (+1.00★)
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                物攻 {p.patk} · 魔攻 {p.matk} · 物防 {p.pdef} · 魔防 {p.mdef} · 幸运 {p.luck}
              </div>
              <button className="gothic-btn gothic-btn-gold" style={{ padding: '9px 28px', marginTop: 4 }} onClick={onClearHatchReveal}>
                ✦ 收纳入幻兽军团
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
