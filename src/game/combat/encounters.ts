import type { GroundLoot, MonsterEntity } from '../types';

export function makeElite(m: MonsterEntity) {
  const trait = (['急袭', '磐石', '汲血'] as const)[Math.floor(Math.random() * 3)];
  m.elite = trait;
  m.name = `[精英·${trait}] ${m.name}`;
  m.color = '#fbbf24';
  m.maxHp = m.hp = Math.round(m.hp * (trait === '磐石' ? 3 : 2));
  m.atk = Math.round(m.atk * 1.25);
  m.speed *= trait === '急袭' ? 1.6 : 1.1;
  m.expReward *= 3;
  m.goldReward *= 3;
  m.specialCd = 3;
}

export class BattleMeter {
  damage = 0;
  pets = 0;
  seconds = 0;
  private last = -10;
  hit(m: MonsterEntity, dealt: number, pet: boolean, time: number) {
    if (time - this.last > 8) this.damage = this.pets = this.seconds = 0;
    if (this.damage) this.seconds += time - this.last;
    this.last = time;
    this.damage += dealt;
    if (pet) {
      this.pets += dealt;
      m.petDamage = (m.petDamage ?? 0) + dealt;
    }
    m.firstHit ??= time;
  }
  get dps() { return Math.round(this.damage / Math.max(1, this.seconds)); }
}

export function summarize(m: MonsterEntity, time: number, drops: GroundLoot[], bonus: number) {
  const seconds = Math.max(.1, time - (m.firstHit ?? time));
  const damage = m.heroDamage ?? 0;
  const items = new Map<string, number>();
  for (const drop of drops) {
    const name = drop.category === 'gold' ? '金币' : drop.category === 'ms' ? '魔石' : drop.name;
    items.set(name, (items.get(name) ?? 0) + drop.count);
  }
  return {
    name: m.name, seconds, damage, pets: m.petDamage ?? 0, dps: Math.round(damage / Math.max(1, seconds)),
    won: damage >= (m.rivalDamage ?? 0), bonus, exp: m.expReward, drops: [...items.entries()],
  };
}
