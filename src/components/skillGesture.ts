import { useRef, type PointerEvent } from 'react';
import { toStageDelta, type StageRotation } from '../game/orientation';

export type SkillInput = {
  onCastSkill: (index: number, angle?: number) => void;
  onAim: (aim: { index: number; angle: number } | null) => void;
};

export function useSkillGesture({ onAim, onCastSkill }: SkillInput, facing: number, rotation: StageRotation = 0) {
  const drag = useRef<{ x: number; y: number; id: number; angle?: number } | null>(null);
  return (index: number) => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || drag.current) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      onAim({ index, angle: facing });
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      const start = drag.current;
      if (!start || start.id !== event.pointerId) return;
      const { dx, dy } = toStageDelta(event.clientX - start.x, event.clientY - start.y, rotation);
      start.angle = Math.hypot(dx, dy) > 9 ? Math.atan2(dy, dx) : undefined;
      onAim({ index, angle: start.angle ?? facing });
    },
    onPointerUp(event: PointerEvent<HTMLButtonElement>) {
      if (drag.current?.id !== event.pointerId) return;
      const angle = drag.current.angle;
      drag.current = null;
      onAim(null);
      onCastSkill(index,angle);
    },
    onLostPointerCapture(event: PointerEvent<HTMLButtonElement>) {
      if (drag.current?.id === event.pointerId) {
        drag.current = null;
        onAim(null);
      }
    },
    onClick(event: React.MouseEvent) { if (!event.detail) onCastSkill(index); },
  });
}
