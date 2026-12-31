import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface GothicOption<T extends string | number = string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string | number> {
  value: T;
  options: Array<GothicOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function GothicSelect<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
  className = '',
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const menuEst = Math.min(220, options.length * 36 + 12);
      setOpenUp(rect.bottom + menuEst > window.innerHeight - 24 && rect.top > menuEst);
    }
    setOpen((v) => !v);
  };

  return (
    <div
      ref={wrapRef}
      className={`gothic-select${open ? ' is-open' : ''}${disabled ? ' is-disabled' : ''}${className ? ' ' + className : ''}`}
    >
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className="gothic-select-trigger"
        onClick={toggleOpen}
      >
        <span className="gothic-select-value">{selected?.label ?? ''}</span>
        <ChevronDown size={14} className="gothic-select-arrow" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`gothic-select-menu gothic-scroll${openUp ? ' is-up' : ''}`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={active}
                className={`gothic-select-option${active ? ' is-active' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="gothic-select-check">{active ? <Check size={13} /> : null}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ToastProps {
  text: string | null | undefined;
  ok?: boolean;
  onDismiss?: () => void;
  top?: number;
}

/** Floating overlay toast anchored inside a position:relative modal — zero layout shift. */
export function GothicToast({ text, ok = true, onDismiss, top = 56 }: ToastProps) {
  if (!text) return null;
  const isError =
    ok === false || /^(暂不可|不足|失败|请先|无法|不能|不可|拒绝|错误|尚未)/.test(text.trim());
  return (
    <div className="gothic-toast-layer" style={{ top }}>
      <output
        className={`gothic-toast${isError ? ' is-error' : ''}`}
        role="status"
        onClick={onDismiss}
        title={onDismiss ? '点击关闭提示' : undefined}
      >
        <span className="gothic-toast-icon">{isError ? '⚠' : '✦'}</span>
        <span>{text}</span>
      </output>
    </div>
  );
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

type ConfirmRequest = ConfirmOptions & { resolve: (ok: boolean) => void };
const confirmListeners = new Set<(req: ConfirmRequest | null) => void>();
let activeConfirm: ConfirmRequest | null = null;

/** Dark-Gothic replacement for native window.confirm() — zero white browser popups. */
export function gothicConfirm(input: string | ConfirmOptions): Promise<boolean> {
  const opts: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
  if (confirmListeners.size === 0) {
    return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(opts.message) : true);
  }
  if (activeConfirm) {
    activeConfirm.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    activeConfirm = { ...opts, resolve };
    confirmListeners.forEach((fn) => fn(activeConfirm));
  });
}

function settleConfirm(ok: boolean) {
  if (!activeConfirm) return;
  const req = activeConfirm;
  activeConfirm = null;
  confirmListeners.forEach((fn) => fn(null));
  req.resolve(ok);
}

export function GothicConfirmHost() {
  const [req, setReq] = useState<ConfirmRequest | null>(activeConfirm);

  useEffect(() => {
    confirmListeners.add(setReq);
    return () => {
      confirmListeners.delete(setReq);
    };
  }, []);

  useEffect(() => {
    if (!req) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        settleConfirm(false);
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        settleConfirm(true);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [req]);

  if (!req) return null;
  return (
    <div
      className="gothic-confirm-mask"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gothic-confirm-title"
      aria-describedby="gothic-confirm-msg"
      onClick={() => settleConfirm(false)}
    >
      <div className="gothic-panel gothic-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className="gothic-confirm-head" id="gothic-confirm-title">
          <span>{req.danger ? '⚠' : '✦'}</span>
          <span>{req.title || (req.danger ? '高危操作确认' : '圣殿确认')}</span>
        </div>
        <p className="gothic-confirm-msg" id="gothic-confirm-msg">
          {req.message}
        </p>
        <div className="gothic-confirm-actions">
          <button type="button" className="gothic-btn" onClick={() => settleConfirm(false)}>
            {req.cancelText || '取消'}
          </button>
          <button
            type="button"
            className={`gothic-btn ${req.danger ? 'gothic-btn-crimson' : 'gothic-btn-gold'}`}
            onClick={() => settleConfirm(true)}
            autoFocus
          >
            {req.confirmText || '确认继续'}
          </button>
        </div>
      </div>
    </div>
  );
}

const HOTKEY_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: '移动与战斗',
    items: [
      ['WASD / 方向键', '自由移动角色'],
      ['鼠标左键 / 右键', '自动寻路或攻击目标'],
      ['1 / 2 / 3', '释放职业三段核心技能'],
      ['Space', '释放满格 XP 觉醒奥义'],
      ['V', '释放幻兽主动协战大招'],
      ['Shift', '无敌闪避突进（躲 BOSS 红圈）'],
      ['Tab', '切换锁定最近 BOSS / 怪物'],
    ],
  },
  {
    title: '补给、挂机与界面',
    items: [
      ['Q / E', '快速饮用生命 / 魔力药水'],
      ['R', '骑乘 / 下马（10★ 或神兽坐骑）'],
      ['Z', '开启 / 暂停智能自动挂机'],
      ['F', '一键拾取周边战利品'],
      ['B / P / H / M / J', '背包锻造 / 幻兽 / 孵化 / 地图 / 手册'],
      ['? / K', '打开或关闭本快捷键图鉴'],
      ['Esc', '关闭当前窗口或暂停游戏'],
    ],
  },
];

export function HotkeyHelpModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' || ev.key === '?' || ev.code === 'KeyK') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="gothic-confirm-mask" role="dialog" aria-modal="true" aria-label="快捷键图鉴" onClick={onClose}>
      <div className="gothic-panel gothic-hotkey-card" onClick={(e) => e.stopPropagation()}>
        <div className="gothic-header" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 15, fontWeight: 900, color: '#fef08a', letterSpacing: '0.08em' }}>⌨ 亚特战地快捷键图鉴</span>
          <button type="button" className="gothic-btn" onClick={onClose}>✕ 关闭 [Esc]</button>
        </div>
        <div className="gothic-hotkey-grid">
          {HOTKEY_GROUPS.map((g) => (
            <div key={g.title} className="gothic-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#e5b864', marginBottom: 8 }}>{g.title}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {g.items.map(([k, desc]) => (
                  <div key={k} className="gothic-hotkey-row">
                    <kbd>{k}</kbd>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
