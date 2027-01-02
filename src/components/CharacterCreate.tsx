import React, { useMemo, useState } from 'react';
import { EUDEMON_SPECIES, HERO_CLASSES, MAPS, NOBILITY_TIERS } from '../game/data';
import { CLASS_SLOT_ORDER } from '../game/gameEngine';
import { getActiveSkin } from '../game/skins';
import { CharacterSlotSummary, HeroClassId } from '../game/types';

interface Props {
  slots: Array<CharacterSlotSummary | null>;
  compactLandscape?: boolean;
  compactPortrait?: boolean;
  onStartNewInSlot: (slotIndex: number, classId: HeroClassId, name: string, skipConfirm?: boolean) => void;
  onLoadSlot: (slotIndex: number) => void;
  onDeleteSlot: (slotIndex: number) => void;
}

const DEFAULT_NAMES: Record<HeroClassId, string> = {
  warrior: '亚特战神',
  mage: '星陨法神',
  vampire: '猩红血皇',
  archer: '苍穹箭神',
  gunner: '暗夜枪神',
  necromancer: '冥渊死神',
};

function formatSavedTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const CharacterCreate: React.FC<Props> = ({
  slots,
  compactLandscape = false,
  compactPortrait = false,
  onStartNewInSlot,
  onLoadSlot,
  onDeleteSlot,
}) => {
  // Default to the most recently saved character class if any exists
  const initialClass = useMemo<HeroClassId>(() => {
    let latest: CharacterSlotSummary | null = null;
    for (const s of slots) {
      if (s && (!latest || s.savedAt > latest.savedAt)) latest = s;
    }
    return latest?.classId ?? 'warrior';
  }, []);

  const [selected, setSelected] = useState<HeroClassId>(initialClass);
  const [name, setName] = useState(DEFAULT_NAMES[initialClass]);
  const [choiceModalClass, setChoiceModalClass] = useState<HeroClassId | null>(null);
  const [restartMode, setRestartMode] = useState(false);
  const [restartName, setRestartName] = useState('');
  const [confirmDeleteInModal, setConfirmDeleteInModal] = useState(false);

  const slotByClass = useMemo(() => {
    const map = {} as Record<HeroClassId, CharacterSlotSummary | null>;
    CLASS_SLOT_ORDER.forEach((cid, idx) => {
      map[cid] = slots[idx] ?? null;
    });
    return map;
  }, [slots]);

  const savedCount = useMemo(() => slots.filter(Boolean).length, [slots]);
  const selectedSlotIndex = CLASS_SLOT_ORDER.indexOf(selected);
  const selectedSlot = slotByClass[selected];
  const cls = HERO_CLASSES[selected];
  const starterPet = EUDEMON_SPECIES[cls.starterEudemonId];

  const openChoiceModal = (cid: HeroClassId) => {
    setSelected(cid);
    setChoiceModalClass(cid);
    setRestartMode(false);
    setRestartName(DEFAULT_NAMES[cid]);
    setConfirmDeleteInModal(false);
  };

  const closeChoiceModal = () => {
    setChoiceModalClass(null);
    setRestartMode(false);
    setConfirmDeleteInModal(false);
  };

  const handleSelectClass = (cid: HeroClassId) => {
    const wasSelected = selected === cid;
    setSelected(cid);
    if (Object.values(DEFAULT_NAMES).includes(name) || !name.trim()) {
      setName(DEFAULT_NAMES[cid]);
    }
    // Clicking an already-selected saved class opens the continue-vs-restart modal directly
    if (wasSelected && slotByClass[cid]) {
      openChoiceModal(cid);
    }
  };

  const handlePrimaryLaunch = () => {
    if (selectedSlot) {
      openChoiceModal(selected);
    } else {
      const finalName = name.trim() || DEFAULT_NAMES[selected];
      onStartNewInSlot(selectedSlotIndex, selected, finalName, true);
    }
  };

  const modalSlot = choiceModalClass ? slotByClass[choiceModalClass] : null;
  const modalCls = choiceModalClass ? HERO_CLASSES[choiceModalClass] : null;
  const modalNob = modalSlot ? (NOBILITY_TIERS[modalSlot.nobilityRank] || NOBILITY_TIERS[0]) : NOBILITY_TIERS[0];
  const modalMapName = modalSlot?.mapId && MAPS[modalSlot.mapId] ? MAPS[modalSlot.mapId].name : '卡诺萨城';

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

      {/* Main Selection Hall: 6 Classes, Each With Its Own Independent Record */}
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
            ? 'minmax(270px, 1.08fr) minmax(280px, 1fr)'
            : 'minmax(320px, 1.16fr) minmax(320px, 1fr)',
          gap: compactLandscape || compactPortrait ? 10 : 18,
          margin: compactLandscape || compactPortrait ? '5px 0' : '12px 0',
          alignItems: 'stretch',
          flex: compactLandscape ? 1 : undefined,
          minHeight: 0,
        }}
      >
        {/* Left: 6 Class Cards With Per-Character Save Status */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: compactLandscape ? 4 : 10 }}>
          {!compactLandscape && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12.5, color: '#d4a44e', fontWeight: 700, letterSpacing: '0.06em' }}>
                ✦ 六大职业独立存档（已有 {savedCount}/6 个角色记录，点击已存档职业可选续玩或重开）
              </span>
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: compactLandscape || compactPortrait ? 'repeat(6, 1fr)' : 'repeat(3, 1fr)',
              gap: compactLandscape || compactPortrait ? 5 : 10,
              alignItems: 'start',
            }}
          >
            {CLASS_SLOT_ORDER.map((cid) => {
              const c = HERO_CLASSES[cid];
              const slot = slotByClass[cid];
              const active = selected === cid;
              const portraitSrc = slot ? getActiveSkin(slot.classId, slot.skinId).portrait : c.portrait;
              return (
                <button
                  key={cid}
                  type="button"
                  data-class-card={cid}
                  onClick={() => handleSelectClass(cid)}
                  onDoubleClick={() => {
                    if (slot) openChoiceModal(cid);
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
                      aspectRatio: compactLandscape || compactPortrait ? '1 / 1.15' : '4 / 3.35',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={portraitSrc}
                      alt={c.name}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        filter: active
                          ? 'brightness(1.08) contrast(1.05)'
                          : slot
                          ? 'brightness(0.84) saturate(0.92)'
                          : 'brightness(0.68) saturate(0.76)',
                        transition: 'filter 0.2s',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                          'linear-gradient(180deg, rgba(8,5,12,0.28) 0%, transparent 38%, rgba(10,7,14,0.96) 100%)',
                      }}
                    />

                    {/* Top-Left Per-Character Save Status Badge */}
                    {slot ? (
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          left: 4,
                          background: 'rgba(15,10,22,0.88)',
                          border: '1px solid rgba(251,191,36,0.72)',
                          color: '#fde047',
                          fontSize: compactPortrait ? 8 : compactLandscape ? 8.5 : 10,
                          fontWeight: 800,
                          padding: compactPortrait ? '1px 4px' : '1px 6px',
                          borderRadius: 4,
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {compactPortrait ? `Lv.${slot.level}` : `Lv.${slot.level} · 战${slot.battlePower}`}
                      </div>
                    ) : (
                      !compactLandscape && !compactPortrait && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 4,
                            left: 4,
                            background: 'rgba(12,9,18,0.74)',
                            border: '1px solid rgba(168,154,130,0.3)',
                            color: '#9e8f75',
                            fontSize: 9.5,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                          }}
                        >
                          未创建
                        </div>
                      )
                    )}

                    {/* Top-Right Selected Indicator */}
                    {active && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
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

                    <div style={{ position: 'absolute', bottom: 4, left: compactPortrait ? 4 : 7, right: compactPortrait ? 4 : 7 }}>
                      <div
                        style={{
                          fontSize: compactPortrait ? 12 : compactLandscape ? 14 : 18,
                          fontWeight: 900,
                          color: active ? '#fef08a' : '#e8d9b8',
                          lineHeight: 1.15,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {c.name}
                      </div>
                      <div
                        style={{
                          fontSize: compactPortrait ? 8.5 : compactLandscape ? 9.5 : 11,
                          color: c.accentColor,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {slot ? slot.name : c.title}
                      </div>
                    </div>
                  </div>
                  {!compactLandscape && !compactPortrait && (
                    <div
                      style={{
                        padding: '7px 9px',
                        fontSize: 11,
                        color: slot ? '#fde68a' : '#b8a88a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        borderTop: slot ? '1px solid rgba(251,191,36,0.22)' : '1px solid rgba(158,121,58,0.14)',
                        background: slot ? 'rgba(251,191,36,0.06)' : 'transparent',
                      }}
                    >
                      {slot ? `✦ 存档 · ${slot.topPetName} ${slot.topPetStars.toFixed(1)}★` : c.subtitle}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Class Details + Existing Record Summary or Starter Eudemon */}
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
              gap: 8,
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
                padding: '3px 9px',
                border: `1px solid ${selectedSlot ? 'rgba(251,191,36,0.72)' : 'rgba(158,121,58,0.4)'}`,
                borderRadius: 4,
                fontSize: 10.5,
                fontWeight: 700,
                color: selectedSlot ? '#fde047' : '#b8a88a',
                background: selectedSlot ? 'rgba(251,191,36,0.12)' : 'rgba(12,9,18,0.6)',
                whiteSpace: 'nowrap',
              }}
            >
              {selectedSlot ? `已有独立存档 · Lv.${selectedSlot.level}` : '独立存档位 · 新建'}
            </div>
          </div>

          {/* Highlighted Saved Record Card when this class already has progress */}
          {selectedSlot && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'linear-gradient(135deg, rgba(251,191,36,0.12), rgba(20,13,30,0.86))',
                border: '1px solid rgba(251,191,36,0.52)',
                borderRadius: 6,
                padding: compactLandscape ? '5px 8px' : '9px 12px',
              }}
            >
              <img
                src={getActiveSkin(selectedSlot.classId, selectedSlot.skinId).portrait}
                alt={selectedSlot.name}
                style={{
                  width: compactLandscape ? 34 : 46,
                  height: compactLandscape ? 34 : 46,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `1.5px solid ${cls.accentColor}`,
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: compactLandscape ? 11.5 : 14, fontWeight: 900, color: '#fffbeb' }}>
                    {selectedSlot.name}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>
                    战力 {selectedSlot.battlePower}
                  </span>
                  <span style={{ fontSize: 10, color: '#b8a88a' }}>
                    · {formatSavedTime(selectedSlot.savedAt)}
                  </span>
                </div>
                <div style={{ fontSize: compactLandscape ? 9.5 : 11, color: '#dfd2b5', marginTop: 2 }}>
                  Lv.{selectedSlot.level} · {selectedSlot.mapId && MAPS[selectedSlot.mapId] ? MAPS[selectedSlot.mapId].name : '卡诺萨城'} · {selectedSlot.topPetName} {selectedSlot.topPetStars.toFixed(1)}★
                </div>
              </div>
              <button
                type="button"
                className="gothic-btn gothic-btn-gold"
                style={{ padding: compactLandscape ? '3px 9px' : '5px 12px', fontSize: compactLandscape ? 10.5 : 12, flexShrink: 0 }}
                onClick={() => openChoiceModal(selected)}
              >
                续玩 / 重开
              </button>
            </div>
          )}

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
                width: compactLandscape ? 34 : 46,
                height: compactLandscape ? 34 : 46,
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
                  六大职业各自独享一条独立存档记录，互不覆盖，随时选择续玩或重开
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
          padding: compactLandscape ? '6px 12px' : '11px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: compactLandscape ? 8 : 14,
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        {selectedSlot ? (
          <>
            <span style={{ fontSize: compactLandscape ? 11 : 13, color: '#dfd2b5', fontWeight: 700 }}>
              已选【{cls.name}】· 存档角色 <b style={{ color: '#fde047' }}>{selectedSlot.name}</b> (Lv.{selectedSlot.level} · 战力 {selectedSlot.battlePower})
            </span>
            <button
              type="button"
              data-launch-btn="existing"
              className="gothic-btn gothic-btn-gold"
              onClick={handlePrimaryLaunch}
              style={{
                padding: compactLandscape ? '5px 16px' : '9px 26px',
                fontSize: compactLandscape ? 12.5 : 14.5,
                letterSpacing: '0.08em',
              }}
            >
              ⚔ 进入【{cls.name}】（续玩 / 重开）
            </button>
          </>
        ) : (
          <>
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
              type="button"
              data-launch-btn="new"
              className="gothic-btn gothic-btn-crimson"
              onClick={handlePrimaryLaunch}
              style={{
                padding: compactLandscape ? '5px 16px' : '9px 26px',
                fontSize: compactLandscape ? 12.5 : 14.5,
                letterSpacing: '0.08em',
              }}
            >
              ⚔ 创建【{cls.name}】并踏入卡诺萨城
            </button>
          </>
        )}
      </div>

      {/* Continue-Existing vs Restart-New Character Choice Modal */}
      {choiceModalClass && modalSlot && modalCls && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-choice-title"
          onClick={closeChoiceModal}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(4, 2, 8, 0.78)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="gothic-panel"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(470px, 100%)',
              padding: compactLandscape ? '14px 16px' : '20px 22px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              border: '1.5px solid rgba(251,191,36,0.72)',
              boxShadow: '0 24px 64px rgba(0,0,0,0.85)',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <h2
                  id="role-choice-title"
                  style={{ margin: 0, fontSize: compactLandscape ? 15 : 18, fontWeight: 900, color: '#fef08a' }}
                >
                  ⚔ 【{modalCls.name}】角色记录选择
                </h2>
                <div style={{ fontSize: 11.5, color: '#a89a82', marginTop: 2 }}>
                  检测到该职业已有独立冒险存档，请选择继续或重新开始
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭选择弹框"
                className="gothic-btn"
                style={{ padding: '4px 9px', fontSize: 13 }}
                onClick={closeChoiceModal}
              >
                ✕
              </button>
            </div>

            {/* Saved Character Dossier */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 6,
                background: 'rgba(10, 7, 16, 0.84)',
                border: '1px solid rgba(212,164,78,0.42)',
              }}
            >
              <img
                src={getActiveSkin(modalSlot.classId, modalSlot.skinId).portrait}
                alt={modalSlot.name}
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `2px solid ${modalCls.accentColor}`,
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 900, color: '#fffbeb' }}>{modalSlot.name}</span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#fde047',
                      background: 'rgba(251,191,36,0.14)',
                      border: '1px solid rgba(251,191,36,0.45)',
                      borderRadius: 4,
                      padding: '1px 6px',
                    }}
                  >
                    战力 {modalSlot.battlePower}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: modalNob.color, marginTop: 3 }}>
                  Lv.{modalSlot.level} {modalCls.name} · {modalSlot.nobilityTitle}
                </div>
                <div style={{ fontSize: 11, color: '#b8a88a', marginTop: 2 }}>
                  所在：{modalMapName} · 主宠：{modalSlot.topPetName} {modalSlot.topPetStars.toFixed(1)}★ · {formatSavedTime(modalSlot.savedAt)}
                </div>
              </div>
            </div>

            {!restartMode ? (
              <>
                {/* Choice Buttons: Continue Existing vs Restart New */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <button
                    type="button"
                    data-choice="continue"
                    className="gothic-btn gothic-btn-gold"
                    onClick={() => {
                      const idx = modalSlot.slotIndex;
                      closeChoiceModal();
                      onLoadSlot(idx);
                    }}
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 3,
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 900 }}>
                      ▶ 使用以前的角色继续 · 「{modalSlot.name}」（推荐）
                    </span>
                    <span style={{ fontSize: 11, opacity: 0.9, fontWeight: 500 }}>
                      完整保留 Lv.{modalSlot.level} 装备、幻兽、关卡进度与战力，立即回到{modalMapName}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-choice="restart"
                    className="gothic-btn"
                    onClick={() => {
                      setRestartMode(true);
                      setConfirmDeleteInModal(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 3,
                      textAlign: 'left',
                      borderColor: 'rgba(248,113,113,0.45)',
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 800, color: '#fca5a5' }}>
                      ↻ 重开全新的【{modalCls.name}】角色
                    </span>
                    <span style={{ fontSize: 11, color: '#b8a88a', fontWeight: 500 }}>
                      清空当前职业旧档，从 Lv.1 重新开始（其他 5 个职业的存档不受影响）
                    </span>
                  </button>
                </div>

                {/* Modal Footer: Optional Delete Only */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
                  {confirmDeleteInModal ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, color: '#fca5a5' }}>确定永久删除该存档？</span>
                      <button
                        type="button"
                        className="gothic-btn gothic-btn-crimson"
                        style={{ padding: '3px 9px', fontSize: 11 }}
                        onClick={() => {
                          onDeleteSlot(modalSlot.slotIndex);
                          closeChoiceModal();
                        }}
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        className="gothic-btn"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => setConfirmDeleteInModal(false)}
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="gothic-btn"
                      style={{ padding: '4px 10px', fontSize: 11, color: '#a89a82' }}
                      onClick={() => setConfirmDeleteInModal(true)}
                    >
                      🗑 删除该角色存档
                    </button>
                  )}
                  <button
                    type="button"
                    className="gothic-btn"
                    style={{ padding: '4px 12px', fontSize: 11.5 }}
                    onClick={closeChoiceModal}
                  >
                    先看看其他职业
                  </button>
                </div>
              </>
            ) : (
              /* Inline Restart Name + Confirm Sub-step */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 5,
                    background: 'rgba(185,28,28,0.16)',
                    border: '1px solid rgba(248,113,113,0.5)',
                    fontSize: 11.5,
                    lineHeight: 1.5,
                    color: '#fecaca',
                  }}
                >
                  ⚠ 确认重开将覆盖旧角色「{modalSlot.name}」(Lv.{modalSlot.level} · 战力 {modalSlot.battlePower})。其余 5 个职业的独立记录仍会安全保留。
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#e5d4b0', fontWeight: 700 }}>
                  <span>新角色尊号</span>
                  <input
                    value={restartName}
                    onChange={(e) => setRestartName(e.target.value)}
                    maxLength={12}
                    placeholder={DEFAULT_NAMES[choiceModalClass]}
                    autoFocus
                    style={{
                      flex: 1,
                      background: '#0a070f',
                      border: '1px solid #d4a44e',
                      borderRadius: 4,
                      color: '#fef08a',
                      padding: '6px 10px',
                      fontSize: 13.5,
                      fontWeight: 700,
                      fontFamily: 'inherit',
                      outline: 'none',
                    }}
                  />
                </label>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    className="gothic-btn"
                    style={{ padding: '7px 14px', fontSize: 12 }}
                    onClick={() => setRestartMode(false)}
                  >
                    ← 返回选择
                  </button>
                  <button
                    type="button"
                    data-choice="confirm-restart"
                    className="gothic-btn gothic-btn-crimson"
                    style={{ padding: '7px 18px', fontSize: 12.5 }}
                    onClick={() => {
                      const finalName = restartName.trim() || DEFAULT_NAMES[choiceModalClass];
                      const idx = modalSlot.slotIndex;
                      closeChoiceModal();
                      onStartNewInSlot(idx, choiceModalClass, finalName, true);
                    }}
                  >
                    ⚔ 确认覆盖并重开新角色
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
