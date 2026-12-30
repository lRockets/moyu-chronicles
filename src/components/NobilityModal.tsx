import React, { useState } from 'react';
import { getNobilityTierByScore, NOBILITY_TIERS } from '../game/data';
import { UiSnapshot } from '../game/types';

interface Props {
  snap: UiSnapshot;
  onDonate: (currency: 'gold' | 'ms') => { ok: boolean; message: string };
  onClose: () => void;
}

export const NobilityModal: React.FC<Props> = ({ snap, onDonate, onClose }) => {
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const score = snap.hero.nobilityScore || 0;
  const currentTier = getNobilityTierByScore(score);
  const nextTier = NOBILITY_TIERS.find((t) => t.rank === currentTier.rank + 1) || null;

  const progressPct = nextTier
    ? Math.min(
        100,
        Math.max(
          0,
          ((score - currentTier.scoreRequired) /
            Math.max(1, nextTier.scoreRequired - currentTier.scoreRequired)) *
            100
        )
      )
    : 100;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4,2,8,0.76)',
        zIndex: 45,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
      onClick={onClose}
    >
      <div
        className="gothic-panel"
        style={{
          width: 'min(760px, 95vw)',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="gothic-header"
          style={{ padding: '11px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span style={{ fontSize: 17, fontWeight: 900, color: '#fef08a', letterSpacing: '0.1em' }}>
            👑 帝国爵位圣殿 · 敕封光环与爆率加持
          </span>
          <button className="gothic-btn" onClick={onClose}>
            ✕ 关闭 [Esc]
          </button>
        </div>

        {notice && (
          <div
            style={{
              padding: '7px 14px',
              background: notice.ok ? 'rgba(22,101,52,0.45)' : 'rgba(153,27,27,0.5)',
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

        <div className="gothic-scroll" style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Current Status Card */}
          <div
            className="gothic-card gothic-card-active"
            style={{
              padding: 14,
              background: 'linear-gradient(135deg, rgba(60,30,12,0.48), rgba(14,10,22,0.94))',
              borderColor: currentTier.color,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontSize: 11, color: '#cbb994' }}>当前帝国封号</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: currentTier.color, marginTop: 2 }}>
                  {currentTier.badge} {currentTier.title}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
                  永久战力 +{currentTier.bpBonus} ｜ 极品爆率 +{currentTier.dropBonusPct}%
                </div>
                <div style={{ fontSize: 11.5, color: '#d4a44e', marginTop: 3 }}>
                  累计爵位值：{score.toLocaleString()} {nextTier ? `/ ${nextTier.scoreRequired.toLocaleString()}` : '(已登顶国王)'}
                </div>
              </div>
            </div>

            <div style={{ height: 9, background: '#09060d', border: '1px solid #a17b3b', borderRadius: 5, overflow: 'hidden', marginTop: 10 }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: `linear-gradient(90deg, ${currentTier.auraColor}, #fde047)`,
                  transition: 'width 0.2s',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: '#bfb093', flexWrap: 'wrap', gap: 6 }}>
              <span>
                {nextTier
                  ? `下一阶：${nextTier.title}（战力 +${nextTier.bpBonus} / 爆率 +${nextTier.dropBonusPct}%）`
                  : '✦ 你已加冕亚特大陆最高爵位！'}
              </span>
              <span>持有：🪙 {snap.hero.gold.toLocaleString()} 金币 ｜ ◈ {snap.hero.magicStones} 魔石</span>
            </div>
          </div>

          {/* Donation Buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              className="gothic-btn gothic-btn-gold"
              style={{ flexDirection: 'column', padding: '12px 10px', gap: 4 }}
              onClick={() => {
                const r = onDonate('gold');
                setNotice({ ok: r.ok, text: r.message });
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 900 }}>🪙 帝国金币捐献</span>
              <span style={{ fontSize: 11.5, color: '#fef08a' }}>消耗 10,000 金币 → +120 爵位值</span>
            </button>

            <button
              className="gothic-btn gothic-btn-crimson"
              style={{ flexDirection: 'column', padding: '12px 10px', gap: 4 }}
              onClick={() => {
                const r = onDonate('ms');
                setNotice({ ok: r.ok, text: r.message });
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 900 }}>◈ 王室魔石捐献</span>
              <span style={{ fontSize: 11.5, color: '#fde68a' }}>消耗 100 魔石 → +180 爵位值</span>
            </button>
          </div>

          <div style={{ fontSize: 11, color: '#a89a82' }}>
            💡 除捐献外，击杀世界 BOSS（+45 爵位值）与通关【无限魔塔】各层（+45~+200+ 爵位值）同样可免费晋升爵位！伯爵以上自动激活皇家金色周身圣环。
          </div>

          {/* Full 8-Tier Ladder */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: 8 }}>
            {NOBILITY_TIERS.map((tier) => {
              const unlocked = currentTier.rank >= tier.rank;
              const isCurrent = currentTier.rank === tier.rank;
              return (
                <div
                  key={tier.rank}
                  className={`gothic-card ${isCurrent ? 'gothic-card-active' : ''}`}
                  style={{
                    padding: '8px 10px',
                    opacity: unlocked ? 1 : 0.62,
                    borderColor: isCurrent ? tier.color : unlocked ? tier.color + '66' : undefined,
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: tier.color }}>
                    {tier.badge} {tier.title}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#dfd2b5', marginTop: 3 }}>
                    战力 +{tier.bpBonus} · 爆率 +{tier.dropBonusPct}%
                  </div>
                  <div style={{ fontSize: 10, color: unlocked ? '#4ade80' : '#9e8f75', marginTop: 2 }}>
                    {unlocked ? '✓ 已敕封' : `需 ${tier.scoreRequired.toLocaleString()} 爵位值`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
