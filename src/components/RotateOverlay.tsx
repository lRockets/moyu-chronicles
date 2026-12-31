import React from 'react';

interface Props {
  onEnterLandscape: () => void;
  onPlayPortrait: () => void;
}

export const RotateOverlay: React.FC<Props> = ({ onEnterLandscape, onPlayPortrait }) => {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'radial-gradient(ellipse at center, rgba(24,14,32,0.96) 0%, rgba(6,4,10,0.98) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="gothic-panel"
        style={{
          maxWidth: 356,
          width: '100%',
          padding: '24px 20px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div className="rotate-phone-icon" style={{ fontSize: 44 }}>
          📱
        </div>
        <div className="gold-title-text" style={{ fontSize: 21, fontWeight: 900, letterSpacing: '0.1em' }}>
          推荐横屏畅玩《魔域》
        </div>
        <p style={{ fontSize: 12.5, color: '#cbb994', lineHeight: 1.6 }}>
          横向握持可开启完整 <strong>左手虚拟摇杆 + 右手技能轮盘</strong> 宽屏战场！若浏览器限制无法自动旋转，点击下方按钮将自动启用<strong>软旋转强制横屏</strong>。
        </p>

        <button
          type="button"
          className="gothic-btn gothic-btn-crimson"
          style={{ width: '100%', padding: '11px 14px', fontSize: 13.5 }}
          onClick={onEnterLandscape}
        >
          ⛶ 一键横屏畅玩（兼容微信 / iOS 锁屏）
        </button>

        <button
          type="button"
          className="gothic-btn gothic-btn-gold"
          style={{ width: '100%', padding: '9px 14px', fontSize: 12.5 }}
          onClick={onPlayPortrait}
        >
          📱 竖屏直接玩（单手便捷模式）
        </button>

        <div style={{ fontSize: 11, color: '#9e8f75', lineHeight: 1.45 }}>
          进入后随时可在右上角「更多」或「设置」中切换横/竖屏及翻转横屏方向（±90°）。
        </div>
      </div>
    </div>
  );
};
