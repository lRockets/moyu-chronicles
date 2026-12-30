import React from 'react';

interface Props {
  onDismiss: () => void;
  onRequestLandscapeFullscreen: () => void;
}

export const RotateOverlay: React.FC<Props> = ({ onDismiss, onRequestLandscapeFullscreen }) => {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'radial-gradient(ellipse at center, rgba(24,14,32,0.97) 0%, rgba(6,4,10,0.99) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        className="gothic-panel"
        style={{
          maxWidth: 340,
          width: '100%',
          padding: '26px 22px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div className="rotate-phone-icon" style={{ fontSize: 46 }}>
          📱
        </div>
        <div className="gold-title-text" style={{ fontSize: 22, fontWeight: 900, letterSpacing: '0.1em' }}>
          请横屏畅玩《魔域》
        </div>
        <p style={{ fontSize: 13, color: '#cbb994', lineHeight: 1.6 }}>
          横向握持手机可开启完整 <strong>左手虚拟摇杆 + 右手扇形技能轮盘</strong> 沉浸战场体验！
        </p>

        <button
          type="button"
          className="gothic-btn gothic-btn-crimson"
          style={{ width: '100%', padding: '10px 16px', fontSize: 13.5 }}
          onClick={onRequestLandscapeFullscreen}
        >
          ⛶ 一键全屏并锁定横屏
        </button>

        <button
          type="button"
          className="gothic-btn"
          style={{ fontSize: 11.5, opacity: 0.8 }}
          onClick={onDismiss}
        >
          暂不旋转，继续当前方向
        </button>
      </div>
    </div>
  );
};
