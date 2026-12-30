import React, { useState } from 'react';
import { EUDEMON_SPECIES, HERO_CLASSES } from '../game/data';
import { HeroClassId } from '../game/types';

interface Props {
  hasSave: boolean;
  compactLandscape?: boolean;
  onStartNew: (classId: HeroClassId, name: string) => void;
  onContinueSave: () => void;
}

const CLASS_ORDER: HeroClassId[] = ['warrior', 'mage', 'vampire'];

export const CharacterCreate: React.FC<Props> = ({
  hasSave,
  compactLandscape = false,
  onStartNew,
  onContinueSave,
}) => {
  const [selected, setSelected] = useState<HeroClassId>('warrior');
  const [name, setName] = useState('亚特战神');

  const cls = HERO_CLASSES[selected];
  const starterPet = EUDEMON_SPECIES[cls.starterEudemonId];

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
        justifyContent: 'space-between',
        padding: compactLandscape
          ? '8px max(14px, env(safe-area-inset-right)) 8px max(14px, env(safe-area-inset-left))'
          : '24px 28px',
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
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', marginTop: compactLandscape ? 0 : 4 }}>
        {!compactLandscape && (
          <div
            style={{
              fontSize: 12,
              letterSpacing: '0.45em',
              color: '#d4a44e',
              fontFamily: 'Cinzel, serif',
              textTransform: 'uppercase',
              marginBottom: 4,
            }}
          >
            EUDEMONS CHRONICLES · 卡诺萨圣殿
          </div>
        )}
        <h1
          className="gold-title-text"
          style={{
            fontSize: compactLandscape ? 22 : 'clamp(34px, 4.4vw, 54px)',
            fontWeight: 900,
            letterSpacing: '0.16em',
            lineHeight: 1.12,
          }}
        >
          魔 域 · 亚 特 编 年 史
        </h1>
        {!compactLandscape && (
          <div style={{ fontSize: 13, color: '#cbb994', marginTop: 6, letterSpacing: '0.12em' }}>
            多宠合体 · 幻化升星 · 飞天连斩 · 爆雷天降 · 六大关卡世界BOSS
          </div>
        )}
      </div>

      {/* Main Selection Hall */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1080,
          display: 'grid',
          gridTemplateColumns: compactLandscape
            ? 'minmax(260px, 1.05fr) minmax(280px, 1fr)'
            : 'minmax(300px, 1.15fr) minmax(320px, 1fr)',
          gap: compactLandscape ? 10 : 20,
          margin: compactLandscape ? '6px 0' : '16px 0',
          alignItems: 'stretch',
          flex: compactLandscape ? 1 : undefined,
          minHeight: 0,
        }}
      >
        {/* Left: 3 Class Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: compactLandscape ? 5 : 12 }}>
          {!compactLandscape && (
            <div style={{ fontSize: 13, color: '#d4a44e', fontWeight: 700, letterSpacing: '0.1em' }}>
              ✦ 选择降临亚特大陆的职业
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: compactLandscape ? 8 : 12,
              alignItems: 'start',
            }}
          >
            {CLASS_ORDER.map((cid) => {
              const c = HERO_CLASSES[cid];
              const active = selected === cid;
              return (
                <button
                  key={cid}
                  onClick={() => setSelected(cid)}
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
                      aspectRatio: compactLandscape ? '1 / 1.05' : '3 / 4',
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
                          'linear-gradient(180deg, transparent 48%, rgba(10,7,14,0.96) 100%)',
                      }}
                    />
                    <div style={{ position: 'absolute', bottom: 5, left: 7, right: 7 }}>
                      <div style={{ fontSize: compactLandscape ? 14 : 18, fontWeight: 900, color: active ? '#fef08a' : '#e8d9b8' }}>
                        {c.name}
                      </div>
                      <div style={{ fontSize: compactLandscape ? 9.5 : 11, color: c.accentColor, fontWeight: 700 }}>
                        {c.title}
                      </div>
                    </div>
                    {active && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 5,
                          right: 5,
                          background: 'rgba(185,28,28,0.9)',
                          border: '1px solid #fde047',
                          color: '#fef08a',
                          fontSize: 9.5,
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: 3,
                        }}
                      >
                        已选
                      </div>
                    )}
                  </div>
                  {!compactLandscape && (
                    <div style={{ padding: '8px 10px', fontSize: 11, color: '#b8a88a' }}>{c.subtitle}</div>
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
            padding: compactLandscape ? 10 : 18,
            display: 'flex',
            flexDirection: 'column',
            gap: compactLandscape ? 7 : 13,
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid rgba(212,164,78,0.35)',
              paddingBottom: compactLandscape ? 5 : 10,
            }}
          >
            <div>
              <div style={{ fontSize: compactLandscape ? 15 : 22, fontWeight: 900, color: '#fef08a' }}>
                {cls.name} · <span style={{ color: cls.accentColor }}>{cls.title}</span>
              </div>
              <div style={{ fontSize: compactLandscape ? 10 : 12, color: '#b8a88a', marginTop: 1 }}>{cls.subtitle}</div>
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
              初始战力 24
            </div>
          </div>

          {!compactLandscape && (
            <p style={{ fontSize: 12.5, lineHeight: 1.65, color: '#dfd2b5' }}>{cls.description}</p>
          )}

          <div>
            {!compactLandscape && (
              <div style={{ fontSize: 12, color: '#d4a44e', fontWeight: 700, marginBottom: 6 }}>
                ✦ 招牌职业神技
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: compactLandscape ? 5 : 7 }}>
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
                    <span style={{ fontSize: compactLandscape ? 11 : 12, fontWeight: 800, color: sk.color }}>
                      {sk.name}
                    </span>
                    <span style={{ fontSize: 9.5, color: '#9e8f75' }}>[{sk.key}]</span>
                  </div>
                  <div style={{ fontSize: compactLandscape ? 9.5 : 10.5, color: '#a89a82', marginTop: 2, lineHeight: 1.35 }}>
                    {sk.description}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'rgba(251,191,36,0.06)',
              border: '1px solid rgba(212,164,78,0.38)',
              borderRadius: 5,
              padding: compactLandscape ? '5px 8px' : '9px 11px',
            }}
          >
            <img
              src={starterPet.portrait}
              alt={starterPet.name}
              style={{
                width: compactLandscape ? 36 : 52,
                height: compactLandscape ? 36 : 52,
                borderRadius: 5,
                objectFit: 'cover',
                border: '1px solid #fbbf24',
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: compactLandscape ? 10.5 : 12, fontWeight: 800, color: '#fef08a' }}>
                初始幻兽：{starterPet.name} + 圣盾·双防（开局即出征 & 合体）
              </div>
              {!compactLandscape && (
                <div style={{ fontSize: 11, color: '#bfb093', marginTop: 2 }}>
                  附赠 260 魔石、奇异兽 O 型副宠、幻兽蛋与灵魂/魔魂晶石新手礼盒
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
          padding: compactLandscape ? '7px 14px' : '14px 22px',
          display: 'flex',
          alignItems: 'center',
          gap: compactLandscape ? 10 : 14,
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
              padding: compactLandscape ? '4px 9px' : '7px 12px',
              fontSize: compactLandscape ? 12.5 : 14,
              fontWeight: 700,
              fontFamily: 'inherit',
              width: compactLandscape ? 130 : 170,
              outline: 'none',
            }}
          />
        </label>

        <button
          className="gothic-btn gothic-btn-crimson"
          onClick={() => onStartNew(selected, name)}
          style={{
            padding: compactLandscape ? '6px 18px' : '10px 28px',
            fontSize: compactLandscape ? 13 : 15,
            letterSpacing: '0.1em',
          }}
        >
          ⚔ 踏入卡诺萨城
        </button>

        {hasSave && (
          <button
            className="gothic-btn gothic-btn-gold"
            onClick={onContinueSave}
            style={{
              padding: compactLandscape ? '6px 14px' : '10px 22px',
              fontSize: compactLandscape ? 12.5 : 14,
            }}
          >
            ✦ 继续上次存档冒险
          </button>
        )}
      </div>
    </div>
  );
};
