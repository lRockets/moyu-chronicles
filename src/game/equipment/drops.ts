import { createStarterEquipment, EQUIP_SLOT_LABELS, QUALITY_META, QUALITY_ORDER, rollEquipmentAffix } from '../data';
import type { EquipmentItem, EquipSlot, HeroClassId, MapId, MonsterEntity } from '../types';
import { getMapThemeSet } from './sets';
import { rollUniqueEffect } from './uniques';

export function rollGear(job: HeroClassId, monster: MonsterEntity, bonus: number, mapId?: MapId): EquipmentItem | null {
  const rare = monster.isBoss || !!monster.elite;
  if (!rare && Math.random() > .07 * bonus) return null;
  const pool = Object.values(createStarterEquipment(job));
  const base = pool[Math.floor(Math.random() * pool.length)];
  const roll = Math.random() / bonus;
  const rank = Math.min(4, (monster.isBoss ? 2 : rare ? 1 : 0) +
    (roll < .015 ? 4 : roll < .08 ? 3 : roll < .22 ? 2 : roll < .55 ? 1 : 0));
  const scale = .85 + Math.random() * .35 + rank * .08;
  return {
    ...base, level: Math.min(120, Math.max(8, monster.level)),
    name: ['旅者', '银月', '星火', '黎明', '永夜'][rank] + '·' + EQUIP_SLOT_LABELS[base.slot],
    quality: QUALITY_ORDER[rank], soulLevel: 0,
    baseAtk: Math.round(base.baseAtk * scale), baseDef: Math.round(base.baseDef * scale),
    baseHp: Math.round(base.baseHp * scale),
    affix: rank >= 2 ? rollEquipmentAffix() : undefined,
    uniqueEffect: rank >= 3 ? rollUniqueEffect(base.slot) : undefined,
    setId: rank >= 2 && (monster.isBoss || Math.random() < 0.65) ? getMapThemeSet(mapId) : undefined,
  };
}

export function gearScore(eq: EquipmentItem) {
  const q = QUALITY_META[eq.quality];
  const multiplier = q.statMult * (1 + (eq.level - 8) * .06) * (1 + eq.soulLevel * .14);
  const uniqueScore = eq.uniqueEffect ? (eq.quality === 'divine' ? 42 : 28) : 0;
  const setScore = eq.setId ? 18 : 0;
  return Math.round((eq.baseAtk + eq.baseDef + eq.baseHp / 10) * multiplier +
    eq.sockets * 50.5 + (eq.affix?.value ?? 0) * 2 + q.bpBonus * 5 + uniqueScore + setScore);
}

export function swapGear(equip: Record<EquipSlot, EquipmentItem>, pack: EquipmentItem[], index: number, inherit = false) {
  const item = pack[index];
  if (!item || item.locked || equip[item.slot]?.locked) return false;
  if (inherit) {
    const old = equip[item.slot];
    for (const k of ['soulLevel','sockets','gemPower'] as const) {
      [item[k],old[k]] = [old[k],item[k]];
    }
  }
  pack[index] = equip[item.slot];
  equip[item.slot] = item;
  return true;
}

export function salvageValue(item: EquipmentItem) {
  return 1 + QUALITY_ORDER.indexOf(item.quality) + item.soulLevel + item.sockets;
}

export function recyclable(item:EquipmentItem) {
  return !item.locked && !item.soulLevel && !item.sockets && !item.gemPower && QUALITY_ORDER.indexOf(item.quality)<3;
}
export function recycle(pack:EquipmentItem[],selected:EquipmentItem[]) {
  const chosen=new Set(selected);
  let stones=0;
  for(let i=pack.length-1;i>=0;i--) {
    if(chosen.has(pack[i])&&recyclable(pack[i]))stones+=salvageValue(pack.splice(i,1)[0]);
  }
  return stones;
}
