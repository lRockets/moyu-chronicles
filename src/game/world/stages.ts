import type { MapId } from '../types';

export const fields = [
  'treeheart',
  'swamp',
  'gobi',
  'icefield',
  'abyss',
  'volcano',
  'frostpeak',
  'citadel',
  'sanctum',
  'throne',
] as const;
type Field = typeof fields[number];
type Spawn = [string, number, number];
const group = (id: string, points: number[][]): Spawn[] =>
  points.map(([x,y]) => [id,x,y]);

// Save files refer to positions in these lists. Append new points without changing existing indices.
export const spawns: Record<Field, Spawn[]> = {
  treeheart: [
    ...group('green_goblin', [
      [540, 520], [640, 440], [720, 600], [580, 920], [740, 1020],
      [920, 680], [990, 520], [870, 920],
    ]),
    ...group('shadow_wraith', [
      [1320, 440], [1480, 560], [1390, 820], [1560, 740], [1660, 540],
      [1420, 1080], [1620, 1140], [1810, 690],
    ]),
    ['boss_pumpkin', 1120, 460],
    ['boss_lich', 1740, 980],
    // 追加集群：树心古林前中后段小股游荡怪群
    ...group('green_goblin', [
      [460, 660], [600, 740], [820, 460], [1040, 820], [1160, 640],
    ]),
    ...group('shadow_wraith', [
      [1260, 640], [1460, 940], [1640, 840], [1760, 560], [1880, 960],
    ]),
  ],
  swamp: [
    ...group('swamp_goblin', [
      [520, 520], [660, 440], [720, 820], [580, 1020], [880, 620],
      [940, 960], [1080, 520],
    ]),
    ...group('swamp_witch', [
      [1240, 460], [1360, 680], [1280, 980], [1520, 480], [1580, 1040],
      [1820, 640], [1860, 940],
    ]),
    ['boss_spider', 1620, 760],
    // 追加集群：毒沼外围与王后卫队
    ...group('swamp_goblin', [
      [460, 720], [620, 640], [780, 500], [820, 1080], [1040, 780], [1160, 880],
    ]),
    ...group('swamp_witch', [
      [1380, 540], [1460, 860], [1680, 540], [1740, 1080], [1920, 780],
    ]),
  ],
  gobi: [
    ...group('sand_wolf', [
      [560, 560], [680, 720], [610, 980], [840, 460], [920, 860],
      [1040, 1080], [1120, 520], [790, 1120],
    ]),
    ...group('hell_knight', [
      [1360, 540], [1480, 720], [1410, 1020], [1640, 480], [1690, 1040],
      [1980, 560], [2060, 940], [1740, 760],
    ]),
    ['boss_barlog', 1860, 780],
    // 追加集群：戈壁沙狼群与地狱骑士巡逻队
    ...group('sand_wolf', [
      [480, 780], [640, 460], [780, 640], [980, 680], [1160, 820], [1220, 960],
    ]),
    ...group('hell_knight', [
      [1320, 840], [1560, 620], [1580, 900], [1860, 540], [1940, 1060],
    ]),
  ],
  icefield: [
    ...group('ice_wolf', [
      [540, 560], [680, 740], [610, 1000], [860, 480], [940, 880],
      [1080, 1060], [1140, 540],
    ]),
    ...group('ice_guard', [
      [1360, 520], [1480, 740], [1420, 1020], [1660, 480], [1700, 1060],
      [2020, 580], [2040, 960],
    ]),
    ['boss_ice_dragon', 1840, 780],
    // 追加集群：冰狼猎群与冰宫守卫方阵
    ...group('ice_wolf', [
      [480, 760], [660, 480], [800, 660], [1020, 720], [1180, 860], [1240, 660],
    ]),
    ...group('ice_guard', [
      [1340, 860], [1580, 620], [1600, 900], [1880, 540], [1940, 1080],
    ]),
  ],
  abyss: [
    ...group('fallen_angel', [
      [560, 540], [720, 740], [620, 1040], [920, 460], [960, 920],
      [1140, 640], [1120, 1080],
    ]),
    ...group('abyss_knight', [
      [1380, 520], [1500, 760], [1420, 1060], [1680, 520], [1720, 1060],
      [2080, 600], [2100, 980],
    ]),
    ['boss_demon_emperor', 1890, 800],
    // 追加集群：雷鸣神殿堕天使与深渊禁军
    ...group('fallen_angel', [
      [480, 780], [660, 460], [820, 660], [1020, 760], [1220, 520],
    ]),
    ...group('abyss_knight', [
      [1360, 860], [1580, 640], [1600, 920], [1840, 560], [1960, 1080], [2140, 780],
    ]),
  ],
  volcano: [
    ...group('magma_wolf', [
      [540, 520], [680, 760], [600, 1020], [880, 460], [960, 880],
      [1120, 600], [1080, 1060], [1260, 820],
    ]),
    ...group('flame_warden', [
      [1380, 500], [1520, 740], [1440, 1060], [1680, 520], [1740, 1040],
      [2020, 600], [2060, 960],
    ]),
    ['boss_ignis', 1880, 780],
    // 追加集群：熔核裂谷火狼群与炎魔卫兵
    ...group('magma_wolf', [
      [460, 720], [640, 600], [800, 1020], [980, 660], [1160, 440],
    ]),
    ...group('flame_warden', [
      [1360, 660], [1560, 580], [1620, 900], [1820, 520], [1940, 1080],
    ]),
  ],
  frostpeak: [
    ...group('frost_stalker', [
      [540, 540], [700, 760], [620, 1040], [900, 480], [960, 920],
      [1140, 620], [1120, 1080], [1280, 800],
    ]),
    ...group('glacier_sentinel', [
      [1400, 520], [1540, 760], [1460, 1060], [1700, 520], [1740, 1060],
      [2040, 580], [2060, 960],
    ]),
    ['boss_frostqueen', 1880, 790],
    // 追加集群：极光雪原霜魂猎手与冰川铁卫
    ...group('frost_stalker', [
      [460, 760], [660, 600], [820, 1040], [1000, 700], [1180, 460],
    ]),
    ...group('glacier_sentinel', [
      [1380, 680], [1580, 600], [1640, 920], [1840, 540], [1960, 1100],
    ]),
  ],
  citadel: [
    ...group('blood_witch', [
      [520, 520], [680, 740], [600, 1020], [880, 460], [940, 900],
      [1120, 580], [1100, 1060], [1260, 780],
    ]),
    ...group('shadow_templar', [
      [1380, 500], [1520, 740], [1420, 1040], [1660, 480], [1720, 1060],
      [1960, 560], [2040, 860], [1980, 1120],
    ]),
    ['boss_dracula', 1890, 800],
    // 追加集群：血月回廊猩红女巫与暗影圣殿军
    ...group('blood_witch', [
      [460, 740], [640, 580], [800, 1020], [980, 680], [1160, 440],
    ]),
    ...group('shadow_templar', [
      [1360, 660], [1560, 580], [1620, 900], [1820, 540], [1920, 1040],
    ]),
  ],
  sanctum: [
    ...group('celestial_fallen', [
      [540, 520], [700, 740], [620, 1040], [900, 460], [960, 900],
      [1140, 600], [1120, 1080], [1280, 800],
    ]),
    ...group('astral_arbiter', [
      [1400, 500], [1540, 760], [1460, 1060], [1680, 500], [1740, 1060],
      [2000, 560], [2060, 880], [1960, 1120],
    ]),
    ['boss_lucifer', 1900, 800],
    // 追加集群：星穹遗迹堕落天使与星界裁决者
    ...group('celestial_fallen', [
      [460, 740], [640, 580], [820, 1020], [980, 680],
    ]),
    ...group('astral_arbiter', [
      [1340, 640], [1480, 380], [1540, 1220], [2180, 740],
    ]),
  ],
  throne: [
    ...group('divine_seraph', [
      [520, 500], [680, 740], [580, 1040], [880, 460], [940, 900],
      [1120, 580], [1080, 1080], [1260, 760], [1220, 440],
    ]),
    ...group('chaos_praetorian', [
      [1400, 500], [1540, 760], [1460, 1060], [1680, 500], [1740, 1060],
      [2000, 540], [2080, 820], [2000, 1100],
    ]),
    ['boss_chaos', 1920, 800],
    // 追加集群：创世神殿终极天使卫阵与混沌禁卫军
    ...group('divine_seraph', [
      [460, 740], [620, 580], [780, 1020], [960, 680],
    ]),
    ...group('chaos_praetorian', [
      [1360, 660], [1580, 580], [1640, 920], [1820, 540],
    ]),
  ],
};
export const invasion: Spawn[] = Array.from({length:4}, (_,i) => ['green_goblin',620+i*46,720+i*42]);
export function newStage(cleared = false) { return { defeated: [] as number[], bonus: false, invasion: false, cleared }; }
export type Stage = ReturnType<typeof newStage>;
export type Stages = Partial<Record<Field, Stage>>;
export function isField(id: MapId): id is Field { return Object.hasOwn(spawns,id); }
export const count = (id: Field, run?: Stage) => spawns[id].length + (run?.invasion ? invasion.length : 0);
export function validStages(value: Stages) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([id,run]) => isField(id as MapId) && run &&
      typeof run.bonus === 'boolean' && typeof run.invasion === 'boolean' &&
      (run.cleared === undefined || typeof run.cleared === 'boolean') &&
      (!run.invasion || id === 'treeheart') && Array.isArray(run.defeated) &&
      new Set(run.defeated).size === run.defeated.length &&
      run.defeated.every(i=>Number.isInteger(i) && i>=0 && i<count(id as Field,run)));
}
