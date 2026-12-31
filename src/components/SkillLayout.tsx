import React, { useState } from 'react';
import { toStageLocal, type StageRotation } from '../game/orientation';
import type { MoyuGameEngine } from '../game/gameEngine';

export const defaultLayout = [
  { right: 94, bottom: 10 },
  { right: 82, bottom: 76 },
  { right: 12, bottom: 98 },
  { right: 148, bottom: 74 },
];
const fixed = [
  { right: 6, bottom: 8, size: 72, label: '普攻' },
  { right: 92, bottom: 142, size: 46, label: '协战' },
  { right: 160, bottom: 12, size: 46, label: '闪避' },
];
export function SkillLayout({ e, rotation }: { e: MoyuGameEngine; rotation: StageRotation }) {
  const [drag, set] = useState<{ index: number; right: number; bottom: number }>();
  const saved = e.progress.positions.length ? e.progress.positions : defaultLayout;
  const circles = saved.map((v, index) => ({
    ...(drag && drag.index === index ? drag : v),
    size: [50, 50, 52, 48][index],
    label: ['一', '二', '三', 'XP'][index],
  }));
  const all = [...circles, ...fixed];
  const conflict =
    drag &&
    all.some((c, i) => {
      const a = circles[drag.index],
        r = (a.size + c.size) / 2;
      return (
        drag.index !== i &&
        Math.hypot(a.right - c.right + (a.size - c.size) / 2, a.bottom - c.bottom + (a.size - c.size) / 2) < r
      );
    });
  const save = (positions: typeof saved) => {
    e.progress.positions = positions;
    e.saveGame();
    e.emitUiSnapshot(true);
  };
  return (
    <>
      <p>拖动技能调整布局，标红表示重叠，松手后还原。</p>
      <div className="hb-layout">
        {all.map(({ right, bottom, label, size }, i) => (
          <button
            key={label}
            disabled={i >= 4}
            style={{
              right,
              bottom,
              width: size,
              height: size,
              borderColor: drag?.index === i ? (conflict ? '#fb4351' : '#57eabe') : undefined,
            }}
            onPointerDown={(ev) => {
              ev.currentTarget.setPointerCapture(ev.pointerId);
              set({ index: i, right, bottom });
            }}
            onPointerMove={(ev) => {
              if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return;
              const local = toStageLocal(
                ev.clientX,
                ev.clientY,
                ev.currentTarget.parentElement!.getBoundingClientRect(),
                rotation
              );
              set({
                index: i,
                right: Math.max(0, Math.min(214 - size, Math.round(214 - local.x - size / 2))),
                bottom: Math.max(0, Math.min(196 - size, Math.round(196 - local.y - size / 2))),
              });
            }}
            onPointerUp={() => {
              if (drag && !conflict) save(circles.map(({ right, bottom }) => ({ right, bottom })));
              set(undefined);
            }}
            onPointerCancel={() => set(undefined)}
          >
            {label}
          </button>
        ))}
      </div>
      <button onClick={() => save([])}>重置技能位置</button>
    </>
  );
}
