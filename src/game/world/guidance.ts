import { MAPS } from '../data';
import type { MapId, MonsterEntity, StageGuidePortalHint, StageGuideState } from '../types';
import { count, fields, isField, type Stages } from './stages';

export interface StageGuideInput {
  mapId: MapId;
  heroX: number;
  heroY: number;
  heroBp: number;
  stages: Stages;
  monsters: MonsterEntity[];
  towerFloor: number;
  towerFloorCleared: boolean;
  towerBossName: string;
}

function shortMapTitle(mapId: MapId): string {
  const def = MAPS[mapId];
  return def.name.split(' · ')[0];
}

export function isStageCleared(stages: Stages, id: (typeof fields)[number]): boolean {
  const run = stages[id];
  if (!run) return false;
  return Boolean(run.cleared || run.defeated.length >= count(id, run));
}

export function getNextUnclearedStage(stages: Stages): (typeof fields)[number] | null {
  for (const id of fields) {
    if (!isStageCleared(stages, id)) return id;
  }
  return null;
}

function pickNearest(heroX: number, heroY: number, list: MonsterEntity[]): MonsterEntity | null {
  let best: MonsterEntity | null = null;
  let bestDist = Infinity;
  for (const m of list) {
    const d = Math.hypot(m.x - heroX, m.y - heroY);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best;
}

export function computeStageGuide(input: StageGuideInput): StageGuideState {
  const { mapId, heroX, heroY, stages, monsters, towerFloor, towerFloorCleared, towerBossName } = input;
  const mapDef = MAPS[mapId];
  const recommendedStageId = getNextUnclearedStage(stages);
  const portalHints: Record<string, StageGuidePortalHint> = {};

  // ==================== 1. CRONUS SANCTUARY ====================
  if (mapId === 'cronus') {
    for (const p of mapDef.portals) {
      if (!isField(p.targetMap)) continue;
      const idx = fields.indexOf(p.targetMap);
      const prevStage = idx > 0 ? fields[idx - 1] : null;
      const prevCleared = !prevStage || isStageCleared(stages, prevStage);

      if (p.targetMap === recommendedStageId) {
        portalHints[p.id] = {
          role: 'recommended',
          badge: '前进 →',
          subtag: `第${idx + 1}关 · 推荐前往`,
        };
      } else if (!prevCleared) {
        portalHints[p.id] = {
          role: 'locked_hint',
          subtag: `通关第${idx}关推荐`,
        };
      }
    }

    if (recommendedStageId) {
      const stageNum = fields.indexOf(recommendedStageId) + 1;
      const targetName = shortMapTitle(recommendedStageId);
      const directPortal = mapDef.portals.find((p) => p.targetMap === recommendedStageId);

      if (directPortal) {
        return {
          kind: 'enter_stage',
          badge: '前进 →',
          shortLabel: `第${stageNum}关 · ${targetName}`,
          desktopText: `WASD / 点击地面移动：向右前方传送门出发，进入【第${stageNum}关 · ${targetName}】`,
          mobileText: `拖动摇杆向右出发，步入【第${stageNum}关 · ${targetName}】`,
          actionLabel: '前进 →',
          accentColor: '#fbbf24',
          target: {
            x: directPortal.x,
            y: directPortal.y,
            kind: 'portal',
            id: directPortal.id,
            mapId: directPortal.targetMap,
          },
          recommendedStageId,
          portalHints,
        };
      }

      // Stage 4..10: point to 星界传送师 in Cronus and allow direct one-tap entry
      const tpNpc = mapDef.npcs.find((n) => n.action === 'teleport');
      return {
        kind: 'enter_stage',
        badge: '前进 →',
        shortLabel: `第${stageNum}关 · ${targetName}`,
        desktopText: `下一征程：前往【星界传送师】或点击前进，挑战【第${stageNum}关 · ${targetName}】`,
        mobileText: `点击前进，直达【第${stageNum}关 · ${targetName}】`,
        actionLabel: `前往第${stageNum}关 →`,
        accentColor: '#fbbf24',
        target: tpNpc
          ? {
              x: tpNpc.x,
              y: tpNpc.y,
              kind: 'npc',
              id: tpNpc.id,
              mapId: recommendedStageId,
            }
          : null,
        recommendedStageId,
        portalHints,
      };
    }

    const tpNpc = mapDef.npcs.find((n) => n.action === 'teleport');
    return {
      kind: 'all_clear',
      badge: '魔塔 →',
      shortLabel: '十关全通 · 无限魔塔',
      desktopText: '🏆 十关全通！前往【星界传送师】重温任意关卡或冲击【无限魔塔】',
      mobileText: '🏆 十关全通！可自由重温关卡或挑战无限魔塔',
      actionLabel: '关卡/魔塔 →',
      accentColor: '#fde047',
      target: tpNpc ? { x: tpNpc.x, y: tpNpc.y, kind: 'npc', id: tpNpc.id } : null,
      recommendedStageId: null,
      portalHints,
    };
  }

  // ==================== 2. MAGIC TOWER ====================
  if (mapId === 'tower') {
    for (const p of mapDef.portals) {
      portalHints[p.id] = { role: 'return' };
    }
    if (towerFloorCleared) {
      return {
        kind: 'tower_advance',
        badge: '下层 →',
        shortLabel: `魔塔第 ${towerFloor + 1} 层`,
        desktopText: `✦ 魔塔第 ${towerFloor} 层已清空！点击前往第 ${towerFloor + 1} 层继续挑战`,
        mobileText: `✦ 第${towerFloor}层已清 · 点击前往第${towerFloor + 1}层`,
        actionLabel: `第${towerFloor + 1}层 →`,
        accentColor: '#38bdf8',
        target: null,
        recommendedStageId,
        portalHints,
      };
    }
    const bosses = monsters.filter((m) => m.isBoss);
    const regulars = monsters.filter((m) => !m.isBoss && !m.isTreasureGoblin);
    const bossOnly = regulars.length === 0 && bosses.length > 0;
    const targetMob = bossOnly ? pickNearest(heroX, heroY, bosses) : pickNearest(heroX, heroY, monsters);
    return {
      kind: 'tower_fight',
      badge: bossOnly ? '⚔ 领主 →' : '寻敌 →',
      shortLabel: bossOnly ? towerBossName : `剩余 ${monsters.length} 敌`,
      desktopText: bossOnly
        ? `⚔ 魔塔第 ${towerFloor} 层：击败本层领主【${towerBossName}】开启下一层`
        : `无限魔塔 · 第 ${towerFloor} 层：清理守卫（剩余 ${monsters.length} 敌）击败领主`,
      mobileText: bossOnly
        ? `⚔ 击败第${towerFloor}层领主【${towerBossName}】`
        : `魔塔第${towerFloor}层 · 剩余 ${monsters.length} 敌`,
      actionLabel: bossOnly ? '追踪领主 →' : '寻敌 →',
      accentColor: bossOnly ? '#f43f5e' : '#38bdf8',
      target: targetMob
        ? {
            x: targetMob.x,
            y: targetMob.y,
            kind: targetMob.isBoss ? 'boss' : 'monster',
            id: targetMob.id,
          }
        : null,
      recommendedStageId,
      portalHints,
    };
  }

  // ==================== 3. 10 FINITE FIELD STAGES ====================
  const stageIdx = isField(mapId) ? fields.indexOf(mapId) : 0;
  const stageNum = stageIdx + 1;
  const nextStageId = isField(mapId) ? fields[stageIdx + 1] : undefined;
  const run = isField(mapId) ? stages[mapId] : undefined;
  const total = isField(mapId) ? count(mapId, run) : monsters.length;
  const left = Math.max(0, total - (run?.defeated.length ?? 0));
  const stageShort = shortMapTitle(mapId);

  const forwardPortal = nextStageId ? mapDef.portals.find((p) => p.targetMap === nextStageId) : undefined;
  const homePortal = mapDef.portals.find((p) => p.targetMap === 'cronus');

  for (const p of mapDef.portals) {
    if (forwardPortal && p.id === forwardPortal.id) {
      if (left === 0) {
        portalHints[p.id] = {
          role: 'recommended',
          badge: '前进 →',
          subtag: '本关已通关',
        };
      } else {
        portalHints[p.id] = {
          role: 'locked_hint',
          subtag: `清完本关余 ${left} 敌推荐`,
        };
      }
    } else {
      portalHints[p.id] = { role: 'return' };
    }
  }

  // Phase A: Stage Cleared -> Guide straight through the right-side forward portal!
  if (left === 0) {
    if (nextStageId && forwardPortal) {
      const nextNum = stageNum + 1;
      const nextShort = shortMapTitle(nextStageId);
      return {
        kind: 'stage_clear',
        badge: '前进 →',
        shortLabel: `第${nextNum}关 · ${nextShort}`,
        desktopText: `✦ 第${stageNum}关已清空！一直往右步入传送门，进入【第${nextNum}关 · ${nextShort}】`,
        mobileText: `✦ 已清空！向右进门 → 第${nextNum}关 · ${nextShort}`,
        actionLabel: '前进 →',
        accentColor: '#fbbf24',
        target: {
          x: forwardPortal.x,
          y: forwardPortal.y,
          kind: 'portal',
          id: forwardPortal.id,
          mapId: forwardPortal.targetMap,
        },
        recommendedStageId,
        portalHints,
      };
    }

    // Final Stage 10 (throne) cleared!
    if (homePortal) {
      portalHints[homePortal.id] = {
        role: 'recommended',
        badge: '凯旋 →',
        subtag: '终章全通',
      };
    }
    return {
      kind: 'all_clear',
      badge: '凯旋 →',
      shortLabel: '创世王座已制霸',
      desktopText: '🏆 终章第10关已清空！可拾取神装后凯旋回城，或冲击【无限魔塔】',
      mobileText: '🏆 终章全通！拾取神装后可凯旋回城',
      actionLabel: '回城 →',
      accentColor: '#fde047',
      target: homePortal
        ? { x: homePortal.x, y: homePortal.y, kind: 'portal', id: homePortal.id, mapId: 'cronus' }
        : null,
      recommendedStageId,
      portalHints,
    };
  }

  // Phase B: Only Stage BOSS(es) remain alive -> Crimson-gold Boss hunt!
  const aliveBosses = monsters.filter((m) => m.isBoss);
  const aliveRegulars = monsters.filter((m) => !m.isBoss && !m.isTreasureGoblin);
  if (aliveRegulars.length === 0 && aliveBosses.length > 0) {
    const boss = pickNearest(heroX, heroY, aliveBosses)!;
    return {
      kind: 'slay_boss',
      badge: '⚔ BOSS →',
      shortLabel: boss.name,
      desktopText: `⚔ 终极目标：向右追踪击败镇守 BOSS【${boss.name}】，解锁下一关！`,
      mobileText: `⚔ 击败镇守 BOSS【${boss.name}】解锁下一关`,
      actionLabel: '追踪 BOSS →',
      accentColor: '#f43f5e',
      target: {
        x: boss.x,
        y: boss.y,
        kind: 'boss',
        id: boss.id,
      },
      recommendedStageId,
      portalHints,
    };
  }

  // Phase C: Regular mobs + Boss remaining -> Guide smoothly rightward through mobs
  const nearestTarget = pickNearest(heroX, heroY, aliveRegulars.length > 0 ? aliveRegulars : monsters);
  return {
    kind: 'clear_mobs',
    badge: '前进 →',
    shortLabel: nearestTarget ? `${nearestTarget.name} (余${left})` : `剩余 ${left} 敌`,
    desktopText: `第${stageNum}关 · ${stageShort}：沿指引向右清怪（剩余 ${left}/${total}），最终击败本关 BOSS`,
    mobileText: `第${stageNum}关 · 余 ${left}/${total} 敌 · 沿指引向右推进`,
    actionLabel: '寻敌前进 →',
    accentColor: '#fbbf24',
    target: nearestTarget
      ? {
          x: nearestTarget.x,
          y: nearestTarget.y,
          kind: nearestTarget.isBoss ? 'boss' : 'monster',
          id: nearestTarget.id,
        }
      : null,
    recommendedStageId,
    portalHints,
  };
}
