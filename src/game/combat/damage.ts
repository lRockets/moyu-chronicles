import type { HeroState } from '../types';

export function incomingDamage(hero: HeroState, attack: number, power: number) {
  const defense = (hero.totalPdef + hero.totalMdef) / 2;
  const pressure = Math.min(1.6, Math.max(.75, 1 + (power - hero.battlePower) * .005));
  return Math.max(1, Math.round(attack * pressure * 320 / (320 + defense)));
}

export class Leech {
  private ready = 0;
  private used = 0;
  take(hero: HeroState, amount: number, now: number) {
    if (now >= this.ready) {
      this.ready = now + 1000;
      this.used = 0;
    }
    const value = Math.max(0, Math.min(Math.round(amount), hero.maxHp - hero.hp,
      Math.floor(hero.maxHp * .015) - this.used));
    this.used += value;
    return value;
  }
}
