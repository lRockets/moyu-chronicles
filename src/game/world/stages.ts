import type { MapId } from '../types';

export const fields = ['treeheart','swamp','gobi','icefield','abyss'] as const;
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
  ],
};
export const invasion: Spawn[] = Array.from({length:4}, (_,i) => ['green_goblin',620+i*46,720+i*42]);
export function newStage() { return { defeated: [] as number[], bonus: false, invasion: false }; }
export type Stage = ReturnType<typeof newStage>;
export type Stages = Partial<Record<Field, Stage>>;
export function isField(id: MapId): id is Field { return Object.hasOwn(spawns,id); }
export const count = (id: Field, run?: Stage) => spawns[id].length + (run?.invasion ? invasion.length : 0);
export function validStages(value: Stages) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([id,run]) => isField(id as MapId) && run &&
      typeof run.bonus === 'boolean' && typeof run.invasion === 'boolean' &&
      (!run.invasion || id === 'treeheart') && Array.isArray(run.defeated) &&
      new Set(run.defeated).size === run.defeated.length &&
      run.defeated.every(i=>Number.isInteger(i) && i>=0 && i<count(id as Field,run)));
}
