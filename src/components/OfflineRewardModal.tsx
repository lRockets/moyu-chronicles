import React from 'react';
import { OfflineRewardSummary } from '../game/types';

interface Props {
  reward: OfflineRewardSummary;
  onClaim: () => void;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h} 小时 ${m} 分钟`;
  return `${Math.max(1, m)} 分钟`;
}

export const OfflineRewardModal: React.FC<Props> = ({ reward, onClaim }) => {
  const capped = reward.offlineSeconds > reward.cappedSeconds;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4,2,8,0.78)',
        zIndex: 55,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="gothic-panel gothic-card-active"
        style={{
          width: 'min(460px, 94vw)',
          maxHeight: '100%',
          overflowY: 'auto',
          padding: '20px 22px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
          background: 'linear-gradient(180deg, rgba(34,20,46,0.97), rgba(10,7,16,0.98))',
        }}
      >
        <div style={{ fontSize: 11.5, letterSpacing: '0.24em', color: '#fde047', fontWeight: 800 }}>
          ✦ 离 线 猎 魔 挂 机 结 算 ✦
        </div>
        <div style={{ fontSize: 20, fontWeight: 900, color: '#fffbeb' }}>欢迎重返亚特大陆！</div>
        <div style={{ fontSize: 12.5, color: '#d7c7a7' }}>
          你离线了 <strong style={{ color: '#fde047' }}>{formatDuration(reward.offlineSeconds)}</strong>
          {capped ? '（已按最高 12 小时挂机上限结算）' : '，幻兽军团已为你持续猎魔收益：'}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, textAlign: 'left' }}>
          <div className="gothic-card" style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: 10.5, color: '#9e8f75' }}>🪙 挂机金币</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#fde047' }}>+{reward.gold.toLocaleString()}</div>
          </div>
          <div className="gothic-card" style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: 10.5, color: '#9e8f75' }}>✨ 挂机经验</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#4ade80' }}>+{reward.exp.toLocaleString()}</div>
          </div>
          <div className="gothic-card" style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: 10.5, color: '#9e8f75' }}>◈ 猎魔魔石</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#fbbf24' }}>+{reward.magicStones}</div>
          </div>
          <div className="gothic-card" style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: 10.5, color: '#9e8f75' }}>💎 晶石掉落</div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#c084fc', marginTop: 2 }}>
              魔魂×{reward.magicSoulStones} · 灵魂×{reward.soulStones}
            </div>
          </div>
        </div>

        <button
          className="gothic-btn gothic-btn-gold"
          style={{ padding: '11px 20px', fontSize: 14.5, fontWeight: 900, marginTop: 4 }}
          onClick={onClaim}
        >
          ✨ 一键领取全部离线收益
        </button>
      </div>
    </div>
  );
};
