import { sound } from '../audio';
import { MAPS } from '../data';
import type { BossTelegraph, HeroState, MapId, MonsterEntity, SlashEffect } from '../types';

export interface BossTelegraphContext {
  mapId: MapId;
  hero: HeroState;
  telegraphs: BossTelegraph[];
  nextId: () => number;
  addSpeechBubble: (x: number, y: number, text: string, color: string, duration?: number) => void;
  grantBossWard: (boss: MonsterEntity, pct: number, color: string, label: string) => void;
  summonBossMinions: (boss: MonsterEntity, templateId: string, count: number, label: string) => void;
  blinkBossNearHero: (boss: MonsterEntity, dist: number, color: string, vfxKind: SlashEffect['kind']) => void;
}

export function castBossSignatureTelegraph(ctx: BossTelegraphContext, boss: MonsterEntity) {
  const mapDef = MAPS[ctx.mapId];
  const step = (boss.bossSkillStep ?? 0) % 3;
  boss.bossSkillStep = step + 1;

  let ang = Math.atan2(ctx.hero.y - boss.y, ctx.hero.x - boss.x);
  sound.playBossWarning();

  const raged = Boolean(boss.enraged);
  const rageMult = raged ? 1.28 : 1.18;
  const durMult = raged ? 0.85 : 0.96;
  const clampX = (x: number) => Math.max(80, Math.min(mapDef.width - 80, x));
  const clampY = (y: number) => Math.max(80, Math.min(mapDef.height - 80, y));

  const castStartIdx = ctx.telegraphs.length;
  const pushTg = (spec: Omit<BossTelegraph, 'id' | 'elapsed' | 'attackerBp' | 'bossId'>) => {
    ctx.telegraphs.push({
      id: ctx.nextId(),
      elapsed: 0,
      attackerBp: boss.battlePower,
      bossId: boss.id,
      ...spec,
      x: clampX(spec.x),
      y: clampY(spec.y),
    });
  };

  const shout = (text: string, color = raged ? '#ef4444' : boss.accentColor) => {
    ctx.addSpeechBubble(boss.x, boss.y - 195, text, color, 2.5);
  };

  switch (boss.templateId) {
    case 'boss_pumpkin': {
      if (step === 0) {
        shout(raged ? '狂暴南瓜地狱连环爆裂！' : '桀桀桀…尝尝南瓜连环爆裂！');
        const count = raged ? 3 : 2;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : boss.x + (Math.random() - 0.5) * 260,
            y: i === 0 ? ctx.hero.y : boss.y + (Math.random() - 0.5) * 210,
            angle: 0,
            radius: i === 0 ? 115 : 105,
            duration: (1.15 + i * 0.2) * durMult,
            damage: Math.round(boss.atk * 1.85 * rageMult),
            color: '#f97316',
            secondaryColor: '#fde047',
            label: '南瓜连环爆',
            vfxKind: 'meteor',
          });
        }
      } else if (step === 1) {
        shout(raged ? '鬼火六芒焚焰斩！' : '鬼火十字烈焰，看你往哪逃！');
        const rays = raged ? 6 : 4;
        for (let i = 0; i < rays; i++) {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: ang + (i * Math.PI * 2) / rays,
            radius: 310,
            width: 74,
            duration: (1.25 + (i % 2) * 0.14) * durMult,
            damage: Math.round(boss.atk * 1.9 * rageMult),
            color: '#fb923c',
            secondaryColor: '#fef08a',
            label: '鬼火十字斩',
            vfxKind: 'cross_slash',
          });
        }
      } else {
        shout(raged ? '万圣引力灯笼·内外绞杀！' : '被南瓜灯笼吸进来吧！贴近内圈躲避！');
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 96,
          radius: 260,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.0 * rageMult),
          color: '#f59e0b',
          secondaryColor: '#ef4444',
          label: '万圣火环',
          vfxKind: 'vortex',
          pullStrength: 68,
          knockback: 140,
        });
      }
      break;
    }

    case 'boss_lich': {
      if (step === 0) {
        shout(raged ? '深渊亡灵三重死域降临！' : '亡灵死域降临，无处可逃！');
        const count = raged ? 4 : 2;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: ctx.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 185),
            y: ctx.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 145),
            angle: 0,
            radius: 108,
            duration: (1.22 + i * 0.16) * durMult,
            damage: Math.round(boss.atk * 1.95 * rageMult),
            color: '#c084fc',
            secondaryColor: '#38bdf8',
            label: '死灵暗影阵',
            vfxKind: 'rune_circle',
          });
        }
      } else if (step === 1) {
        shout(raged ? '蚀魂黑涡·万物归寂！' : '献出灵魂！亡魂吸星漩涡！');
        pushTg({
          kind: 'circle',
          x: ctx.hero.x,
          y: ctx.hero.y,
          angle: 0,
          radius: 168,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.05 * rageMult),
          color: '#a855f7',
          secondaryColor: '#f43f5e',
          label: '吸魂漩涡',
          vfxKind: 'vortex',
          pullStrength: 95,
          lifestealPct: 0.05,
        });
      } else {
        shout(raged ? '白骨结界全开·幽魂听令！' : '骨灵护盾觉醒，亡灵新星爆裂！');
        ctx.grantBossWard(boss, raged ? 0.07 : 0.05, '#c084fc', '白骨护盾');
        ctx.summonBossMinions(boss, 'shadow_wraith', raged ? 2 : 1, '招魂 · 幽魂');
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 94,
          radius: 270,
          duration: 1.38 * durMult,
          damage: Math.round(boss.atk * 1.95 * rageMult),
          color: '#a855f7',
          secondaryColor: '#e879f9',
          label: '亡灵新星环',
          vfxKind: 'shatter',
        });
      }
      break;
    }

    case 'boss_spider': {
      if (step === 0) {
        shout(raged ? '狂暴剧毒蛛网·三连封锁！' : '领教蜘蛛王后的剧毒蛛网！');
        const angles = raged ? [ang - 0.48, ang, ang + 0.48] : [ang - 0.25, ang + 0.25];
        angles.forEach((a, i) => {
          pushTg({
            kind: 'cone',
            x: boss.x,
            y: boss.y,
            angle: a,
            radius: 265,
            coneHalfAngle: raged ? 0.42 : 0.48,
            duration: (1.2 + i * 0.16) * durMult,
            damage: Math.round(boss.atk * 2.0 * rageMult),
            color: raged ? '#ec4899' : '#a855f7',
            secondaryColor: '#4ade80',
            label: '剧毒蛛网',
            vfxKind: 'shatter',
          });
        });
      } else if (step === 1) {
        shout(raged ? '万丝囚笼·拖入毒巢！' : '挣扎吧！毒丝牵引捕猎！');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 195,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.05 * rageMult),
          color: '#22c55e',
          secondaryColor: '#a855f7',
          label: '毒丝漩涡',
          vfxKind: 'vortex',
          pullStrength: 92,
          lifestealPct: 0.04,
        });
      } else {
        shout(raged ? '猎杀时刻·连环毒牙扑袭！' : '锁死猎物！猛毒飞扑突袭！');
        pushTg({
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: ang,
          radius: 320,
          width: 86,
          duration: 1.15 * durMult,
          damage: Math.round(boss.atk * 2.15 * rageMult),
          color: '#d946ef',
          secondaryColor: '#4ade80',
          label: '猛毒扑袭',
          vfxKind: 'claw',
          chargeToEnd: true,
          knockback: 160,
        });
      }
      break;
    }

    case 'boss_barlog': {
      if (step === 0) {
        shout(raged ? '炎魔狂暴！内外熔岩双环震裂！' : '蝼蚁，感受内外双环熔岩震裂吧！');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 145,
          duration: 1.15 * durMult,
          damage: Math.round(boss.atk * 2.05 * rageMult),
          color: '#f97316',
          secondaryColor: '#fde047',
          label: '熔岩内震',
          vfxKind: 'meteor',
          knockback: 150,
        });
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 130,
          radius: 295,
          duration: 1.7 * durMult,
          damage: Math.round(boss.atk * 2.1 * rageMult),
          color: '#ef4444',
          secondaryColor: '#fb923c',
          label: '熔岩外环波',
          vfxKind: 'ring',
          knockback: 170,
        });
      } else if (step === 1) {
        shout(raged ? '炼狱战车·焚焰冲锋践踏！' : '碾碎一切！炎魔烈焰冲锋！');
        pushTg({
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: ang,
          radius: 360,
          width: 102,
          duration: 1.2 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#f97316',
          secondaryColor: '#fef08a',
          label: '炎魔烈焰冲锋',
          vfxKind: 'tornado',
          chargeToEnd: true,
          knockback: 195,
        });
      } else {
        shout(raged ? '赤焰天罚·七星炼狱火雨！' : '天空燃烧吧！地狱火流星雨！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : boss.x + (Math.random() - 0.5) * 380,
            y: i === 0 ? ctx.hero.y : boss.y + (Math.random() - 0.5) * 280,
            angle: 0,
            radius: 112,
            duration: (1.18 + i * 0.16) * durMult,
            damage: Math.round(boss.atk * 2.05 * rageMult),
            color: '#ef4444',
            secondaryColor: '#fde047',
            label: '地狱火流星',
            vfxKind: 'meteor',
          });
        }
      }
      break;
    }

    case 'boss_ice_dragon': {
      if (step === 0) {
        shout(raged ? '极寒龙息·冰封十字灭绝！' : '接受极寒龙息的永恒冻结吧！');
        const angles = raged ? [ang, ang + Math.PI / 2, ang - Math.PI / 2, ang + Math.PI] : [ang, ang + Math.PI];
        angles.forEach((a, i) => {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: a,
            radius: 370,
            width: 92,
            duration: (1.25 + i * 0.1) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#38bdf8',
            secondaryColor: '#e0f2fe',
            label: '极寒龙息',
            vfxKind: 'laser_beam',
          });
        });
      } else if (step === 1) {
        shout(raged ? '冰龙龙鳞结界·绝对零度冰环！' : '霜鳞护体！贴近龙腹躲避绝对零度环！');
        ctx.grantBossWard(boss, raged ? 0.07 : 0.05, '#38bdf8', '冰晶龙鳞盾');
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 108,
          radius: 315,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#0ea5e9',
          secondaryColor: '#bae6fd',
          label: '绝对零度冰环',
          vfxKind: 'frost_ring',
          knockback: 175,
        });
      } else {
        shout(raged ? '暴风雪灭世·万千冰枪贯天！' : '暴风雪冰枪雨，刺穿大地！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : ctx.hero.x + (Math.random() - 0.5) * 320,
            y: i === 0 ? ctx.hero.y : ctx.hero.y + (Math.random() - 0.5) * 240,
            angle: 0,
            radius: 106,
            duration: (1.18 + i * 0.15) * durMult,
            damage: Math.round(boss.atk * 2.1 * rageMult),
            color: '#38bdf8',
            secondaryColor: '#ffffff',
            label: '极寒冰枪',
            vfxKind: 'shatter',
          });
        }
      }
      break;
    }

    case 'boss_demon_emperor': {
      if (step === 0) {
        shout(raged ? '混沌灭世狂潮·六星陨石雨！' : '跪伏吧！混沌陨石灭世降临！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : boss.x + (Math.random() - 0.5) * 410,
            y: i === 0 ? ctx.hero.y : boss.y + (Math.random() - 0.5) * 300,
            angle: 0,
            radius: 118,
            duration: (1.22 + i * 0.14) * durMult,
            damage: Math.round(boss.atk * 2.2 * rageMult),
            color: '#f43f5e',
            secondaryColor: '#a855f7',
            label: '混沌陨石',
            vfxKind: 'comet',
          });
        }
      } else if (step === 1) {
        shout(raged ? '深渊奇点·吞噬星河的黑洞坍缩！' : '感受引力绝望！深渊黑洞坍缩！');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 235,
          duration: 1.55 * durMult,
          damage: Math.round(boss.atk * 2.25 * rageMult),
          color: '#9333ea',
          secondaryColor: '#f43f5e',
          label: '黑洞坍缩',
          vfxKind: 'vortex',
          pullStrength: 115,
          knockback: 210,
        });
      } else {
        shout(raged ? '暗影瞬杀·魔皇灭世八方斩！' : '在你身后！魔皇瞬影十字杀！');
        ctx.blinkBossNearHero(boss, 130, '#f43f5e', 'blood_cross');
        ang = Math.atan2(ctx.hero.y - boss.y, ctx.hero.x - boss.x);
        const rays = raged ? 6 : 4;
        for (let i = 0; i < rays; i++) {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: ang + (i * Math.PI * 2) / rays,
            radius: 380,
            width: 90,
            duration: (1.25 + (i % 2) * 0.12) * durMult,
            damage: Math.round(boss.atk * 2.2 * rageMult),
            color: '#f43f5e',
            secondaryColor: '#fde047',
            label: '瞬影灭世斩',
            vfxKind: 'cross_slash',
          });
        }
      }
      break;
    }

    case 'boss_ignis': {
      if (step === 0) {
        shout(raged ? '炽焰狂暴！焚谷三连炼狱龙息！' : '在熔岩炎龙的吐息中融化吧！');
        const angles = raged ? [ang - 0.44, ang, ang + 0.44] : [ang - 0.22, ang + 0.22];
        angles.forEach((a, i) => {
          pushTg({
            kind: 'cone',
            x: boss.x,
            y: boss.y,
            angle: a,
            radius: 290,
            coneHalfAngle: 0.46,
            duration: (1.2 + i * 0.15) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#f97316',
            secondaryColor: '#fef08a',
            label: '炼狱龙息',
            vfxKind: 'tornado',
          });
        });
      } else if (step === 1) {
        shout(raged ? '地核喷发·内外熔核双爆波！' : '大地裂开！熔核地裂震荡波！');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 148,
          duration: 1.15 * durMult,
          damage: Math.round(boss.atk * 2.1 * rageMult),
          color: '#fb923c',
          secondaryColor: '#fde047',
          label: '熔核内爆',
          vfxKind: 'meteor',
        });
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 132,
          radius: 310,
          duration: 1.68 * durMult,
          damage: Math.round(boss.atk * 2.15 * rageMult),
          color: '#ef4444',
          secondaryColor: '#fb923c',
          label: '熔岩外环浪',
          vfxKind: 'ring',
          knockback: 185,
        });
      } else {
        shout(raged ? '炎龙俯冲·焚尽炽焰裂谷！' : '迎击炎龙的炙热冲锋吧！');
        pushTg({
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: ang,
          radius: 390,
          width: 106,
          duration: 1.2 * durMult,
          damage: Math.round(boss.atk * 2.25 * rageMult),
          color: '#f97316',
          secondaryColor: '#fde047',
          label: '炎龙俯冲',
          vfxKind: 'laser_beam',
          chargeToEnd: true,
          knockback: 200,
        });
      }
      break;
    }

    case 'boss_frostqueen': {
      if (step === 0) {
        shout(raged ? '永冻极光·八方绝对零度射线！' : '霜魂之令，冰封极光四象！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: ang + (i * Math.PI * 2) / count,
            radius: 375,
            width: 86,
            duration: (1.25 + (i % 2) * 0.12) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#38bdf8',
            secondaryColor: '#e0f2fe',
            label: '霜魂极光',
            vfxKind: 'laser_beam',
          });
        }
      } else if (step === 1) {
        shout(raged ? '女皇冰心护体·极寒霜牢引爆！' : '永冻结界展开！注意避开冰环外圈！');
        ctx.grantBossWard(boss, raged ? 0.075 : 0.05, '#7dd3fc', '永冻冰甲');
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 106,
          radius: 310,
          duration: 1.48 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#0ea5e9',
          secondaryColor: '#bae6fd',
          label: '永冻冰牢环',
          vfxKind: 'frost_ring',
          pullStrength: 80,
        });
      } else {
        shout(raged ? '极光星陨·六连霜星坠天！' : '霜星天降，冻结你的一切生机！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : ctx.hero.x + (Math.random() - 0.5) * 330,
            y: i === 0 ? ctx.hero.y : ctx.hero.y + (Math.random() - 0.5) * 240,
            angle: 0,
            radius: 110,
            duration: (1.18 + i * 0.15) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#38bdf8',
            secondaryColor: '#c084fc',
            label: '霜星陨落',
            vfxKind: 'comet',
          });
        }
      }
      break;
    }

    case 'boss_dracula': {
      if (step === 0) {
        shout(raged ? '血月当空·猩红圣域噬血狂潮！' : '献上你的鲜血！血月猩红阵！');
        const count = raged ? 5 : 3;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: ctx.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 220),
            y: ctx.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 180),
            angle: 0,
            radius: 112,
            duration: (1.2 + i * 0.15) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#e11d48',
            secondaryColor: '#fda4af',
            label: '血月汲血阵',
            vfxKind: 'blood_moon',
            lifestealPct: 0.06,
          });
        }
      } else if (step === 1) {
        shout(raged ? '猩红大公裁决·十字血刃贯裂！' : '跪倒在猩红十字裁决之下！');
        const dirs = raged ? [ang, ang + Math.PI / 2, ang + Math.PI, ang - Math.PI / 2] : [ang, ang + Math.PI / 2];
        dirs.forEach((a, i) => {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: a,
            radius: 365,
            width: 90,
            duration: (1.22 + i * 0.1) * durMult,
            damage: Math.round(boss.atk * 2.2 * rageMult),
            color: '#f43f5e',
            secondaryColor: '#9f1239',
            label: '猩红十字斩',
            vfxKind: 'blood_cross',
            lifestealPct: 0.05,
          });
        });
      } else {
        shout(raged ? '暗夜魔蝠瞬闪·猩红血爆环！' : '化作血影！暗夜蝠影瞬杀！');
        ctx.blinkBossNearHero(boss, 115, '#e11d48', 'blood_moon');
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 96,
          radius: 285,
          duration: 1.38 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#e11d48',
          secondaryColor: '#c084fc',
          label: '暗夜血爆环',
          vfxKind: 'blood_cross',
          pullStrength: 85,
          lifestealPct: 0.06,
        });
      }
      break;
    }

    case 'boss_lucifer': {
      if (step === 0) {
        shout(raged ? '炽天审判·星穹四极神罚激光！' : '感受陨落圣光的十字制裁吧！');
        const dirs = raged ? [ang, ang + Math.PI / 2, ang + Math.PI, ang - Math.PI / 2] : [ang, ang + Math.PI];
        dirs.forEach((a, i) => {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: a,
            radius: 400,
            width: 94,
            duration: (1.25 + i * 0.1) * durMult,
            damage: Math.round(boss.atk * 2.25 * rageMult),
            color: '#818cf8',
            secondaryColor: '#fde047',
            label: '星穹神罚',
            vfxKind: 'laser_beam',
          });
        });
        pushTg({
          kind: 'circle',
          x: ctx.hero.x,
          y: ctx.hero.y,
          angle: 0,
          radius: 118,
          duration: 1.38 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#fde047',
          secondaryColor: '#818cf8',
          label: '圣光审判柱',
          vfxKind: 'orbital_laser',
        });
      } else if (step === 1) {
        shout(raged ? '堕天圣剑阵·八柄苍穹圣剑贯杀！' : '万剑裁决！堕天圣剑雨降临！');
        const count = raged ? 7 : 5;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : boss.x + (Math.random() - 0.5) * 420,
            y: i === 0 ? ctx.hero.y : boss.y + (Math.random() - 0.5) * 300,
            angle: 0,
            radius: 108,
            duration: (1.16 + i * 0.14) * durMult,
            damage: Math.round(boss.atk * 2.15 * rageMult),
            color: '#fbbf24',
            secondaryColor: '#c084fc',
            label: '堕天圣剑',
            vfxKind: 'sword_fall',
          });
        }
      } else {
        shout(raged ? '炽天光翼护盾·内外双雷审判！' : '圣域结界开启！迎接炽天双重雷罚！');
        ctx.grantBossWard(boss, raged ? 0.075 : 0.05, '#fde047', '炽天圣盾');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 145,
          duration: 1.15 * durMult,
          damage: Math.round(boss.atk * 2.15 * rageMult),
          color: '#fde047',
          secondaryColor: '#818cf8',
          label: '炽天内雷',
          vfxKind: 'lightning',
        });
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 132,
          radius: 325,
          duration: 1.68 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          color: '#818cf8',
          secondaryColor: '#fde047',
          label: '星穹审判环',
          vfxKind: 'orbital_laser',
          knockback: 185,
        });
      }
      break;
    }

    case 'boss_chaos': {
      if (step === 0) {
        shout(raged ? '创世终焉·六星天陨与神光齐降！' : '吾即创世与毁灭！终焉星陨雨！');
        const count = raged ? 6 : 4;
        for (let i = 0; i < count; i++) {
          pushTg({
            kind: 'circle',
            x: i === 0 ? ctx.hero.x : boss.x + (Math.random() - 0.5) * 440,
            y: i === 0 ? ctx.hero.y : boss.y + (Math.random() - 0.5) * 320,
            angle: 0,
            radius: 120,
            duration: (1.22 + i * 0.12) * durMult,
            damage: Math.round(boss.atk * 2.3 * rageMult),
            color: i % 2 === 0 ? '#fde047' : '#f43f5e',
            secondaryColor: '#c084fc',
            label: '创世星陨',
            vfxKind: 'comet',
          });
        }
        if (raged) {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: ang,
            radius: 430,
            width: 102,
            duration: 1.35 * durMult,
            damage: Math.round(boss.atk * 2.35 * rageMult),
            color: '#fde047',
            secondaryColor: '#f43f5e',
            label: '创世神光',
            vfxKind: 'laser_beam',
          });
        }
      } else if (step === 1) {
        shout(raged ? '混沌奇点坍缩·内外创世毁灭波！' : '回归虚无！创世奇点引力坍缩！');
        ctx.grantBossWard(boss, raged ? 0.07 : 0.045, '#fde047', '创世神盾');
        pushTg({
          kind: 'circle',
          x: boss.x,
          y: boss.y,
          angle: 0,
          radius: 165,
          duration: 1.32 * durMult,
          damage: Math.round(boss.atk * 2.25 * rageMult),
          color: '#c084fc',
          secondaryColor: '#fde047',
          label: '奇点坍缩',
          vfxKind: 'vortex',
          pullStrength: 118,
        });
        pushTg({
          kind: 'donut',
          x: boss.x,
          y: boss.y,
          angle: 0,
          innerRadius: 148,
          radius: 345,
          duration: 1.82 * durMult,
          damage: Math.round(boss.atk * 2.3 * rageMult),
          color: '#f43f5e',
          secondaryColor: '#fde047',
          label: '创世灭绝环',
          vfxKind: 'orbital_laser',
          knockback: 215,
        });
      } else {
        shout(raged ? '神魔瞬灭八荒·万道神罚降临！' : '瞬降虚空！神魔六芒裁决！');
        ctx.blinkBossNearHero(boss, 145, '#fde047', 'orbital_laser');
        ang = Math.atan2(ctx.hero.y - boss.y, ctx.hero.x - boss.x);
        const rays = raged ? 6 : 4;
        for (let i = 0; i < rays; i++) {
          pushTg({
            kind: 'line',
            x: boss.x,
            y: boss.y,
            angle: ang + (i * Math.PI * 2) / rays,
            radius: 420,
            width: 92,
            duration: (1.28 + (i % 2) * 0.12) * durMult,
            damage: Math.round(boss.atk * 2.3 * rageMult),
            color: i % 2 === 0 ? '#fde047' : '#f43f5e',
            secondaryColor: '#ffffff',
            label: '八荒神罚光',
            vfxKind: 'laser_beam',
          });
        }
        pushTg({
          kind: 'circle',
          x: ctx.hero.x,
          y: ctx.hero.y,
          angle: 0,
          radius: 116,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.25 * rageMult),
          color: '#fbbf24',
          secondaryColor: '#f43f5e',
          label: '终焉圣剑',
          vfxKind: 'sword_fall',
        });
      }
      break;
    }

    default: {
      shout(raged ? '狂暴重击降临！' : '承受领主的怒火吧！');
      pushTg({
        kind: 'circle',
        x: ctx.hero.x,
        y: ctx.hero.y,
        angle: 0,
        radius: 135,
        duration: 1.25 * durMult,
        damage: Math.round(boss.atk * 2.0 * rageMult),
        color: boss.color || '#ef4444',
        secondaryColor: '#fde047',
        label: '领主震击',
        vfxKind: 'pillar',
      });
    }
  }

  // Bind Boss physical windup/charge posture directly to the cast telegraph(s)
  const added = ctx.telegraphs.slice(castStartIdx);
  if (added.length > 0) {
    const chargeTg = added.find((tg) => tg.chargeToEnd && tg.kind === 'line');
    const primary = chargeTg ?? added[0];
    const castAng = primary.kind === 'line' || primary.kind === 'cone' ? primary.angle : ang;
    boss.facing = castAng;
    if (chargeTg) {
      boss.bossAction = {
        kind: 'dash_windup',
        elapsed: 0,
        duration: chargeTg.duration,
        angle: chargeTg.angle,
      };
    } else if (primary.kind === 'line' || primary.kind === 'cone') {
      boss.bossAction = {
        kind: 'cast_charge',
        elapsed: 0,
        duration: primary.duration,
        angle: castAng,
        style: 'beam',
      };
    } else {
      boss.bossAction = {
        kind: 'cast_charge',
        elapsed: 0,
        duration: primary.duration,
        angle: castAng,
        style: primary.kind === 'donut' || primary.vfxKind === 'vortex' ? 'vortex' : 'slam',
      };
    }
  }
}
