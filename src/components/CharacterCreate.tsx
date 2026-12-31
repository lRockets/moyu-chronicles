import React, { useState } from 'react';
import { EUDEMON_SPECIES, HERO_CLASSES, NOBILITY_TIERS } from '../game/data';
import { getActiveSkin } from '../game/skins';
import { CharacterSlotSummary, HeroClassId } from '../game/types';

interface Props {
  slots: Array<CharacterSlotSummary | null>;
  compactLandscape?: boolean;
  compactPortrait?: boolean;
  onStartNewInSlot: (slotIndex: number, classId: HeroClassId, name: string) => void;
  onLoadSlot: (slotIndex: number) => void;
  onDeleteSlot: (slotIndex: number) => void;
}

const CLASS_ORDER: HeroClassId[] = ['warrior', 'mage', 'vampire', 'archer', 'gunner', 'necromancer'];
const DEFAULT_NAMES: Record<HeroClassId, string> = {
  warrior: '亚特战神',
  mage: '星陨法神',
  vampire: '猩红血皇',
  archer: '苍穹箭神',
  gunner: '暗夜枪神',
  necromancer: '冥渊死神',
};

export const CharacterCreate: React.FC<Props> = ({
  slots,
  compactLandscape = false,
  compactPortrait = false,
  onStartNewInSlot,
  onLoadSlot,
  onDeleteSlot,
}) => {
  const firstEmpty = slots.findIndex((s) => s === null);
  const [targetSlot, setTargetSlot] = useState<number>(firstEmpty >= 0 ? firstEmpty : 0);
  const [selected, setSelected] = useState<HeroClassId>('warrior');
  const [name, setName] = useState(DEFAULT_NAMES.warrior);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<number | null>(null);

  const cls = HERO_CLASSES[selected];
  const starterPet = EUDEMON_SPECIES[cls.starterEudemonId];
  const occupyingTarget = slots[targetSlot] !== null;

  return (
    <div
      className="gothic-scroll"
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        backgroundImage: `url('./assets/title_bg.webp')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: compactPortrait ? 'flex-start' : 'space-between',
        padding: compactLandscape
          ? '6px max(12px, env(safe-area-inset-right)) 6px max(12px, env(safe-area-inset-left))'
          : compactPortrait
          ? 'max(10px, env(safe-area-inset-top)) 12px max(16px, env(safe-area-inset-bottom)) 12px'
          : '18px 26px',
        gap: compactPortrait ? 10 : undefined,
        overflowY: 'auto',
      }}
    >
      {/* Dark Gothic Atmospheric Overlay */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background:
            'radial-gradient(ellipse at center, rgba(10,6,14,0.48) 0%, rgba(6,4,10,0.88) 80%, rgba(4,2,6,0.96) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Top Emblem Title */}
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center' }}>
        {!compactLandscape && (
          <div
            style={{
              fontSize: 11.5,
              letterSpacing: '0.42em',
              color: '#d4a44e',
              fontFamily: 'Cinzel, serif',
              textTransform: 'uppercase',
              marginBottom: 2,
            }}
          >
            EUDEMONS CHRONICLES · 卡诺萨圣殿
          </div>
        )}
        <h1
          className="gold-title-text"
          style={{
            fontSize: compactLandscape ? 20 : 'clamp(30px, 4vw, 48px)',
            fontWeight: 900,
            letterSpacing: '0.16em',
            lineHeight: 1.1,
          }}
        >
          魔 域 · 亚 特 编 年 史
        </h1>
      </div>

      {/* 3-Slot Character Save Roster Bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1080,
          display: 'grid',
          gridTemplateColumns: compactPortrait ? '1fr' : 'repeat(3, 1fr)',
          gap: compactLandscape || compactPortrait ? 6 : 12,
          marginTop: compactLandscape || compactPortrait ? 4 : 10,
        }}
      >
        {slots.map((slot, idx) => {
          const isTarget = targetSlot === idx;
          if (!slot) {
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setTargetSlot(idx);
                  setConfirmDeleteSlot(null);
                }}
                className={`gothic-card ${isTarget ? 'gothic-card-active' : ''}`}
                style={{
                  padding: compactLandscape ? '5px 8px' : '10px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderStyle: isTarget ? 'solid' : 'dashed',
                  color: isTarget ? '#fef08a' : '#a89a82',
                }}
              >
                <span style={{ fontSize: compactLandscape ? 11 : 13, fontWeight: 800 }}>
                  ＋ 角色槽 {idx + 1}（空）
                </span>
                <span style={{ fontSize: compactLandscape ? 9.5 : 11, color: '#fbbf24' }}>
                  {isTarget ? '✦ 当前创角位' : '点此新建'}
                </span>
              </button>
            );
          }

          const cDef = HERO_CLASSES[slot.classId];
          const nob = NOBILITY_TIERS[slot.nobilityRank] || NOBILITY_TIERS[0];

          return (
            <div
              key={idx}
              className={`gothic-card ${isTarget ? 'gothic-card-active' : ''}`}
              style={{
                padding: compactLandscape ? '5px 7px' : '9px 11px',
                display: 'flex',
                alignItems: 'center',
                gap: compactLandscape ? 6 : 10,
              }}
            >
              <img
                src={getActiveSkin(slot.classId, slot.skinId).portrait}
                alt={slot.name}
                style={{
                  width: compactLandscape ? 32 : 46,
                  height: compactLandscape ? 32 : 46,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `1.5px solid ${cDef.accentColor}`,
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: compactLandscape ? 11.5 : 13.5, fontWeight: 900, color: '#fffbeb', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {slot.name}
                  </span>
                  <span style={{ fontSize: compactLandscape ? 9.5 : 10.5, color: '#fde047', fontWeight: 800 }}>
                    战{slot.battlePower}
                  </span>
                </div>
                <div style={{ fontSize: compactLandscape ? 9 : 10.5, color: nob.color, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Lv.{slot.level} {cDef.name} · {slot.topPetName} {slot.topPetStars.toFixed(1)}★
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <button
                  type="button"
                  className="gothic-btn gothic-btn-gold"
                  style={{ padding: compactLandscape ? '3px 8px' : '5px 10px', fontSize: compactLandscape ? 10 : 11.5 }}
                  onClick={() => onLoadSlot(idx)}
                >
                  进入
                </button>
                {confirmDeleteSlot === idx ? (
                  <button
                    type="button"
                    className="gothic-btn gothic-btn-crimson"
                    style={{ padding: compactLandscape ? '3px 6px' : '5px 8px', fontSize: compactLandscape ? 9.5 : 11 }}
                    onClick={() => {
                      onDeleteSlot(idx);
                      setConfirmDeleteSlot(null);
                      setTargetSlot(idx);
                    }}
                  >
                    确认删
                  </button>
                ) : (
                  <button
                    type="button"
                    className="gothic-btn"
                    title="删除此角色槽位"
                    style={{ padding: compactLandscape ? '3px 5px' : '5px 7px', fontSize: compactLandscape ? 9.5 : 11 }}
                    onClick={() => setConfirmDeleteSlot(idx)}
                  >
                    🗑
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Selection Hall */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1080,
          display: 'grid',
          gridTemplateColumns: compactPortrait
            ? '1fr'
            : compactLandscape
            ? 'minmax(260px, 1.05fr) minmax(280px, 1fr)'
            : 'minmax(300px, 1.15fr) minmax(320px, 1fr)',
          gap: compactLandscape || compactPortrait ? 10 : 18,
          margin: compactLandscape || compactPortrait ? '5px 0' : '12px 0',
          alignItems: 'stretch',
          flex: compactLandscape ? 1 : undefined,
          minHeight: 0,
        }}
      >
        {/* Left: 5 Class Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: compactLandscape ? 4 : 10 }}>
          {!compactLandscape && (
            <div style={{ fontSize: 12.5, color: '#d4a44e', fontWeight: 700, letterSpacing: '0.08em' }}>
              ✦ 新建角色至【槽位 {targetSlot + 1}】· 选择六大经典职业（支持 3 槽独立存档！）
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: compactLandscape || compactPortrait ? 'repeat(6, 1fr)' : 'repeat(3, 1fr)',
              gap: compactLandscape || compactPortrait ? 5 : 9,
              alignItems: 'start',
            }}
          >
            {CLASS_ORDER.map((cid) => {
              const c = HERO_CLASSES[cid];
              const active = selected === cid;
              return (
                <button
                  key={cid}
                  onClick={() => {
                    setSelected(cid);
                    if (Object.values(DEFAULT_NAMES).includes(name)) {
                      setName(DEFAULT_NAMES[cid]);
                    }
                  }}
                  className={`gothic-card ${active ? 'gothic-card-active' : ''}`}
                  style={{
                    cursor: 'pointer',
                    padding: 0,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    textAlign: 'left',
                    transition: 'transform 0.16s ease, border-color 0.16s ease',
                    transform: active ? 'translateY(-3px)' : 'none',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: compactLandscape || compactPortrait ? '1 / 1.15' : '4 / 3.25',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={c.portrait}
                      alt={c.name}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        filter: active ? 'brightness(1.08) contrast(1.05)' : 'brightness(0.7) saturate(0.78)',
                        transition: 'filter 0.2s',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                          'linear-gradient(180deg, transparent 44%, rgba(10,7,14,0.96) 100%)',
                      }}
                    />
                    <div style={{ position: 'absolute', bottom: 4, left: compactPortrait ? 4 : 7, right: compactPortrait ? 4 : 7 }}>
                      <div style={{ fontSize: compactPortrait ? 12 : compactLandscape ? 14 : 18, fontWeight: 900, color: active ? '#fef08a' : '#e8d9b8', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.name}
                      </div>
                      <div style={{ fontSize: compactPortrait ? 8.5 : compactLandscape ? 9.5 : 11, color: c.accentColor, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.title}
                      </div>
                    </div>
                    {active && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 3,
                          right: 3,
                          background: 'rgba(185,28,28,0.92)',
                          border: '1px solid #fde047',
                          color: '#fef08a',
                          fontSize: compactPortrait ? 8 : 9.5,
                          fontWeight: 800,
                          padding: compactPortrait ? '0 3px' : '1px 5px',
                          borderRadius: 3,
                        }}
                      >
                        已选
                      </div>
                    )}
                  </div>
                  {!compactLandscape && !compactPortrait && (
                    <div style={{ padding: '7px 10px', fontSize: 11, color: '#b8a88a' }}>{c.subtitle}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Class Details + Starter Eudemon */}
        <div
          className="gothic-panel gothic-scroll"
          style={{
            padding: compactLandscape ? 9 : 16,
            display: 'flex',
            flexDirection: 'column',
            gap: compactLandscape ? 6 : 11,
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid rgba(212,164,78,0.35)',
              paddingBottom: compactLandscape ? 4 : 8,
            }}
          >
            <div>
              <div style={{ fontSize: compactLandscape ? 14.5 : 21, fontWeight: 900, color: '#fef08a' }}>
                {cls.name} · <span style={{ color: cls.accentColor }}>{cls.title}</span>
              </div>
              <div style={{ fontSize: compactLandscape ? 9.5 : 12, color: '#b8a88a', marginTop: 1 }}>{cls.subtitle}</div>
            </div>
            <div
              style={{
                padding: '2px 8px',
                border: '1px solid rgba(251,191,36,0.5)',
                borderRadius: 4,
                fontSize: 10.5,
                color: '#fde68a',
                background: 'rgba(251,191,36,0.08)',
              }}
            >
              槽位 {targetSlot + 1}
            </div>
          </div>

          {!compactLandscape && (
            <p style={{ fontSize: 12, lineHeight: 1.6, color: '#dfd2b5' }}>{cls.description}</p>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: compactLandscape ? 4 : 7 }}>
            {cls.skills.map((sk) => (
              <div
                key={sk.id}
                style={{
                  background: 'rgba(8,6,12,0.75)',
                  border: `1px solid ${sk.isXp ? 'rgba(251,191,36,0.65)' : 'rgba(158,121,58,0.3)'}`,
                  borderRadius: 4,
                  padding: compactLandscape ? '4px 6px' : '6px 8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: compactLandscape ? 10.5 : 12, fontWeight: 800, color: sk.color }}>
                    {sk.name}
                  </span>
                  <span style={{ fontSize: 9.5, color: '#9e8f75' }}>[{sk.key}]</span>
                </div>
                <div style={{ fontSize: compactLandscape ? 9 : 10.5, color: '#a89a82', marginTop: 2, lineHeight: 1.3 }}>
                  {sk.description}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'rgba(251,191,36,0.06)',
              border: '1px solid rgba(212,164,78,0.38)',
              borderRadius: 5,
              padding: compactLandscape ? '5px 8px' : '8px 11px',
            }}
          >
            <img
              src={starterPet.portrait}
              alt={starterPet.name}
              style={{
                width: compactLandscape ? 34 : 48,
                height: compactLandscape ? 34 : 48,
                borderRadius: 5,
                objectFit: 'cover',
                border: '1px solid #fbbf24',
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: compactLandscape ? 10.5 : 12, fontWeight: 800, color: '#fef08a' }}>
                初始幻兽：{starterPet.name} + 圣盾·双防（附专属协战大招 [V]）
              </div>
              {!compactLandscape && (
                <div style={{ fontSize: 11, color: '#bfb093', marginTop: 2 }}>
                  支持 3 职业独立存档 + 离线挂机收益 + 野外抢 BOSS 与黄金宝藏地精奇遇
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Launch Bar */}
      <div
        className="gothic-panel"
        style={{
          position: 'relative',
          zIndex: 2,
          padding: compactLandscape ? '6px 12px' : '12px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: compactLandscape ? 8 : 14,
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: compactLandscape ? 11.5 : 13, color: '#e5d4b0', fontWeight: 700 }}>
          <span>勇士尊号</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={12}
            placeholder="输入角色名"
            style={{
              background: '#0a070f',
              border: '1px solid #a17b3b',
              borderRadius: 4,
              color: '#fef08a',
              padding: compactLandscape ? '4px 8px' : '6px 11px',
              fontSize: compactLandscape ? 12 : 14,
              fontWeight: 700,
              fontFamily: 'inherit',
              width: compactLandscape ? 125 : 165,
              outline: 'none',
            }}
          />
        </label>

        <button
          className="gothic-btn gothic-btn-crimson"
          onClick={() => onStartNewInSlot(targetSlot, selected, name)}
          style={{
            padding: compactLandscape ? '5px 16px' : '9px 26px',
            fontSize: compactLandscape ? 12.5 : 14.5,
            letterSpacing: '0.08em',
          }}
        >
          {occupyingTarget ? `⚔ 覆盖槽位 ${targetSlot + 1} 重开` : `⚔ 创建并踏入卡诺萨城 (槽位 ${targetSlot + 1})`}
        </button>
      </div>
    </div>
  );
};
