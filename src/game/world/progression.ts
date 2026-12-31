import type { CombatRecap, EquipmentItem, HeroClassId, MapId } from '../types';
import type { MoyuGameEngine as Engine } from '../gameEngine';
import { fields, isField } from './stages';
import { dayId } from '../quests/journal';
import { QUALITY_ORDER } from '../data';

export const difficulties = ['普通', '困难', '地狱'];
export const trials = ['黄金矿场', '经验圣殿', '铸甲工坊', '幻兽林地', '每周魔王', '无尽生存', '隐月秘境'];
export const timeLimits = [60, 75, 95, 110, 130, 145, 170, 195, 225, 255];
export const runes = ['原印', '灼烧', '中毒', '冰冻', '眩晕'];
export const petArts = ['猛袭', '守护', '灵泉'];
export const specializations: Record<HeroClassId, string[]> = {
  warrior: ['剑圣', '圣盾骑士'],
  mage: ['雷法师', '寒霜贤者'],
  vampire: ['夜刃', '血裔领主'],
  archer: ['追猎者', '风行者'],
  gunner: ['爆破专家', '重装枪骑'],
  necromancer: ['骨骸君主', '瘟疫死神'],
};
export const talentNotes: Record<HeroClassId, string[]> = {
  warrior: ['破甲 +3%', '格挡 +3%', '命中 +1%'],
  mage: ['法伤 +3%', '格挡 +2%', '额外减冷却 2%'],
  archer: ['暴击 +1%', '闪避 +1%', '穿甲 +2%'],
  vampire: ['破甲 +2%', '吸血 +1%', '闪避 +1%'],
  gunner: ['命中 +1%', '格挡 +2%', '额外减冷却 1%'],
  necromancer: ['召唤/幻兽伤 +4%', '格挡 +2%', '额外减冷却 2%'],
};
export const clockDay = dayId;
export const week = () => Math.floor((clockDay() + 3) / 7);
export const season = () => Math.floor(week() / 4);
export const fieldEvents = ['无', '星光祝福 · 攻击 +8%', '遗失宝库 · 结算金币 +1000', '隐月裂隙 · 通关开启秘境'];
export const emptyRun = () => ({
  seconds: 0,
  falls: 0,
  gold: 0,
  exp: 0,
  stones: 0,
  items: 0,
  difficulty: 0,
  event: 0,
  started: false,
});
export type Run = ReturnType<typeof emptyRun>;
export type Summary = Run & { map: string; stars: number; first: boolean; prize: string; recap?: CombatRecap };
export function createProgress() {
  return {
    runs: fields.map(() => emptyRun()),
    stars: fields.map(() => [0, 0, 0]),
    sweepDay: -1,
    sweeps: 0,
    claimed: trials.map(() => -1),
    endless: 0,
    hidden: false,
    arena: 0,
    arenaDay: -1,
    season: season(),
    score: 0,
    prize: 0,
    history: [] as { season: number; score: number }[],
    levels: [0, 0, 0, 0],
    runes: [0, 0, 0, 0],
    job: 0,
    awake: false,
    artifact: 0,
    wings: 0,
    mount: 0,
    pets: [] as { id: string; art: number; rank: number }[],
    reserve: [] as EquipmentItem[],
    pity: [0, 0, 0, 0, 0, 0],
    relics: [] as number[],
    positions: [] as { right: number; bottom: number }[],
  };
}
export type Progress = ReturnType<typeof createProgress>;
const integer = (v: number, max = Number.MAX_SAFE_INTEGER, min = 0) =>
  Number.isSafeInteger(v) && v >= min && v <= max;
export function validProgress(p: Progress, validItem: (eq: EquipmentItem) => boolean) {
  const vector = (a: number[], len: number, max: number, min = 0) =>
    Array.isArray(a) && a.length === len && a.every((n) => integer(n, max, min));
  const check = <T>(a: T[], fn: (v: T) => boolean) => Array.isArray(a) && a.every((x) => x != null && fn(x));
  return (
    !!p &&
    Object.entries(createProgress()).every(([key, v]) => {
      const value = p[key as keyof Progress];
      return typeof v === 'number'
        ? integer(value as number, 1e12, -1)
        : typeof v === 'boolean'
          ? typeof value === 'boolean'
          : Array.isArray(value);
    }) &&
    p.runs.length === fields.length &&
    p.runs.every(
      (r) =>
        !!r &&
        typeof r.started === 'boolean' &&
        Object.keys(emptyRun()).every(
          (k) => k === 'started' || (Number.isFinite(r[k as keyof Run]) && Number(r[k as keyof Run]) >= 0)
        ) &&
        integer(r.difficulty, 2) &&
        integer(r.event, 3)
    ) &&
    p.stars.length === fields.length &&
    p.stars.every((row) => vector(row, 3, 3)) &&
    vector(p.levels, 4, 5) &&
    vector(p.runes, 4, 4) &&
    vector(p.pity, 6, 3) &&
    vector(p.claimed, trials.length, 1e9, -1) &&
    [p.score, p.season, p.arena, p.endless].every((n) => integer(n)) &&
    integer(p.prize, 3) &&
    integer(p.sweeps, 3) &&
    new Set(p.relics).size === p.relics.length &&
    new Set(p.pets.map((x) => x?.id)).size === p.pets.length &&
    integer(p.job, 2) &&
    [p.artifact, p.wings, p.mount].every((n) => integer(n, 10)) &&
    check(p.pets, (x) => typeof x.id === 'string' && integer(x.art, 2) && integer(x.rank, 5, 1)) &&
    check(p.history, (x) => integer(x.season) && integer(x.score)) &&
    p.reserve.every(validItem) &&
    p.relics.every((n) => integer(n, 9)) &&
    [0, 4].includes(p.positions.length) &&
    check(p.positions, (x) => integer(x.right, 166) && integer(x.bottom, 148))
  );
}
export function addScore(p: Progress, n: number) {
  if (p.season !== season()) {
    p.history = [{ season: p.season, score: p.score }, ...p.history].slice(0, 12);
    p.score = p.prize = 0;
    p.season = season();
  }
  p.score += n;
}
export function rating(run: Run, index: number, hp: number) {
  return (
    1 +
    Number(!run.falls) +
    Number(!run.falls && hp >= 0.5 && run.seconds <= timeLimits[index] * (1 + run.difficulty * 0.5))
  );
}
export function indexOfField(id: MapId) {
  return isField(id) ? fields.indexOf(id) : -1;
}
export type AdventureAction =
  | 'sweep'
  | 'skill'
  | 'rune'
  | 'job'
  | 'awake'
  | 'artifact'
  | 'wings'
  | 'mount'
  | 'pet'
  | 'forget'
  | 'arena'
  | 'season';
export function adventure(e: Engine, op: AdventureAction, i = 0, id = ''): string {
  if (e.death) return '请先复活';
  if (!Number.isSafeInteger(i) || i < 0) return '操作无效';
  const p = e.progress,
    h = e.hero,
    day = clockDay();
  addScore(p, 0);
  const spend = (cost: number) => {
    if (h.gold < cost) return false;
    h.gold -= cost;
    return true;
  };
  let msg = '提升成功';
  switch (op) {
    case 'sweep': {
      if (!p.stars[i]?.some((n) => n === 3)) return '需要三星通关';
      if (p.sweepDay !== day) {
        p.sweepDay = day;
        p.sweeps = 0;
      }
      if (p.sweeps >= 3) return '今日已扫荡三次';
      p.sweeps++;
      h.gold += 500 * (i + 1);
      h.magicStones += 10 * (i + 1);
      e.addItemToBag('magic_soul_stone', i + 1);
      msg = `扫荡完成 · 金币 +${500 * (i + 1)} · 魔石 +${10 * (i + 1)} · 魔魂晶石 ×${i + 1}`;
      break;
    }
    case 'skill':
      if (p.levels[i] === undefined || p.levels[i] >= 5) return '技能已满级';
      if (!spend(500 * (p.levels[i] + 1))) return '金币不足';
      p.levels[i]++;
      break;
    case 'rune':
      if (!p.levels[i] || !Number.isInteger(Number(id)) || !runes[Number(id)]) return '请先升级该技能';
      p.runes[i] = Number(id);
      msg = '已更换符文';
      break;
    case 'job':
      if (h.level < 25 || ![1, 2].includes(i)) return '25 级可转职';
      p.job = i;
      msg = '转职为 ' + specializations[h.classId][i - 1];
      break;
    case 'awake':
      if (!p.job || p.awake || h.level < 40 || h.magicStones < 200) return '需要已转职、40 级和 200 魔石';
      h.magicStones -= 200;
      p.awake = true;
      break;
    case 'artifact':
    case 'wings':
    case 'mount':
      if (p[op] >= 10 || !spend(1000 * (p[op] + 1))) return '已满级或金币不足';
      p[op]++;
      break;
    case 'pet': {
      const pet = e.eudemons.find((x) => x.id === id);
      if (!pet || !petArts[i]) return '请选择幻兽';
      const old = p.pets.find((x) => x.id === id);
      if (old && old.art !== i) return '请先遗忘原技能';
      if ((old?.rank ?? 0) >= 5 || !spend(500 * ((old?.rank ?? 0) + 1))) return '已满级或金币不足';
      if (old) old.rank++;
      else p.pets.push({ id, art: i, rank: 1 });
      break;
    }
    case 'forget':
      p.pets = p.pets.filter((a) => a.id !== id);
      msg = '已遗忘';
      break;
    case 'arena': {
      const pet = e.eudemons.find((x) => x.id === id && !x.isDead && x.id !== e.journal.mission?.pet);
      if (!pet || p.arenaDay === day) return '请选可参赛的幻兽，每日限一场';
      const skill = p.pets.find((x) => x.id === id);
      const enemy = 40 + p.arena * 12;
      let mine = pet.maxHp,
        theirs = enemy * 16;
      const atk = pet.patk + pet.matk + Math.round(pet.stars * 10);
      let rounds = 0;
      while (mine > 0 && theirs > 0 && rounds++ < 30) {
        theirs -= Math.max(1, Math.round(atk * (skill?.art === 0 ? 1 + 0.1 * skill.rank : 1) - enemy * 0.3));
        if (theirs > 0)
          mine -= Math.max(
            1,
            enemy * 2 -
              pet.pdef * 0.3 -
              (skill?.art === 1 ? skill.rank * 12 : skill?.art === 2 ? skill.rank * 10 : 0)
          );
      }
      p.arenaDay = day;
      msg = `${pet.name} 对战镜像守卫 · ${Math.min(rounds, 30)} 回合 · `;
      if (theirs <= 0) {
        p.arena++;
        addScore(p, 30);
        h.magicStones += 50;
        msg += '胜利，魔石 +50';
      } else msg += '惜败，明日再战';
      break;
    }
    case 'season':
      if (p.prize >= 3 || p.score < (p.prize + 1) * 100) return '积分不足或本期已领完';
      p.prize++;
      h.magicStones += 100 * p.prize;
      msg = '赛季奖励 · 魔石 +' + 100 * p.prize;
      break;
    default:
      return '操作无效';
  }
  e.recalcHeroStats();
  const saved = e.saveGame();
  e.emitUiSnapshot(true);
  return saved ? msg : '保存失败，请先导出存档备份';
}
export function buildStats(e: Engine) {
  const p = e.progress,
    h = e.hero,
    j = h.classId,
    [a, b, c] = e.journal.talents;
  const pets = e.getActiveEudemons().filter((x) => !x.isDead);
  const bond =
    pets.some((x) => x.speciesId === 'shuangfang') &&
    pets.some((x) => ['kailong', 'shafei', 'shadow_dragon'].includes(x.speciesId));
  const art = (i: number) =>
    p.pets.reduce((sum, x) => sum + (x.art === i && pets.some((y) => y.id === x.id) ? x.rank : 0), 0);
  const set = Object.values(h.equipment).filter((q) => QUALITY_ORDER.indexOf(q.quality) >= 2).length;
  return {
    bond,
    set,
    block: (j === 'warrior' ? 3 : j === 'mage' || j === 'gunner' || j === 'necromancer' ? 2 : 0) * b + art(1) * 2 + (set >= 4 ? 5 : 0),
    dodge: (j === 'archer' ? b : j === 'vampire' ? c : 0) + (p.job === 2 ? 5 : 0),
    pierce: (j === 'warrior' ? 3 * a : j === 'archer' ? 2 * c : j === 'vampire' ? 2 * a : 0) + p.artifact,
    hit: 95 + (j === 'warrior' ? c : j === 'gunner' ? a : 0) + p.wings,
    healing: art(2),
    petDamage: art(0) * 6 + (j === 'necromancer' ? a * 4 : 0),
    crit: (j === 'archer' ? a : 0) + (set === 6 ? 6 : 0),
    attack:
      (p.job === 1 ? 12 : 0) +
      p.artifact * 2 +
      (j === 'mage' || j === 'necromancer' ? a * 3 : 0) +
      (set >= 2 ? 4 : 0) +
      (bond ? 5 : 0) +
      (p.awake ? 10 : 0),
    hp: (p.job === 2 ? 20 : 0) + p.wings * 2 + (bond ? 5 : 0),
    cd: (j === 'mage' || j === 'necromancer' ? 2 : j === 'gunner' ? 1 : 0) * c,
    leech: j === 'vampire' ? b : 0,
  };
}
