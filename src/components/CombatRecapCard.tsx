import React from 'react';
import type { CombatRecap, HeroClassId } from '../game/types';

interface Props {
  recap: CombatRecap;
  classId: HeroClassId;
  title?: string;
}

export const CombatRecapCard: React.FC<Props> = ({ recap, classId, title = '⚔ 战斗伤害复盘' }) => {
  if (!recap || recap.totalDamage <= 0) return null;
  const tot = Math.max(1, recap.totalDamage);
  const segs = [
    { label: '技能', val: recap.skillDamage, color: '#f59e0b' },
    { label: '普攻', val: recap.basicDamage, color: '#94a3b8' },
    { label: classId === 'necromancer' ? '亡灵/幻兽' : '幻兽', val: recap.petDamage, color: '#38bdf8' },
    { label: 'XP奥义', val: recap.xpDamage, color: '#fde047' },
    { label: '神器特效', val: recap.uniqueDamage, color: '#c084fc' },
  ].filter((s) => s.val > 0);

  return (
    <div className="hb-recap">
      <div className="hb-recap-head">
        <span>{title}</span>
        <b>
          总伤 {recap.totalDamage.toLocaleString()} · 场均 DPS {recap.dps.toLocaleString()}
        </b>
      </div>
      <div className="hb-recap-bar" aria-label="伤害来源占比">
        {segs.map((s) => (
          <span
            key={s.label}
            style={{ width: `${Math.max(4, (s.val / tot) * 100)}%`, background: s.color }}
            title={`${s.label}：${s.val.toLocaleString()} (${Math.round((s.val / tot) * 100)}%)`}
          />
        ))}
      </div>
      <div className="hb-recap-legend">
        {segs.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.color }} />
            {s.label} {Math.round((s.val / tot) * 100)}%
          </span>
        ))}
      </div>
      <div className="hb-recap-kpis">
        <div>
          <small>MVP 输出</small>
          <b>{recap.topSkillName}</b>
        </div>
        <div>
          <small>最高单击</small>
          <b>
            {recap.maxSingleHit.toLocaleString()} ({recap.maxSingleHitLabel})
          </b>
        </div>
        <div>
          <small>实战暴击率</small>
          <b>{recap.critRatePct}%</b>
        </div>
        <div>
          <small>承伤 / 续航</small>
          <b>
            -{recap.damageTaken.toLocaleString()} / +{recap.healed.toLocaleString()}
          </b>
        </div>
      </div>
    </div>
  );
};
