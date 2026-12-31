import type { MoyuGameEngine } from '../gameEngine';
import { HERO_CLASSES } from '../data';
import type { SkillDef, MonsterEntity } from '../types';
import { sound } from '../audio';

export function executeRegularSkill(this:MoyuGameEngine, skill: SkillDef, target: MonsterEntity | null, aimed: boolean) {
  const reach = aimed ? skill.range : 125;
  const tx = target ? target.x : this.hero.x + Math.cos(this.hero.facing) * reach;
  const ty = target ? target.y : this.hero.y + Math.sin(this.hero.facing) * reach;
  this.hero.facing = Math.atan2(ty - this.hero.y, tx - this.hero.x);
  const mastery = this.hero.skillMastery || 0;
  const classDef = HERO_CLASSES[this.hero.classId];

  // ==================== NECROMANCER [1]: 骸骨大军召唤 (亡灵战士/骨法师军团 + 满编狂暴新星) ====================
  if (skill.visual === 'necro_summon') {
    sound.playNecroSummon();
    const isXp = this.now() < this.hero.xpActiveUntil;
    const cap = isXp ? 6 : 4;
    let raised = 0;
    for (let i = 0; i < 2; i++) {
      if (this.summons.length >= cap) break;
      const kind = this.summons.filter((s) => s.kind === 'bone_mage').length < Math.floor((this.summons.length + 1) / 2)
        ? 'bone_mage'
        : 'skeleton';
      const ang = this.hero.facing + (i === 0 ? -0.75 : 0.75);
      this.spawnNecroSummon(
        kind,
        this.hero.x + Math.cos(ang) * 58,
        this.hero.y + Math.sin(ang) * 44
      );
      raised++;
    }
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: skill.aoeRadius,
      color: '#2dd4bf',
      secondaryColor: '#a855f7',
      life: 0.54,
      maxLife: 0.54,
      kind: 'soul_ring',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y - 14, '#2dd4bf', 26, 175);
    if (raised === 0) {
      // Army already at cap -> heal all summons & grant 5s Frenzy + soul nova!
      const frenzyUntil = this.now() + 5000;
      this.summons.forEach((s) => {
        s.hp = s.maxHp;
        s.life = Math.min(s.maxLife, s.life + 10);
        s.frenzyUntil = frenzyUntil;
      });
      this.addFloatingText(this.hero.x, this.hero.y - 84, '💀 亡灵狂暴 · 攻速+40%!', '#2dd4bf', 17, true);
    } else {
      this.addFloatingText(
        this.hero.x,
        this.hero.y - 82,
        `💀 唤起亡灵 ×${raised}（${this.summons.length}/${cap}）`,
        '#2dd4bf',
        16,
        true
      );
    }
    this.damageMonstersInRadius(this.hero.x, this.hero.y, skill.aoeRadius, skill.damageMult, 0.12);
    return;
  }

  // ==================== NECROMANCER [2]: 连锁骸骨尸爆 (连环引爆最多 5 具残骸 / 单体保底魂核爆裂) ====================
  if (skill.visual === 'corpse_blast') {
    const nearbyCorpses = this.corpses
      .filter((c) => Math.hypot(c.x - tx, c.y - ty) <= 300)
      .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))
      .slice(0, 5);

    if (nearbyCorpses.length > 0) {
      this.screenShake = Math.max(this.screenShake, Math.min(3.4, 1.5 + nearbyCorpses.length * 0.4));
      nearbyCorpses.forEach((c, idx) => {
        sound.playCorpseExplosion(idx);
        const cIdx = this.corpses.indexOf(c);
        if (cIdx >= 0) this.corpses.splice(cIdx, 1);
        const blastR = skill.aoeRadius + (c.bossCorpse ? 45 : 0);
        this.slashes.push(
          {
            x: c.x,
            y: c.y,
            angle: 0,
            radius: blastR,
            color: '#2dd4bf',
            secondaryColor: '#a855f7',
            life: 0.56 + idx * 0.06,
            maxLife: 0.56 + idx * 0.06,
            kind: 'corpse_nova',
          },
          {
            x: c.x,
            y: c.y,
            angle: 0,
            radius: blastR * 0.85,
            color: '#a855f7',
            secondaryColor: '#5eead4',
            life: 0.48,
            maxLife: 0.48,
            kind: 'ring',
          }
        );
        this.spawnBurstParticles(c.x, c.y - 10, idx % 2 === 0 ? '#2dd4bf' : '#c084fc', 26, 220);
        const chainBonus = 1 + idx * 0.14 + (c.bossCorpse ? 0.35 : 0);
        this.damageMonstersInRadius(c.x, c.y, blastR, skill.damageMult * chainBonus, 0.22);
      });
      this.addFloatingText(
        tx,
        ty - 88,
        nearbyCorpses.length > 1 ? `☠ ${nearbyCorpses.length} 连环尸爆!!` : '☠ 骸骨尸爆!',
        '#5eead4',
        19,
        true
      );
    } else {
      // No corpses around (e.g. solo boss opener): detonate condensed Soul Core & leave a fresh corpse!
      sound.playCorpseExplosion(0);
      this.screenShake = Math.max(this.screenShake, 1.5);
      this.slashes.push({
        x: tx,
        y: ty,
        angle: 0,
        radius: skill.aoeRadius * 0.9,
        color: '#a855f7',
        secondaryColor: '#2dd4bf',
        life: 0.54,
        maxLife: 0.54,
        kind: 'corpse_nova',
      });
      this.spawnBurstParticles(tx, ty - 12, '#a855f7', 28, 200);
      this.damageMonstersInRadius(tx, ty, skill.aoeRadius * 0.9, skill.damageMult * 0.82, 0.18);
      this.spawnCorpse(tx, ty, false);
      this.addFloatingText(tx, ty - 84, '☠ 幽冥魂爆 · 凝骸!', '#c084fc', 17, true);
    }
    return;
  }

  // ==================== NECROMANCER [3]: 噬魂回旋骨镰 (直线贯穿聚怪 + 吸血 + 斩杀化骨) ====================
  if (skill.visual === 'soul_scythe') {
    sound.playSoulScythe();
    this.screenShake = Math.max(this.screenShake, Math.min(2.6, 1.5 + mastery * 0.2));
    const baseAngle = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const beamLen = skill.range + mastery * 22;
    const endX = this.hero.x + Math.cos(baseAngle) * beamLen;
    const endY = this.hero.y + Math.sin(baseAngle) * beamLen;
    const mult = skill.damageMult * (1 + mastery * 0.16);
    if (mastery > 0) {
      this.addFloatingText(this.hero.x, this.hero.y - 92, `✦${classDef.masteryTitle} Lv.${mastery}✦`, '#2dd4bf', 18, true);
    }

    const { damage, isCrit } = this.calcHeroDamage(mult, target, 0.26);
    this.projectiles.push({
      id: this.nextEffectId(),
      x: this.hero.x + Math.cos(baseAngle) * 20,
      y: this.hero.y - 16 + Math.sin(baseAngle) * 12,
      tx: endX,
      ty: endY,
      vx: Math.cos(baseAngle) * 760,
      vy: Math.sin(baseAngle) * 760,
      speed: 760,
      damage,
      isCrit,
      color: '#2dd4bf',
      radius: 26,
      kind: 'scythe',
      pierce: true,
      hitIds: [],
      lifestealPct: 0.2,
      raiseSkeletonOnKill: true,
      isMagic: true,
      skillTag: skill.name,
      life: (beamLen + 40) / 760,
    });
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      tx: endX,
      ty: endY,
      angle: baseAngle,
      radius: 52 + mastery * 6,
      color: '#14b8a6',
      secondaryColor: '#c084fc',
      life: 0.44,
      maxLife: 0.44,
      kind: 'laser_beam',
    });
    this.spawnBurstParticles(this.hero.x + Math.cos(baseAngle) * 24, this.hero.y - 14, '#2dd4bf', 24, 195);
    return;
  }

  // ==================== WARRIOR: 飞天连斩 (6~9段残影浮空瞬移连斩) ====================
  if (skill.visual === 'flying_slash') {
    const anchor = target || this.findNearestMonster(this.hero.x, this.hero.y, skill.range + 80);
    if (!anchor) {
      this.addFloatingText(this.hero.x, this.hero.y - 60, '附近没有目标', '#94a3b8', 13);
      return;
    }
    const totalHits = skill.hits + Math.min(3, mastery);
    const title = mastery > 0 ? `✦${classDef.masteryTitle} Lv.${mastery}✦` : skill.name + '!';
    this.addFloatingText(this.hero.x, this.hero.y - 84, title, mastery > 0 ? '#fde047' : skill.color, 19, true);
    const now = this.now();
    for (let i = 0; i < totalHits; i++) {
      this.queueCombo({
        executeAt: now + i * 105,
        targetId: anchor.id,
        skill: { ...skill, hits: totalHits, damageMult: skill.damageMult * (1 + mastery * 0.14) },
        hitIdx: i,
      });
    }
    return;
  }

  // ==================== VAMPIRE [1]: 猩红瞬步穿刺 (穿怪位移突进 + 血径撕裂吸血) ====================
  if (skill.visual === 'blood_dash') {
    sound.playDash();
    sound.playSlash(true);
    const ang = this.hero.facing;
    const startX = this.hero.x;
    const startY = this.hero.y;
    const dashLen = 165;
    const dirX = Math.cos(ang);
    const dirY = Math.sin(ang);

    for (let i = 0; i < 4; i++) {
      this.afterimages.push({
        x: startX + dirX * (dashLen * (i / 4)),
        y: startY + dirY * (dashLen * (i / 4)),
        facing: ang,
        color: '#f43f5e',
        life: 0.42 - i * 0.04,
        maxLife: 0.42,
      });
    }

    this.hero.x = startX + dirX * dashLen;
    this.hero.y = startY + dirY * dashLen;
    this.resolvePropCollisions(this.hero, 18);
    this.hero.dashAnimTimer = 0.22;
    this.hero.invincibleUntil = Math.max(this.hero.invincibleUntil, this.now() + 260);
    this.hero.targetX = null;
    this.hero.targetY = null;

    this.slashes.push(
      {
        x: startX,
        y: startY,
        tx: this.hero.x,
        ty: this.hero.y,
        angle: ang,
        radius: 56,
        color: '#f43f5e',
        secondaryColor: '#fda4af',
        life: 0.36,
        maxLife: 0.36,
        kind: 'laser_beam',
      },
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: ang,
        radius: 88,
        color: '#f43f5e',
        secondaryColor: '#fff1f2',
        life: 0.34,
        maxLife: 0.34,
        kind: 'cross_slash',
      }
    );
    this.spawnBurstParticles(this.hero.x, this.hero.y, '#f43f5e', 24, 185);

    let totalDealt = 0;
    const lineHalfW = 58;
    for (const m of [...this.monsters]) {
      const mx = m.x - startX;
      const my = m.y - startY;
      const proj = mx * dirX + my * dirY;
      const perp = Math.abs(mx * -dirY + my * dirX);
      if (proj >= -24 && proj <= dashLen + 36 + m.radius && perp <= lineHalfW + m.radius) {
        const { damage, isCrit, suppressed } = this.calcHeroDamage(skill.damageMult, m, 0.16);
        totalDealt += this.applyDamageToMonster(m, damage, isCrit, false, suppressed, false, false);
      }
    }
    const rivalHit = this.calcHeroDamage(skill.damageMult, null, 0.16);
    this.damageHostileRivals(this.hero.x, this.hero.y, 110, rivalHit.damage, rivalHit.isCrit);
    if (totalDealt > 0) this.lifeSteal(Math.round(totalDealt * 0.16));
    return;
  }

  // ==================== VAMPIRE [2]: 暗夜魔蝠群 (6 只追踪吸血魔蝠散射猎杀) ====================
  if (skill.visual === 'blood_storm') {
    sound.playSlash(true);
    const candidates = [...this.monsters]
      .filter((m) => Math.hypot(m.x - this.hero.x, m.y - this.hero.y) <= 440)
      .sort((a, b) => Math.hypot(a.x - this.hero.x, a.y - this.hero.y) - Math.hypot(b.x - this.hero.x, b.y - this.hero.y));

    const batCount = this.now() < this.hero.xpActiveUntil ? 8 : 6;
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 105,
      color: '#e11d48',
      secondaryColor: '#c084fc',
      life: 0.44,
      maxLife: 0.44,
      kind: 'rune_circle',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y - 20, '#f43f5e', 24, 170);

    for (let i = 0; i < batCount; i++) {
      const mob = candidates.length > 0 ? candidates[i % candidates.length] : null;
      const spreadAng = this.hero.facing + ((i - (batCount - 1) / 2) * Math.PI * 2) / batCount;
      const sx = this.hero.x + Math.cos(spreadAng) * 28;
      const sy = this.hero.y - 22 + Math.sin(spreadAng) * 18;
      const { damage, isCrit } = this.calcHeroDamage(skill.damageMult, mob, 0.14);
      this.projectiles.push({
        id: this.nextEffectId(),
        x: sx,
        y: sy,
        tx: mob ? mob.x : this.hero.x + Math.cos(spreadAng) * 260,
        ty: mob ? mob.y : this.hero.y + Math.sin(spreadAng) * 260,
        targetMonsterId: mob?.id,
        speed: 520 + (i % 3) * 55,
        damage,
        isCrit,
        color: i % 2 === 0 ? '#f43f5e' : '#c084fc',
        radius: 11,
        kind: 'bat',
        isMagic: false,
        lifestealPct: 0.2,
        life: 1.5,
      });
    }
    return;
  }

  // ==================== VAMPIRE [3]: 猩红十字裁决 (血月聚怪封印 + 巨型绯红圣十字爆破) ====================
  if (skill.visual === 'blood_cycle') {
    sound.playThunder();
    sound.playSlash(true);
    this.screenShake = Math.max(this.screenShake, Math.min(2.6, 1.8 + mastery * 0.2));
    const mult = skill.damageMult * (1 + mastery * 0.16);
    if (mastery > 0) {
      this.addFloatingText(tx, ty - 95, `✦${classDef.masteryTitle} Lv.${mastery}✦`, '#fb7185', 18, true);
    }

    // Pull nearby enemies cleanly into the Crimson Cross seal center!
    const pullRadius = skill.aoeRadius + mastery * 16;
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - tx, m.y - ty);
      if (d > 24 && d <= pullRadius + 40) {
        const pull = Math.min(d - 20, m.isBoss ? 24 : 78);
        m.x += ((tx - m.x) / d) * pull;
        m.y += ((ty - m.y) / d) * pull;
      }
    }

    this.slashes.push(
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: pullRadius,
        color: '#e11d48',
        secondaryColor: '#fda4af',
        life: 0.68,
        maxLife: 0.68,
        kind: 'rune_circle',
      },
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: pullRadius * 0.92,
        color: '#f43f5e',
        secondaryColor: '#fff1f2',
        life: 0.62,
        maxLife: 0.62,
        kind: 'blood_cross',
      },
      {
        x: tx,
        y: ty,
        tx: this.hero.x,
        ty: this.hero.y,
        angle: 0,
        radius: 42,
        color: '#f43f5e',
        secondaryColor: '#fda4af',
        life: 0.5,
        maxLife: 0.5,
        kind: 'drain_beam',
      }
    );
    this.spawnBurstParticles(tx, ty, '#f43f5e', 42, 230);
    const totalDealt = this.damageMonstersInRadius(tx, ty, pullRadius, mult, 0.28);
    if (totalDealt > 0) {
      this.lifeSteal(Math.round(totalDealt * (0.22 + mastery * 0.02)));
    }
    return;
  }

  // ==================== GUNNER [1]: 烈焰震荡霰弹 (近距5~7发强击退散弹 + 战术滑步) ====================
  if (skill.visual === 'gun_buckshot') {
    sound.playGunshot(true);
    const isXp = this.now() < this.hero.xpActiveUntil;
    const pellets = isXp ? 7 : 5;
    const spread = isXp ? 0.12 : 0.16;
    const baseAngle = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const speed = 960;
    const half = (pellets - 1) / 2;

    // Tactical shotgun recoil step backward
    this.hero.x -= Math.cos(baseAngle) * 20;
    this.hero.y -= Math.sin(baseAngle) * 14;
    this.resolvePropCollisions(this.hero, 18);

    this.slashes.push({
      x: this.hero.x + Math.cos(baseAngle) * 24,
      y: this.hero.y + Math.sin(baseAngle) * 16,
      angle: baseAngle,
      radius: 95,
      color: '#fb923c',
      secondaryColor: '#fde047',
      life: 0.24,
      maxLife: 0.24,
      kind: 'arc',
    });
    this.spawnBurstParticles(
      this.hero.x + Math.cos(baseAngle) * 24,
      this.hero.y - 16 + Math.sin(baseAngle) * 14,
      '#fb923c',
      16,
      175
    );
    for (let i = 0; i < pellets; i++) {
      const ang = baseAngle + (i - half) * spread;
      const { damage, isCrit } = this.calcHeroDamage(skill.damageMult, target, 0.12);
      this.projectiles.push({
        id: this.nextEffectId(),
        x: this.hero.x + Math.cos(ang) * 20,
        y: this.hero.y - 16 + Math.sin(ang) * 12,
        tx: this.hero.x + Math.cos(ang) * (skill.range + 40),
        ty: this.hero.y - 16 + Math.sin(ang) * (skill.range + 40),
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        speed,
        damage,
        isCrit,
        color: i % 2 === 0 ? '#fde047' : '#fb923c',
        radius: 9,
        kind: 'bullet',
        pierce: true,
        hitIds: [],
        knockback: 260,
        isMagic: false,
        life: (skill.range + 50) / speed,
      });
    }
    return;
  }

  // ==================== GUNNER [2]: 磁暴三联雷阵 (三角三雷同步引爆 + 紫电电磁网) ====================
  if (skill.visual === 'gun_grenade') {
    sound.playGunshot(true);
    sound.playThunder();
    this.screenShake = Math.max(this.screenShake, 1.8);
    const triDist = 66;
    const mines = [0, 1, 2].map((idx) => {
      const a = this.hero.facing + (idx * Math.PI * 2) / 3;
      return { x: tx + Math.cos(a) * triDist, y: ty + Math.sin(a) * triDist * 0.72 };
    });
    mines.forEach((pt, idx) => {
      const nextPt = mines[(idx + 1) % 3];
      this.slashes.push(
        {
          x: this.hero.x,
          y: this.hero.y,
          tx: pt.x,
          ty: pt.y,
          angle: this.hero.facing,
          radius: 36,
          color: '#fb923c',
          secondaryColor: '#fde047',
          life: 0.24,
          maxLife: 0.24,
          kind: 'bolt',
        },
        {
          x: pt.x,
          y: pt.y,
          angle: 0,
          radius: 92,
          color: '#a855f7',
          secondaryColor: '#fb923c',
          life: 0.62,
          maxLife: 0.62,
          kind: 'plasma_mine',
        },
        {
          x: pt.x,
          y: pt.y,
          tx: nextPt.x,
          ty: nextPt.y,
          angle: 0,
          radius: 26,
          color: '#c084fc',
          secondaryColor: '#38bdf8',
          life: 0.56,
          maxLife: 0.56,
          kind: 'chain_lightning',
        }
      );
    });
    this.spawnBurstParticles(tx, ty, '#a855f7', 40, 230);
    this.damageMonstersInRadius(tx, ty, skill.aoeRadius, skill.damageMult, 0.22);
    return;
  }

  // ==================== GUNNER [3]: 星核磁轨加农 (重型紫金等离子轨炮 + 终点核爆坍缩) ====================
  if (skill.visual === 'gun_cannon') {
    sound.playGunshot(true);
    sound.playThunder();
    this.screenShake = Math.max(this.screenShake, Math.min(2.8, 1.8 + mastery * 0.2));
    const baseAngle = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const beamLen = skill.range + mastery * 22;
    const endX = this.hero.x + Math.cos(baseAngle) * beamLen;
    const endY = this.hero.y + Math.sin(baseAngle) * beamLen;
    const mult = skill.damageMult * (1 + mastery * 0.18);

    if (mastery > 0) {
      this.addFloatingText(this.hero.x, this.hero.y - 92, `✦${classDef.masteryTitle} Lv.${mastery}✦`, '#c084fc', 18, true);
    }

    const blastX = target ? target.x : endX;
    const blastY = target ? target.y : endY;

    // Fusion core implosion pulls nearby mobs inward at detonation!
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - blastX, m.y - blastY);
      if (d > 20 && d <= skill.aoeRadius + 50) {
        const pull = Math.min(d - 18, m.isBoss ? 20 : 62);
        m.x += ((blastX - m.x) / d) * pull;
        m.y += ((blastY - m.y) / d) * pull;
      }
    }

    this.slashes.push(
      {
        x: this.hero.x,
        y: this.hero.y,
        tx: endX,
        ty: endY,
        angle: baseAngle,
        radius: 74 + mastery * 8,
        color: '#a855f7',
        secondaryColor: '#fde047',
        life: 0.54,
        maxLife: 0.54,
        kind: 'laser_beam',
      },
      {
        x: blastX,
        y: blastY,
        angle: 0,
        radius: skill.aoeRadius + mastery * 14,
        color: '#fb923c',
        secondaryColor: '#a855f7',
        life: 0.62,
        maxLife: 0.62,
        kind: 'plasma_mine',
      },
      {
        x: blastX,
        y: blastY,
        angle: 0,
        radius: skill.aoeRadius * 1.15,
        color: '#fde047',
        secondaryColor: '#c084fc',
        life: 0.55,
        maxLife: 0.55,
        kind: 'ring',
      }
    );
    this.spawnBurstParticles(blastX, blastY, '#c084fc', 36, 240);

    const dirX = Math.cos(baseAngle);
    const dirY = Math.sin(baseAngle);
    const lineHalfW = 58 + mastery * 4;
    for (const m of [...this.monsters]) {
      const mx = m.x - this.hero.x;
      const my = m.y - this.hero.y;
      const proj = mx * dirX + my * dirY;
      const perp = Math.abs(mx * -dirY + my * dirX);
      const inLine = proj >= -16 && proj <= beamLen + m.radius && perp <= lineHalfW + m.radius;
      const inBlast = Math.hypot(m.x - blastX, m.y - blastY) <= skill.aoeRadius + m.radius;
      if (inLine || inBlast) {
        const { damage, isCrit, suppressed } = this.calcHeroDamage(mult, m, 0.28);
        this.applyDamageToMonster(m, damage, isCrit, false, suppressed, false, false);
      }
    }
    const rivalHit = this.calcHeroDamage(mult, null, 0.28);
    this.damageHostileRivals(blastX, blastY, 135, rivalHit.damage, rivalHit.isCrit);
    return;
  }

  // ==================== ARCHER [1]: 裂风三连箭 (穿透风箭 + 遇敌轻盈后撤风步) ====================
  if (skill.visual === 'arrow_volley') {
    sound.playArrowShot(false);
    const isXp = this.now() < this.hero.xpActiveUntil;
    const countArrows = isXp ? 5 : 3;
    const spread = isXp ? 0.16 : 0.19;
    const baseAngle = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const speed = 880;
    const half = (countArrows - 1) / 2;

    // Nimble Ranger Wind-Step kite back if an enemy is dangerously close!
    if (target && Math.hypot(target.x - this.hero.x, target.y - this.hero.y) < 125) {
      this.afterimages.push({
        x: this.hero.x,
        y: this.hero.y,
        facing: baseAngle,
        color: '#34d399',
        life: 0.28,
        maxLife: 0.28,
      });
      this.hero.x -= Math.cos(baseAngle) * 32;
      this.hero.y -= Math.sin(baseAngle) * 22;
      this.resolvePropCollisions(this.hero, 18);
    }

    for (let i = 0; i < countArrows; i++) {
      const ang = baseAngle + (i - half) * spread;
      const { damage, isCrit } = this.calcHeroDamage(skill.damageMult, target, 0.14);
      this.projectiles.push({
        id: this.nextEffectId(),
        x: this.hero.x + Math.cos(ang) * 18,
        y: this.hero.y - 16 + Math.sin(ang) * 12,
        tx: this.hero.x + Math.cos(ang) * (skill.range + 60),
        ty: this.hero.y - 16 + Math.sin(ang) * (skill.range + 60),
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        speed,
        damage,
        isCrit,
        color: i === Math.floor(countArrows / 2) ? '#a7f3d0' : skill.color,
        radius: 10,
        kind: 'arrow',
        pierce: true,
        hitIds: [],
        isMagic: false,
        life: (skill.range + 80) / speed,
      });
    }
    return;
  }

  // ==================== ARCHER [2]: 翡翠圣羽箭雨 (斜落光羽箭幕 + 翡翠疾风阵) ====================
  if (skill.visual === 'arrow_rain') {
    sound.playArrowShot(true);
    this.screenShake = Math.max(this.screenShake, 1.2);
    this.slashes.push(
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: skill.aoeRadius,
        color: '#34d399',
        secondaryColor: '#fde047',
        life: 0.72,
        maxLife: 0.72,
        kind: 'rune_circle',
      },
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: skill.aoeRadius,
        color: '#34d399',
        secondaryColor: '#a7f3d0',
        life: 0.72,
        maxLife: 0.72,
        kind: 'arrow_barrage',
      }
    );
    this.spawnBurstParticles(tx, ty, '#34d399', 34, 195);
    this.damageMonstersInRadius(tx, ty, skill.aoeRadius, skill.damageMult, 0.24);
    return;
  }

  // ==================== ARCHER [3]: 追星贯日 (螺旋翡翠星芒贯穿极光矢) ====================
  if (skill.visual === 'arrow_snipe') {
    sound.playArrowShot(true);
    this.screenShake = Math.max(this.screenShake, Math.min(2.4, 1.5 + mastery * 0.2));
    const baseAngle = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const beamLen = skill.range + mastery * 26;
    const endX = this.hero.x + Math.cos(baseAngle) * beamLen;
    const endY = this.hero.y + Math.sin(baseAngle) * beamLen;
    const mult = skill.damageMult * (1 + mastery * 0.18);

    if (mastery > 0) {
      this.addFloatingText(this.hero.x, this.hero.y - 92, `✦${classDef.masteryTitle} Lv.${mastery}✦`, '#34d399', 18, true);
    }

    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      tx: endX,
      ty: endY,
      angle: baseAngle,
      radius: 48 + mastery * 6,
      color: '#10b981',
      secondaryColor: '#fde047',
      life: 0.5,
      maxLife: 0.5,
      kind: 'laser_beam',
    });
    this.spawnBurstParticles(this.hero.x + Math.cos(baseAngle) * 24, this.hero.y - 16, '#a7f3d0', 22, 185);

    const dirX = Math.cos(baseAngle);
    const dirY = Math.sin(baseAngle);
    const lineHalfW = 48 + mastery * 4;
    for (const m of [...this.monsters]) {
      const mx = m.x - this.hero.x;
      const my = m.y - this.hero.y;
      const proj = mx * dirX + my * dirY;
      const perp = Math.abs(mx * -dirY + my * dirX);
      if (proj >= -16 && proj <= beamLen + m.radius && perp <= lineHalfW + m.radius) {
        const { damage, isCrit, suppressed } = this.calcHeroDamage(mult, m, 0.34);
        this.applyDamageToMonster(m, damage, isCrit, false, suppressed, false, false);
      }
    }
    const rivalHit = this.calcHeroDamage(mult, null, 0.34);
    this.damageHostileRivals(endX, endY, 120, rivalHit.damage, rivalHit.isCrit);

    if (mastery >= 1) {
      const extraShots = Math.min(2, mastery);
      for (let b = 0; b < extraShots; b++) {
        const offset = (b === 0 ? -1 : 1) * 0.14;
        const a = baseAngle + offset;
        const { damage, isCrit } = this.calcHeroDamage(skill.damageMult * 0.55, target, 0.25);
        this.projectiles.push({
          id: this.nextEffectId(),
          x: this.hero.x,
          y: this.hero.y - 16,
          tx: this.hero.x + Math.cos(a) * beamLen,
          ty: this.hero.y - 16 + Math.sin(a) * beamLen,
          vx: Math.cos(a) * 900,
          vy: Math.sin(a) * 900,
          speed: 900,
          damage,
          isCrit,
          color: '#fde047',
          radius: 10,
          kind: 'arrow',
          pierce: true,
          hitIds: [],
          isMagic: false,
          life: beamLen / 900,
        });
      }
    }
    return;
  }

  // ==================== MAGE [1]: 极寒冰星爆 (冰晶星核 + 冰霜六棱新星) ====================
  if (skill.visual === 'fireball') {
    sound.playSlash(false);
    const { damage, isCrit } = this.calcHeroDamage(skill.damageMult, target);
    this.projectiles.push({
      id: this.nextEffectId(),
      x: this.hero.x,
      y: this.hero.y - 18,
      tx,
      ty,
      targetMonsterId: target?.id,
      speed: 640,
      damage,
      isCrit,
      color: '#38bdf8',
      radius: 13,
      aoeRadius: skill.aoeRadius,
      frostNova: true,
      life: 1.2,
    });
    return;
  }

  // ==================== MAGE [3]: 九霄连锁神雷 (天雷轰顶 + 5 目标弹跳连锁电弧!) ====================
  if (skill.visual === 'thunder') {
    sound.playThunder();
    this.screenShake = Math.min(2.6, 1.5 + mastery * 0.2);
    const mult = skill.damageMult * (1 + mastery * 0.18);
    if (mastery > 0) {
      this.addFloatingText(tx, ty - 95, `✦${classDef.masteryTitle} Lv.${mastery}✦`, '#c084fc', 18, true);
    }

    // Primary sky lightning bolt
    this.slashes.push({
      x: tx,
      y: ty,
      angle: 0,
      radius: 118 + mastery * 14,
      color: skill.color,
      secondaryColor: skill.secondaryColor,
      life: 0.52,
      maxLife: 0.52,
      kind: 'lightning',
    });
    this.spawnBurstParticles(tx, ty, skill.color, 30, 210);

    // Build chain-lightning bounce list (primary target + up to 4+mastery nearby jumps!)
    const maxJumps = 4 + Math.min(3, mastery);
    const hitSet = new Set<string>();
    const primary =
      target ||
      [...this.monsters].sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0] ||
      null;

    if (primary && Math.hypot(primary.x - tx, primary.y - ty) <= 180) {
      hitSet.add(primary.id);
      const { damage, isCrit, suppressed } = this.calcHeroDamage(mult, primary, 0.28);
      this.applyDamageToMonster(primary, damage, isCrit, false, suppressed, false, true);

      let curX = primary.x;
      let curY = primary.y;
      for (let jump = 0; jump < maxJumps; jump++) {
        let nextMob: MonsterEntity | null = null;
        let bestDist = 210;
        for (const cand of this.monsters) {
          if (hitSet.has(cand.id) || cand.hp <= 0) continue;
          const d = Math.hypot(cand.x - curX, cand.y - curY);
          if (d < bestDist) {
            bestDist = d;
            nextMob = cand;
          }
        }
        if (!nextMob) break;
        hitSet.add(nextMob.id);
        this.slashes.push({
          x: curX,
          y: curY,
          tx: nextMob.x,
          ty: nextMob.y,
          angle: 0,
          radius: 34,
          color: jump % 2 === 0 ? '#38bdf8' : '#c084fc',
          secondaryColor: '#ffffff',
          life: 0.44,
          maxLife: 0.44,
          kind: 'chain_lightning',
        });
        this.spawnBurstParticles(nextMob.x, nextMob.y - 20, '#38bdf8', 12, 140);
        const falloff = Math.max(0.22, 0.44 - jump * 0.06);
        const bounceHit = this.calcHeroDamage(mult * falloff, nextMob, 0.18);
        this.applyDamageToMonster(nextMob, bounceHit.damage, bounceHit.isCrit, false, bounceHit.suppressed, false, true);
        curX = nextMob.x;
        curY = nextMob.y;
      }
    } else {
      this.damageMonstersInRadius(tx, ty, skill.aoeRadius, mult, 0.26);
    }
    const rivalHit = this.calcHeroDamage(mult, null, 0.28);
    this.damageHostileRivals(tx, ty, 130, rivalHit.damage, rivalHit.isCrit);
    return;
  }

  // ==================== MAGE [2]: 炼狱火龙卷 (旋转烈焰龙卷风 + 聚怪吸扯) ====================
  if (skill.visual === 'firestorm') {
    sound.playThunder();
    this.screenShake = Math.max(this.screenShake, 1.4);
    // Draw nearby monsters gently into the fire tornado core!
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - tx, m.y - ty);
      if (d > 24 && d <= skill.aoeRadius + 30) {
        const pull = Math.min(d - 20, m.isBoss ? 14 : 36);
        m.x += ((tx - m.x) / d) * pull;
        m.y += ((ty - m.y) / d) * pull;
      }
    }
    this.slashes.push(
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: skill.aoeRadius,
        color: '#f97316',
        secondaryColor: '#fde047',
        life: 0.78,
        maxLife: 0.78,
        kind: 'tornado',
      },
      {
        x: tx,
        y: ty,
        angle: 0,
        radius: skill.aoeRadius * 0.92,
        color: '#ef4444',
        secondaryColor: '#fbbf24',
        life: 0.72,
        maxLife: 0.72,
        kind: 'rune_circle',
      }
    );
    this.spawnBurstParticles(tx, ty, '#fb923c', 36, 195);
    this.damageMonstersInRadius(tx, ty, skill.aoeRadius, skill.damageMult, 0.14);
    return;
  }

  // ==================== WARRIOR [2]: 烈焰旋风斩 (360° 熔金剑刃飓风 + 聚怪卷入) ====================
  if (skill.visual === 'whirlwind') {
    sound.playSlash(true);
    this.screenShake = Math.max(this.screenShake, 1.3);
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - this.hero.x, m.y - this.hero.y);
      if (d > 38 && d <= skill.aoeRadius + 40) {
        const pull = Math.min(d - 34, m.isBoss ? 16 : 58);
        m.x += ((this.hero.x - m.x) / d) * pull;
        m.y += ((this.hero.y - m.y) / d) * pull;
      }
    }
    this.slashes.push(
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: this.hero.facing,
        radius: skill.aoeRadius,
        color: skill.color,
        secondaryColor: skill.secondaryColor,
        life: 0.56,
        maxLife: 0.56,
        kind: 'vortex',
      },
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: skill.aoeRadius * 0.95,
        color: '#fde047',
        secondaryColor: '#ef4444',
        life: 0.45,
        maxLife: 0.45,
        kind: 'ring',
      }
    );
    this.spawnBurstParticles(this.hero.x, this.hero.y, skill.color, 30, 210);
    this.damageMonstersInRadius(this.hero.x, this.hero.y, skill.aoeRadius, skill.damageMult, 0.14);
    return;
  }

  // ==================== WARRIOR [1]: 裂地斩魂波 (炽金重剑双弧 + 裂地击退震波) ====================
  sound.playSlash(false);
  const hitX = this.hero.x + Math.cos(this.hero.facing) * 62;
  const hitY = this.hero.y + Math.sin(this.hero.facing) * 62;
  this.slashes.push(
    {
      x: this.hero.x,
      y: this.hero.y,
      angle: this.hero.facing,
      radius: skill.aoeRadius + 24,
      color: skill.color,
      secondaryColor: skill.secondaryColor,
      life: 0.34,
      maxLife: 0.34,
      kind: 'arc',
    },
    {
      x: hitX,
      y: hitY,
      angle: this.hero.facing,
      radius: skill.aoeRadius * 0.82,
      color: '#fde047',
      secondaryColor: '#dc2626',
      life: 0.32,
      maxLife: 0.32,
      kind: 'cross_slash',
    }
  );
  this.spawnBurstParticles(hitX, hitY, '#fbbf24', 18, 160);
  for (const m of this.monsters) {
    if (Math.hypot(m.x - hitX, m.y - hitY) <= skill.aoeRadius + m.radius && !m.isBoss) {
      m.kbX += Math.cos(this.hero.facing) * 210;
      m.kbY += Math.sin(this.hero.facing) * 210;
    }
  }
  this.damageMonstersInRadius(hitX, hitY, skill.aoeRadius, skill.damageMult, 0.12);
}

export function executeXpUltimate(this:MoyuGameEngine, skill: SkillDef) {
  const victims = this.monsters.filter(
    (m) => Math.hypot(m.x - this.hero.x, m.y - this.hero.y) <= skill.aoeRadius
  );

  this.hitstopTimer = 0.025;
  this.spawnBurstParticles(this.hero.x, this.hero.y, skill.color, 60, 340);

  // 5 COMPLETELY UNIQUE CLASS XP ULTIMATE SPECTACLES!
  if (skill.visual === 'xp_warrior') {
    // WARRIOR XP: Golden War-God Rune Circle + 10 Colossal Celestial Swords plunging from the sky!
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: skill.aoeRadius * 0.88,
      color: '#fde047',
      secondaryColor: '#dc2626',
      life: 0.95,
      maxLife: 0.95,
      kind: 'rune_circle',
    });
    for (let i = 0; i < 10; i++) {
      const mob = victims[i];
      const ang = (Math.PI * 2 * i) / 10;
      const dist = 105 + (i % 3) * 85;
      this.slashes.push({
        x: mob ? mob.x : this.hero.x + Math.cos(ang) * dist,
        y: mob ? mob.y : this.hero.y + Math.sin(ang) * dist * 0.78,
        angle: 0,
        radius: 95,
        color: '#fde047',
        secondaryColor: '#ef4444',
        life: 0.85 + (i % 3) * 0.08,
        maxLife: 1.0,
        kind: 'sword_fall',
      });
    }
  } else if (skill.visual === 'xp_mage') {
    // MAGE XP: Giant Rotating Arcane Hexagram + 12 Diagonal Blazing Comets!
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: skill.aoeRadius * 0.9,
      color: '#38bdf8',
      secondaryColor: '#c084fc',
      life: 1.05,
      maxLife: 1.05,
      kind: 'rune_circle',
    });
    for (let i = 0; i < 12; i++) {
      const mob = victims[i];
      const ang = (Math.PI * 2 * i) / 12 + 0.25;
      const dist = 100 + Math.random() * 240;
      this.slashes.push({
        x: mob ? mob.x : this.hero.x + Math.cos(ang) * dist,
        y: mob ? mob.y : this.hero.y + Math.sin(ang) * dist * 0.78,
        angle: ang,
        radius: 96,
        color: i % 2 === 0 ? '#38bdf8' : '#f97316',
        secondaryColor: '#c084fc',
        life: 0.82 + (i % 4) * 0.07,
        maxLife: 1.0,
        kind: 'comet',
      });
    }
  } else if (skill.visual === 'xp_vampire') {
    // VAMPIRE XP: Giant Blood Moon Eclipse + Crimson Life-Drain Beams to EVERY enemy in domain!
    this.slashes.push(
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: skill.aoeRadius * 0.88,
        color: '#f43f5e',
        secondaryColor: '#fda4af',
        life: 1.1,
        maxLife: 1.1,
        kind: 'blood_moon',
      },
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 170,
        color: '#e11d48',
        secondaryColor: '#fff1f2',
        life: 0.85,
        maxLife: 0.85,
        kind: 'blood_cross',
      }
    );
    const tetherTargets = victims.slice(0, 12);
    tetherTargets.forEach((m) => {
      this.slashes.push({
        x: m.x,
        y: m.y,
        tx: this.hero.x,
        ty: this.hero.y,
        angle: 0,
        radius: 48,
        color: '#f43f5e',
        secondaryColor: '#fda4af',
        life: 0.88,
        maxLife: 0.88,
        kind: 'drain_beam',
      });
    });
  } else if (skill.visual === 'xp_archer') {
    // ARCHER XP: Emerald Astral Halo + 6 Cascading Angled Spirit Arrow Barrages across battlefield!
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: skill.aoeRadius * 0.85,
      color: '#34d399',
      secondaryColor: '#fde047',
      life: 0.95,
      maxLife: 0.95,
      kind: 'rune_circle',
    });
    for (let i = 0; i < 6; i++) {
      const mob = victims[i];
      const ang = (Math.PI * 2 * i) / 6;
      const dist = 145 + (i % 2) * 90;
      this.slashes.push({
        x: mob ? mob.x : this.hero.x + Math.cos(ang) * dist,
        y: mob ? mob.y : this.hero.y + Math.sin(ang) * dist * 0.72,
        angle: 0,
        radius: 145,
        color: i % 2 === 0 ? '#34d399' : '#fde047',
        secondaryColor: '#a7f3d0',
        life: 0.85 + (i % 3) * 0.08,
        maxLife: 1.0,
        kind: 'arrow_barrage',
      });
    }
  } else if (skill.visual === 'xp_necro') {
    // NECROMANCER XP: Abyssal Necropolis Circle + Full Undead Army + Giant Doom Reaper + Spectral Storm!
    sound.playNecroSummon();
    sound.playCorpseExplosion(2);
    this.slashes.push(
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: skill.aoeRadius * 0.9,
        color: '#2dd4bf',
        secondaryColor: '#a855f7',
        life: 1.15,
        maxLife: 1.15,
        kind: 'soul_ring',
      },
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: skill.aoeRadius * 0.65,
        color: '#a855f7',
        secondaryColor: '#5eead4',
        life: 0.92,
        maxLife: 0.92,
        kind: 'corpse_nova',
      }
    );
    // Top off undead army up to 6 and summon a towering Doom Reaper!
    while (this.summons.length < 5) {
      const ang = (Math.PI * 2 * this.summons.length) / 5;
      this.spawnNecroSummon(
        this.summons.length % 2 === 0 ? 'skeleton' : 'bone_mage',
        this.hero.x + Math.cos(ang) * 76,
        this.hero.y + Math.sin(ang) * 56
      );
    }
    this.spawnNecroSummon('reaper', this.hero.x + Math.cos(this.hero.facing) * 68, this.hero.y + Math.sin(this.hero.facing) * 48);
    // Detonate existing corpses across the arena simultaneously!
    const toPop = this.corpses.splice(0, 6);
    toPop.forEach((c) => {
      this.slashes.push({
        x: c.x,
        y: c.y,
        angle: 0,
        radius: 170,
        color: '#2dd4bf',
        secondaryColor: '#c084fc',
        life: 0.72,
        maxLife: 0.72,
        kind: 'corpse_nova',
      });
    });
    victims.slice(0, 10).forEach((m) => {
      this.slashes.push({
        x: m.x,
        y: m.y,
        tx: this.hero.x,
        ty: this.hero.y,
        angle: 0,
        radius: 44,
        color: '#2dd4bf',
        secondaryColor: '#a855f7',
        life: 0.82,
        maxLife: 0.82,
        kind: 'drain_beam',
      });
    });
  } else {
    // GUNNER XP: Tactical Lock-On Reticles + 10 Blinding Violet-Gold Orbital Sky Lasers!
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: skill.aoeRadius * 0.86,
      color: '#a855f7',
      secondaryColor: '#fb923c',
      life: 0.92,
      maxLife: 0.92,
      kind: 'ring',
    });
    for (let i = 0; i < 10; i++) {
      const mob = victims[i];
      const ang = (Math.PI * 2 * i) / 10;
      const dist = 115 + (i % 3) * 85;
      this.slashes.push({
        x: mob ? mob.x : this.hero.x + Math.cos(ang) * dist,
        y: mob ? mob.y : this.hero.y + Math.sin(ang) * dist * 0.75,
        angle: 0,
        radius: 86,
        color: i % 2 === 0 ? '#c084fc' : '#fb923c',
        secondaryColor: '#fde047',
        life: 0.84 + (i % 3) * 0.08,
        maxLife: 1.0,
        kind: 'orbital_laser',
      });
    }
  }

  let totalDealt = 0;
  victims.forEach((m) => {
    const { damage, isCrit } = this.calcHeroDamage(skill.damageMult, m, 0.45);
    totalDealt += this.applyDamageToMonster(m, damage, isCrit, true);
  });

  if ((this.hero.classId === 'vampire' || this.hero.classId === 'necromancer') && totalDealt > 0) {
    this.lifeSteal(Math.round(totalDealt * (this.hero.classId === 'vampire' ? 0.25 : 0.16)));
  }
}
