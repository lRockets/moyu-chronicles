// Unique Legendary & Mythic Equipment Passive Mechanics (精品/极品神器唯一特效)
import type { EquipSlot, EquipmentItem, ItemQuality } from '../types';

export type EquipUniqueId =
  | 'chain_thunder'
  | 'executioner_edge'
  | 'immortal_aegis'
  | 'thorn_nova'
  | 'blood_frenzy'
  | 'soul_harvest'
  | 'xp_overdrive'
  | 'crit_echo'
  | 'pet_resonance'
  | 'arcane_surge'
  | 'phantom_stride'
  | 'warpath_momentum';

export interface EquipUniqueDef {
  id: EquipUniqueId;
  slot: EquipSlot;
  name: string;
  badge: string;
  color: string;
  shortDesc: string;
  description: string;
  divineBonusDesc: string;
}

export const UNIQUE_EFFECTS: Record<EquipUniqueId, EquipUniqueDef> = {
  // ---- WEAPON (主手神器) ----
  chain_thunder: {
    id: 'chain_thunder',
    slot: 'weapon',
    name: '雷神之怒',
    badge: '⚡ 雷链',
    color: '#38bdf8',
    shortDesc: '暴击释放 2 跳连锁闪电',
    description: '普攻或技能暴击时释放一道连锁雷电弹跳至 2 名附近敌怪，造成 65% 攻击力伤害（冷却 1.8 秒）。',
    divineBonusDesc: '极品神器强化：弹跳增至 3 名敌人，伤害提升至 88%。',
  },
  executioner_edge: {
    id: 'executioner_edge',
    slot: 'weapon',
    name: '斩首者锋刃',
    badge: '⚔ 斩杀',
    color: '#f43f5e',
    shortDesc: '残血目标 +38% 斩杀伤',
    description: '对生命低于 35% 的敌人造成 +38% 斩杀伤害，击杀时额外恢复 6% 最大生命。',
    divineBonusDesc: '极品神器强化：斩杀线提升至 42% 血量，斩杀增伤 +52%。',
  },

  // ---- ARMOR (胸甲战袍) ----
  immortal_aegis: {
    id: 'immortal_aegis',
    slot: 'armor',
    name: '不灭圣盾',
    badge: '🛡 圣盾',
    color: '#fde047',
    shortDesc: '低血自动触发 28% 生命护盾',
    description: '生命跌破 32% 时自动触发相当于最大生命 28% 的圣光护盾并震退周围敌人（冷却 22 秒）。',
    divineBonusDesc: '极品神器强化：护盾值提升至 38% 最大生命，冷却降至 18 秒。',
  },
  thorn_nova: {
    id: 'thorn_nova',
    slot: 'armor',
    name: '荆棘灾焰甲',
    badge: '🔥 反震',
    color: '#fb923c',
    shortDesc: '受击引爆周围暗焰反震波',
    description: '受到伤害时释放一圈 145px 暗焰反震波，对周围敌怪造成 125% 攻防混合伤害（冷却 3.2 秒）。',
    divineBonusDesc: '极品神器强化：反震倍率提升至 170% 且附加灼烧暴击。',
  },

  // ---- HELMET (头盔王冠) ----
  blood_frenzy: {
    id: 'blood_frenzy',
    slot: 'helmet',
    name: '狂战嗜血冠',
    badge: '🩸 狂热',
    color: '#ef4444',
    shortDesc: '15 连击以上暴击 +14% 伤害 +12%',
    description: '连击数达到 15 层以上时进入嗜血狂热：暴击率 +14%、最终伤害 +12%。',
    divineBonusDesc: '极品神器强化：连击门槛降至 10 层，暴击 +18%、最终伤害 +18%。',
  },
  soul_harvest: {
    id: 'soul_harvest',
    slot: 'helmet',
    name: '噬魂贤者冕',
    badge: '💀 噬魂',
    color: '#2dd4bf',
    shortDesc: '击杀回蓝 12% 并缩减冷却 0.6s',
    description: '每击杀一名敌人立即恢复 12% 魔力，并使所有常规技能剩余冷却缩短 0.6 秒。',
    divineBonusDesc: '极品神器强化：回蓝增至 16%，冷却缩减提升至 0.9 秒。',
  },

  // ---- NECKLACE (圣徽项链) ----
  xp_overdrive: {
    id: 'xp_overdrive',
    slot: 'necklace',
    name: '星辉充能链',
    badge: '✦ 充能',
    color: '#fbbf24',
    shortDesc: 'XP 怒气获取 +45% · 觉醒 +3s',
    description: '攻击与击杀获得的 XP 怒气效率 +45%，XP 觉醒持续时间额外延长 3 秒。',
    divineBonusDesc: '极品神器强化：XP 充能效率 +65%，觉醒持续延长 5 秒。',
  },
  crit_echo: {
    id: 'crit_echo',
    slot: 'necklace',
    name: '回响魔核链',
    badge: '💫 余震',
    color: '#c084fc',
    shortDesc: '技能暴击触发星辉范围余震',
    description: '技能暴击时在目标脚下引爆一次 115px 星辉余震，造成 62% 攻击范围伤害（冷却 1.6 秒）。',
    divineBonusDesc: '极品神器强化：余震范围 140px，伤害提升至 88%。',
  },

  // ---- BRACELET (秘法护腕) ----
  pet_resonance: {
    id: 'pet_resonance',
    slot: 'bracelet',
    name: '幻兽共鸣腕',
    badge: '🐉 共鸣',
    color: '#34d399',
    shortDesc: '幻兽与召唤军团伤害 +28% 暴击 +15%',
    description: '出征幻兽与死灵召唤军团伤害提升 28%、暴击率 +15%。',
    divineBonusDesc: '极品神器强化：幻兽与召唤军团伤害提升 42%、暴击率 +22%。',
  },
  arcane_surge: {
    id: 'arcane_surge',
    slot: 'bracelet',
    name: '秘法涌动腕',
    badge: '✨ 必暴',
    color: '#60a5fa',
    shortDesc: '施法后下次攻击必定暴击',
    description: '释放常规技能后 4 秒内下一次攻击必定暴击且附带 +18% 爆伤（冷却 5.5 秒）。',
    divineBonusDesc: '极品神器强化：冷却降至 3.8 秒，附带 +28% 爆伤。',
  },

  // ---- BOOTS (暗影战靴) ----
  phantom_stride: {
    id: 'phantom_stride',
    slot: 'boots',
    name: '幻影疾风靴',
    badge: '💨 幻步',
    color: '#38bdf8',
    shortDesc: '闪避冷却 -35% · 残影引爆',
    description: '闪避冲刺冷却缩短 35%，冲刺后在起点留下雷霜残影引爆 135px 敌人（160% 攻击伤害）。',
    divineBonusDesc: '极品神器强化：冷却缩短 45%，残影爆炸提升至 220% 攻击伤害。',
  },
  warpath_momentum: {
    id: 'warpath_momentum',
    slot: 'boots',
    name: '踏焰冲锋靴',
    badge: '🔥 踏焰',
    color: '#f97316',
    shortDesc: '移速 +14% · 奔袭首击烈焰冲击',
    description: '移速额外 +14%；持续移动 0.6 秒后下一次攻击附带 125px 烈焰冲击波（75% 范围伤，冷却 2.5 秒）。',
    divineBonusDesc: '极品神器强化：移速 +20%，烈焰冲击波伤害提升至 110%。',
  },
};

export const SLOT_UNIQUE_POOL: Record<EquipSlot, EquipUniqueId[]> = {
  weapon: ['chain_thunder', 'executioner_edge'],
  armor: ['immortal_aegis', 'thorn_nova'],
  helmet: ['blood_frenzy', 'soul_harvest'],
  necklace: ['xp_overdrive', 'crit_echo'],
  bracelet: ['pet_resonance', 'arcane_surge'],
  boots: ['phantom_stride', 'warpath_momentum'],
};

export function supportsUniqueEffect(quality: ItemQuality): boolean {
  return quality === 'elite' || quality === 'divine';
}

export function isValidUniqueId(id: unknown): id is EquipUniqueId {
  return typeof id === 'string' && Object.hasOwn(UNIQUE_EFFECTS, id);
}

export function rollUniqueEffect(slot: EquipSlot, exclude?: EquipUniqueId): EquipUniqueId {
  const pool = SLOT_UNIQUE_POOL[slot];
  if (exclude && pool.length > 1) {
    const others = pool.filter((id) => id !== exclude);
    return others[Math.floor(Math.random() * others.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getActiveUniques(
  equipment: Record<EquipSlot, EquipmentItem>
): Partial<Record<EquipUniqueId, { def: EquipUniqueDef; divine: boolean; item: EquipmentItem }>> {
  const out: Partial<Record<EquipUniqueId, { def: EquipUniqueDef; divine: boolean; item: EquipmentItem }>> = {};
  for (const eq of Object.values(equipment)) {
    if (!eq.uniqueEffect || !supportsUniqueEffect(eq.quality)) continue;
    const def = UNIQUE_EFFECTS[eq.uniqueEffect];
    if (!def) continue;
    out[eq.uniqueEffect] = {
      def,
      divine: eq.quality === 'divine',
      item: eq,
    };
  }
  return out;
}
