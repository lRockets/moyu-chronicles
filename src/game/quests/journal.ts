import { EUDEMON_SPECIES, ITEM_CATALOG } from '../data';
import { getDefaultSkin, SKIN_BY_ID } from '../skins';
import type { EquipmentItem, Eudemon, HeroClassId, HeroState, LoadoutPreset } from '../types';
import type { MoyuGameEngine as Engine } from '../gameEngine';
import { gearScore, salvageValue, swapGear } from '../equipment/drops';

export const defaults = {
  warrior3d:false, simple:false, numbers:true, shake:true, adaptive:true, economy:false, strategy:0,
  hp: 48, mp: 30, radius: 2400, minQuality: 0, hideLow: false, order: '321',
  quality: 2, fps: 60, effects: 100, pause: true, monitor: false, stats: true,
  scale: 100, opacity: 100, insetX: 0, insetY: 0, stickX: 0, stickY: 0,
};
export type Preferences = typeof defaults;
export const ranges: Partial<Record<keyof Preferences, number[]>> = {
  strategy:[0,3], hp: [0, 95], mp: [0, 95], radius: [200, 2400], minQuality: [0, 4], quality: [0, 2],
  effects: [0, 100], scale: [75, 120], opacity: [35, 100], insetX: [0, 80], insetY: [0, 80],
  stickX: [0, 80], stickY: [0, 80],
};
export const activities = [
  ['kills', '击败怪物', 20], ['hatchedCount', '孵化幻兽', 1],
  ['evolvedCount', '完成幻化', 1], ['bossKills', '击杀世界 BOSS', 1],
] as const;
export const medals = [
  ['bossKills', 1, '初斩魔王'], ['maxCombo', 30, '疾风连刃'], ['battlePower', 100, '百战勇士'],
  ['towerMaxFloor', 5, '登塔先锋'], ['kills', 500, '荒野猎手'], ['hatchedCount', 10, '驭兽师'],
] as const;
export const gifts = ['magic_soul_stone','egg_spirit_o','soul_stone','lucky_clover','bp_gem','egg_spirit_xo','egg_miracle_dragon'];
export const branches: Record<HeroClassId, string[]> = {
  warrior: ['狂刃', '铁壁', '疾斩'],
  mage: ['雷霆', '冰甲', '星流'],
  vampire: ['血怒', '血盾', '瞬影'],
  archer: ['鹰眼', '灵佑', '御风'],
  gunner: ['火控', '护甲', '装填'],
  necromancer: ['冥火', '骨甲', '唤魂'],
};
export const events = ['深渊入侵', '双倍掉落', '神秘商人'];
export const eventId = (now = Date.now()) => Math.floor(now / 600000);
export const dayId = (date = new Date()) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
export const points = (hero: HeroState) => Math.min(15, 3 + Math.floor(Math.max(0, hero.level - 10) / 3));
export const routes = [
  { name: '古林巡逻', minutes: 5, item: 'magic_soul_stone', gold: 600 },
  { name: '龙骨矿坑', minutes: 30, item: 'bp_gem', gold: 3000 },
  { name: '遗迹深处', minutes: 120, item: 'egg_spirit_xo', gold: 12000 },
];
function daily(hero: HeroState) {
  return { day: dayId(), start: activities.map(([key]) => hero[key]), claimed: [] as number[], chest: false };
}
export const GUIDE_DISMISSED_KEY = 'moyu_guide_dismissed_v1';
export function isGuideDismissed() {
  try { return globalThis.localStorage?.getItem(GUIDE_DISMISSED_KEY) === '1'; } catch { return false; }
}
export function markGuideDismissed() {
  try { globalThis.localStorage?.setItem(GUIDE_DISMISSED_KEY, '1'); } catch { /* ignore */ }
}

export function createJournal(hero: HeroState, pets: Eudemon[]) {
  return {
    daily: daily(hero), signDay: -1, streak: 0, titles: [] as number[], title: -1,
    known: [...new Set(pets.map(p => p.speciesId))], talents: [0, 0, 0], gear: [] as EquipmentItem[],
    mission: null as null | { pet: string; route: number; ready: number },
    merchant: -1, invasion: -1, guide: isGuideDismissed() ? 5 : 0, settings: { ...defaults },
    skinId: getDefaultSkin(hero.classId).id as string | undefined,
    unlockedSkins: [] as string[] | undefined,
    presets: undefined as Array<LoadoutPreset | null> | undefined,
    blackMarketDay: undefined as number | undefined,
    blackMarketSoulBuys: undefined as number | undefined,
    blackMarketGemBuys: undefined as number | undefined,
    blackMarketPity: undefined as number | undefined,
  };
}
export type Journal = ReturnType<typeof createJournal>;
export function refreshDay(j: Journal, hero: HeroState) {
  if (j.daily.day !== dayId()) j.daily = daily(hero);
}
export function hints(e: Engine) {
  const j = e.journal;
  const tasks = j.signDay < dayId() || activities.some(([key,, n], i) =>
    !j.daily.claimed.includes(i) && e.hero[key] - j.daily.start[i] >= n) ||
    (!j.daily.chest && j.daily.claimed.length === 4);
  const badges = medals.some(([key, n], i) => e.hero[key] >= n && !j.titles.includes(i));
  const gear = e.progress.reserve.length>0 || j.gear.some(item =>
    !item.locked && !e.hero.equipment[item.slot].locked && gearScore(item)>gearScore(e.hero.equipment[item.slot]));
  const mission = !!j.mission && j.mission.ready <= Date.now();
  const ready = e.hatchSlots.some(h => h.startedAt + h.durationMs <= Date.now());
  const forge = e.getItemCount('magic_soul_stone') > 0 && Object.values(e.hero.equipment).some(q => !q.locked && q.soulLevel < 12);
  const talent = points(e.hero) > j.talents.reduce((a,b)=>a+b,0);
  return { tasks, badges, gear, mission, ready, forge, talent };
}

export type Action = 'sign'|'task'|'chest'|'medal'|'title'|'talent'|'reset'|'equip'|'best'|
  'salvage'|'send'|'return'|'buy'|'invade'|'guide'|'home';
export function act(e: Engine, action: Action, i = 0, petId = ''): string {
  const j = e.journal, h = e.hero, d = dayId();
  refreshDay(j, h);
  const t = j.daily;
  let message = '已完成';
  const give = (item: string, count = 1) => {
    e.addItemToBag(item, count);
    message = `获得 ${ITEM_CATALOG[item].name} ×${count}`;
  };
  switch (action) {
    case 'sign': {
      if (j.signDay >= d) return '今天已经签到';
      j.streak = j.signDay === d - 1 ? j.streak % 7 + 1 : 1;
      j.signDay = d;
      give(gifts[j.streak - 1]);
      break;
    }
    case 'task': {
      const task = activities[i];
      if (!task || t.claimed.includes(i) || h[task[0]] - t.start[i] < task[2]) return '暂不可领';
      t.claimed.push(i);
      h.magicStones += 30;
      message = '活跃度 +25 · 魔石 +30';
      break;
    }
    case 'chest':
      if (t.chest || t.claimed.length !== 4) return '活跃度不足或已领取';
      t.chest = true;
      give('egg_spirit_xo');
      break;
    case 'medal': {
      const reward = medals[i];
      if (!reward || j.titles.includes(i) || h[reward[0]] < reward[1]) return '暂不可领';
      j.titles.push(i);
      h.magicStones += 80;
      j.title = i;
      message = `解锁「${reward[2]}」· 魔石 +80`;
      break;
    }
    case 'title':
      if (!j.titles.includes(i)) return '称号未解锁';
      j.title = j.title === i ? -1 : i;
      break;
    case 'talent':
      if (j.talents[i] === undefined || j.talents[i] >= 5 || j.talents.reduce((a,b) => a+b) >= points(h)) return '天赋点不足或分支已满';
      j.talents[i]++;
      break;
    case 'reset': j.talents = [0,0,0]; break;
    case 'equip':
      if(j.gear[i]?.locked||h.equipment[j.gear[i]?.slot]?.locked)return '请先解锁装备';
      if (!swapGear(h.equipment, j.gear, i)) return '装备不存在';
      break;
    case 'best': {
      let count = 0;
      j.gear.forEach((item, idx) => {
        if (!item.locked && !h.equipment[item.slot].locked && gearScore(item) > gearScore(h.equipment[item.slot])) {
          swapGear(h.equipment, j.gear, idx);
          count++;
        }
      });
      message = count ? '已按评分穿戴，原装备保留在仓库' : '当前已是各部位最高评分';
      break;
    }
    case 'salvage': {
      const item = j.gear[i];
      if (!item) return '装备不存在';
      if (item.locked) return '装备已锁定';
      give('magic_soul_stone', salvageValue(item));
      j.gear.splice(i, 1);
      break;
    }
    case 'send': {
      const pet = e.eudemons.find(p => p.id === petId);
      if (j.mission || !routes[i] || !pet || pet.isDead || pet.state !== 'rest' || h.mountedPetId === petId) return '请选择空闲幻兽';
      j.mission = { pet: pet.id, route: i, ready: Date.now() + routes[i].minutes * 60000 };
      message = `${pet.name} 已出发`;
      break;
    }
    case 'return': {
      if (!j.mission || j.mission.ready > Date.now()) return '远征尚未完成';
      const route = routes[j.mission.route];
      const pet = e.eudemons.find(p => p.id === j.mission?.pet);
      give(route.item, 1 + Math.floor((pet?.stars ?? 0) / 10));
      h.gold += route.gold;
      message += ` · 金币 +${route.gold}`;
      j.mission = null;
      break;
    }
    case 'buy':
      if (eventId() % 3 !== 2 || j.merchant === eventId() || h.gold < 1200) return '不在营业时间、已购或金币不足';
      j.merchant = eventId();
      h.gold -= 1200;
      give('egg_spirit_xo');
      break;
    case 'invade':
      if (eventId() % 3 !== 0 || j.invasion === eventId()) return '本轮入侵不可重复挑战';
      if (!e.startInvasion()) return '本关已触发过入侵，通关重开后可再挑战';
      j.invasion = eventId();
      message = '前往树心城外，击败入侵精英';
      break;
    case 'guide':
      j.guide = i;
      if (i >= 5) markGuideDismissed();
      break;
    case 'home': e.autoBattle = false; e.enterMap('cronus'); return '已回城';
  }
  if (['talent', 'reset', 'best', 'equip'].includes(action)) e.recalcHeroStats();
  e.saveGame();
  e.emitUiSnapshot(true);
  return message;
}

const number = (x: number) => Number.isSafeInteger(x) && x >= 0;
function indices(a: number[], max: number) {
  return Array.isArray(a) && new Set(a).size === a.length && a.every(i => number(i) && i < max);
}
export function validJournal(j: Journal, h: HeroState, pets: Eudemon[], validItem: (eq: EquipmentItem) => boolean) {
  if(!j.settings || typeof j.settings!=='object' || Array.isArray(j.settings))return false;
  j.settings={...defaults,...j.settings};
  const s = j.settings;
  return number(j.daily.day) && Array.isArray(j.daily.start) && j.daily.start.length === 4 &&
    j.daily.start.every(number) && indices(j.daily.claimed, 4) && typeof j.daily.chest === 'boolean' &&
    [j.signDay,j.merchant,j.invasion].every(n => Number.isSafeInteger(n) && n >= -1) &&
    number(j.streak) && j.streak <= 7 && indices(j.titles, medals.length) &&
    (j.title === -1 || j.titles.includes(j.title)) && number(j.guide) && j.guide <= 5 &&
    Array.isArray(j.known) && new Set(j.known).size === j.known.length &&
    j.known.every(id => typeof id === 'string' && Object.hasOwn(EUDEMON_SPECIES,id)) &&
    Array.isArray(j.talents) && j.talents.length === 3 && j.talents.every(n => number(n) && n <= 5) &&
    j.talents.reduce((a,b) => a+b) <= points(h) &&
    Array.isArray(j.gear) && j.gear.length <= 60 && j.gear.every(validItem) &&
    (j.mission === null || (number(j.mission.ready) && number(j.mission.route) && !!routes[j.mission.route] &&
      pets.some(p => p.id === j.mission?.pet && p.state === 'rest'))) &&
    (j.skinId === undefined || (typeof j.skinId === 'string' && Object.hasOwn(SKIN_BY_ID, j.skinId))) &&
    (j.unlockedSkins === undefined || (Array.isArray(j.unlockedSkins) && new Set(j.unlockedSkins).size === j.unlockedSkins.length && j.unlockedSkins.every(id => typeof id === 'string' && Object.hasOwn(SKIN_BY_ID, id)))) &&
    (j.blackMarketDay === undefined || (Number.isSafeInteger(j.blackMarketDay) && j.blackMarketDay >= -1)) &&
    (j.blackMarketSoulBuys === undefined || (number(j.blackMarketSoulBuys) && j.blackMarketSoulBuys <= 3)) &&
    (j.blackMarketGemBuys === undefined || (number(j.blackMarketGemBuys) && j.blackMarketGemBuys <= 1)) &&
    (j.blackMarketPity === undefined || (number(j.blackMarketPity) && j.blackMarketPity <= 5)) &&
    (j.presets === undefined || (Array.isArray(j.presets) && j.presets.length <= 2 && j.presets.every(pr =>
      pr === null || (
        typeof pr === 'object' && typeof pr.name === 'string' && pr.name.length > 0 && pr.name.length <= 24 &&
        Array.isArray(pr.talents) && pr.talents.length === 3 && pr.talents.every(n => number(n) && n <= 5) &&
        pr.itemUids && typeof pr.itemUids === 'object' && !Array.isArray(pr.itemUids) &&
        Object.values(pr.itemUids).every(u => typeof u === 'string' && u.length > 0 && u.length <= 48)
      )
    ))) &&
    Object.keys(defaults).every(k => {
      const key = k as keyof Preferences, value = s[key];
      if (key === 'fps') return value === 30 || value === 60;
      if (key === 'order') return typeof value === 'string' && /^[123]{3}$/.test(value) && new Set(value).size === 3;
      const range = ranges[key];
      return range ? typeof value === 'number' && number(value) && value >= range[0] && value <= range[1] :
        typeof value === 'boolean';
    });
}
