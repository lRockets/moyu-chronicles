import type { MonsterEntity, HeroState } from '../types';
import { runes } from '../world/progression';

export function scaleEnemy(m: MonsterEntity, difficulty: number) {
  if (!difficulty) return;
  m.maxHp = m.hp = Math.round(m.hp * [1, 1.6, 2.5][difficulty]);
  m.atk = Math.round(m.atk * [1, 1.22, 1.5][difficulty]);
  m.expReward = Math.round(m.expReward * (1 + difficulty * 0.5));
  m.goldReward *= difficulty + 1;
}
export function inflict(m: MonsterEntity, rune: number, now: number, atk: number) {
  if (!rune || m.hp <= 0) return;
  const seconds = [0, 3, 5, 1.2, 0.8][rune];
  m.effect = {
    name: runes[rune],
    until: now + seconds * (m.isBoss && rune >= 3 ? 0.4 : 1),
    next: now + 0.85,
    damage: Math.round(atk * [0, 0.45, 0.28, 0, 0][rune]),
  };
}
export class Hunt {
  private target = '';
  private since = 0;
  private best = 0;
  private rangedAt = 0;
  reset() {
    this.target = '';
    this.rangedAt = 0;
  }
  choose(
    mobs: MonsterEntity[],
    hero: HeroState,
    current: MonsterEntity | null,
    range: number,
    strategy: number,
    now: number,
    warn: (message: string) => void
  ) {
    const dist = (m: MonsterEntity) => Math.hypot(m.x - hero.x, m.y - hero.y);
    const near = mobs.filter((m) => m.hp > 0 && dist(m) <= range);
    if (!near.length) {
      if (mobs.length && now > this.rangedAt) {
        this.rangedAt = now + 12000;
        warn('范围内没有目标，请扩大搜敌范围或点击寻敌');
      }
      return null;
    }
    const priority = (m: MonsterEntity) =>
      strategy === 1 ? Number(!m.isBoss) : strategy === 2 ? Number(m.isBoss) : Number(!m.isTreasureGoblin);
    near.sort((a, b) => priority(a) - priority(b) || dist(a) - dist(b));
    let target = current && near.includes(current) && priority(current) <= priority(near[0]) ? current : near[0];
    if (target.id === this.target && now - this.since > 15000) {
      if (target.hp > this.best - target.maxHp * 0.03) {
        const other = near.find((m) => m !== target);
        warn(other ? '目标久攻不下，正在切换目标' : '伤害不足或路径受阻，请尝试调整位置和装备');
        if (other) target = other;
      }
      this.target = '';
    }
    if (this.target !== target.id) {
      this.target = target.id;
      this.best = target.hp;
      this.since = now;
    }
    return target;
  }
}
export function trialSetup(mode: number, wave: number, level: number) {
  const boss = [
    'boss_pumpkin',
    'boss_lich',
    'boss_barlog',
    'boss_spider',
    'boss_demon_emperor',
    'boss_ice_dragon',
    'boss_lucifer',
  ][mode];
  const rank = Math.max(1, Math.floor(level / 8)) + (mode === 4 ? 5 : mode === 6 ? 3 : 0);
  return { boss, rank, scale: rank * (1 + (wave - 1) * 0.4) };
}
