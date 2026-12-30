import React, { useRef, useState } from 'react';
import { sound } from '../game/audio';
import { MoyuGameEngine } from '../game/gameEngine';

interface Props {
  heroName: string;
  heroLevel: number;
  soundMuted: boolean;
  bgmMuted: boolean;
  hapticsEnabled: boolean;
  onToggleSound: () => void;
  onToggleBgm: () => void;
  onToggleHaptics: () => void;
  onToggleFullscreen: () => void;
  onExportSave: () => string;
  onImportSuccess: () => void;
  onResetHero: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  heroName,
  heroLevel,
  soundMuted,
  bgmMuted,
  hapticsEnabled,
  onToggleSound,
  onToggleBgm,
  onToggleHaptics,
  onToggleFullscreen,
  onExportSave,
  onImportSuccess,
  onResetHero,
  onClose,
}) => {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [sfxVol, setSfxVol] = useState(() => Math.round(sound.sfxVolume * 100));
  const [bgmVol, setBgmVol] = useState(() => Math.round(sound.bgmVolume * 100));
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadFile = () => {
    const json = onExportSave();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = heroName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '') || 'hero';
    a.href = url;
    a.download = `moyu-save-${safeName}-Lv${heroLevel}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback({ ok: true, msg: `存档文件 ${a.download} 已开始下载！` });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').trim();
      const err = MoyuGameEngine.validateAndStoreImport(content);
      if (err) {
        setFeedback({ ok: false, msg: err });
      } else {
        setFeedback({ ok: true, msg: `已从文件【${file.name}】成功恢复存档！正在加载...` });
        setTimeout(() => onImportSuccess(), 350);
      }
    };
    reader.onerror = () => setFeedback({ ok: false, msg: '读取存档文件失败，请重试' });
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyExport = async () => {
    const json = onExportSave();
    try {
      await navigator.clipboard.writeText(json);
      setFeedback({ ok: true, msg: '存档 JSON 已复制到剪贴板，可安全备份或跨设备导入！' });
    } catch {
      setImportText(json);
      setFeedback({ ok: true, msg: '已将存档 JSON 填入下方文本框，请手动全选复制。' });
    }
  };

  const handleImport = () => {
    if (!importText.trim()) {
      setFeedback({ ok: false, msg: '请先在下方粘贴导出的存档 JSON 文本' });
      return;
    }
    const err = MoyuGameEngine.validateAndStoreImport(importText.trim());
    if (err) {
      setFeedback({ ok: false, msg: err });
    } else {
      setFeedback({ ok: true, msg: '存档导入成功！正在加载你的亚特勇士...' });
      setTimeout(() => onImportSuccess(), 350);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4,2,8,0.76)',
        zIndex: 50,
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
          width: 'min(540px, 95vw)',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="gothic-header"
          style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span style={{ fontSize: 16, fontWeight: 900, color: '#fef08a', letterSpacing: '0.1em' }}>
            ⚙ 圣殿设置 & 存档管理
          </span>
          <button className="gothic-btn" onClick={onClose}>
            ✕ 关闭
          </button>
        </div>

        <div className="gothic-scroll" style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {feedback && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 4,
                background: feedback.ok ? 'rgba(22,101,52,0.45)' : 'rgba(153,27,27,0.5)',
                border: `1px solid ${feedback.ok ? '#4ade80' : '#f87171'}`,
                fontSize: 12,
                color: feedback.ok ? '#bbf7d0' : '#fecaca',
              }}
            >
              {feedback.ok ? '✦ ' : '⚠ '}
              {feedback.msg}
            </div>
          )}

          {/* Audio & Display Controls */}
          <div className="gothic-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#d4a44e' }}>🔊 音频与画面</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className={`gothic-btn ${!bgmMuted ? 'gothic-btn-gold' : ''}`}
                onClick={onToggleBgm}
                style={{ flex: 1 }}
              >
                {bgmMuted ? '🔕 暗黑BGM：关' : '🎵 暗黑BGM：开'}
              </button>
              <button
                className={`gothic-btn ${!soundMuted ? 'gothic-btn-gold' : ''}`}
                onClick={onToggleSound}
                style={{ flex: 1 }}
              >
                {soundMuted ? '🔇 战斗音效：关' : '🔊 战斗音效：开'}
              </button>
              <button
                className={`gothic-btn ${hapticsEnabled ? 'gothic-btn-gold' : ''}`}
                onClick={onToggleHaptics}
              >
                {hapticsEnabled ? '📳 震动反馈：开' : '📴 震动反馈：关'}
              </button>
              <button className="gothic-btn gothic-btn-arcane" onClick={onToggleFullscreen}>
                ⛶ 切换全屏
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: '#d7c7a7' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>⚔ 战斗音效音量</span>
                  <span style={{ color: '#fde047', fontWeight: 700 }}>{sfxVol}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sfxVol}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSfxVol(v);
                    sound.setSfxVolume(v / 100);
                  }}
                  onPointerUp={() => {
                    sound.playHeroAttack('warrior', 'light', 0);
                    setTimeout(() => sound.playEnemyHit({ isCrit: true }), 45);
                  }}
                  style={{ accentColor: '#f59e0b', cursor: 'pointer' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: '#d7c7a7' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>🎵 暗黑 BGM 音量</span>
                  <span style={{ color: '#fde047', fontWeight: 700 }}>{bgmVol}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bgmVol}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBgmVol(v);
                    sound.setBgmVolume(v / 100);
                  }}
                  style={{ accentColor: '#f59e0b', cursor: 'pointer' }}
                />
              </label>
            </div>
            <div style={{ fontSize: 11, color: '#a89a82', lineHeight: 1.45 }}>
              提示：手机浏览器点击「添加到主屏幕」可获得无地址栏原生横屏全屏体验；键盘快捷键：`Shift` 闪避、`Tab` 锁BOSS、`R` 骑乘幻兽。
            </div>
          </div>

          {/* Save Export / Import */}
          <div className="gothic-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#d4a44e' }}>💾 存档备份与跨端迁移</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button className="gothic-btn gothic-btn-gold" onClick={handleDownloadFile}>
                ⬇ 下载存档文件 (.json)
              </button>
              <button
                className="gothic-btn gothic-btn-arcane"
                onClick={() => fileInputRef.current?.click()}
              >
                ⬆ 导入存档文件 (.json)
              </button>
              <button className="gothic-btn" onClick={handleCopyExport}>
                📋 复制 JSON 文本
              </button>
              <button className="gothic-btn" onClick={handleImport}>
                📥 导入下方粘贴文本
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleFileUpload}
            />
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="在此粘贴备份的 JSON 存档文本，点击「导入」即可恢复进度..."
              rows={3}
              style={{
                width: '100%',
                background: '#09060d',
                border: '1px solid rgba(158,121,58,0.45)',
                borderRadius: 4,
                color: '#e8d9b8',
                padding: 8,
                fontSize: 11,
                fontFamily: 'monospace',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Reset Hero */}
          <div className="gothic-card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fca5a5' }}>⚔ 重开新职业角色</div>
              <div style={{ fontSize: 11, color: '#9e8f75' }}>返回创角殿堂重新选择战士 / 魔法师 / 血族</div>
            </div>
            {confirmReset ? (
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="gothic-btn gothic-btn-crimson" onClick={onResetHero}>
                  确认清空并重开
                </button>
                <button className="gothic-btn" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
              </div>
            ) : (
              <button className="gothic-btn" onClick={() => setConfirmReset(true)}>
                重开角色
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
