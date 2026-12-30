import React, { useState } from 'react';
import { EQUIP_SLOT_LABELS, HERO_CLASSES, QUALITY_META } from '../game/data';
import { EquipSlot, UiSnapshot } from '../game/types';

interface Props {
  snap: UiSnapshot;
  onClose: () => void;
  onForge: (slot: EquipSlot, type: 'soul' | 'quality' | 'level' | 'gem') => { ok: boolean; message: string };
  onUseItem: (itemId: string) => string | null;
}

const SLOTS: EquipSlot[] = ['weapon', 'armor', 'helmet', 'necklace', 'bracelet', 'boots'];

export const ForgeInventoryPanel: React.FC<Props> = ({ snap, onClose, onForge, onUseItem }) => {
  const [selectedSlot, setSelectedSlot] = useState<EquipSlot>('weapon');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const eq = snap.hero.equipment[selectedSlot];
  const qMeta = QUALITY_META[eq.quality];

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
          width: 'min(940px, 96vw)',
          height: 'min(620px, 93dvh)',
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
            <div style={{ fontSize: 13, fontWeight: 800, color: '#d4a44e' }}>
              ⚔ 穿戴装备（魔魂 +9 紫金神辉，+12 激发终极圣焰光环与六翼外观！）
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

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 4 }}>
                <button
                  className="gothic-btn gothic-btn-crimson"
                  style={{ flexDirection: 'column', padding: '9px 8px' }}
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
                  style={{ flexDirection: 'column', padding: '9px 8px' }}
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
                  style={{ flexDirection: 'column', padding: '9px 8px' }}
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
                  style={{ flexDirection: 'column', padding: '9px 8px' }}
                  onClick={() => {
                    const r = onForge(selectedSlot, 'level');
                    setNotice({ ok: r.ok, text: r.message });
                  }}
                >
                  <span>⚔ 幻魔晶石升级 (+5级)</span>
                  <span style={{ fontSize: 10.5, color: '#cbd5e1' }}>幻魔晶石：{getCount('phantom_stone')}</span>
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

            {snap.bag.length === 0 ? (
              <div style={{ color: '#7c705d', textAlign: 'center', padding: 30, fontSize: 12.5 }}>
                背包空空如也，快去野外击杀怪物与 BOSS 刷宝石吧！
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {snap.bag.map((item) => {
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
