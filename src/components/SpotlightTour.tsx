import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toStageLocal, type StageRotation } from '../game/orientation';
import '../styles/spotlight-tour.css';

export type TourHudHint = 'none' | 'expand-left' | 'show-guide-bar' | 'open-minimap' | 'open-menu';

export interface TourStep {
  id: string;
  selector?: string;
  title: string;
  badge: string;
  description: string;
  bullets?: string[];
  hotkeys?: string[];
  fallbackNote?: string;
  side: 'center' | 'top' | 'bottom' | 'left' | 'right';
  padding?: number;
  radius?: number;
  hudHint: TourHudHint;
}

interface SpotlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

interface Props {
  active: boolean;
  isMobile: boolean;
  isSafeZone: boolean;
  stageW: number;
  stageH: number;
  rotation: StageRotation;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onHudHintChange: (hint: TourHudHint | null) => void;
  onFinish: () => void;
}

export function buildTourSteps(isMobile: boolean, isSafeZone: boolean): TourStep[] {
  return [
    {
      id: 'welcome',
      title: '欢迎踏入魔域 · 亚特编年史',
      badge: '新手导览',
      description:
        '点击地面或用 WASD / 摇杆自由移动，靠近敌怪会自动普攻。接下来用 8 个聚光灯步骤带你快速熟悉界面各区域的作用与快捷键。',
      bullets: [
        '引导期间单机战斗会自动暂停，可放心查看',
        '随时按 Esc 或点「跳过」关闭，之后可在「菜单 → 新手引导」重播',
      ],
      side: 'center',
      hudHint: 'none',
    },
    {
      id: 'hero-panel',
      selector: '[data-tour="hero-stack"]',
      title: '角色状态、幻兽合体与主线任务',
      badge: '成长核心',
      description:
        '实时显示等级、总战力、血蓝条与魔石金币。点击左上角头像或箭头可展开/收起详情：',
      bullets: [
        '幻兽卡：一键切换「出征 / 合体」（合体最高分担 35% 伤害并大幅涨战力）',
        '爵位与幻化：点爵位捐献提战力爆率，点「幻化」更换角色皮肤',
        '主线任务：点击任务卡可自动寻路或直接领取魔石奖励',
      ],
      hotkeys: ['F1~F3 快捷合体'],
      side: 'right',
      padding: 6,
      radius: 12,
      hudHint: 'expand-left',
    },
    {
      id: 'stage-guide',
      selector: '[data-tour="stage-guide"]',
      title: '智能关卡指引与一键寻路',
      badge: '目标导航',
      description:
        '顶部横幅会按阶段动态提示当前目标（进入关卡、清怪、决战首领或前往下一关）。',
      bullets: [
        '点击右侧「前进 →」角色将自动绕障寻路直达传送门或 BOSS 位置',
        '与 BOSS 交战时此处还会显示首领血条、狂暴状态与韧性破防条',
      ],
      side: 'bottom',
      padding: 6,
      radius: 10,
      hudHint: 'show-guide-bar',
    },
    {
      id: 'minimap',
      selector: '[data-tour="minimap"]',
      title: '常驻雷达小地图与首领方位',
      badge: '雷达传送',
      description:
        '实时追踪剩余怪物数量与 BOSS 所在方位（紫色/红色高亮光点）。',
      bullets: [
        '点击小地图任意位置即可自动寻路前往，点击标题栏可放大全图',
        '点「关卡」打开十大大陆地图与无限魔塔传送，点「▴」可收起省视野',
      ],
      hotkeys: ['M 关卡地图'],
      side: 'left',
      padding: 6,
      radius: 12,
      hudHint: 'open-minimap',
    },
    {
      id: 'top-actions',
      selector: '[data-tour="top-actions"]',
      title: '纯净视野、暂停与快捷顶栏',
      badge: '视野控制',
      description:
        '右上角集合了地图切换、纯净模式、暂停、快捷键图鉴与系统总菜单。',
      bullets: [
        '点「纯净」可一键收起外围面板，获得全屏无遮挡战斗视野',
        '点「?」可随时查阅全套键盘快捷键说明',
      ],
      hotkeys: ['? / K 快捷键', 'Esc 暂停/退出'],
      side: 'bottom',
      padding: 5,
      radius: 10,
      hudHint: 'none',
    },
    {
      id: 'menu-drawer',
      selector: '[data-tour="menu-drawer"]',
      title: '核心系统与玩法总控菜单',
      badge: '功能大全',
      description: '所有深度养成与挑战玩法都汇集在菜单抽屉里，按需一键直达：',
      bullets: [
        '关卡 / 魔塔：挑战十大主线关卡、扫荡与无限魔塔爬层',
        '幻兽 / 孵化所 / 幻化升星：孵蛋、主副宠合星冲击高星神兽',
        '锻造 / 背包：装备强化、开洞镶嵌宝石与黑市赌装',
        '冒险手册：每日签到、职业天赋、双流派配装预设与联机大厅',
      ],
      hotkeys: ['P 幻兽', 'B 锻造', 'J 手册'],
      side: 'left',
      padding: 6,
      radius: 12,
      hudHint: 'open-menu',
    },
    {
      id: 'combat-skills',
      selector: isMobile ? '[data-tour="mobile-skills"]' : '[data-tour="combat-skills"]',
      title: '职业连招、XP 觉醒与无敌闪避',
      badge: '核心战斗',
      description:
        '释放职业绝技并积攒 XP 怒气条，打满 100% 释放全屏觉醒爆发！',
      bullets: [
        '职业技能 [1][2][3] 连携输出，XP 蓄满按 [Space] 觉醒爆发',
        '[V] 触发主力幻兽专属协战大招，[Shift] 无敌闪避躲避 BOSS 红圈并回怒',
      ],
      fallbackNote:
        isMobile && isSafeZone
          ? '主城安全区会自动隐藏右下角技能轮盘以保持视野开阔，进入野外关卡后将自动浮现。'
          : undefined,
      hotkeys: ['1 / 2 / 3', 'Space XP大招', 'V 协战', 'Shift 闪避'],
      side: 'top',
      padding: 8,
      radius: 12,
      hudHint: 'none',
    },
    {
      id: 'combat-utils',
      selector: isMobile ? '[data-tour="mobile-joystick"]' : '[data-tour="combat-utils"]',
      title: isMobile ? '摇杆走位与智能挂机补给' : '药水补给、骑乘与智能挂机',
      badge: '便捷助手',
      description: isMobile
        ? '拖动左下角虚拟摇杆或轻点地面移动；进入野外后底部快捷栏提供红蓝药、自动挂机、一键拾取与坐骑。'
        : '战斗辅助区集成了快速补给、坐骑提速、一键拾取与智能挂机，轻松解放双手！',
      bullets: isMobile
        ? [
            '脱战 6 秒会自动缓慢回血，危急时点红药瞬间救急',
            '点击「自动」可开启智能寻怪、自动放技与躲避 BOSS 红圈',
          ]
        : [
            '[Q / E] 快速喝红蓝魔药（脱战 6 秒也会缓慢自动回血）',
            '[R] 骑乘高星神兽提速，[F] 一键拾取全屏掉落',
            '[Z] 开关智能挂机：自动寻怪、放技能、打 BOSS 并自动躲红圈',
          ],
      hotkeys: isMobile ? undefined : ['Q 红药', 'E 蓝药', 'R 骑乘', 'Z 挂机', 'F 拾取'],
      side: isMobile ? 'right' : 'top',
      padding: 7,
      radius: 10,
      hudHint: 'none',
    },
  ];
}

function measureTargetInStage(
  selector: string | undefined,
  stageEl: HTMLDivElement | null,
  rotation: StageRotation,
  stageW: number,
  stageH: number,
  padding: number,
  radius: number
): SpotlightRect | null {
  if (!selector || !stageEl) return null;
  const el = stageEl.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return null;

  const sr = stageEl.getBoundingClientRect();
  const corners = [
    toStageLocal(r.left, r.top, sr, rotation),
    toStageLocal(r.right, r.top, sr, rotation),
    toStageLocal(r.right, r.bottom, sr, rotation),
    toStageLocal(r.left, r.bottom, sr, rotation),
  ];
  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxY = Math.max(...corners.map((c) => c.y));

  const x = Math.max(4, minX - padding);
  const y = Math.max(4, minY - padding);
  const right = Math.min(stageW - 4, maxX + padding);
  const bottom = Math.min(stageH - 4, maxY + padding);
  const w = Math.max(16, right - x);
  const h = Math.max(16, bottom - y);
  return { x, y, w, h, radius };
}

interface PopoverPlacement {
  left: number;
  top: number;
  arrowSide: 'none' | 'top' | 'bottom' | 'left' | 'right';
  arrowOffset: number;
}

function computePopoverPlacement(
  rect: SpotlightRect | null,
  preferred: TourStep['side'],
  popW: number,
  popH: number,
  stageW: number,
  stageH: number
): PopoverPlacement {
  const margin = 12;
  const gap = 14;

  if (!rect || preferred === 'center') {
    return {
      left: Math.max(margin, (stageW - popW) / 2),
      top: Math.max(margin, (stageH - popH) / 2),
      arrowSide: 'none',
      arrowOffset: 0,
    };
  }

  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;

  const spaces: Record<'top' | 'bottom' | 'left' | 'right', number> = {
    bottom: stageH - (rect.y + rect.h) - margin - gap,
    top: rect.y - margin - gap,
    right: stageW - (rect.x + rect.w) - margin - gap,
    left: rect.x - margin - gap,
  };

  const order: Array<'top' | 'bottom' | 'left' | 'right'> = [
    preferred,
    ...(['bottom', 'top', 'right', 'left'] as const).filter((s) => s !== preferred),
  ];

  let chosen: 'top' | 'bottom' | 'left' | 'right' = order[0];
  let foundFit = false;
  for (const s of order) {
    const need = s === 'top' || s === 'bottom' ? popH : popW;
    if (spaces[s] >= need) {
      chosen = s;
      foundFit = true;
      break;
    }
  }
  if (!foundFit) {
    chosen = order.reduce((best, cur) => {
      const ratioBest = spaces[best] / (best === 'top' || best === 'bottom' ? popH : popW);
      const ratioCur = spaces[cur] / (cur === 'top' || cur === 'bottom' ? popH : popW);
      return ratioCur > ratioBest ? cur : best;
    }, order[0]);
  }

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let left = 0;
  let top = 0;
  let arrowSide: PopoverPlacement['arrowSide'] = 'none';
  let arrowOffset = 0;

  if (chosen === 'bottom') {
    left = clamp(cx - popW / 2, margin, Math.max(margin, stageW - popW - margin));
    top = clamp(rect.y + rect.h + gap, margin, Math.max(margin, stageH - popH - margin));
    arrowSide = 'top';
    arrowOffset = clamp(cx - left, 22, popW - 22);
  } else if (chosen === 'top') {
    left = clamp(cx - popW / 2, margin, Math.max(margin, stageW - popW - margin));
    top = clamp(rect.y - popH - gap, margin, Math.max(margin, stageH - popH - margin));
    arrowSide = 'bottom';
    arrowOffset = clamp(cx - left, 22, popW - 22);
  } else if (chosen === 'right') {
    left = clamp(rect.x + rect.w + gap, margin, Math.max(margin, stageW - popW - margin));
    top = clamp(cy - popH / 2, margin, Math.max(margin, stageH - popH - margin));
    arrowSide = 'left';
    arrowOffset = clamp(cy - top, 22, popH - 22);
  } else {
    left = clamp(rect.x - popW - gap, margin, Math.max(margin, stageW - popW - margin));
    top = clamp(cy - popH / 2, margin, Math.max(margin, stageH - popH - margin));
    arrowSide = 'right';
    arrowOffset = clamp(cy - top, 22, popH - 22);
  }

  return { left, top, arrowSide, arrowOffset };
}

export const SpotlightTour: React.FC<Props> = ({
  active,
  isMobile,
  isSafeZone,
  stageW,
  stageH,
  rotation,
  stageRef,
  onHudHintChange,
  onFinish,
}) => {
  const steps = useMemo(() => buildTourSteps(isMobile, isSafeZone), [isMobile, isSafeZone]);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [popSize, setPopSize] = useState<{ w: number; h: number }>({ w: 340, h: 210 });
  const popRef = useRef<HTMLDivElement | null>(null);

  // Reset to step 0 whenever tour activates
  useEffect(() => {
    if (active) {
      setStepIndex(0);
    } else {
      onHudHintChange(null);
    }
  }, [active, onHudHintChange]);

  const step = steps[Math.min(stepIndex, steps.length - 1)];

  // Synchronize HUD state (expand left panel / open minimap / open menu drawer) for current step
  useEffect(() => {
    if (!active || !step) return;
    onHudHintChange(step.hudHint);
  }, [active, step, onHudHintChange]);

  const remeasure = useCallback(() => {
    if (!active || !step) return;
    const rect = measureTargetInStage(
      step.selector,
      stageRef.current,
      rotation,
      stageW,
      stageH,
      step.padding ?? 6,
      step.radius ?? 10
    );
    setSpotlight(rect);
  }, [active, step, stageRef, rotation, stageW, stageH]);

  // Measure target rect after HUD hint settles (two frames + 90ms settle for CSS expansion/drawer mount)
  useEffect(() => {
    if (!active) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      remeasure();
      raf2 = requestAnimationFrame(remeasure);
    });
    const t = window.setTimeout(remeasure, 95);
    window.addEventListener('resize', remeasure);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(t);
      window.removeEventListener('resize', remeasure);
    };
  }, [active, remeasure]);

  // Track popover actual rendered height for accurate collision avoidance
  useLayoutEffect(() => {
    if (!active || !popRef.current) return;
    const w = popRef.current.offsetWidth || 330;
    const h = popRef.current.offsetHeight || 200;
    setPopSize((prev) => (Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2 ? { w, h } : prev));
  }, [active, stepIndex, stageW, stageH, spotlight]);

  const handleClose = useCallback(() => {
    onHudHintChange(null);
    onFinish();
  }, [onHudHintChange, onFinish]);

  const handleNext = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      handleClose();
    } else {
      setStepIndex((i) => i + 1);
    }
  }, [stepIndex, steps.length, handleClose]);

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard navigation: Right/Enter -> next, Left -> prev, Escape -> skip/finish
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleClose();
      } else if (e.code === 'ArrowRight' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, handleClose, handleNext, handlePrev]);

  if (!active || !step) return null;

  const maxPopW = Math.min(isMobile ? 300 : 356, Math.max(230, stageW - 24));
  const effW = Math.min(popSize.w, maxPopW);
  const effH = popSize.h;
  const placement = computePopoverPlacement(spotlight, step.side, effW, effH, stageW, stageH);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  return (
    <div
      className="tour-root"
      role="dialog"
      aria-modal="true"
      aria-labelledby="moyu-tour-title"
      data-tour-step={step.id}
    >
      {/* Driver.js-style Animated SVG Spotlight Backdrop Mask */}
      <svg
        className="tour-backdrop-svg"
        width={stageW}
        height={stageH}
        viewBox={`0 0 ${Math.max(1, stageW)} ${Math.max(1, stageH)}`}
        onClick={(e) => e.stopPropagation()}
      >
        <defs>
          <mask id="moyu-tour-cutout-mask">
            <rect x="0" y="0" width={stageW} height={stageH} fill="#ffffff" />
            {spotlight && (
              <rect
                className="tour-cutout-rect"
                x={spotlight.x}
                y={spotlight.y}
                width={spotlight.w}
                height={spotlight.h}
                rx={spotlight.radius}
                ry={spotlight.radius}
                fill="#000000"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={stageW}
          height={stageH}
          fill="rgba(5, 3, 10, 0.74)"
          mask="url(#moyu-tour-cutout-mask)"
        />
      </svg>

      {/* Pulsing Golden Driver.js Highlight Stage Frame */}
      {spotlight && (
        <div
          className="tour-spotlight-ring"
          style={{
            left: spotlight.x,
            top: spotlight.y,
            width: spotlight.w,
            height: spotlight.h,
            borderRadius: spotlight.radius,
          }}
        />
      )}

      {/* Anchored Popover Card with Directional Arrow */}
      <div
        ref={popRef}
        className={`tour-popover gothic-panel${placement.arrowSide !== 'none' ? ` has-arrow arrow-${placement.arrowSide}` : ''}`}
        style={{
          left: placement.left,
          top: placement.top,
          width: maxPopW,
          ['--arrow-offset' as string]: `${placement.arrowOffset}px`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {placement.arrowSide !== 'none' && (
          <span className={`tour-arrow tour-arrow-${placement.arrowSide}`} aria-hidden="true" />
        )}
        <div className="tour-pop-head">
          <span className="tour-step-badge">
            ✦ {step.badge} · {stepIndex + 1} / {steps.length}
          </span>
          <button
            type="button"
            className="tour-close-btn"
            aria-label="关闭新手引导"
            title="跳过新手引导 (Esc)"
            onClick={handleClose}
          >
            ✕
          </button>
        </div>

        <h3 id="moyu-tour-title" className="tour-pop-title">
          {step.title}
        </h3>

        <p className="tour-pop-desc">{step.description}</p>

        {step.bullets && step.bullets.length > 0 && (
          <ul className="tour-pop-bullets">
            {step.bullets.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}

        {step.fallbackNote && !spotlight && (
          <div className="tour-pop-note">💡 {step.fallbackNote}</div>
        )}

        {step.hotkeys && step.hotkeys.length > 0 && (
          <div className="tour-hotkey-row">
            {step.hotkeys.map((hk) => (
              <span key={hk} className="tour-hotkey-chip">
                {hk}
              </span>
            ))}
          </div>
        )}

        <div className="tour-pop-foot">
          <div className="tour-dots" role="tablist" aria-label="引导步骤进度">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                className={`tour-dot${idx === stepIndex ? ' is-active' : idx < stepIndex ? ' is-done' : ''}`}
                aria-label={`跳至第 ${idx + 1} 步：${s.title}`}
                onClick={() => setStepIndex(idx)}
              />
            ))}
          </div>

          <div className="tour-btn-group">
            <button
              type="button"
              className="tour-skip-btn"
              data-tour-action="skip"
              onClick={handleClose}
            >
              跳过
            </button>
            {!isFirst && (
              <button
                type="button"
                className="gothic-btn tour-nav-btn"
                data-tour-action="prev"
                onClick={handlePrev}
              >
                上一步
              </button>
            )}
            <button
              type="button"
              className="gothic-btn gothic-btn-gold tour-nav-btn"
              data-tour-action={isLast ? 'finish' : 'next'}
              onClick={handleNext}
            >
              {isLast ? '开始冒险 ⚔' : '下一步 →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
