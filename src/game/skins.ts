// Character Skin Transmog System (角色皮肤幻化系统 · 复用多套暗黑风格建模与实时光环染色)
import type { HeroClassId, HeroState } from './types';
import type { Progress } from './world/progression';

export interface HeroSkinDef {
  id: string;
  classId: HeroClassId;
  name: string;
  title: string;
  tag: string;
  portrait: string;
  /** Optional CSS canvas filter applied once into cached offscreen tinted battle sprite (0 FPS overhead!) */
  spriteFilter?: string;
  accentColor: string;
  wingColor: string;
  auraColor: string;
  unlockCostMs: number;
  unlockText: string;
  /** Optional gameplay milestone that unlocks this skin for free! */
  milestone?: (hero: HeroState, progress: Progress) => boolean;
}

export const HERO_SKINS: HeroSkinDef[] = [
  // ==================== WARRIOR (4 Real Multi-Style Skins) ====================
  {
    id: 'warrior_default',
    classId: 'warrior',
    name: '圣殿狂战 · 暗金重铠',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_warrior.webp',
    accentColor: '#f59e0b',
    wingColor: '#fbbf24',
    auraColor: '#f59e0b',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'warrior_b',
    classId: 'warrior',
    name: '苍穹龙骑 · 曜银圣焰',
    title: '风格 B · 秘银天翔',
    tag: '史诗幻化',
    portrait: './assets/skins/warrior_b.webp',
    spriteFilter: 'hue-rotate(178deg) saturate(1.18) brightness(1.08) contrast(1.06)',
    accentColor: '#38bdf8',
    wingColor: '#bae6fd',
    auraColor: '#0ea5e9',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'warrior_c',
    classId: 'warrior',
    name: '深渊战魔 · 绯红魔铠',
    title: '风格 C · 血狱霸主',
    tag: '传说幻化',
    portrait: './assets/skins/warrior_c.webp',
    spriteFilter: 'hue-rotate(-28deg) saturate(1.42) contrast(1.12) brightness(0.96)',
    accentColor: '#f43f5e',
    wingColor: '#fb7185',
    auraColor: '#e11d48',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },
  {
    id: 'warrior_d',
    classId: 'warrior',
    name: '暗黑圣裁 · 紫曜帝铠',
    title: '风格 D · 圣域君王',
    tag: '神话幻化',
    portrait: './assets/skins/warrior_d.webp',
    spriteFilter: 'hue-rotate(-96deg) saturate(1.25) contrast(1.1) brightness(1.02)',
    accentColor: '#c084fc',
    wingColor: '#fde047',
    auraColor: '#a855f7',
    unlockCostMs: 280,
    unlockText: '战斗力 ≥ 90 或登塔 3 层免费解锁（或 280 魔石）',
    milestone: (h) => h.battlePower >= 90 || h.towerMaxFloor >= 3,
  },

  // ==================== MAGE (3 Real Multi-Style Skins) ====================
  {
    id: 'mage_default',
    classId: 'mage',
    name: '星穹魔导 · 蔚蓝星辉',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_mage.webp',
    accentColor: '#38bdf8',
    wingColor: '#60a5fa',
    auraColor: '#38bdf8',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'mage_b',
    classId: 'mage',
    name: '赤焰贤者 · 炽金法袍',
    title: '风格 B · 烈阳秘典',
    tag: '史诗幻化',
    portrait: './assets/skins/mage_b.webp',
    spriteFilter: 'hue-rotate(155deg) saturate(1.38) brightness(1.05)',
    accentColor: '#f97316',
    wingColor: '#fde047',
    auraColor: '#ea580c',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'mage_c',
    classId: 'mage',
    name: '虚空星灵 · 紫渊秘法',
    title: '风格 C · 暗界魔导',
    tag: '传说幻化',
    portrait: './assets/skins/mage_c.webp',
    spriteFilter: 'hue-rotate(68deg) saturate(1.32) contrast(1.08)',
    accentColor: '#c084fc',
    wingColor: '#a855f7',
    auraColor: '#9333ea',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },

  // ==================== VAMPIRE ====================
  {
    id: 'vampire_default',
    classId: 'vampire',
    name: '绯红伯爵 · 血月礼甲',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_vampire.webp',
    accentColor: '#f43f5e',
    wingColor: '#e11d48',
    auraColor: '#f43f5e',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'vampire_eclipse',
    classId: 'vampire',
    name: '蚀月幽爵 · 苍紫夜幕',
    title: '幻化 · 永夜月蚀',
    tag: '史诗幻化',
    portrait: './assets/skins/vampire_eclipse.webp',
    spriteFilter: 'hue-rotate(-55deg) saturate(1.25) contrast(1.08)',
    accentColor: '#c084fc',
    wingColor: '#a855f7',
    auraColor: '#9333ea',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'vampire_gilded',
    classId: 'vampire',
    name: '永夜血皇 · 曜金猩红',
    title: '幻化 · 皇室血裔',
    tag: '传说幻化',
    portrait: './assets/skins/vampire_gilded.webp',
    spriteFilter: 'hue-rotate(24deg) saturate(1.32) brightness(1.06)',
    accentColor: '#fbbf24',
    wingColor: '#f43f5e',
    auraColor: '#f59e0b',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },

  // ==================== ARCHER ====================
  {
    id: 'archer_default',
    classId: 'archer',
    name: '翡翠圣羽 · 森林游侠',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_archer.webp',
    accentColor: '#10b981',
    wingColor: '#34d399',
    auraColor: '#10b981',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'archer_frost',
    classId: 'archer',
    name: '霜月猎影 · 极光冰羽',
    title: '幻化 · 冰原精灵',
    tag: '史诗幻化',
    portrait: './assets/skins/archer_frost.webp',
    spriteFilter: 'hue-rotate(68deg) saturate(1.2) brightness(1.05)',
    accentColor: '#38bdf8',
    wingColor: '#7dd3fc',
    auraColor: '#0ea5e9',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'archer_solar',
    classId: 'archer',
    name: '逐日神射 · 炽金星羽',
    title: '幻化 · 圣光狩猎',
    tag: '传说幻化',
    portrait: './assets/skins/archer_solar.webp',
    spriteFilter: 'hue-rotate(-82deg) saturate(1.32) brightness(1.08)',
    accentColor: '#fbbf24',
    wingColor: '#fde047',
    auraColor: '#f59e0b',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },

  // ==================== GUNNER ====================
  {
    id: 'gunner_default',
    classId: 'gunner',
    name: '秘法猎魔 · 紫金双枪',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_gunner.webp',
    accentColor: '#a855f7',
    wingColor: '#c084fc',
    auraColor: '#a855f7',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'gunner_crimson',
    classId: 'gunner',
    name: '炼狱枪皇 · 熔炎重火',
    title: '幻化 · 灰烬枪火',
    tag: '史诗幻化',
    portrait: './assets/skins/gunner_crimson.webp',
    spriteFilter: 'hue-rotate(74deg) saturate(1.35) contrast(1.08)',
    accentColor: '#fb923c',
    wingColor: '#ef4444',
    auraColor: '#f97316',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'gunner_cyber',
    classId: 'gunner',
    name: '星核特工 · 冰蓝磁轨',
    title: '幻化 · 蓝焰秘导',
    tag: '传说幻化',
    portrait: './assets/skins/gunner_cyber.webp',
    spriteFilter: 'hue-rotate(-78deg) saturate(1.26) brightness(1.06)',
    accentColor: '#38bdf8',
    wingColor: '#67e8f9',
    auraColor: '#0284c7',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },

  // ==================== NECROMANCER ====================
  {
    id: 'necro_default',
    classId: 'necromancer',
    name: '冥渊唤魔 · 幽绿骨冠',
    title: '风格 A · 经典原皮',
    tag: '默认',
    portrait: './assets/hero_necromancer.webp',
    accentColor: '#2dd4bf',
    wingColor: '#a855f7',
    auraColor: '#14b8a6',
    unlockCostMs: 0,
    unlockText: '创角默认解锁',
  },
  {
    id: 'necro_frost',
    classId: 'necromancer',
    name: '凛冬巫妖 · 霜魂法袍',
    title: '幻化 · 极寒亡灵',
    tag: '史诗幻化',
    portrait: './assets/skins/necro_frost.webp',
    spriteFilter: 'hue-rotate(38deg) saturate(1.25) brightness(1.08)',
    accentColor: '#38bdf8',
    wingColor: '#bae6fd',
    auraColor: '#0ea5e9',
    unlockCostMs: 120,
    unlockText: '达到 Lv.15 免费解锁（或 120 魔石提前解锁）',
    milestone: (h) => h.level >= 15,
  },
  {
    id: 'necro_crimson',
    classId: 'necromancer',
    name: '血骨君王 · 绯红冥火',
    title: '幻化 · 猩红骨狱',
    tag: '传说幻化',
    portrait: './assets/skins/necro_crimson.webp',
    spriteFilter: 'hue-rotate(-150deg) saturate(1.38) contrast(1.08)',
    accentColor: '#f43f5e',
    wingColor: '#fbbf24',
    auraColor: '#e11d48',
    unlockCostMs: 200,
    unlockText: '击杀 1 次世界 BOSS 免费解锁（或 200 魔石）',
    milestone: (h) => h.bossKills >= 1,
  },
];

export const SKIN_BY_ID: Record<string, HeroSkinDef> = Object.fromEntries(HERO_SKINS.map((s) => [s.id, s]));

export function getClassSkins(classId: HeroClassId): HeroSkinDef[] {
  return HERO_SKINS.filter((s) => s.classId === classId);
}

export function getDefaultSkin(classId: HeroClassId): HeroSkinDef {
  return getClassSkins(classId)[0] || HERO_SKINS[0];
}

export function getActiveSkin(classId: HeroClassId, skinId?: string): HeroSkinDef {
  if (skinId && SKIN_BY_ID[skinId] && SKIN_BY_ID[skinId].classId === classId) {
    return SKIN_BY_ID[skinId];
  }
  return getDefaultSkin(classId);
}

export function isSkinUnlocked(
  skin: HeroSkinDef,
  hero: HeroState,
  progress: Progress,
  purchasedIds?: string[]
): boolean {
  if (skin.unlockCostMs <= 0) return true;
  if (purchasedIds?.includes(skin.id)) return true;
  return skin.milestone ? skin.milestone(hero, progress) : false;
}
