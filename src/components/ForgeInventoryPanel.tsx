import React, { useState } from 'react';
import { AFFIX_TIER_COLORS, EQUIP_SLOT_LABELS, getSetResonance, HERO_CLASSES, QUALITY_META } from '../game/data';
import { EquipSlot, UiSnapshot } from '../game/types';

interface Props {
  snap: UiSnapshot;
  pity:number[];
  onClose: () => void;
  onForge: (slot: EquipSlot, type: 'soul' | 'quality' | 'level' | 'gem' | 'reforge') => { ok: boolean; message: string };
  onUseItem: (itemId: string) => string | null;
}

const SLOTS: EquipSlot[] = ['weapon', 'armor', 'helmet', 'necklace', 'bracelet', 'boots'];

export const ForgeInventoryPanel: React.FC<Props> = ({ snap, onClose, onForge, onUseItem, pity }) => {
  const [search,query]=useState(''),[quality,filter]=useState('');
  const items=snap.bag.filter(it=>it.name.includes(search.trim())&&(!quality||quality===it.quality));
  const [selectedSlot, setSelectedSlot] = useState<EquipSlot>('weapon');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const eq = snap.hero.equipment[selectedSlot];
  const qMeta = QUALITY_META[eq.quality];
  const resonance = getSetResonance(snap.hero.equipment);

  const getCount = (id: string) => snap.bag.find((b) => b.itemId === id)?.count || 0;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4,2,8,0.72)',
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
          width: 'min(940px, 96%)',
          height: 'min(620px, 93%)',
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
          <span style={{ fontSize: 18, fontWeight: 900, color: '#fef08a', letterSpacing: '0.1em' }}>
            ⚒ 神圣锻造炉 & 冒险背包
          </span>
          <button className="gothic-btn" onClick={onClose}>
            ✕ 关闭 [Esc]
          </button>
        </div>

        {notice && (
          <div
            style={{
              padding: '7px 16px',
              background: notice.ok ? 'rgba(22, 101, 52, 0.45)' : 'rgba(153, 27, 27, 0.5)',
              borderBottom: `1px solid ${notice.ok ? '#4ade80' : '#f87171'}`,
              fontSize: 12.5,
              fontWeight: 700,
              color: notice.ok ? '#bbf7d0' : '#fecaca',
            }}
          >
            {notice.ok ? '✦ ' : '⚠ '}
            {notice.text}
          </div>
        )}

        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', overflow: 'hidden' }}>
          {/* Left: Equipment Forge */}
          <div className="gothic-scroll" style={{ padding: 12, borderRight: '1px solid rgba(212,164,78,0.28)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Set Resonance Banner */}
            <div
              className="gothic-card"
              style={{
                padding: '8px 11px',
                borderColor: resonance.color + '99',
                background: resonance.tier >= 3
                  ? 'linear-gradient(90deg, rgba(120,53,15,0.4), rgba(14,10,20,0.92))'
                  : 'rgba(12,8,18,0.85)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 900, color: resonance.color }}>
                  ✨ {resonance.label}
                </span>
                {resonance.tier > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>
                    +{resonance.bpBonus}战 · 全攻防+{resonance.statPct}%{resonance.critPct > 0 ? ` · 暴击+${resonance.critPct}%` : ''}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 10.5, color: '#bfb093', marginTop: 2 }}>{resonance.nextHint}</div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {SLOTS.map((slot) => {
                const item = snap.hero.equipment[slot];
                const meta = QUALITY_META[item.quality];
                const active = selectedSlot === slot;
                return (
                  <button
                    key={slot}
                    onClick={() => setSelectedSlot(slot)}
                    className={`gothic-card ${active ? 'gothic-card-active' : ''}`}
                    style={{
                      padding: 9,
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: active ? '#fde047' : meta.color + '77',
                    }}
                  >
                    <div style={{ fontSize: 10.5, color: '#9e8f75' }}>{EQUIP_SLOT_LABELS[slot]}</div>
                    <div style={{ fontSize: 12.5, fontWeight: 900, color: meta.color, marginTop: 2 }}>
                      {item.name}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11 }}>
                      <span style={{ color: '#fde68a', fontWeight: 800 }}>魔魂 +{item.soulLevel}</span>
                      <span style={{ color: meta.color }}>{meta.label}</span>
                    </div>
                    <div style={{ marginTop: 3, fontSize: 10, color: '#38bdf8' }}>
                      宝石洞：{'◆'.repeat(item.sockets || 0)}
                      {'◇'.repeat(Math.max(0, 3 - (item.sockets || 0)))}
                    </div>
                    {item.affix && (
                      <div
                        style={{
                          marginTop: 2,
                          fontSize: 9.5,
                          fontWeight: 700,
                          color: AFFIX_TIER_COLORS[item.affix.tier],
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        ✦ {item.affix.label}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Equipment Forge Controls */}
            <div className="gothic-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: 17, fontWeight: 900, color: qMeta.color }}>
                    [{qMeta.label}] {eq.name}
                  </span>
                  <span style={{ marginLeft: 10, fontSize: 14, fontWeight: 900, color: '#fbbf24' }}>
                    魔魂 +{eq.soulLevel}
                  </span>
                </div>
                <span style={{ fontSize: 12, color: '#b8a88a' }}>装备等级 Lv.{eq.level}</span>
              </div>

              <div style={{ fontSize: 12, color: '#dfd2b5', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <span>提供战力：+{qMeta.bpBonus + eq.soulLevel * 2 + (eq.gemPower || 0)}</span>
                <span>宝石孔：{eq.sockets || 0} / 3 (+{(eq.sockets || 0) * 5}战)</span>
                <span style={{ color: '#fde047' }}>
                  绝版奥义：{HERO_CLASSES[snap.hero.classId].masteryTitle} Lv.{snap.hero.skillMastery || 0}/5
                </span>
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  padding: '5px 9px',
                  borderRadius: 4,
                  background: 'rgba(8,6,14,0.7)',
                  border: `1px solid ${eq.affix ? AFFIX_TIER_COLORS[eq.affix.tier] + '77' : 'rgba(158,121,58,0.28)'}`,
                  color: eq.affix ? AFFIX_TIER_COLORS[eq.affix.tier] : '#9e8f75',
                  fontWeight: 700,
                }}
              >
                {eq.affix ? `✦ 洗炼神性词条：${eq.affix.label}` : '✧ 尚未洗炼词条（点击下方「词条洗炼」赋予随机强力属性）'}
              </div>

              <small style={{color:'#fcd789'}}>{eq.locked?'已锁定 · 在手册仓库解锁后可锻造':
                pity[SLOTS.indexOf(selectedSlot)]===3?'保底生效 · 下次魔魂强化必成':'魔魂强化连续失败 '+pity[SLOTS.indexOf(selectedSlot)]+'/3 · 满三次后下次必成'}</small>
              <div style={{display:'grid',gridTemplateColumns:'repeat(2, 1fr)',gap:8}}>
                <button
                  className="gothic-btn gothic-btn-crimson"
                  style={{ flexDirection: 'column', padding: '8px 8px' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'soul');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>🔮 砸魔魂 (+1~+12)</span>
                  <span style={{ fontSize: 10.5, color: '#fde68a' }}>魔魂晶石：{getCount('magic_soul_stone')}</span>
                </button>

                <button
                  className="gothic-btn gothic-btn-gold"
                  style={{ flexDirection: 'column', padding: '8px 8px' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'quality');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>💎 灵魂晶石升品</span>
                  <span style={{ fontSize: 10.5, color: '#fef08a' }}>灵魂晶石：{getCount('soul_stone')}</span>
                </button>

                <button
                  className="gothic-btn gothic-btn-arcane"
                  style={{ flexDirection: 'column', padding: '8px 8px' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'gem');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>💠 开洞镶嵌战力宝石 (+5战)</span>
                  <span style={{ fontSize: 10.5, color: '#bae6fd' }}>战斗力宝石：{getCount('bp_gem')}</span>
                </button>

                <button
                  className="gothic-btn"
                  style={{ flexDirection: 'column', padding: '8px 8px' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'level');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>⚔ 幻魔晶石升级 (+5级)</span>
                  <span style={{ fontSize: 10.5, color: '#cbd5e1' }}>幻魔晶石：{getCount('phantom_stone')}</span>
                </button>

                <button
                  className="gothic-btn gothic-btn-gold"
                  style={{ gridColumn: '1 / -1', padding: '8px 10px', justifyContent: 'space-between' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'reforge');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>🎲 装备词条洗炼（暴击/吸血/战力/爆率/神性词条）</span>
                  <span style={{ fontSize: 11, color: '#fef08a' }}>消耗 3,000 金币</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Bag Items */}
          <div className="gothic-scroll" style={{ padding: 12, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#d4a44e' }}>🎒 背包物品</span>
              <span style={{ fontSize: 12, color: '#fbbf24' }}>
                ◈ {snap.hero.magicStones} 魔石 ｜ 🪙 {snap.hero.gold.toLocaleString()}
              </span>
            </div>

            <div className="hb-filters">
              <input placeholder="搜索物品" value={search} onChange={ev=>query(ev.target.value)}/>
              <select value={quality} onChange={ev=>filter(ev.target.value)}><option value="">全部品质</option>
                {Object.entries(QUALITY_META).map(([q,v])=><option key={q} value={q}>{v.label}</option>)}</select>
            </div>
            {items.length === 0 ? (
              <div style={{ color: '#7c705d', textAlign: 'center', padding: 30, fontSize: 12.5 }}>
                暂无匹配物品
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {items.map((item) => {
                  const meta = QUALITY_META[item.quality];
                  const usable =
                    item.category === 'potion' ||
                    item.category === 'egg' ||
                    item.itemId === 'deploy_scroll' ||
                    item.itemId === 'skill_book' ||
                    item.itemId === 'gear_box';
                  return (
                    <div
                      key={item.itemId}
                      className="gothic-card"
                      style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 10 }}
                    >
                      <span style={{ fontSize: 22 }}>{item.icon}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: meta.color }}>{item.name}</span>
                          <span style={{ fontSize: 12, fontWeight: 800, color: '#fef08a' }}>×{item.count}</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: '#9e8f75', marginTop: 2 }}>{item.description}</div>
                      </div>
                      {usable && (
                        <button
                          className="gothic-btn gothic-btn-gold"
                          onClick={() => {
                            const err = onUseItem(item.itemId);
                            setNotice({
                              ok: !err,
                              text: err || `已使用【${item.name}】！`,
                            });
                          }}
                        >
                          {item.category === 'egg' ? '孵化' : '使用'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
