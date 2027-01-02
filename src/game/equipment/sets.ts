import type { EquipmentItem, EquipmentSetId, EquipSlot, MapId } from '../types';

export interface EquipmentSetDef {
  id: EquipmentSetId;
  name: string;
  shortTag: string;
  icon: string;
  color: string;
  bonuses: {
    2: string;
    4: string;
    6: string;
  };
}

export const EQUIPMENT_SET_IDS: EquipmentSetId[] = [
  'inferno',
  'frost_dragon',
  'crimson_night',
  'celestial',
];

export const EQUIPMENT_SETS: Record<EquipmentSetId, EquipmentSetDef> = {
  inferno: {
    id: 'inferno',
    name: '炼狱炎魔套装',
    shortTag: '炎魔套',
    icon: '🔥',
    color: '#fb923c',
    bonuses: {
      2: '全攻击 +10%',
      4: '暴击命中引爆烈焰灼烧（附加目标最大生命 2.5%，冷却 1.8s）',
      6: '暴击伤害 +35% · 周身炽焰圣环',
    },
  },
  frost_dragon: {
    id: 'frost_dragon',
    name: '霜龙圣咏套装',
    shortTag: '霜龙套',
    icon: '❄️',
    color: '#38bdf8',
    bonuses: {
      2: '生命 +14% · 防御 +12%',
      4: '闪避或受击触发霜晶护盾（+8% 最大生命圣盾，冷却 8s）',
      6: 'BOSS 破韧效率 +45% · 周身冰晶龙鳞环',
    },
  },
  crimson_night: {
    id: 'crimson_night',
    name: '猩红夜影套装',
    shortTag: '夜影套',
    icon: '🩸',
    color: '#f43f5e',
    bonuses: {
      2: '暴击率 +8% · 移速 +6%',
      4: '技能命中额外吸血 +4% 并返还 6% 魔力（冷却 1.5s）',
      6: '连击 ≥10 时全伤害 +22% · 周身猩红血月环',
    },
  },
  celestial: {
    id: 'celestial',
    name: '苍穹裁决套装',
    shortTag: '苍穹套',
    icon: '✦',
    color: '#fde047',
    bonuses: {
      2: '战力 +12 · 全攻击 +6%',
      4: '幻兽与召唤物全伤害 +28%',
      6: '击杀 XP 充能 +35% · 周身圣金裁决光环',
    },
  },
};

export function isValidSetId(id: unknown): id is EquipmentSetId {
  return typeof id === 'string' && Object.hasOwn(EQUIPMENT_SETS, id);
}

export function getMapThemeSet(mapId?: MapId): EquipmentSetId {
  switch (mapId) {
    case 'gobi':
    case 'volcano':
      return 'inferno';
    case 'icefield':
    case 'frostpeak':
      return 'frost_dragon';
    case 'swamp':
    case 'citadel':
    case 'abyss':
      return 'crimson_night';
    case 'sanctum':
    case 'throne':
    case 'tower':
      return 'celestial';
    default:
      return EQUIPMENT_SET_IDS[Math.floor(Math.random() * EQUIPMENT_SET_IDS.length)];
  }
}

export interface ActiveSetEntry {
  def: EquipmentSetDef;
  count: number;
  tier2: boolean;
  tier4: boolean;
  tier6: boolean;
}

export interface EquipmentSetSummary {
  counts: Record<EquipmentSetId, number>;
  active: ActiveSetEntry[];
  auraSet: EquipmentSetDef | null;
  atkPct: number;
  hpPct: number;
  defPct: number;
  critPct: number;
  critDmgPct: number;
  speedPct: number;
  bpBonus: number;
  petDmgPct: number;
  staggerPct: number;
  xpGainPct: number;
  hasInferno4: boolean;
  hasFrost4: boolean;
  hasCrimson4: boolean;
  hasCrimson6: boolean;
}

export function getActiveEquipmentSets(equipment: Record<EquipSlot, EquipmentItem>): EquipmentSetSummary {
  const counts: Record<EquipmentSetId, number> = {
    inferno: 0,
    frost_dragon: 0,
    crimson_night: 0,
    celestial: 0,
  };
  Object.values(equipment).forEach((eq) => {
    if (eq.setId && isValidSetId(eq.setId)) {
      counts[eq.setId] += 1;
    }
  });

  const active: ActiveSetEntry[] = [];
  let auraSet: EquipmentSetDef | null = null;
  for (const id of EQUIPMENT_SET_IDS) {
    const count = counts[id];
    if (count > 0) {
      const def = EQUIPMENT_SETS[id];
      const entry: ActiveSetEntry = {
        def,
        count,
        tier2: count >= 2,
        tier4: count >= 4,
        tier6: count >= 6,
      };
      active.push(entry);
      if (count >= 6) auraSet = def;
    }
  }
  active.sort((a, b) => b.count - a.count);

  return {
    counts,
    active,
    auraSet,
    atkPct: (counts.inferno >= 2 ? 10 : 0) + (counts.celestial >= 2 ? 6 : 0),
    hpPct: counts.frost_dragon >= 2 ? 14 : 0,
    defPct: counts.frost_dragon >= 2 ? 12 : 0,
    critPct: counts.crimson_night >= 2 ? 8 : 0,
    critDmgPct: counts.inferno >= 6 ? 35 : 0,
    speedPct: counts.crimson_night >= 2 ? 6 : 0,
    bpBonus: counts.celestial >= 2 ? 12 : 0,
    petDmgPct: counts.celestial >= 4 ? 28 : 0,
    staggerPct: counts.frost_dragon >= 6 ? 45 : 0,
    xpGainPct: counts.celestial >= 6 ? 35 : 0,
    hasInferno4: counts.inferno >= 4,
    hasFrost4: counts.frost_dragon >= 4,
    hasCrimson4: counts.crimson_night >= 4,
    hasCrimson6: counts.crimson_night >= 6,
  };
}
