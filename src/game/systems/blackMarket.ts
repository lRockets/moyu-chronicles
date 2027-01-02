import { sound } from '../audio';
import { createStarterEquipment, QUALITY_META, QUALITY_ORDER, rollEquipmentAffix } from '../data';
import { getMapThemeSet } from '../equipment/sets';
import { rollUniqueEffect, supportsUniqueEffect, UNIQUE_EFFECTS } from '../equipment/uniques';
import type { Journal } from '../quests/journal';
import type { ChatMessage, EquipmentItem, EquipSlot, HeroState, MapId } from '../types';
import { clockDay, type Progress } from '../world/progression';

export interface MarketContext {
  hero: HeroState;
  mapId: MapId;
  death: unknown;
  journal: Journal;
  progress: Progress;
  nextId: () => number;
  getItemCount: (itemId: string) => number;
  consumeItemFromBag: (itemId: string, count: number) => boolean;
  addItemToBag: (itemId: string, count: number) => void;
  recalcHeroStats: () => void;
  pushChat: (channel: ChatMessage['channel'], text: string) => void;
  saveGame: () => boolean;
  emitUiSnapshot: (force?: boolean) => void;
}

function ensureItemUid(ctx: MarketContext, eq: EquipmentItem): string {
  if (!eq.uid) {
    eq.uid = `eq_${Date.now().toString(36)}_${ctx.nextId().toString(36)}`;
  }
  return eq.uid;
}

export function savePreset(ctx: MarketContext, idx: 0 | 1, customName?: string): { ok: boolean; message: string } {
  const presets = [...(ctx.journal.presets || [null, null])];
  while (presets.length < 2) presets.push(null);
  const defaultName = idx === 0 ? '方案一 · 清图速刷' : '方案二 · BOSS攻坚';
  const itemUids: Partial<Record<EquipSlot, string>> = {};
  for (const [slot, eq] of Object.entries(ctx.hero.equipment) as Array<[EquipSlot, EquipmentItem]>) {
    itemUids[slot] = ensureItemUid(ctx, eq);
  }
  presets[idx] = {
    name: (customName || presets[idx]?.name || defaultName).slice(0, 24),
    itemUids,
    talents: [...ctx.journal.talents],
  };
  ctx.journal.presets = presets;
  sound.playFuse();
  ctx.saveGame();
  ctx.emitUiSnapshot(true);
  return { ok: true, message: `已保存【${presets[idx]!.name}】（6 件装备与天赋分配）` };
}

export function applyPreset(ctx: MarketContext, idx: 0 | 1): { ok: boolean; message: string } {
  const preset = ctx.journal.presets?.[idx];
  if (!preset) {
    sound.playError();
    return { ok: false, message: '该预设槽尚未保存配装方案' };
  }
  let swapped = 0;
  let missing = 0;
  for (const [slot, targetUid] of Object.entries(preset.itemUids) as Array<[EquipSlot, string]>) {
    if (!targetUid) continue;
    if (ctx.hero.equipment[slot]?.uid === targetUid) continue;
    const gearIdx = ctx.journal.gear.findIndex((it) => it.uid === targetUid && it.slot === slot);
    if (gearIdx >= 0) {
      const nextItem = ctx.journal.gear[gearIdx];
      ctx.journal.gear[gearIdx] = ctx.hero.equipment[slot];
      ctx.hero.equipment[slot] = nextItem;
      swapped++;
      continue;
    }
    const resIdx = ctx.progress.reserve.findIndex((it) => it.uid === targetUid && it.slot === slot);
    if (resIdx >= 0) {
      const nextItem = ctx.progress.reserve[resIdx];
      ctx.progress.reserve[resIdx] = ctx.hero.equipment[slot];
      ctx.hero.equipment[slot] = nextItem;
      swapped++;
      continue;
    }
    missing++;
  }
  const maxPts = Math.min(15, 3 + Math.floor(Math.max(0, ctx.hero.level - 10) / 3));
  if (preset.talents.reduce((a, b) => a + b, 0) <= maxPts) {
    ctx.journal.talents = [...preset.talents];
  }
  ctx.recalcHeroStats();
  sound.playEvolutionSuccess();
  ctx.saveGame();
  ctx.emitUiSnapshot(true);
  return {
    ok: true,
    message: `已切换至【${preset.name}】（替换 ${swapped} 件${missing ? `，${missing} 件已分解跳过` : ''}）`,
  };
}

export function batchOpenGearBoxes(ctx: MarketContext): { ok: boolean; message: string; opened: number } {
  if (ctx.death) return { ok: false, message: '请先复活', opened: 0 };
  const total = ctx.getItemCount('gear_box');
  if (total <= 0) {
    sound.playError();
    return { ok: false, message: '背包中没有【神装秘匣】', opened: 0 };
  }
  let opened = 0;
  let upgradedCount = 0;
  let uniqueAwakened = 0;
  for (let i = 0; i < total; i++) {
    const slots = Object.keys(ctx.hero.equipment) as EquipSlot[];
    const upgradable = slots.filter((s) => {
      const eq = ctx.hero.equipment[s];
      return !eq.locked && (eq.quality !== 'divine' || eq.soulLevel < 12);
    });
    if (!upgradable.length) break;
    ctx.consumeItemFromBag('gear_box', 1);
    const pick = upgradable[Math.floor(Math.random() * upgradable.length)];
    const eq = { ...ctx.hero.equipment[pick] };
    ctx.hero.equipment[pick] = eq;
    const qIdx = QUALITY_ORDER.indexOf(eq.quality);
    if (qIdx < QUALITY_ORDER.length - 1) eq.quality = QUALITY_ORDER[qIdx + 1];
    if (supportsUniqueEffect(eq.quality) && !eq.uniqueEffect) {
      eq.uniqueEffect = rollUniqueEffect(pick);
      uniqueAwakened++;
    }
    eq.soulLevel = Math.min(12, eq.soulLevel + (Math.random() < 0.5 ? 2 : 1));
    opened++;
    upgradedCount++;
  }
  if (!opened) {
    sound.playError();
    return { ok: false, message: '当前装备均已锁定或满级，无法继续开匣', opened: 0 };
  }
  ctx.recalcHeroStats();
  sound.playEvolutionSuccess();
  const msg = `批量开启 ${opened} 个神装秘匣：强化晋升 ${upgradedCount} 次${uniqueAwakened ? `，觉醒 ${uniqueAwakened} 条唯一机制特效！` : '！'}`;
  ctx.pushChat('loot', `【批量开匣】${msg}`);
  ctx.saveGame();
  ctx.emitUiSnapshot(true);
  return { ok: true, message: msg, opened };
}

export function readBlackMarketStatus(journal: Journal) {
  const today = clockDay();
  const sameDay = journal.blackMarketDay === today;
  return {
    soulRemain: 3 - (sameDay ? journal.blackMarketSoulBuys || 0 : 0),
    gemRemain: 1 - (sameDay ? journal.blackMarketGemBuys || 0 : 0),
    pity: journal.blackMarketPity || 0,
  };
}

export function gambleMarketGear(ctx: MarketContext, slot: EquipSlot): { ok: boolean; message: string; item?: EquipmentItem } {
  if (ctx.death) return { ok: false, message: '请先复活' };
  const cost = 6000;
  if (ctx.hero.gold < cost) {
    sound.playError();
    return { ok: false, message: `金币不足！黑市盲盒赌装需 ${cost.toLocaleString()} 金币` };
  }
  ctx.hero.gold -= cost;
  const pity = ctx.journal.blackMarketPity || 0;
  const r = Math.random();
  const rank = pity >= 4 ? (r < 0.35 ? 4 : 3) : r < 0.12 ? 4 : r < 0.5 ? 3 : 2;
  ctx.journal.blackMarketPity = rank >= 3 ? 0 : pity + 1;

  const starter = createStarterEquipment(ctx.hero.classId)[slot];
  const scale = 0.96 + Math.random() * 0.32 + rank * 0.1;
  const item: EquipmentItem = {
    ...starter,
    uid: `bm_${Date.now().toString(36)}_${ctx.nextId().toString(36)}`,
    level: Math.min(120, Math.max(10, ctx.hero.level + 2)),
    name: (rank === 4 ? '黑市永夜' : rank === 3 ? '黑市黎明' : '黑市星火') + '·' + starter.name,
    quality: QUALITY_ORDER[rank],
    soulLevel: rank === 4 ? 3 : rank === 3 ? 1 : 0,
    baseAtk: Math.round(starter.baseAtk * scale),
    baseDef: Math.round(starter.baseDef * scale),
    baseHp: Math.round(starter.baseHp * scale),
    affix: rollEquipmentAffix(),
    uniqueEffect: rank >= 3 ? rollUniqueEffect(slot) : undefined,
    setId: getMapThemeSet(ctx.mapId === 'cronus' ? undefined : ctx.mapId),
  };
  const dest = ctx.journal.gear.length < 60 ? ctx.journal.gear : ctx.progress.reserve;
  dest.push(item);
  sound.playLootDrop(item.quality);
  const uTag = item.uniqueEffect ? ` · ${UNIQUE_EFFECTS[item.uniqueEffect].badge}${UNIQUE_EFFECTS[item.uniqueEffect].name}` : '';
  const msg = `黑市开出【${QUALITY_META[item.quality].label}】${item.name}${uTag}（已放入${dest === ctx.journal.gear ? '装备仓库' : '临时仓'}）`;
  ctx.pushChat('loot', `【神秘黑市】${msg}`);
  ctx.saveGame();
  ctx.emitUiSnapshot(true);
  return { ok: true, message: msg, item };
}

export function buyMarketItem(ctx: MarketContext, kind: 'soul_stone' | 'bp_gem'): { ok: boolean; message: string } {
  if (ctx.death) return { ok: false, message: '请先复活' };
  const today = clockDay();
  if (ctx.journal.blackMarketDay !== today) {
    ctx.journal.blackMarketDay = today;
    ctx.journal.blackMarketSoulBuys = 0;
    ctx.journal.blackMarketGemBuys = 0;
  }
  if (kind === 'soul_stone') {
    const bought = ctx.journal.blackMarketSoulBuys || 0;
    if (bought >= 3) {
      sound.playError();
      return { ok: false, message: '今日黑市灵魂晶石已售罄（明日零点补货）' };
    }
    if (ctx.hero.gold < 8000) {
      sound.playError();
      return { ok: false, message: '金币不足！需 8,000 金币' };
    }
    ctx.hero.gold -= 8000;
    ctx.journal.blackMarketSoulBuys = bought + 1;
    ctx.addItemToBag('soul_stone', 1);
    sound.playLootDrop('elite');
    ctx.saveGame();
    ctx.emitUiSnapshot(true);
    return { ok: true, message: `购得【灵魂晶石】×1（今日剩余 ${3 - ctx.journal.blackMarketSoulBuys}/3）` };
  }
  const boughtGem = ctx.journal.blackMarketGemBuys || 0;
  if (boughtGem >= 1) {
    sound.playError();
    return { ok: false, message: '今日黑市战力宝石已售罄（明日零点补货）' };
  }
  if (ctx.hero.gold < 18000) {
    sound.playError();
    return { ok: false, message: '金币不足！需 18,000 金币' };
  }
  ctx.hero.gold -= 18000;
  ctx.journal.blackMarketGemBuys = 1;
  ctx.addItemToBag('bp_gem', 1);
  sound.playLootDrop('divine');
  ctx.saveGame();
  ctx.emitUiSnapshot(true);
  return { ok: true, message: '购得【高级战斗力宝石】×1！' };
}
