import { EUDEMON_SPECIES, HERO_CLASSES, MAPS, NOBILITY_TIERS, QUALITY_META } from './data';
import { MoyuGameEngine } from './gameEngine';
import {
  BossTelegraph,
  Eudemon,
  GroundLoot,
  MapNpc,
  MapPortal,
  MapProp,
  MonsterEntity,
  RivalHeroEntity,
  SlashEffect,
  SpeechBubble,
  StageGuidePortalHint,
  StageGuideState,
} from './types';

// Realistic Painted 2.5D Prop Sprite Table!
const propSpec: Record<
  Exclude<MapProp['kind'], 'lava_altar'>,
  { key: string; baseH: number; shadowRx: number; shadowRy: number; footSink: number }
> = {
  fountain: { key: 'prop_fountain', baseH: 180, shadowRx: 66, shadowRy: 32, footSink: 18 },
  pillar: { key: 'prop_pillar', baseH: 168, shadowRx: 32, shadowRy: 15, footSink: 10 },
  brazier: { key: 'prop_brazier', baseH: 102, shadowRx: 26, shadowRy: 12, footSink: 8 },
  statue: { key: 'prop_statue', baseH: 205, shadowRx: 48, shadowRy: 22, footSink: 12 },
  tree: { key: 'prop_tree', baseH: 210, shadowRx: 72, shadowRy: 30, footSink: 16 },
  mushroom: { key: 'prop_mushroom', baseH: 82, shadowRx: 30, shadowRy: 14, footSink: 8 },
  rock: { key: 'prop_rock', baseH: 145, shadowRx: 54, shadowRy: 24, footSink: 12 },
  ice_spire: { key: 'prop_ice_spire', baseH: 190, shadowRx: 44, shadowRy: 20, footSink: 12 },
  swamp_ruin: { key: 'prop_swamp_ruin', baseH: 175, shadowRx: 58, shadowRy: 24, footSink: 14 },
};

const SPRITE_FILES: Record<string, string> = {
  // Hero Multi-Frame Sprites (WebP Alpha — ~80% smaller than PNG!)
  hero_warrior: './assets/sprites/hero_warrior.webp',
  hero_warrior_walk: './assets/sprites/hero_warrior_walk.webp',
  hero_warrior_atk: './assets/sprites/hero_warrior_atk.webp',
  hero_mage: './assets/sprites/hero_mage.webp',
  hero_mage_walk: './assets/sprites/hero_mage_walk.webp',
  hero_mage_atk: './assets/sprites/hero_mage_atk.webp',
  hero_vampire: './assets/sprites/hero_vampire.webp',
  hero_vampire_walk: './assets/sprites/hero_vampire_walk.webp',
  hero_vampire_atk: './assets/sprites/hero_vampire_atk.webp',
  hero_archer: './assets/sprites/hero_archer.webp',
  hero_archer_walk: './assets/sprites/hero_archer_walk.webp',
  hero_archer_atk: './assets/sprites/hero_archer_atk.webp',
  hero_gunner: './assets/sprites/hero_gunner.webp',
  hero_gunner_walk: './assets/sprites/hero_gunner_walk.webp',
  hero_gunner_atk: './assets/sprites/hero_gunner_atk.webp',

  // NPC & Eudemons
  npc_royal: './assets/sprites/npc_royal.webp',
  pet_kailong: './assets/sprites/pet_kailong.webp',
  pet_shafei: './assets/sprites/pet_shafei.webp',
  pet_shuangfang: './assets/sprites/pet_shuangfang.webp',
  pet_miracle_dragon: './assets/sprites/pet_miracle_dragon.webp',
  pet_nianshou: './assets/sprites/pet_nianshou.webp',
  pet_shadow_dragon: './assets/sprites/pet_shadow_dragon.webp',

  // Monsters & 6 World Bosses
  mob_goblin: './assets/sprites/mob_goblin.webp',
  mob_wraith: './assets/sprites/mob_wraith.webp',
  mob_swamp_witch: './assets/sprites/mob_swamp_witch.webp',
  mob_wolf: './assets/sprites/mob_wolf.webp',
  mob_hell_knight: './assets/sprites/mob_hell_knight.webp',
  mob_ice_guard: './assets/sprites/mob_ice_guard.webp',
  mob_fallen_angel: './assets/sprites/mob_fallen_angel.webp',
  boss_pumpkin: './assets/sprites/boss_pumpkin.webp',
  boss_lich: './assets/sprites/boss_lich.webp',
  boss_spider: './assets/sprites/boss_spider.webp',
  boss_barlog: './assets/sprites/boss_barlog.webp',
  boss_ice_dragon: './assets/sprites/boss_ice_dragon.webp',
  boss_demon_emperor: './assets/sprites/boss_demon_emperor.webp',

  // Realistic 2.5D Gothic Environment Props
  prop_fountain: './assets/props/prop_fountain.webp',
  prop_pillar: './assets/props/prop_pillar.webp',
  prop_brazier: './assets/props/prop_brazier.webp',
  prop_statue: './assets/props/prop_statue.webp',
  prop_tree: './assets/props/prop_tree.webp',
  prop_mushroom: './assets/props/prop_mushroom.webp',
  prop_rock: './assets/props/prop_rock.webp',
  prop_ice_spire: './assets/props/prop_ice_spire.webp',
  prop_swamp_ruin: './assets/props/prop_swamp_ruin.webp',
};

const MAP_PRIORITY_SPRITES: Record<string, string[]> = {
  cronus: ['npc_royal', 'prop_fountain', 'prop_pillar', 'prop_brazier', 'prop_statue', 'pet_kailong', 'pet_shafei', 'pet_shuangfang'],
  treeheart: ['prop_tree', 'prop_mushroom', 'prop_pillar', 'mob_goblin', 'mob_wraith', 'boss_pumpkin', 'boss_lich'],
  swamp: ['prop_swamp_ruin', 'prop_tree', 'prop_mushroom', 'mob_swamp_witch', 'mob_wraith', 'boss_spider'],
  gobi: ['prop_rock', 'prop_brazier', 'prop_pillar', 'mob_wolf', 'mob_hell_knight', 'boss_barlog'],
  icefield: ['prop_ice_spire', 'prop_rock', 'prop_pillar', 'mob_ice_guard', 'mob_wolf', 'boss_ice_dragon'],
  abyss: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_fallen_angel', 'mob_hell_knight', 'boss_demon_emperor'],
  volcano: ['prop_rock', 'prop_brazier', 'mob_wolf', 'mob_hell_knight', 'boss_barlog'],
  frostpeak: ['prop_ice_spire', 'prop_pillar', 'prop_statue', 'mob_wolf', 'mob_ice_guard', 'boss_ice_dragon'],
  citadel: ['prop_swamp_ruin', 'prop_pillar', 'prop_brazier', 'prop_statue', 'mob_swamp_witch', 'mob_hell_knight', 'boss_lich'],
  sanctum: ['prop_pillar', 'prop_statue', 'prop_ice_spire', 'mob_fallen_angel', 'mob_wraith', 'boss_spider'],
  throne: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_fallen_angel', 'mob_hell_knight', 'boss_demon_emperor'],
  tower: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_goblin', 'mob_hell_knight', 'mob_ice_guard', 'mob_fallen_angel', 'boss_barlog', 'boss_ice_dragon', 'boss_demon_emperor'],
};

interface WeatherMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export class MoyuRenderer {
  private tileImages: Map<string, HTMLImageElement> = new Map();
  private sprites: Map<string, HTMLImageElement> = new Map();
  private inflight: Map<string, Promise<void>> = new Map();
  private weatherMotes: WeatherMote[] = [];
  private bgPreloadStarted = false;

  constructor() {
    // Seed ambient weather motes (snowflakes, glowing spores, hellfire embers)
    for (let i = 0; i < 65; i++) {
      this.weatherMotes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.03 + Math.random() * 0.06,
        size: 1.5 + Math.random() * 2.8,
        alpha: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private loadAsset(kind: 'tile' | 'sprite', key: string, url: string): Promise<void> {
    if (kind === 'tile' && this.tileImages.has(key)) return Promise.resolve();
    if (kind === 'sprite' && this.sprites.has(key)) return Promise.resolve();
    const cacheKey = `${kind}:${key}`;
    const existing = this.inflight.get(cacheKey);
    if (existing) return existing;

    const p = new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (kind === 'tile') this.tileImages.set(key, img);
        else this.sprites.set(key, img);
        this.inflight.delete(cacheKey);
        resolve();
      };
      img.onerror = () => {
        this.inflight.delete(cacheKey);
        resolve();
      };
      img.src = url;
    });
    this.inflight.set(cacheKey, p);
    return p;
  }

  /** Priority-loads only the active map & hero class first for instant entry, then warms remaining maps silently. */
  public startPreload(
    onProgress?: (loaded: number, total: number) => void,
    priorityMapId = 'cronus',
    priorityClassId = 'warrior'
  ): Promise<void> {
    const mapDef = MAPS[priorityMapId as keyof typeof MAPS] || MAPS.cronus;
    const priorityItems: Array<{ kind: 'tile' | 'sprite'; key: string; url: string }> = [
      { kind: 'tile', key: mapDef.tileAsset, url: mapDef.tileAsset },
    ];
    const spriteKeys = new Set<string>([
      `hero_${priorityClassId}`,
      `hero_${priorityClassId}_walk`,
      `hero_${priorityClassId}_atk`,
      ...(MAP_PRIORITY_SPRITES[priorityMapId] || []),
    ]);
    spriteKeys.forEach((k) => {
      const url = SPRITE_FILES[k];
      if (url) priorityItems.push({ kind: 'sprite', key: k, url });
    });

    const total = priorityItems.length;
    let done = 0;

    const finishPriority = Promise.all(
      priorityItems.map((it) =>
        this.loadAsset(it.kind, it.key, it.url).then(() => {
          done++;
          onProgress?.(done, total);
        })
      )
    ).then(() => {
      this.warmRemainingAssets();
    });

    return finishPriority;
  }

  public warmRemainingAssets() {
    if (this.bgPreloadStarted) return;
    this.bgPreloadStarted = true;
    const run = () => {
      Object.values(MAPS).forEach((m) => {
        this.loadAsset('tile', m.tileAsset, m.tileAsset);
      });
      Object.entries(SPRITE_FILES).forEach(([key, url]) => {
        this.loadAsset('sprite', key, url);
      });
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(run);
    } else {
      setTimeout(run, 250);
    }
  }

  private getPetSpriteKey(speciesId: string): string {
    if (speciesId === 'spirit_o') return 'pet_shafei';
    if (speciesId === 'spirit_xo') return 'pet_miracle_dragon';
    return `pet_${speciesId}`;
  }

  private getMonsterSpriteKey(shape: MonsterEntity['shape']): string {
    switch (shape) {
      case 'goblin':
        return 'mob_goblin';
      case 'wraith':
        return 'mob_wraith';
      case 'swamp_witch':
        return 'mob_swamp_witch';
      case 'wolf':
        return 'mob_wolf';
      case 'demon_knight':
        return 'mob_hell_knight';
      case 'ice_guard':
        return 'mob_ice_guard';
      case 'fallen_angel':
        return 'mob_fallen_angel';
      case 'boss_pumpkin':
        return 'boss_pumpkin';
      case 'boss_lich':
        return 'boss_lich';
      case 'boss_spider':
        return 'boss_spider';
      case 'boss_barlog':
        return 'boss_barlog';
      case 'boss_ice_dragon':
        return 'boss_ice_dragon';
      case 'boss_demon_emperor':
        return 'boss_demon_emperor';
      default:
        return 'mob_goblin';
    }
  }

  private drawAnchoredSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    targetHeight: number,
    options?: {
      flipX?: boolean;
      offsetY?: number;
      tilt?: number;
      scaleX?: number;
      scaleY?: number;
      hurtFlash?: boolean;
      glowColor?: string;
      glowBlur?: number;
      alpha?: number;
      footSink?: number;
    }
  ) {
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const drawH = targetHeight;
    const drawW = targetHeight * aspect;

    ctx.save();
    if (options?.alpha !== undefined) ctx.globalAlpha *= options.alpha;
    ctx.translate(0, options?.offsetY ?? 0);
    if (options?.flipX) ctx.scale(-1, 1);
    if (options?.tilt) ctx.rotate(options.tilt);
    ctx.scale(options?.scaleX ?? 1, options?.scaleY ?? 1);

    if (options?.hurtFlash) {
      ctx.filter = 'brightness(1.45) contrast(1.06)';
    } else if (options?.glowColor) {
      ctx.shadowColor = options.glowColor;
      ctx.shadowBlur = options.glowBlur ?? 16;
    }

    ctx.drawImage(img, -drawW / 2, -drawH + (options?.footSink ?? 6), drawW, drawH);
    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, engine: MoyuGameEngine, w: number, h: number, zoom = 1) {
    const t = engine.getWorldTime();
    const ritualT = engine.death ? Math.max(0, (Date.now() - engine.death.at) / 1000) : 0;
    const shakePhase = engine.death ? t + ritualT : t;
    const mapDef = MAPS[engine.mapId];
    const stageGuide = engine.getStageGuide();
    const viewW = w / zoom;
    const viewH = h / zoom;

    const shakeCap = engine.death ? 5.0 : 3.0;
    const shakeAmp = Math.min(shakeCap, engine.screenShake);
    const shakeX = shakeAmp > 0.25 ? Math.sin(shakePhase * 32) * shakeAmp : 0;
    const shakeY = shakeAmp > 0.25 ? Math.cos(shakePhase * 25) * shakeAmp * 0.55 : 0;
    const camX = Number.isFinite(engine.cameraX) ? engine.cameraX : 0;
    const camY = Number.isFinite(engine.cameraY) ? engine.cameraY : 0;
    // Cull before depth sorting. Padding includes the sprite, nameplate, glow and camera shake.
    const visible = (point: { x: number; y: number }, pad = 240) =>
      point.x >= camX - pad && point.x <= camX + viewW + pad &&
      point.y >= camY - pad && point.y <= camY + viewH + pad;

    ctx.save();
    ctx.fillStyle = mapDef.fogColor;
    ctx.fillRect(0, 0, w, h);

    ctx.scale(zoom, zoom);
    ctx.translate(-Math.round(camX + shakeX), -Math.round(camY + shakeY));

    // 1. Textured Gothic Ground
    this.drawGround(ctx, mapDef, camX, camY, viewW, viewH, t);
    if (engine.aim) {
      const sk = HERO_CLASSES[engine.hero.classId].skills[engine.aim.index];
      const radius = Math.max(sk.range, sk.aoeRadius);
      ctx.save();
      ctx.translate(engine.hero.x, engine.hero.y);
      ctx.rotate(engine.aim.angle);
      ctx.strokeStyle = '#fce588';
      ctx.fillStyle = 'rgba(56,189,248,.15)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.fill(); ctx.stroke();
      if (!sk.isXp && !['whirlwind','blood_storm'].includes(sk.visual)) {
        ctx.beginPath();
        ctx.moveTo(0,0); ctx.arc(0,0,sk.range,-.49,.49); ctx.closePath();
        ctx.fillStyle = 'rgba(251,191,36,.25)';
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Portals (ground layer) + Diegetic Stage Guidance Path (hidden in Cronus town)
    mapDef.portals.forEach((p) => {
      if (visible(p, 260)) this.drawPortal(ctx, p, t, stageGuide.portalHints[p.id]);
    });
    if (!engine.death && engine.mapId !== 'cronus' && stageGuide.target) {
      this.drawGuidePath(ctx, engine.hero.x, engine.hero.y, stageGuide, t);
    }

    // 2.5 Boss Telegraphed Danger Zones (红圈 / 扇形 / 直线预警!)
    engine.telegraphs.forEach((tg) => this.drawBossTelegraph(ctx, tg));

    // 3. Ground Loot + Vertical Light Beams
    const visibleLoot = engine.groundLoot.filter(loot => visible(loot) && (!engine.journal.settings.hideLow || engine.allowsLoot(loot)));
    visibleLoot.forEach((loot) => this.drawGroundLoot(ctx, loot, t, engine.now()));

    // 4. True-Silhouette Action Afterimages (飞天连斩 / 血影轮回!)
    const heroAtkSprite =
      this.sprites.get(`hero_${engine.hero.classId}_atk`) ||
      this.sprites.get(`hero_${engine.hero.classId}`);
    engine.afterimages.forEach((ai) => {
      if (!visible(ai)) return;
      const alpha = (ai.life / ai.maxLife) * 0.65;
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.globalCompositeOperation = 'lighter';
      if (heroAtkSprite) {
        this.drawAnchoredSprite(ctx, heroAtkSprite, 118, {
          flipX: Math.cos(ai.facing) < 0,
          alpha,
          glowColor: ai.color,
          glowBlur: 24,
        });
      }
      ctx.restore();
    });

    // 5. Depth Y-Sorted Renderables: Realistic Props, NPCs, Monsters, Deployed Pets, Hero
    type DrawItem = { y: number; draw: () => void };
    const drawList: DrawItem[] = [];

    mapDef.props.forEach((prop) => {
      if (!visible(prop, 260 * Math.max(1, prop.scale))) return;
      drawList.push({
        y: prop.y,
        draw: () => this.drawProp(ctx, prop, t),
      });
    });

    mapDef.npcs.forEach((npc) => {
      if (!visible(npc)) return;
      const isGuidedNpc =
        !engine.death &&
        engine.mapId !== 'cronus' &&
        stageGuide.target?.kind === 'npc' &&
        stageGuide.target.id === npc.id;
      drawList.push({
        y: npc.y,
        draw: () => this.drawNpc(ctx, npc, t, isGuidedNpc, stageGuide.badge),
      });
    });

    engine.monsters.forEach((m) => {
      if (!visible(m, m.isBoss ? 320 : 210)) return;
      const isSelected = engine.selectedTargetId === m.id;
      drawList.push({
        y: m.y,
        draw: () => this.drawMonster(ctx, m, isSelected, t),
      });
    });

    engine.rivals
      .filter((r) => r.respawnAt === 0 && visible(r))
      .forEach((r) => {
        drawList.push({
          y: r.y,
          draw: () => this.drawRival(ctx, r, t),
        });
      });

    engine.eudemons
      .filter((p) => p.state === 'deployed' && !p.isDead && visible(p))
      .forEach((pet) => {
        drawList.push({
          y: pet.y,
          draw: () => this.drawDeployedPet(ctx, pet, t),
        });
      });

    drawList.push({
      y: engine.hero.y,
      draw: () => this.drawHero(ctx, engine, t),
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) {
      item.draw();
    }

    // 6. Projectiles
    engine.projectiles.forEach((p) => {
      if (!visible(p, p.radius * 3 + 24)) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (p.kind === 'arrow') {
        const ang =
          p.vx !== undefined && p.vy !== undefined
            ? Math.atan2(p.vy, p.vx)
            : Math.atan2(p.ty - p.y, p.tx - p.x);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);

        // Glowing wind trail
        const trail = ctx.createLinearGradient(-34, 0, 12, 0);
        trail.addColorStop(0, 'rgba(16, 185, 129, 0)');
        trail.addColorStop(0.65, p.color);
        trail.addColorStop(1, '#ffffff');
        ctx.strokeStyle = trail;
        ctx.lineWidth = p.isCrit ? 4.2 : 3.0;
        ctx.beginPath();
        ctx.moveTo(-34, 0);
        ctx.lineTo(12, 0);
        ctx.stroke();

        // Arrowhead star tip
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(5, -4.5);
        ctx.lineTo(8, 0);
        ctx.lineTo(5, 4.5);
        ctx.closePath();
        ctx.fill();

        // Fletching feathers
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(-22, -4.5);
        ctx.moveTo(-16, 0);
        ctx.lineTo(-22, 4.5);
        ctx.stroke();
      } else if (p.kind === 'bullet') {
        const ang =
          p.vx !== undefined && p.vy !== undefined
            ? Math.atan2(p.vy, p.vx)
            : Math.atan2(p.ty - p.y, p.tx - p.x);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);

        const streak = ctx.createLinearGradient(-26, 0, 8, 0);
        streak.addColorStop(0, 'rgba(168, 85, 247, 0)');
        streak.addColorStop(0.55, p.color);
        streak.addColorStop(1, '#ffffff');
        ctx.strokeStyle = streak;
        ctx.lineWidth = p.isCrit ? 5.2 : 3.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(6, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bat') {
        // Animated Flapping Crimson Shadow Bat Projectile!
        const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
        const flap = Math.sin(t * 28 + p.id) * 11;
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);

        const trail = ctx.createLinearGradient(-34, 0, 8, 0);
        trail.addColorStop(0, 'rgba(225, 29, 72, 0)');
        trail.addColorStop(0.55, p.color + 'cc');
        trail.addColorStop(1, '#fda4af');
        ctx.strokeStyle = trail;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-34, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();

        // Twin flapping gothic bat wings
        ctx.fillStyle = p.color;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.quadraticCurveTo(2, -16 + flap, -10, -18 + flap * 0.8);
        ctx.quadraticCurveTo(-5, -6, -9, 0);
        ctx.quadraticCurveTo(-5, 6, -10, 18 - flap * 0.8);
        ctx.quadraticCurveTo(2, 16 - flap, 9, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff1f2';
        ctx.beginPath();
        ctx.arc(4, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius * 2.2);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, p.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // 7. Skill Slash / Lightning / Meteor / Pillar VFX
    engine.slashes.forEach((s) => this.drawSlashEffect(ctx, s));

    // 8. Particles
    engine.particles.forEach((p) => {
      if (!visible(p, Math.abs(p.z) + p.size + 10)) return;
      ctx.save();
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 9. Loot Nameplates & NPC/Boss Speech Bubbles
    visibleLoot.forEach((loot) => this.drawLootLabel(ctx, loot));
    engine.speechBubbles.forEach((sb) => this.drawSpeechBubble(ctx, sb));

    // 10. Floating Combat Damage / Crit / System Text
    engine.floatingTexts.forEach((ft) => {
      if (!visible(ft, ft.text.length * ft.size + 20)) return;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      const scale = ft.isCrit ? 1 + Math.sin((1 - ft.life / ft.maxLife) * Math.PI) * 0.25 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${ft.size}px "Noto Serif SC", "Cinzel", serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    });

    ctx.restore();

    // 11. Screen-space Weather Particles (Snow / Spores / Hellfire Embers) + Vignette + XP Glow
    if (engine.journal.settings.quality && engine.journal.settings.effects) this.drawAmbientWeather(ctx, mapDef.ambientWeather, w, h, t);
    this.drawScreenAtmosphere(ctx, engine, w, h, t);
    if (!engine.death && engine.mapId !== 'cronus' && stageGuide.target) {
      this.drawOffscreenWaypoint(ctx, engine, stageGuide, camX, camY, w, h, zoom, t);
    }
  }

  private drawAmbientWeather(
    ctx: CanvasRenderingContext2D,
    weather: (typeof MAPS)[keyof typeof MAPS]['ambientWeather'],
    w: number,
    h: number,
    t: number
  ) {
    if (weather === 'none') return;
    ctx.save();
    if (weather === 'embers' || weather === 'spores') {
      ctx.globalCompositeOperation = 'lighter';
    }

    for (const m of this.weatherMotes) {
      let px: number;
      let py: number;
      if (weather === 'snow') {
        px = (((m.x + t * (0.025 + m.vx) + Math.sin(t * 1.5 + m.phase) * 0.015) % 1) + 1) % 1;
        py = (((m.y + t * (m.vy * 1.35)) % 1) + 1) % 1;
        ctx.fillStyle = `rgba(224, 242, 254, ${m.alpha * 0.78})`;
      } else if (weather === 'embers') {
        px = (((m.x + Math.sin(t * 1.8 + m.phase) * 0.025 + t * m.vx) % 1) + 1) % 1;
        py = (((m.y - t * (m.vy * 1.25)) % 1) + 1) % 1;
        ctx.fillStyle =
          m.phase > 3.1
            ? `rgba(251, 191, 36, ${m.alpha * 0.75})`
            : `rgba(239, 68, 68, ${m.alpha * 0.7})`;
      } else {
        // glowing twilight forest / swamp spores
        px = (((m.x + Math.sin(t * 0.8 + m.phase) * 0.03) % 1) + 1) % 1;
        py = (((m.y - t * (m.vy * 0.45)) % 1) + 1) % 1;
        ctx.fillStyle =
          m.phase > 3.1
            ? `rgba(168, 85, 247, ${m.alpha * 0.55})`
            : `rgba(56, 189, 248, ${m.alpha * 0.55})`;
      }

      ctx.beginPath();
      ctx.arc(px * w, py * h, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    mapDef: (typeof MAPS)[keyof typeof MAPS],
    camX: number,
    camY: number,
    w: number,
    h: number,
    t: number
  ) {
    const img = this.tileImages.get(mapDef.tileAsset);
    const startX = Math.max(0, Math.floor(camX / 360) * 360);
    const startY = Math.max(0, Math.floor(camY / 360) * 360);
    const endX = Math.min(mapDef.width, camX + w + 360);
    const endY = Math.min(mapDef.height, camY + h + 360);

    if (img) {
      const tileSize = 360;
      for (let x = startX; x < endX; x += tileSize) {
        for (let y = startY; y < endY; y += tileSize) {
          ctx.drawImage(img, x, y, tileSize, tileSize);
        }
      }
    } else {
      ctx.fillStyle = mapDef.fogColor;
      ctx.fillRect(0, 0, mapDef.width, mapDef.height);
    }

    ctx.fillStyle = mapDef.ambientTint;
    ctx.fillRect(0, 0, mapDef.width, mapDef.height);

    ctx.strokeStyle = 'rgba(201, 154, 75, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, mapDef.width - 24, mapDef.height - 24);

    if (mapDef.id === 'cronus') {
      const cx = mapDef.spawnX;
      const cy = mapDef.spawnY - 35;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.62);

      ctx.strokeStyle = 'rgba(218, 165, 76, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 290, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(218, 165, 76, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 235, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(t * 0.12);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
      for (let i = 0; i < 6; i++) {
        const a1 = (i * Math.PI) / 3;
        const a2 = ((i + 2) * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * 230, Math.sin(a1) * 230);
        ctx.lineTo(Math.cos(a2) * 230, Math.sin(a2) * 230);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawForwardSignpost(
    ctx: CanvasRenderingContext2D,
    text: string,
    yOffset: number,
    accent: string,
    t: number
  ) {
    const bob = Math.sin(t * 3.4) * 4.5;
    const pulse = 0.72 + 0.28 * Math.sin(t * 4.2);
    ctx.save();
    ctx.translate(0, yOffset + bob);

    ctx.font = '900 15px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const boxW = Math.max(114, ctx.measureText(text).width + 38);
    const boxH = 34;

    // Soft golden ambient halo behind signpost
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16 * pulse;
    const bg = ctx.createLinearGradient(0, -boxH, 0, 0);
    bg.addColorStop(0, 'rgba(26, 18, 30, 0.95)');
    bg.addColorStop(1, 'rgba(10, 7, 15, 0.94)');
    ctx.fillStyle = bg;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH, boxW, boxH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Inner filigree line
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2 + 3, -boxH + 3, boxW - 6, boxH - 6, 2.5);
    ctx.stroke();

    // Downward gold pointer chevron
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-6, 1);
    ctx.lineTo(0, 8);
    ctx.lineTo(6, 1);
    ctx.closePath();
    ctx.fill();

    // Crisp illuminated text
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillText(text, 0, -11);

    ctx.restore();
  }

  private drawGuidePath(
    ctx: CanvasRenderingContext2D,
    heroX: number,
    heroY: number,
    guide: StageGuideState,
    t: number
  ) {
    if (!guide.target) return;
    const dx = guide.target.x - heroX;
    const dy = guide.target.y - heroY;
    const dist = Math.hypot(dx, dy);
    if (dist < 165) return;

    const angle = Math.atan2(dy, dx);
    const ux = dx / dist;
    const uy = dy / dist;
    const color = guide.target.kind === 'boss' ? '#f87171' : '#fbbf24';
    const steps = 4;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < steps; i++) {
      const d = 66 + i * 38;
      if (d > dist - 55) break;
      const wave = 0.5 + 0.5 * Math.sin(t * 5.2 - i * 0.9);
      const alpha = (0.24 + wave * 0.42) * (1 - i * 0.14);
      const px = heroX + ux * d;
      const py = heroY + uy * d;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.globalAlpha = Math.max(0.08, alpha);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(5, 0);
      ctx.lineTo(-7, 9);
      ctx.stroke();

      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4, -5.5);
      ctx.lineTo(3, 0);
      ctx.lineTo(-4, 5.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawPortal(
    ctx: CanvasRenderingContext2D,
    p: MapPortal,
    t: number,
    hint?: StageGuidePortalHint
  ) {
    const isRecommended = hint?.role === 'recommended';
    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.save();
    ctx.scale(1, 0.58);
    ctx.globalCompositeOperation = 'lighter';

    const radRadius = isRecommended ? 78 + Math.sin(t * 4) * 6 : 68;
    const radGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, radRadius);
    radGrad.addColorStop(0, '#ffffff');
    radGrad.addColorStop(0.35, isRecommended ? '#fbbf24' : p.color);
    radGrad.addColorStop(0.7, p.color + '88');
    radGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radRadius, 0, Math.PI * 2);
    ctx.fill();

    if (isRecommended) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 62 + Math.sin(t * 4.5) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(t * 1.4);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-t * 2.8);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beamH = isRecommended ? 112 : 95;
    const beamGrad = ctx.createLinearGradient(0, 0, 0, -beamH);
    beamGrad.addColorStop(0, (isRecommended ? '#fbbf24' : p.color) + '99');
    beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(-28, -beamH, 56, beamH);
    ctx.restore();

    // Portal destination plaque (like 幽暗石廊 →)
    ctx.font = '700 13px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const textW = ctx.measureText(p.label).width + 20;
    ctx.fillStyle = 'rgba(10, 8, 16, 0.88)';
    ctx.strokeStyle = isRecommended ? '#38bdf8' : p.color;
    ctx.lineWidth = isRecommended ? 1.8 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-textW / 2, -112, textW, 24, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isRecommended ? '#e0f2fe' : '#fef3c7';
    ctx.fillText(p.label, 0, -95);

    // Diegetic Guidance Signpost directly above portal!
    if (isRecommended) {
      this.drawForwardSignpost(ctx, hint?.badge || '前进 →', -124, '#fbbf24', t);
    } else if (hint?.role === 'locked_hint' && hint.subtag) {
      ctx.font = '700 11px "Noto Serif SC", serif';
      const subW = ctx.measureText(hint.subtag).width + 18;
      ctx.fillStyle = 'rgba(14, 13, 22, 0.86)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-subW / 2, -140, subW, 21, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(hint.subtag, 0, -125.5);
    }

    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, prop: MapProp, t: number) {
    ctx.save();
    ctx.translate(prop.x, prop.y);

    if (prop.kind === 'lava_altar') {
      // Glowing Demonic Magma Ritual Circle + Volcanic Monolith Base
      ctx.save();
      ctx.scale(prop.scale, prop.scale * 0.58);
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 76 + Math.sin(t * 3.5) * 9;
      const lg = ctx.createRadialGradient(0, 0, 8, 0, 0, pulse);
      lg.addColorStop(0, 'rgba(251, 191, 36, 0.82)');
      lg.addColorStop(0.45, 'rgba(220, 38, 38, 0.48)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(t * 0.5);
      ctx.strokeStyle = '#f97316cc';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    const spec = propSpec[prop.kind];
    const h = spec.baseH * prop.scale;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 4, spec.shadowRx * prop.scale, spec.shadowRy * prop.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dynamic ambient light glow UNDER glowing props
    if (prop.kind === 'brazier') {
      const flick = Math.sin(t * 13 + prop.x) * 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, -h * 0.62, 4, 0, -h * 0.55, 84 * prop.scale + flick);
      glow.addColorStop(0, 'rgba(255, 200, 80, 0.52)');
      glow.addColorStop(0.45, 'rgba(239, 68, 68, 0.24)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -h * 0.55, 84 * prop.scale + flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (prop.kind === 'fountain') {
      const ripple = (t * 28) % 62;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.55 * (1 - ripple / 62)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -4, (45 + ripple) * prop.scale, (22 + ripple * 0.5) * prop.scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (prop.kind === 'mushroom' || prop.kind === 'ice_spire' || prop.kind === 'swamp_ruin') {
      const col = prop.kind === 'swamp_ruin' ? 'rgba(168,85,247,0.34)' : 'rgba(56,189,248,0.34)';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createRadialGradient(0, -h * 0.45, 4, 0, -h * 0.45, 62 * prop.scale);
      mg.addColorStop(0, col);
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, -h * 0.45, 62 * prop.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const img = this.sprites.get(spec.key);
    if (img) {
      this.drawAnchoredSprite(ctx, img, h, {
        footSink: spec.footSink * prop.scale,
      });
    }

    ctx.restore();
  }

  private drawNpc(
    ctx: CanvasRenderingContext2D,
    npc: MapNpc,
    t: number,
    isGuidedNpc = false,
    guideBadge = '前进 →'
  ) {
    ctx.save();
    ctx.translate(npc.x, npc.y);

    ctx.save();
    ctx.scale(1, 0.56);
    ctx.strokeStyle = npc.color + 'cc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 32 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const npcImg = this.sprites.get('npc_royal');
    const breathe = Math.sin(t * 2.4 + npc.x * 0.01) * 0.018;
    if (npcImg) {
      this.drawAnchoredSprite(ctx, npcImg, 108, {
        flipX: npc.x > 850,
        scaleX: 1 - breathe * 0.5,
        scaleY: 1 + breathe,
        glowColor: npc.color + '66',
        glowBlur: 10,
      });
    }

    ctx.textAlign = 'center';
    ctx.font = '700 11.5px "Noto Serif SC", serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.strokeText(`<${npc.title}>`, 0, -124);
    ctx.fillStyle = npc.color;
    ctx.fillText(`<${npc.title}>`, 0, -124);

    ctx.font = '800 13px "Noto Serif SC", serif';
    ctx.strokeText(npc.name, 0, -109);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(npc.name, 0, -109);

    if (isGuidedNpc) {
      this.drawForwardSignpost(ctx, guideBadge, -142, '#fbbf24', t);
    }

    ctx.restore();
  }

  private drawHeroWeaponMotion(
    ctx: CanvasRenderingContext2D,
    classId: MoyuGameEngine['hero']['classId'],
    kind: NonNullable<MoyuGameEngine['hero']['attackAnimKind']>,
    p: number,
    comboStep: number,
    faceLeft: boolean,
    accentColor: string,
    bodyLiftY: number
  ) {
    const dir = faceLeft ? -1 : 1;
    ctx.save();
    ctx.translate(0, -56 - bodyLiftY);
    ctx.globalCompositeOperation = 'lighter';

    // 1. SPIN ATTACK (烈焰旋风斩 / 血袭风暴): Full 360° blazing weapon blade ring whirling around hero
    if (kind === 'spin') {
      const spinAngle = p * Math.PI * 5 * dir;
      const alpha = Math.sin(p * Math.PI) * 0.92;
      ctx.save();
      ctx.scale(1, 0.56);
      ctx.globalAlpha = Math.max(0, alpha);
      for (let b = 0; b < 2; b++) {
        ctx.save();
        ctx.rotate(spinAngle + b * Math.PI);
        const bladeColor = classId === 'vampire' ? '#f43f5e' : '#fbbf24';
        const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, 96);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.55, bladeColor + 'cc');
        grad.addColorStop(0.88, '#fef08a');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 68, -0.5, 1.85);
        ctx.stroke();

        // Physical glowing greatsword/claw silhouette cutting along leading edge
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(22, -4);
        ctx.lineTo(94, -2);
        ctx.lineTo(84, 7);
        ctx.lineTo(22, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    // 2. XP AWAKEN: Rising spiral energy ribbons & blazing weapon pillar
    if (kind === 'xp') {
      const burst = Math.sin(p * Math.PI);
      ctx.save();
      ctx.globalAlpha = Math.max(0, burst * 0.9);
      for (let i = 0; i < 3; i++) {
        const a = p * 8 + (i * Math.PI * 2) / 3;
        const r = 24 + p * 46;
        const sx = Math.cos(a) * r;
        const sy = 36 - p * 92 + Math.sin(a) * 14;
        const orb = ctx.createRadialGradient(sx, sy, 1, sx, sy, 18);
        orb.addColorStop(0, '#ffffff');
        orb.addColorStop(0.5, accentColor);
        orb.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(sx, sy, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      const pillar = ctx.createLinearGradient(0, 48, 0, -90);
      pillar.addColorStop(0, accentColor + 'aa');
      pillar.addColorStop(0.5, '#fef08a88');
      pillar.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pillar;
      ctx.fillRect(-24 * burst, -90, 48 * burst, 138);
      ctx.restore();
      ctx.restore();
      return;
    }

    // 3. WARRIOR / VAMPIRE MELEE WEAPON SWING (斩魂 / 飞天连斩 / 血袭 / 血影轮回)
    if (classId === 'warrior' || classId === 'vampire') {
      const strikeU = Math.max(0, Math.min(1, (p - 0.14) / 0.56));
      if (strikeU > 0 && strikeU < 1) {
        const fade = Math.sin(strikeU * Math.PI);
        const reverseSwing = comboStep === 1;
        ctx.save();
        ctx.scale(dir, 1);
        ctx.translate(10, -2);

        // Sweeping sword / twin-claw angle from raised backswing through forward follow-through
        const startAng = reverseSwing ? 1.45 : -2.15;
        const endAng = reverseSwing ? -1.45 : 0.95;
        const ease = 1 - Math.pow(1 - strikeU, 3);
        const curAng = startAng + (endAng - startAng) * ease;
        const trailAng = startAng + (endAng - startAng) * Math.max(0, ease - 0.48);

        // Broad smeared weapon motion-blur crescent
        ctx.globalAlpha = fade * 0.85;
        const rOuter = kind === 'combo' ? 84 : 74;
        const rInner = kind === 'combo' ? 30 : 26;
        const anticlockwise = reverseSwing;
        const arcGrad = ctx.createRadialGradient(0, 0, rInner, 0, 0, rOuter);
        arcGrad.addColorStop(0, 'rgba(0,0,0,0)');
        arcGrad.addColorStop(0.55, accentColor + 'aa');
        arcGrad.addColorStop(0.85, classId === 'vampire' ? '#fda4af' : '#fef08a');
        arcGrad.addColorStop(1, '#ffffff');
        ctx.fillStyle = arcGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, trailAng, curAng, anticlockwise);
        ctx.arc(0, 0, rInner, curAng, trailAng, !anticlockwise);
        ctx.closePath();
        ctx.fill();

        if (classId === 'warrior') {
          // Physical glowing molten greatsword swinging along curAng!
          ctx.save();
          ctx.rotate(curAng);
          ctx.globalAlpha = Math.min(1, fade * 1.15);
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.moveTo(14, -4.5);
          ctx.lineTo(rOuter + 6, 0);
          ctx.lineTo(14, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Golden crossguard
          ctx.fillStyle = '#fde047';
          ctx.fillRect(10, -10, 4.5, 20);
          ctx.restore();
        } else {
          // Vampire: 3 razor-sharp glowing crimson claw streaks raking across the arc!
          for (let c = -1; c <= 1; c++) {
            ctx.strokeStyle = c === 0 ? '#ffffff' : '#f43f5e';
            ctx.lineWidth = c === 0 ? 3.2 : 2.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(0, 0, rOuter - 8 + c * 9, trailAng, curAng, anticlockwise);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // 4. MAGE STAFF CASTING MOTION (风珠 / 火旋风 / 爆雷术)
    if (classId === 'mage') {
      const tipX = dir * (20 + Math.sin(p * Math.PI) * 18);
      const tipY = -28 - Math.sin(p * Math.PI) * 16;
      const pulse = Math.sin(p * Math.PI);
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.globalAlpha = Math.max(0, pulse * 0.95);

      // Spinning arcane rune ring right at the raised staff tip
      ctx.save();
      ctx.rotate(p * Math.PI * 3 * dir);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 14 + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const flare = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * pulse + 4);
      flare.addColorStop(0, '#ffffff');
      flare.addColorStop(0.45, '#a855f7');
      flare.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * pulse + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 5. ARCHER BOW DRAW & SNAP RELEASE (裂风三连箭 / 翡翠箭雨 / 追星贯日)
    if (classId === 'archer') {
      const releaseP = kind === 'heavy_shot' ? 0.34 : 0.28;
      ctx.save();
      ctx.scale(dir, 1);
      ctx.translate(22, -6);

      if (p < releaseP) {
        // Drawing glowing emerald bowstring backward + charging energy arrow tip!
        const draw = p / releaseP;
        const pullX = -16 * draw;
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, -24);
        ctx.lineTo(pullX, 0);
        ctx.lineTo(6, 24);
        ctx.stroke();

        // Glowing nocked energy arrow
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = kind === 'heavy_shot' ? 3.5 : 2.4;
        ctx.beginPath();
        ctx.moveTo(pullX, 0);
        ctx.lineTo(24 + draw * 10, 0);
        ctx.stroke();

        const tipR = (kind === 'heavy_shot' ? 18 : 11) * draw + 3;
        const tipGlow = ctx.createRadialGradient(24 + draw * 8, 0, 1, 24 + draw * 8, 0, tipR);
        tipGlow.addColorStop(0, '#ffffff');
        tipGlow.addColorStop(0.5, '#34d399');
        tipGlow.addColorStop(1, 'rgba(16,185,129,0)');
        ctx.fillStyle = tipGlow;
        ctx.beginPath();
        ctx.arc(24 + draw * 8, 0, tipR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crisp bowstring snap shockwave ring!
        const u = (p - releaseP) / (1 - releaseP);
        const fade = Math.max(0, 1 - u);
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = kind === 'heavy_shot' ? '#fde047' : '#6ee7b7';
        ctx.lineWidth = (kind === 'heavy_shot' ? 3.5 : 2.2) * fade;
        ctx.beginPath();
        ctx.ellipse(24 + u * 16, 0, 7 + u * 10, 14 + u * (kind === 'heavy_shot' ? 28 : 16), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    // 6. GUNNER DUAL-PISTOL MUZZLE FLASH & CANNON CHARGE/BLAST (双枪 / 霰弹 / 榴弹 / 魔导加农炮)
    if (classId === 'gunner') {
      ctx.save();
      ctx.scale(dir, 1);
      const gunY = comboStep % 2 === 0 ? -10 : -2;
      const muzzleX = 36;

      if (kind === 'heavy_shot' && p < 0.3) {
        // Swelling purple-gold plasma charge core at barrel tip before blast!
        const c = p / 0.3;
        const r = 8 + c * 22;
        const cg = ctx.createRadialGradient(muzzleX, gunY, 2, muzzleX, gunY, r);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, '#fde047');
        cg.addColorStop(0.75, '#a855f7');
        cg.addColorStop(1, 'rgba(168,85,247,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(muzzleX, gunY, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Explosive 4-point starburst muzzle flash + directional recoil blast cone!
        const startP = kind === 'heavy_shot' ? 0.3 : 0;
        const u = Math.min(1, Math.max(0, (p - startP) / (kind === 'heavy_shot' ? 0.45 : 0.6)));
        const fade = Math.max(0, 1 - u);
        if (fade > 0.02) {
          const scale = kind === 'heavy_shot' ? 1.65 : 1.05;
          ctx.translate(muzzleX + u * 8, gunY);
          ctx.globalAlpha = fade;

          // Starburst flash
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4;
            const len = (i % 2 === 0 ? 26 : 8) * scale * (0.65 + fade * 0.45);
            const px = Math.cos(ang) * len;
            const py = Math.sin(ang) * len * (i === 0 ? 1.2 : 0.72);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();

          // Muzzle blast cone
          const cone = ctx.createLinearGradient(0, 0, 44 * scale, 0);
          cone.addColorStop(0, '#fde047dd');
          cone.addColorStop(0.55, '#fb923c88');
          cone.addColorStop(1, 'rgba(168,85,247,0)');
          ctx.fillStyle = cone;
          ctx.beginPath();
          ctx.moveTo(0, -4 * scale);
          ctx.lineTo(44 * scale, -18 * scale);
          ctx.lineTo(44 * scale, 18 * scale);
          ctx.lineTo(0, 4 * scale);
          ctx.closePath();
          ctx.fill();

          // Recoil ring
          ctx.strokeStyle = kind === 'heavy_shot' ? '#c084fc' : '#fde047';
          ctx.lineWidth = 2 * fade;
          ctx.beginPath();
          ctx.ellipse(10 + u * 16, 0, 5 + u * 8, 12 + u * 18 * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawHero(ctx: CanvasRenderingContext2D, engine: MoyuGameEngine, t: number) {
    const hero = engine.hero;
    const classDef = HERO_CLASSES[hero.classId];
    const isXp = engine.now() < hero.xpActiveUntil;
    const fusedPets = engine.eudemons.filter((p) => p.state === 'fused' && !p.isDead);
    const maxSoul = Math.max(...Object.values(hero.equipment).map((e) => e.soulLevel));
    const faceLeft = Math.cos(hero.facing) < 0;
    const faceDir = faceLeft ? -1 : 1;

    // Multi-Phase Keyframe Combat & Locomotion Kinematics
    const isAttacking = hero.attackAnimTimer > 0;
    const isDashing = (hero.dashAnimTimer || 0) > 0;
    const animDur = Math.max(0.18, hero.attackAnimDuration || 0.34);
    const actionP = isAttacking ? Math.max(0, Math.min(1, 1 - hero.attackAnimTimer / animDur)) : 0;
    const actionKind = hero.attackAnimKind || 'slash';
    const comboStep = hero.attackAnimCombo || 0;
    const strideFrame = hero.isMoving && Math.sin(hero.animPhase) > 0;

    const standSprite = this.sprites.get(`hero_${hero.classId}`);
    const walkSprite = this.sprites.get(`hero_${hero.classId}_walk`) || standSprite;
    const atkSprite = this.sprites.get(`hero_${hero.classId}_atk`) || standSprite;

    let lungeDist = 0;
    let bodyTilt = 0;
    let bodyJumpY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let spriteFlipX = faceLeft;
    let useAtkPose = false;

    if (isAttacking) {
      if (actionKind === 'spin') {
        const turns = actionP * Math.PI * 5;
        const spinCos = Math.cos(turns);
        spriteFlipX = spinCos < 0 ? !faceLeft : faceLeft;
        scaleX = Math.max(0.32, Math.abs(spinCos)) * 1.12;
        scaleY = 0.96 + Math.sin(actionP * Math.PI) * 0.08;
        bodyTilt = Math.sin(turns) * 0.24;
        bodyJumpY = Math.sin(actionP * Math.PI) * 18;
        lungeDist = Math.sin(actionP * Math.PI) * 14;
        useAtkPose = true;
      } else if (actionKind === 'xp') {
        const rise = Math.sin(actionP * Math.PI);
        bodyJumpY = rise * 34;
        bodyTilt = (actionP < 0.45 ? -0.22 : 0.24) * faceDir * rise;
        scaleX = 1 + rise * 0.1;
        scaleY = 1 + rise * 0.1;
        useAtkPose = actionP >= 0.22;
      } else if (actionKind === 'combo') {
        const arc = Math.sin(actionP * Math.PI);
        const dirFlip = comboStep % 2 === 1 ? -1 : 1;
        bodyJumpY = 14 + arc * 20;
        lungeDist = 10 + arc * 24;
        bodyTilt = 0.3 * faceDir * dirFlip * arc;
        scaleX = 1.12;
        scaleY = 0.94 + arc * 0.08;
        useAtkPose = true;
      } else if (actionKind === 'cast') {
        if (actionP < 0.28) {
          const u = actionP / 0.28;
          lungeDist = -7 * u;
          bodyTilt = -0.18 * faceDir * u;
          scaleX = 1 + 0.09 * u;
          scaleY = 1 - 0.1 * u;
          useAtkPose = false;
        } else {
          const u = (actionP - 0.28) / 0.72;
          const snap = Math.sin(u * Math.PI);
          lungeDist = -7 * (1 - u) + 16 * snap;
          bodyTilt = 0.22 * faceDir * snap;
          bodyJumpY = 18 * snap;
          scaleX = 1 - 0.08 * snap;
          scaleY = 1 + 0.13 * snap;
          useAtkPose = true;
        }
      } else if (actionKind === 'heavy_shot') {
        if (actionP < 0.3) {
          const u = actionP / 0.3;
          lungeDist = 8 * u;
          bodyTilt = 0.14 * faceDir * u;
          scaleX = 1 + 0.11 * u;
          scaleY = 1 - 0.11 * u;
          useAtkPose = true;
        } else {
          const u = (actionP - 0.3) / 0.7;
          const kick = Math.pow(1 - u, 2);
          lungeDist = -22 * kick;
          bodyTilt = -0.34 * faceDir * kick;
          bodyJumpY = Math.sin(u * Math.PI) * 10;
          scaleX = 1 - 0.12 * kick;
          scaleY = 1 + 0.11 * kick;
          useAtkPose = true;
        }
      } else if (actionKind === 'shoot') {
        if (hero.classId === 'gunner') {
          const kick = Math.pow(1 - actionP, 2.2);
          lungeDist = -12 * kick;
          bodyTilt = -0.22 * faceDir * kick;
          bodyJumpY = (comboStep % 2 === 0 ? 5 : 2) * kick;
          scaleX = 1 - 0.08 * kick;
          scaleY = 1 + 0.08 * kick;
          useAtkPose = true;
        } else {
          if (actionP < 0.28) {
            const u = actionP / 0.28;
            lungeDist = -9 * u;
            bodyTilt = -0.18 * faceDir * u;
            scaleX = 1 - 0.06 * u;
            scaleY = 1 + 0.06 * u;
            useAtkPose = true;
          } else {
            const u = (actionP - 0.28) / 0.72;
            const recoil = Math.pow(1 - u, 2);
            lungeDist = 11 * recoil;
            bodyTilt = 0.16 * faceDir * recoil;
            scaleX = 1 + 0.08 * recoil;
            scaleY = 1 - 0.05 * recoil;
            useAtkPose = true;
          }
        }
      } else {
        // Default melee 'slash': Wind-up (0..0.22) -> Explosive Forward Lunge & Cleave (0.22..0.58) -> Recovery
        if (actionP < 0.22) {
          const u = actionP / 0.22;
          lungeDist = -11 * u;
          bodyTilt = -0.24 * faceDir * u;
          scaleX = 1 + 0.09 * u;
          scaleY = 1 - 0.1 * u;
          useAtkPose = false;
        } else if (actionP < 0.58) {
          const u = (actionP - 0.22) / 0.36;
          const ease = 1 - Math.pow(1 - u, 3);
          lungeDist = -11 + 40 * ease;
          bodyTilt = (-0.24 + 0.58 * ease) * faceDir;
          bodyJumpY = Math.sin(u * Math.PI) * (comboStep === 1 ? 18 : 12);
          scaleX = 1.15 - 0.1 * ease;
          scaleY = 0.93 + 0.09 * ease;
          useAtkPose = true;
        } else {
          const u = (actionP - 0.58) / 0.42;
          const rem = Math.pow(1 - u, 2);
          lungeDist = 29 * rem;
          bodyTilt = 0.34 * faceDir * rem;
          scaleX = 1 + 0.05 * rem;
          scaleY = 1 + 0.02 * rem;
          useAtkPose = u < 0.45;
        }
      }
    } else if (isDashing) {
      const dp = Math.min(1, (hero.dashAnimTimer || 0) / 0.24);
      bodyTilt = 0.32 * faceDir * dp;
      bodyJumpY = 8 * dp;
      scaleX = 1 + 0.18 * dp;
      scaleY = 1 - 0.14 * dp;
    } else if (hero.isMoving) {
      const strideSin = Math.sin(hero.animPhase);
      const lift = Math.abs(strideSin);
      bodyJumpY = lift * 9;
      bodyTilt = faceDir * (0.08 + strideSin * 0.055);
      scaleX = 1.04 - lift * 0.07;
      scaleY = 0.95 + lift * 0.09;
    } else {
      const idleB = Math.sin(t * 3.1);
      scaleY = 1 + idleB * 0.024;
      scaleX = 1 - idleB * 0.014;
    }

    const activeSprite = isAttacking
      ? useAtkPose
        ? atkSprite
        : standSprite
      : isDashing || strideFrame
      ? walkSprite
      : standSprite;
    const strideBob = bodyJumpY;
    const walkTilt = bodyTilt;
    const breatheX = scaleX;
    const breatheY = scaleY;
    const attackLungeX = Math.cos(hero.facing) * lungeDist;
    const attackLungeY = Math.sin(hero.facing) * lungeDist * 0.6;

    ctx.save();
    ctx.translate(hero.x + attackLungeX, hero.y + attackLungeY);

    if (engine.death) {
      const ritualT = Math.max(0, (Date.now() - engine.death.at) / 1000);
      const fall = Math.min(1, ritualT / 0.65);
      const easeFall = 1 - Math.pow(1 - fall, 3);
      const soulRise = Math.min(1, Math.max(0, (ritualT - 0.25) / 1.3));
      const soulHover = Math.sin(ritualT * 2.2) * 5;

      // Fading crimson-ash funeral ring on the ground
      ctx.save();
      ctx.scale(1, 0.52);
      const deadGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 62);
      deadGrad.addColorStop(0, 'rgba(185, 28, 28, 0.42)');
      deadGrad.addColorStop(0.65, 'rgba(127, 29, 29, 0.18)');
      deadGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = deadGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, 44 + Math.sin(ritualT * 1.6) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.beginPath();
      ctx.ellipse(faceLeft ? -8 : 8, 6, 36, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fallen hero silhouette tilting onto the battlefield
      if (standSprite) {
        this.drawAnchoredSprite(ctx, standSprite, 114, {
          flipX: faceLeft,
          offsetY: easeFall * 22,
          tilt: easeFall * (faceLeft ? -1.32 : 1.32),
          alpha: 0.9 - easeFall * 0.42,
        });
      }

      // Gothic memorial sword planted beside the fallen hero
      if (easeFall > 0.25) {
        const swordAlpha = Math.min(1, (easeFall - 0.25) / 0.75);
        ctx.save();
        ctx.globalAlpha = swordAlpha;
        ctx.translate(faceLeft ? 20 : -20, 4);
        ctx.rotate(faceLeft ? 0.1 : -0.1);

        // Blade
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(-3.5, -52);
        ctx.lineTo(3.5, -52);
        ctx.lineTo(2, 0);
        ctx.lineTo(-2, 0);
        ctx.closePath();
        ctx.fill();

        // Gold crossguard & pommel
        ctx.fillStyle = '#d4a44e';
        ctx.fillRect(-14, -55, 28, 4.5);
        ctx.fillRect(-2.5, -69, 5, 14);
        ctx.beginPath();
        ctx.arc(0, -71, 4.2, 0, Math.PI * 2);
        ctx.fill();

        // Soft shrine glow at the hilt
        const hiltGlow = ctx.createRadialGradient(0, -54, 1, 0, -54, 24);
        hiltGlow.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
        hiltGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = hiltGlow;
        ctx.beginPath();
        ctx.arc(0, -54, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ascending ethereal soul wisp rising from the hero
      if (soulRise > 0 && standSprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const beamGrad = ctx.createLinearGradient(0, 6, 0, -165);
        beamGrad.addColorStop(0, `rgba(226, 232, 240, ${(0.28 * soulRise).toFixed(3)})`);
        beamGrad.addColorStop(0.55, `rgba(253, 230, 138, ${(0.16 * soulRise).toFixed(3)})`);
        beamGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(-18, -165, 36, 171);

        this.drawAnchoredSprite(ctx, standSprite, 108, {
          flipX: faceLeft,
          offsetY: -18 - soulRise * 34 + soulHover,
          alpha: soulRise * (0.28 + Math.sin(ritualT * 2.8) * 0.06),
          glowColor: '#e2e8f0',
          glowBlur: 22,
        });
        ctx.restore();
      }

      // Memorial nameplate
      const topY = -108 - soulRise * 12;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.95)';
      ctx.font = '800 11.5px "Noto Serif SC", serif';
      ctx.strokeText('† 英魂陨落于此 †', 0, topY - 14);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('† 英魂陨落于此 †', 0, topY - 14);
      ctx.font = '800 13.5px "Noto Serif SC", serif';
      ctx.strokeText(hero.name, 0, topY + 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(hero.name, 0, topY + 2);

      ctx.restore();
      return;
    }

    // 1. Foot Battle-Power / Soul-Level Spinning Magic Halo
    ctx.save();
    ctx.scale(1, 0.52);
    ctx.globalCompositeOperation = 'lighter';

    const auraRadius = isXp ? 66 : maxSoul >= 12 ? 56 : maxSoul >= 9 ? 48 : 42;
    const auraColor = isXp ? '#fde047' : maxSoul >= 12 ? '#f43f5e' : maxSoul >= 9 ? '#c084fc' : classDef.accentColor;

    const footGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, auraRadius);
    footGrad.addColorStop(0, auraColor + '55');
    footGrad.addColorStop(0.7, auraColor + '22');
    footGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = footGrad;
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(t * (isXp ? 2.4 : 1.0));
    ctx.strokeStyle = auraColor;
    ctx.lineWidth = isXp || maxSoul >= 9 ? 2.6 : 1.8;
    ctx.setLineDash([14, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    if (maxSoul >= 6 || hero.battlePower >= 50 || isXp || (hero.setResonanceTier || 0) >= 2) {
      ctx.setLineDash([]);
      ctx.rotate(-t * 1.6);
      ctx.strokeStyle = (hero.setResonanceTier || 0) >= 4 ? '#fde047dd' : '#fef08a88';
      ctx.lineWidth = (hero.setResonanceTier || 0) >= 4 ? 2.2 : 1.5;
      for (let i = 0; i < 6; i++) {
        const a1 = (i * Math.PI) / 3;
        const a2 = ((i + 2) * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * auraRadius * 0.76, Math.sin(a1) * auraRadius * 0.76);
        ctx.lineTo(Math.cos(a2) * auraRadius * 0.76, Math.sin(a2) * auraRadius * 0.76);
        ctx.stroke();
      }
    }

    // Divine Set Resonance (6/6 神装共鸣) & Royal Nobility Outer Golden Halo!
    const nobTier = NOBILITY_TIERS[hero.nobilityRank || 0] || NOBILITY_TIERS[0];
    if ((hero.setResonanceTier || 0) >= 3 || (hero.nobilityRank || 0) >= 4) {
      const outerR = auraRadius + 16;
      ctx.rotate(t * 2.1);
      ctx.strokeStyle = (hero.setResonanceTier || 0) >= 4 ? '#fde047' : nobTier.auraColor;
      ctx.lineWidth = (hero.setResonanceTier || 0) >= 4 ? 2.4 : 1.8;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * outerR, Math.sin(a) * outerR, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 2. Ground Shadow (shrinks slightly as hero leaps/bounces!)
    const shadowScale = Math.max(0.62, 1 - strideBob / 85);
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 28 * shadowScale, 13 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Animated Translucent Glowing Wings BEHIND Hero (flare wider on XP / skills!)
    const wingTier = isXp || maxSoul >= 10 || hero.battlePower >= 140 ? 3 : maxSoul >= 5 || hero.battlePower >= 45 ? 2 : 1;
    const wingFlare = isAttacking && actionKind === 'xp' ? 1.48 : isAttacking ? 1.14 : 1;
    const flap = Math.sin(t * (isAttacking ? 12.0 : 5.0)) * (isAttacking ? 0.24 : 0.14);
    const wingColor = isXp ? '#fde047' : maxSoul >= 12 ? '#f43f5e' : classDef.wingColor;

    ctx.save();
    ctx.translate(0, -68 - strideBob);
    ctx.scale(wingFlare, wingFlare);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.7;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(flap);
      const layers = wingTier === 3 ? 3 : wingTier === 2 ? 2 : 1;
      for (let l = 0; l < layers; l++) {
        const span = (48 + wingTier * 13) - l * 10;
        const lift = -32 - l * 10;
        const wGrad = ctx.createLinearGradient(8, 0, span, lift);
        wGrad.addColorStop(0, '#ffffffaa');
        wGrad.addColorStop(0.45, wingColor + 'bb');
        wGrad.addColorStop(1, wingColor + '00');

        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.moveTo(10, -4 + l * 6);
        ctx.quadraticCurveTo(span * 0.56, lift - 18, span, lift + l * 12);
        ctx.quadraticCurveTo(span * 0.72, 14 + l * 6, 12, 16 + l * 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 4. Multi-Frame Realistic 2.5D Hero Sprite + Optional Mounted Celestial Steed!
    const mountedPet = hero.mountedPetId
      ? engine.eudemons.find((p) => p.id === hero.mountedPetId) || null
      : null;
    const mountElevation = mountedPet ? 18 : 0;

    if (mountedPet) {
      const mountImg = this.sprites.get(this.getPetSpriteKey(mountedPet.speciesId));
      const mountSp = EUDEMON_SPECIES[mountedPet.speciesId];
      // Swirling golden speed mount halo
      ctx.save();
      ctx.scale(1, 0.52);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = (mountSp?.auraColor || '#fbbf24') + 'cc';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 56 + Math.sin(t * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (mountImg) {
        this.drawAnchoredSprite(ctx, mountImg, 96, {
          flipX: faceLeft,
          offsetY: -strideBob * 0.7 + 10,
          tilt: walkTilt * 0.8,
          glowColor: mountSp?.auraColor || '#fbbf24',
          glowBlur: 18,
          alpha: 0.94,
        });
      }
    }

    if (activeSprite) {
      const isInvincible = engine.now() < hero.invincibleUntil;
      this.drawAnchoredSprite(ctx, activeSprite, isAttacking ? 122 : 118, {
        flipX: spriteFlipX,
        offsetY: -strideBob - mountElevation,
        tilt: walkTilt,
        scaleX: breatheX,
        scaleY: breatheY,
        hurtFlash: hero.hurtFlash > 0,
        glowColor: isInvincible
          ? '#38bdf8'
          : isXp
          ? '#fde047'
          : isAttacking
          ? classDef.accentColor
          : maxSoul >= 9
          ? auraColor
          : undefined,
        glowBlur: isInvincible ? 24 : isXp ? 24 : isAttacking ? 18 : 12,
        alpha: isInvincible ? 0.78 : 1,
      });
    }

    if (isAttacking) {
      this.drawHeroWeaponMotion(
        ctx,
        hero.classId,
        actionKind,
        actionP,
        comboStep,
        faceLeft,
        classDef.accentColor,
        strideBob + mountElevation
      );
    }

    // 5. Fused Eudemon Orbiting Spirit Orbs
    if (fusedPets.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fusedPets.forEach((fp, idx) => {
        const sp = EUDEMON_SPECIES[fp.speciesId];
        const col = sp?.auraColor || '#38bdf8';
        const orbitAngle = t * (2.3 + idx * 0.7) + idx * Math.PI;
        const ox = Math.cos(orbitAngle) * 44;
        const oy = -48 + Math.sin(orbitAngle) * 16;

        ctx.strokeStyle = col + '44';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -52 - strideBob, 40 + idx * 5, 56 + idx * 5, 0, 0, Math.PI * 2);
        ctx.stroke();

        const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 12);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.45, col);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(ox, oy, 12, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // 6. Overhead Authentic 魔域 Nameplate + Nobility Crown Color
    const topY = -128 - strideBob;
    const nobInfo = NOBILITY_TIERS[hero.nobilityRank || 0] || NOBILITY_TIERS[0];
    ctx.textAlign = 'center';

    ctx.font = '800 11.5px "Noto Serif SC", serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.95)';
    const bpLabel = `${engine.title ? "「" + engine.title + "」" : ""}${nobInfo.badge} ${hero.nobilityTitle}  [战力 ${hero.battlePower}]`;
    ctx.strokeText(bpLabel, 0, topY - 16);
    ctx.fillStyle = nobInfo.color;
    ctx.fillText(bpLabel, 0, topY - 16);

    ctx.font = '800 13.5px "Noto Serif SC", serif';
    ctx.strokeText(hero.name, 0, topY - 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hero.name, 0, topY - 2);

    const barW = 62;
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(-barW / 2 - 1, topY + 3, barW + 2, 6);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-barW / 2, topY + 4, barW * Math.max(0, hero.hp / hero.maxHp), 4);

    fusedPets.forEach((fp, i) => {
      const y = topY + 10 + i * 4;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(-barW / 2 - 1, y, barW + 2, 3.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-barW / 2, y + 0.5, barW * Math.max(0, fp.hp / fp.maxHp), 2.5);
    });

    ctx.restore();
  }

  private drawDeployedPet(ctx: CanvasRenderingContext2D, pet: Eudemon, t: number) {
    const sp = EUDEMON_SPECIES[pet.speciesId] || EUDEMON_SPECIES.kailong;
    const hover = Math.sin(pet.animPhase) * 6;
    const targetH = pet.evolutionStage === 3 ? 112 : pet.evolutionStage === 2 ? 98 : 88;
    const faceLeft = Math.cos(pet.facing) < 0;

    ctx.save();
    ctx.translate(pet.x, pet.y);

    ctx.save();
    ctx.scale(1, 0.52);
    ctx.globalCompositeOperation = 'lighter';
    const r = targetH * 0.34;
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
    g.addColorStop(0, sp.primaryColor + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pet.evolutionStage === 3 ? '#fde047' : sp.auraColor + 'cc';
    ctx.lineWidth = pet.evolutionStage >= 2 ? 2.2 : 1.5;
    ctx.rotate(t * 1.8);
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const petImg = this.sprites.get(this.getPetSpriteKey(pet.speciesId));
    const attackTilt = pet.attackCd > 0.55 ? (faceLeft ? -0.14 : 0.14) : 0;
    if (petImg) {
      this.drawAnchoredSprite(ctx, petImg, targetH, {
        flipX: faceLeft,
        offsetY: -8 + hover,
        tilt: attackTilt,
        scaleX: 1 + Math.sin(t * 3.5 + pet.animPhase) * 0.015,
        scaleY: 1 - Math.sin(t * 3.5 + pet.animPhase) * 0.015,
        hurtFlash: pet.hurtFlash > 0,
        glowColor: pet.evolutionStage >= 2 ? sp.auraColor : undefined,
        glowBlur: pet.evolutionStage === 3 ? 20 : 12,
      });
    }

    if (pet.evolutionStage >= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const orbCount = pet.evolutionStage === 3 ? 3 : 2;
      for (let i = 0; i < orbCount; i++) {
        const a = t * 3.2 + (i * Math.PI * 2) / orbCount;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 34, -targetH * 0.55 + Math.sin(a) * 14, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const labelY = -targetH - 14 + hover * 0.5;
    ctx.textAlign = 'center';
    ctx.font = '800 11.5px "Noto Serif SC", serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.95)';
    const starText = `${pet.stars.toFixed(1)}★${pet.isThunder ? '⚡' : ''} ${pet.name}`;
    ctx.strokeText(starText, 0, labelY);
    ctx.fillStyle = pet.evolutionStage === 3 ? '#fde047' : pet.evolutionStage === 2 ? '#c084fc' : '#7dd3fc';
    ctx.fillText(starText, 0, labelY);

    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(-24, labelY + 4, 48, 4.5);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-23, labelY + 5, 46 * Math.max(0, pet.hp / pet.maxHp), 2.5);

    ctx.restore();
  }

  private drawRival(ctx: CanvasRenderingContext2D, r: RivalHeroEntity, t: number) {
    const faceLeft = Math.cos(r.facing) < 0;
    const isAttacking = r.attackAnimTimer > 0;
    const strideFrame = r.isMoving && Math.sin(r.animPhase) > 0;
    const standImg = this.sprites.get(`hero_${r.classId}`);
    const walkImg = this.sprites.get(`hero_${r.classId}_walk`) || standImg;
    const atkImg = this.sprites.get(`hero_${r.classId}_atk`) || standImg;
    const activeImg = isAttacking ? atkImg : strideFrame ? walkImg : standImg;
    const bob = r.isMoving && !isAttacking ? Math.abs(Math.sin(r.animPhase)) * 7 : 0;
    const rAtkP = isAttacking ? Math.max(0, Math.min(1, 1 - r.attackAnimTimer / 0.28)) : 0;
    const rDir = faceLeft ? -1 : 1;
    const rLunge = isAttacking ? Math.sin(rAtkP * Math.PI) * 18 : 0;
    const rTilt = isAttacking
      ? (-0.18 + Math.sin(rAtkP * Math.PI) * 0.44) * rDir
      : r.isMoving
      ? rDir * (0.06 + Math.sin(r.animPhase) * 0.05)
      : 0;
    const rJump = isAttacking ? Math.sin(rAtkP * Math.PI) * 10 : bob;
    const nobInfo = NOBILITY_TIERS[r.nobilityRank] || NOBILITY_TIERS[1];

    ctx.save();
    ctx.translate(r.x + Math.cos(r.facing) * rLunge, r.y + Math.sin(r.facing) * rLunge * 0.55);

    // Subtle Rival Aura Ring (red if hostile duel / red-name PK!)
    ctx.save();
    ctx.scale(1, 0.52);
    ctx.strokeStyle = r.hostile ? '#ef4444' : r.isRedName ? '#fb7185aa' : '#38bdf888';
    ctx.lineWidth = r.hostile ? 2.8 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Companion Pet Sprite floating beside the AI Adventurer
    const petImg = this.sprites.get(this.getPetSpriteKey(r.petSpeciesId));
    if (petImg) {
      const side = faceLeft ? 38 : -38;
      ctx.save();
      ctx.translate(side, -8 + Math.sin(t * 4.5 + r.x) * 4);
      this.drawAnchoredSprite(ctx, petImg, 62, { flipX: faceLeft, alpha: 0.9 });
      ctx.restore();
    }

    if (activeImg) {
      this.drawAnchoredSprite(ctx, activeImg, 108, {
        flipX: faceLeft,
        offsetY: -rJump,
        tilt: rTilt,
        scaleX: isAttacking ? 1.09 : 1,
        scaleY: isAttacking ? 0.95 : 1,
        hurtFlash: r.hurtFlash > 0,
        glowColor: r.hostile ? '#ef4444' : r.isRedName ? '#f43f5e' : '#38bdf8',
        glowBlur: r.hostile ? 18 : 8,
      });
    }
    if (isAttacking) {
      const rKind = r.classId === 'mage' ? 'cast' : r.classId === 'archer' || r.classId === 'gunner' ? 'shoot' : 'slash';
      this.drawHeroWeaponMotion(
        ctx,
        r.classId,
        rKind,
        rAtkP,
        0,
        faceLeft,
        HERO_CLASSES[r.classId].accentColor,
        rJump
      );
    }

    const topY = -114 - bob;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';

    ctx.font = '700 10.5px "Noto Serif SC", serif';
    const subTag = `${nobInfo.badge} ${r.nobilityTitle} [战${r.battlePower}]`;
    ctx.strokeText(subTag, 0, topY - 14);
    ctx.fillStyle = nobInfo.color;
    ctx.fillText(subTag, 0, topY - 14);

    ctx.font = '800 12px "Noto Serif SC", serif';
    const nameLabel = r.hostile ? `⚔ ${r.name}` : r.isRedName ? `☠ ${r.name}` : r.name;
    ctx.strokeText(nameLabel, 0, topY - 1);
    ctx.fillStyle = r.hostile || r.isRedName ? '#fb7185' : '#7dd3fc';
    ctx.fillText(nameLabel, 0, topY - 1);

    if (r.hostile) {
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillRect(-30, topY + 4, 60, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-29, topY + 5, 58 * Math.max(0, r.hp / r.maxHp), 4);
    }

    ctx.restore();
  }

  private drawMonster(ctx: CanvasRenderingContext2D, m: MonsterEntity, selected: boolean, t: number) {
    const faceLeft = Math.cos(m.facing) < 0;
    const isMoving = m.aiState === 'chase' || m.aiState === 'wander';
    const bob = isMoving ? Math.abs(Math.sin(m.animPhase)) * (m.isBoss ? 6 : 5) : Math.sin(m.animPhase * 0.6) * 2;
    const walkTilt = isMoving ? Math.sin(m.animPhase) * 0.045 : 0;

    const targetH =
      m.shape === 'boss_demon_emperor'
        ? 218
        : m.shape === 'boss_ice_dragon'
        ? 204
        : m.shape === 'boss_barlog'
        ? 196
        : m.shape === 'boss_spider'
        ? 172
        : m.shape === 'boss_lich'
        ? 162
        : m.shape === 'boss_pumpkin'
        ? 152
        : m.shape === 'fallen_angel'
        ? 122
        : m.shape === 'ice_guard' || m.shape === 'demon_knight'
        ? 114
        : m.shape === 'swamp_witch' || m.shape === 'wraith'
        ? 100
        : m.shape === 'wolf'
        ? 84
        : 82;

    ctx.save();
    ctx.translate(m.x, m.y);

    if (selected || m.isBoss) {
      ctx.save();
      ctx.scale(1, 0.52);
      ctx.strokeStyle = selected ? '#ef4444' : m.accentColor;
      ctx.lineWidth = selected ? 3.2 : 2.5;
      if (m.isBoss) {
        ctx.globalCompositeOperation = 'lighter';
        const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, m.radius + 30);
        aura.addColorStop(0, m.color + '55');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 30, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(-t * 1.1);
        ctx.setLineDash([18, 9]);
      }
      ctx.beginPath();
      ctx.arc(0, 0, m.radius + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.ellipse(0, 5, m.radius * 1.05, m.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    const mobImg = this.sprites.get(this.getMonsterSpriteKey(m.shape));
    const cdTotal = m.isBoss ? 1.15 : 1.35;
    const atkElapsed = cdTotal - m.attackCd;
    const isStriking = atkElapsed >= 0 && atkElapsed < 0.34 && m.attackCd > 0;
    const strikePulse = isStriking ? Math.sin((atkElapsed / 0.34) * Math.PI) : 0;
    const isWindingUp = m.aiState === 'chase' && m.attackCd > 0 && m.attackCd <= 0.28;
    const lungeAmp = isStriking ? (m.isBoss ? 34 : 24) * strikePulse : isWindingUp ? -6 : 0;
    const lungeX = Math.cos(m.facing) * lungeAmp;
    const lungeY = Math.sin(m.facing) * lungeAmp * 0.65;
    const attackSwing = isStriking
      ? (faceLeft ? -0.28 : 0.28) * strikePulse
      : isWindingUp
      ? faceLeft ? 0.1 : -0.1
      : 0;

    ctx.save();
    ctx.translate(lungeX, lungeY);
    if (mobImg) {
      this.drawAnchoredSprite(ctx, mobImg, m.isTreasureGoblin ? 92 : targetH, {
        flipX: faceLeft,
        offsetY: -bob,
        tilt: walkTilt + attackSwing,
        scaleX: (1 + Math.sin(m.animPhase * 0.7) * 0.015) * (m.enraged ? 1.07 : 1) * (1 + strikePulse * 0.14),
        scaleY: (1 - Math.sin(m.animPhase * 0.7) * 0.015) * (m.enraged ? 1.07 : 1) * (1 - strikePulse * 0.08),
        hurtFlash: m.hurtFlash > 0,
        glowColor: isStriking
          ? '#ef4444'
          : isWindingUp
          ? '#f97316'
          : m.isTreasureGoblin
          ? '#fde047'
          : m.enraged
          ? '#ef4444'
          : m.isBoss
          ? m.color
          : undefined,
        glowBlur: isStriking ? 26 : isWindingUp ? 16 : m.isTreasureGoblin ? 26 : m.enraged ? 34 : m.bossTier === 'mythic' ? 28 : m.isBoss ? 22 : 0,
      });
    } else {
      ctx.fillStyle = isStriking ? '#ef4444' : m.color;
      ctx.beginPath();
      ctx.arc(0, -30, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (m.isTreasureGoblin) {
      // Golden shimmer ring under fleeing Treasure Goblin + live escape countdown
      ctx.save();
      ctx.scale(1, 0.52);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + Math.sin(t * 10) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const topY = -targetH - 12 - bob * 0.4;
    ctx.textAlign = 'center';

    if (m.isTreasureGoblin) {
      ctx.font = '900 12.5px "Noto Serif SC", serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.95)';
      const gLabel = `💰 黄金宝藏地精 (逃跑 ${Math.max(0, m.escapeTimer || 0).toFixed(1)}s)`;
      ctx.strokeText(gLabel, 0, topY - 12);
      ctx.fillStyle = '#fde047';
      ctx.fillText(gLabel, 0, topY - 12);
    } else if (m.isBoss) {
      const ragePrefix = m.enraged ? '🔥[狂暴] ' : '';
      const tierStr =
        ragePrefix +
        (m.bossTier === 'mythic'
          ? '♛神话 BOSS♛'
          : m.bossTier === 'elite'
          ? '★精品 BOSS★'
          : m.bossTier === 'superior'
          ? '◆上品 BOSS◆'
          : '◇良品 BOSS◇');
      const tierColor = m.enraged
        ? '#ef4444'
        : m.bossTier === 'mythic'
        ? '#fb7185'
        : m.bossTier === 'elite'
        ? '#fbbf24'
        : m.bossTier === 'superior'
        ? '#c084fc'
        : '#4ade80';
      ctx.font = '900 12.5px "Noto Serif SC", serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.95)';
      ctx.strokeText(`${tierStr}  [战力 ${m.battlePower}]`, 0, topY - 16);
      ctx.fillStyle = tierColor;
      ctx.fillText(`${tierStr}  [战力 ${m.battlePower}]`, 0, topY - 16);
    }

    ctx.font = m.isBoss ? '900 14.5px "Noto Serif SC", serif' : '700 11.5px "Noto Serif SC", serif';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(0,0,0,0.95)';
    const label = m.isBoss ? m.name : `${m.name} Lv.${m.level}`;
    ctx.strokeText(label, 0, topY);
    ctx.fillStyle = m.isBoss ? '#fef08a' : '#fca5a5';
    ctx.fillText(label, 0, topY);

    const bw = m.isBoss ? 104 : 48;
    const bh = m.isBoss ? 7 : 4.5;
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(-bw / 2 - 1, topY + 5, bw + 2, bh + 2);
    ctx.fillStyle = m.bossTier === 'mythic' ? '#f43f5e' : m.isBoss ? '#ef4444' : '#dc2626';
    ctx.fillRect(-bw / 2, topY + 6, bw * Math.max(0, m.hp / m.maxHp), bh);

    ctx.restore();
  }

  private drawGroundLoot(ctx: CanvasRenderingContext2D, loot: GroundLoot, t: number, clock: number) {
    const qMeta = QUALITY_META[loot.quality];
    const elapsed = clock - loot.spawnTime;
    const bounceT = Math.min(1, elapsed / 420);
    const arcZ = loot.magnetized ? 14 : Math.sin(bounceT * Math.PI) * 58;

    ctx.save();
    ctx.translate(loot.x, loot.y);

    if (loot.magnetized) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowColor = loot.category === 'ms' ? '#fbbf24' : '#fde047';
      const mg = ctx.createRadialGradient(0, -arcZ - 6, 1, 0, -arcZ - 6, 18);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.45, glowColor + 'cc');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, -arcZ - 6, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (loot.category !== 'gold') {
      const beamH =
        loot.quality === 'divine' ? 225 : loot.quality === 'elite' ? 180 : loot.quality === 'superior' ? 115 : 80;
      const beamW = loot.quality === 'divine' ? 24 : loot.quality === 'elite' ? 17 : 12;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.8 + Math.sin(t * 6 + loot.x) * 0.2;
      const grad = ctx.createLinearGradient(0, 0, 0, -beamH);
      grad.addColorStop(0, '#ffffffdd');
      grad.addColorStop(0.15, qMeta.color + 'dd');
      grad.addColorStop(0.6, qMeta.color + '55');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = pulse;
      ctx.fillStyle = grad;
      ctx.fillRect(-beamW / 2, -beamH, beamW, beamH);

      ctx.scale(1, 0.55);
      const rg = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.4, qMeta.color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.translate(0, -arcZ);
    ctx.fillStyle = loot.category === 'gold' ? '#facc15' : qMeta.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (loot.category === 'egg') {
      ctx.ellipse(0, -6, 7, 9.5, 0, 0, Math.PI * 2);
    } else if (loot.category === 'gem' || loot.category === 'ms') {
      ctx.moveTo(0, -14);
      ctx.lineTo(8, -6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-8, -6);
      ctx.closePath();
    } else {
      ctx.arc(0, -5, 6, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawLootLabel(ctx: CanvasRenderingContext2D, loot: GroundLoot) {
    if (loot.category === 'gold') return;
    const qMeta = QUALITY_META[loot.quality];
    ctx.save();
    ctx.translate(loot.x, loot.y - 22);
    ctx.font = '700 11px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const text = loot.count > 1 && loot.category !== 'ms' ? `${loot.name}×${loot.count}` : loot.name;
    const tw = ctx.measureText(text).width + 12;

    ctx.fillStyle = 'rgba(8, 6, 12, 0.84)';
    ctx.strokeStyle = qMeta.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -13, tw, 18, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = qMeta.color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private drawSlashEffect(ctx: CanvasRenderingContext2D, s: SlashEffect) {
    const progress = Math.max(0, Math.min(1, 1 - s.life / Math.max(0.001, s.maxLife)));
    const alpha = Math.max(0, s.life / Math.max(0.001, s.maxLife));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);

    if (s.kind === 'arc') {
      ctx.rotate(s.angle);
      const r = s.radius * (0.62 + progress * 0.48);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 16 * alpha;
      ctx.lineCap = 'round';
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, -28, r, -1.05, 1.05);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 * alpha;
      ctx.beginPath();
      ctx.arc(0, -28, r * 1.03, -0.82, 0.82);
      ctx.stroke();
    } else if (s.kind === 'claw') {
      ctx.rotate(s.angle);
      ctx.strokeStyle = s.color;
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 16;
      for (const offset of [-14, 0, 14]) {
        ctx.lineWidth = 5.5 * alpha;
        ctx.beginPath();
        ctx.moveTo(-s.radius * 0.32, offset - 28);
        ctx.quadraticCurveTo(s.radius * 0.25, offset - 40, s.radius * 0.9, offset - 20);
        ctx.stroke();
      }
    } else if (s.kind === 'cross_slash') {
      // Colossal glowing X-slash burst!
      const r = s.radius * (0.55 + progress * 0.55);
      ctx.translate(0, -34);
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 22;
      for (const ang of [s.angle + 0.72, s.angle - 0.72]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.quadraticCurveTo(0, -14 * alpha, r, 0);
        ctx.quadraticCurveTo(0, 14 * alpha, -r, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-r * 0.82, 0);
        ctx.quadraticCurveTo(0, -5 * alpha, r * 0.82, 0);
        ctx.quadraticCurveTo(0, 5 * alpha, -r * 0.82, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.42);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.5, s.color + 'cc');
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'vortex') {
      // Warrior: 360-degree molten blade hurricane vortex!
      ctx.scale(1, 0.58);
      const rot = progress * Math.PI * 6;
      const r = s.radius * (0.52 + progress * 0.55);
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 24;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(rot + (i * Math.PI * 2) / 3);
        ctx.strokeStyle = i === 0 ? '#fef08a' : s.color;
        ctx.lineWidth = (14 - i * 3) * alpha;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * (1 - i * 0.16), 0, Math.PI * 1.15);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, r * (1 - i * 0.16), 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.restore();
      }
    } else if (s.kind === 'sword_fall') {
      // Warrior XP: Colossal Celestial Golden Greatsword plunging from heaven!
      const drop = Math.min(1, progress * 2.4);
      const easeDrop = 1 - Math.pow(1 - drop, 3);
      const yPos = -320 * (1 - easeDrop);
      const scale = 0.85 + easeDrop * 0.25;

      // Sky-light trail behind descending blade
      const skyTrail = ctx.createLinearGradient(0, yPos - 210, 0, yPos + 10);
      skyTrail.addColorStop(0, 'rgba(253,224,71,0)');
      skyTrail.addColorStop(0.7, s.color + '88');
      skyTrail.addColorStop(1, '#ffffffcc');
      ctx.fillStyle = skyTrail;
      ctx.fillRect(-16, yPos - 210, 32, 220);

      // Giant radiant holy greatsword
      ctx.save();
      ctx.translate(0, yPos);
      ctx.scale(scale, scale);
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-11, -24);
      ctx.lineTo(-8, -138);
      ctx.lineTo(8, -138);
      ctx.lineTo(11, -24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Golden crossguard & winged pommel
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-30, -142, 60, 8);
      ctx.fillRect(-4, -172, 8, 30);
      ctx.beginPath();
      ctx.arc(0, -176, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ground golden shatter shockwave upon sword impact!
      if (drop >= 0.8) {
        const hitU = Math.min(1, (progress - 0.32) / 0.68);
        ctx.save();
        ctx.scale(1, 0.56);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 6 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * (0.28 + hitU * 0.82), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * (0.16 + hitU * 0.55), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (s.kind === 'frost_ring') {
      // Mage [1]: Geometric 6-point Ice Crystal Snowflake Nova!
      ctx.save();
      ctx.scale(1, 0.62);
      const r = s.radius * (0.25 + progress * 0.85);
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 20;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 6 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(progress * 0.8);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x1 = Math.cos(a) * r;
        const y1 = Math.sin(a) * r;
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3.2 * alpha;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // Ice crystal branch barbs
        const bx = Math.cos(a) * (r * 0.62);
        const by = Math.sin(a) * (r * 0.62);
        ctx.lineWidth = 2 * alpha;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + 0.65) * 18, by + Math.sin(a + 0.65) * 18);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.65) * 18, by + Math.sin(a - 0.65) * 18);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.kind === 'tornado') {
      // Mage [2]: Towering Helical Spiraling Fire Tornado!
      const h = 270;
      const tiers = 9;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 22;

      const core = ctx.createLinearGradient(0, 0, 0, -h);
      core.addColorStop(0, '#fffbebcc');
      core.addColorStop(0.3, s.color + 'bb');
      core.addColorStop(0.8, '#dc262666');
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-s.radius * 0.56, -h);
      ctx.lineTo(s.radius * 0.56, -h);
      ctx.lineTo(22, 0);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < tiers; i++) {
        const frac = i / (tiers - 1);
        const ty = -frac * h;
        const rx = 26 + frac * (s.radius * 0.54);
        const ry = rx * 0.36;
        const spin = progress * 14 + i * 0.9;
        const swayX = Math.sin(spin) * (6 + frac * 14);
        ctx.strokeStyle = i % 2 === 0 ? '#fde047' : s.color;
        ctx.lineWidth = (5.5 - frac * 2) * alpha;
        ctx.beginPath();
        ctx.ellipse(swayX, ty, rx, ry, 0, spin % (Math.PI * 2), (spin % (Math.PI * 2)) + Math.PI * 1.45);
        ctx.stroke();
      }
    } else if (s.kind === 'chain_lightning' && s.tx !== undefined && s.ty !== undefined) {
      // Mage [3] & Gunner [2]: Jagged Multi-Segment Electric Arc jumping target-to-target!
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      const segs = 7;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 22;

      const pts: Array<[number, number]> = [[0, -34]];
      for (let i = 1; i < segs; i++) {
        const frac = i / segs;
        const jitter = Math.sin(progress * 28 + i * 5.7) * 24;
        const perpLen = Math.max(1, Math.hypot(dx, dy));
        pts.push([
          dx * frac + (-dy / perpLen) * jitter,
          dy * frac - 34 + (dx / perpLen) * jitter,
        ]);
      }
      pts.push([dx, dy - 34]);

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8.5 * alpha;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * alpha;
      ctx.stroke();

      // Static discharge burst at target endpoint
      const spark = ctx.createRadialGradient(dx, dy - 34, 2, dx, dy - 34, s.radius * 0.85);
      spark.addColorStop(0, '#ffffff');
      spark.addColorStop(0.5, s.color + 'cc');
      spark.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = spark;
      ctx.beginPath();
      ctx.arc(dx, dy - 34, s.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'comet') {
      // Mage XP: Diagonal Blazing Comet streaking from sky into explosive magma impact!
      const fly = Math.min(1, progress * 2.1);
      const ease = fly * fly;
      const sx = 210 * (1 - ease);
      const sy = -330 * (1 - ease);

      // Fiery meteor tail
      const tail = ctx.createLinearGradient(sx + 120, sy - 190, sx, sy);
      tail.addColorStop(0, 'rgba(0,0,0,0)');
      tail.addColorStop(0.5, s.secondaryColor + '99');
      tail.addColorStop(1, '#ffffff');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 20 * alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + 120, sy - 190);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      // Glowing meteor head
      const head = ctx.createRadialGradient(sx, sy, 2, sx, sy, 28 * alpha + 6);
      head.addColorStop(0, '#ffffff');
      head.addColorStop(0.45, s.color);
      head.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(sx, sy, 28 * alpha + 6, 0, Math.PI * 2);
      ctx.fill();

      // Ground impact nova once landed
      if (fly >= 0.85) {
        const hitU = Math.min(1, (progress - 0.38) / 0.62);
        ctx.save();
        ctx.scale(1, 0.56);
        const blast = ctx.createRadialGradient(0, 0, 4, 0, 0, s.radius * (0.4 + hitU * 0.7));
        blast.addColorStop(0, '#ffffffcc');
        blast.addColorStop(0.45, s.color + 'aa');
        blast.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = blast;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * (0.4 + hitU * 0.7), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = s.secondaryColor;
        ctx.lineWidth = 5 * alpha;
        ctx.stroke();
        ctx.restore();
      }
    } else if (s.kind === 'rune_circle') {
      // Ornate Rotating Hexagram Magic Circle on the ground!
      ctx.save();
      ctx.scale(1, 0.56);
      const r = s.radius * (0.72 + progress * 0.32);
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3.5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 2 * alpha;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.rotate(progress * 1.4);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.4 * alpha;
      for (let i = 0; i < 6; i++) {
        const a1 = (i * Math.PI) / 3;
        const a2 = ((i + 2) * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * r * 0.8, Math.sin(a1) * r * 0.8);
        ctx.lineTo(Math.cos(a2) * r * 0.8, Math.sin(a2) * r * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.kind === 'blood_cross') {
      // Vampire [3]: Towering Gothic Crimson Cross + Blood Eruption Pillar!
      const h = 235 * (0.65 + progress * 0.45);
      const armW = s.radius * 0.92 * (0.55 + progress * 0.5);
      const beamW = 24 * alpha + 6;
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 28;

      // Vertical crimson cross shaft
      const vGrad = ctx.createLinearGradient(0, 8, 0, -h);
      vGrad.addColorStop(0, '#fff1f2');
      vGrad.addColorStop(0.35, s.color);
      vGrad.addColorStop(1, 'rgba(159, 18, 57, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(-beamW / 2, -h, beamW, h + 8);

      // Horizontal gothic cross bar
      const crossY = -h * 0.56;
      const hGrad = ctx.createLinearGradient(-armW, crossY, armW, crossY);
      hGrad.addColorStop(0, 'rgba(225, 29, 72, 0)');
      hGrad.addColorStop(0.5, '#fff1f2');
      hGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(-armW, crossY - beamW * 0.36, armW * 2, beamW * 0.72);

      // Bright white cross core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-beamW * 0.18, -h * 0.88, beamW * 0.36, h * 0.88);
      ctx.fillRect(-armW * 0.65, crossY - beamW * 0.14, armW * 1.3, beamW * 0.28);
    } else if (s.kind === 'blood_moon') {
      // Vampire XP: Giant Crimson Blood Moon Eclipse floating above + crimson blood domain!
      const rise = Math.sin(Math.min(1, progress * 1.4) * Math.PI * 0.5);
      const moonY = -175 - rise * 45;
      const moonR = 54 + Math.sin(progress * Math.PI) * 14;

      // Outer crimson halo
      const halo = ctx.createRadialGradient(0, moonY, moonR * 0.6, 0, moonY, moonR * 2.4);
      halo.addColorStop(0, '#f43f5ecc');
      halo.addColorStop(0.45, '#9f123988');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, moonY, moonR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Luminous blood-moon ring
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 5 * alpha;
      ctx.beginPath();
      ctx.arc(0, moonY, moonR, 0, Math.PI * 2);
      ctx.stroke();

      // Ground crimson domain perimeter
      ctx.save();
      ctx.scale(1, 0.56);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 6 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.4 + progress * 0.65), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (s.kind === 'drain_beam' && s.tx !== undefined && s.ty !== undefined) {
      // Vampire: Pulsing Crimson Blood-Siphon Energy Ribbon flowing from victim to hero!
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      const mx = dx * 0.5;
      const my = dy * 0.5 - 52;
      ctx.strokeStyle = s.color;
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 6.5 * alpha;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(mx, my, dx, dy - 38);
      ctx.stroke();

      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 2.4 * alpha;
      ctx.stroke();

      // Flowing blood essence orb traveling along curve toward hero
      const u = Math.min(1, progress * 1.4);
      const bx = (1 - u) * (1 - u) * 0 + 2 * (1 - u) * u * mx + u * u * dx;
      const by = (1 - u) * (1 - u) * -30 + 2 * (1 - u) * u * my + u * u * (dy - 38);
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(bx, by, 7 * alpha + 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'arrow_barrage') {
      // Archer [2] & XP: Cluster of 9 steep diagonal glowing emerald spirit arrows plunging into ground!
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 14;
      for (let i = 0; i < 9; i++) {
        const delay = (i % 3) * 0.14;
        const u = Math.max(0, Math.min(1, (progress - delay) / 0.72));
        if (u <= 0) continue;
        const ang = (i * Math.PI * 2) / 9 + 0.3;
        const dist = (i === 0 ? 0 : 0.32 + (i % 3) * 0.25) * s.radius * 0.78;
        const gx = Math.cos(ang) * dist;
        const gy = Math.sin(ang) * dist * 0.6;
        const fall = 1 - Math.min(1, u * 1.6);
        const ax = gx - 95 * fall;
        const ay = gy - 255 * fall;

        // Glowing diagonal spirit arrow shaft
        const grad = ctx.createLinearGradient(ax - 36, ay - 96, ax, ay);
        grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        grad.addColorStop(0.55, i % 2 === 0 ? s.color : '#fde047');
        grad.addColorStop(1, '#ffffff');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4.2 * alpha;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax - 36, ay - 96);
        ctx.lineTo(ax, ay);
        ctx.stroke();

        // Impact splash spark when arrow sticks into ground
        if (fall <= 0.05) {
          ctx.save();
          ctx.translate(gx, gy);
          ctx.scale(1, 0.56);
          ctx.strokeStyle = s.secondaryColor;
          ctx.lineWidth = 2.5 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, 14 + u * 20, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    } else if (s.kind === 'laser_beam' && s.tx !== undefined && s.ty !== undefined) {
      // Archer [3] Starlight Rail / Gunner [3] Plasma Cannon / Vampire Dash Beam!
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      const beamW = Math.max(12, s.radius * 0.42) * alpha;

      ctx.save();
      ctx.translate(0, -34);
      ctx.rotate(ang);
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 26;

      // Wide outer energy sheath
      const outer = ctx.createLinearGradient(0, -beamW, 0, beamW);
      outer.addColorStop(0, 'rgba(0,0,0,0)');
      outer.addColorStop(0.5, s.color);
      outer.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = outer;
      ctx.fillRect(0, -beamW, len, beamW * 2);

      // Blinding white plasma core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -beamW * 0.28, len, beamW * 0.56);

      // Spiraling helix energy ribbon along the beam!
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 3.2 * alpha;
      ctx.beginPath();
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const px = (len * i) / steps;
        const py = Math.sin(i * 0.9 - progress * 16) * (beamW * 0.72);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Concentric sonic shock rings pulsing along the beam!
      for (let rIdx = 1; rIdx <= 3; rIdx++) {
        const rx = len * (rIdx * 0.26) + progress * 35;
        if (rx > len) continue;
        ctx.strokeStyle = '#ffffffcc';
        ctx.lineWidth = 2.4 * alpha;
        ctx.beginPath();
        ctx.ellipse(rx, 0, 6 + progress * 8, beamW * (0.95 + progress * 0.45), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.kind === 'plasma_mine') {
      // Gunner [2] & [3]: Crackle-Charged Violet-Orange Electromagnetic Dome Blast!
      const r = s.radius * (0.35 + progress * 0.75);
      ctx.save();
      ctx.scale(1, 0.62);
      const dome = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      dome.addColorStop(0, '#ffffffdd');
      dome.addColorStop(0.38, s.secondaryColor + 'bb');
      dome.addColorStop(0.75, s.color + '88');
      dome.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Crackle EMP spikes
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2 * alpha;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + progress * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
        ctx.lineTo(Math.cos(a + 0.14) * r * 0.68, Math.sin(a + 0.14) * r * 0.68);
        ctx.lineTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.kind === 'orbital_laser') {
      // Gunner XP: Tactical Crosshair Reticle + Colossal Blinding Sky-to-Earth Orbital Laser!
      ctx.save();
      ctx.scale(1, 0.56);
      const retR = s.radius * 0.72;
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.6 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, retR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-retR * 1.2, 0);
      ctx.lineTo(retR * 1.2, 0);
      ctx.moveTo(0, -retR * 1.2);
      ctx.lineTo(0, retR * 1.2);
      ctx.stroke();
      ctx.restore();

      const beamW = s.radius * 0.62 * (1 - progress * 0.35);
      const colGrad = ctx.createLinearGradient(-beamW / 2, 0, beamW / 2, 0);
      colGrad.addColorStop(0, 'rgba(168,85,247,0)');
      colGrad.addColorStop(0.25, s.color + 'dd');
      colGrad.addColorStop(0.5, '#ffffff');
      colGrad.addColorStop(0.75, s.color + 'dd');
      colGrad.addColorStop(1, 'rgba(168,85,247,0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(-beamW / 2, -380, beamW, 386);

      ctx.save();
      ctx.scale(1, 0.56);
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 6 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.28 + progress * 0.85), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (s.kind === 'ring') {
      ctx.scale(1, 0.6);
      const r = s.radius * (0.3 + progress * 0.85);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8 * alpha;
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.kind === 'lightning') {
      ctx.strokeStyle = s.color;
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 26;
      ctx.lineWidth = 10 * alpha;
      ctx.beginPath();
      ctx.moveTo(0, -350);
      let cy = -350;
      let cx = 0;
      while (cy < 0) {
        cy += 42;
        cx = cy >= 0 ? 0 : (Math.random() - 0.5) * 44;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.8 * alpha;
      ctx.stroke();

      ctx.scale(1, 0.55);
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 5.5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.3 + progress * 0.72), 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.kind === 'pillar' || s.kind === 'meteor') {
      const colW = s.radius * 0.55 * (1 - progress * 0.3);
      const colH = s.kind === 'meteor' ? 320 * (1 - progress * 0.6) : 260;
      const grad = ctx.createLinearGradient(0, 0, 0, -colH);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, s.color);
      grad.addColorStop(0.7, s.secondaryColor + '88');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-colW / 2, -colH, colW, colH);

      ctx.scale(1, 0.58);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.3 + progress * 0.75), 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.kind === 'bolt' && s.tx !== undefined && s.ty !== undefined) {
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      const headT = Math.min(1, progress * 1.65);
      const tailT = Math.max(0, headT - 0.55);
      const sx = dx * tailT;
      const sy = dy * tailT - 34;
      const ex = dx * headT;
      const ey = dy * headT - 34;

      const beamGrad = ctx.createLinearGradient(sx, sy, ex, ey);
      beamGrad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      beamGrad.addColorStop(0.55, s.color);
      beamGrad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 7 * alpha;
      ctx.shadowColor = s.secondaryColor;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Bright missile core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, 6 * alpha, 0, Math.PI * 2);
      ctx.fill();

      // Impact ring at hero
      if (headT >= 0.7) {
        const hitProg = (headT - 0.7) / 0.3;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.scale(1, 0.6);
        ctx.strokeStyle = s.secondaryColor;
        ctx.lineWidth = 4 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * (0.35 + hitProg * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (s.kind === 'shatter') {
      // Crystalline fused-shield shatter explosion!
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4 * alpha;
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10 + progress * 0.4;
        const d1 = s.radius * (0.25 + progress * 0.65);
        const d2 = d1 + 18 * alpha;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * d1, Math.sin(a) * d1 * 0.7 - 30);
        ctx.lineTo(Math.cos(a) * d2, Math.sin(a) * d2 * 0.7 - 30);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawBossTelegraph(ctx: CanvasRenderingContext2D, tg: BossTelegraph) {
    const pct = Math.min(1, tg.elapsed / Math.max(0.01, tg.duration));
    ctx.save();
    ctx.translate(tg.x, tg.y);

    if (tg.kind === 'circle') {
      // Outer danger ring
      ctx.fillStyle = tg.color + '24';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner expanding detonation fill
      ctx.fillStyle = tg.color + '55';
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius * pct, 0, Math.PI * 2);
      ctx.fill();

      // Warning text
      ctx.font = '900 12px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.strokeText(`⚠ ${tg.label}`, 0, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`⚠ ${tg.label}`, 0, 4);
    } else if (tg.kind === 'cone') {
      const half = tg.coneHalfAngle ?? 0.6;
      ctx.fillStyle = tg.color + '26';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, tg.radius, tg.angle - half, tg.angle + half);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tg.color + '58';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, tg.radius * pct, tg.angle - half, tg.angle + half);
      ctx.closePath();
      ctx.fill();
    } else {
      // Line beam telegraph
      const halfW = (tg.width ?? 86) / 2;
      ctx.rotate(tg.angle);
      ctx.fillStyle = tg.color + '26';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.6;
      ctx.fillRect(0, -halfW, tg.radius, halfW * 2);
      ctx.strokeRect(0, -halfW, tg.radius, halfW * 2);

      ctx.fillStyle = tg.color + '58';
      ctx.fillRect(0, -halfW, tg.radius * pct, halfW * 2);
    }

    ctx.restore();
  }

  private drawSpeechBubble(ctx: CanvasRenderingContext2D, sb: SpeechBubble) {
    const alpha = Math.min(1, sb.life * 2, (sb.maxLife - sb.life) * 4 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(sb.x, sb.y);
    ctx.font = '700 11.5px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const tw = Math.min(260, ctx.measureText(sb.text).width + 20);
    const th = 26;

    ctx.fillStyle = 'rgba(12, 8, 18, 0.92)';
    ctx.strokeStyle = sb.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -th, tw, th, 6);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.fillText(sb.text, 0, -9);
    ctx.restore();
  }

  private drawScreenAtmosphere(
    ctx: CanvasRenderingContext2D,
    engine: MoyuGameEngine,
    w: number,
    h: number,
    t: number
  ) {
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 2, 8, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Low-HP Arterial Crimson Breathing Vignette (<= 35% HP, gentle pulse)
    const hpRatio = engine.hero.hp / Math.max(1, engine.hero.maxHp);
    if (hpRatio <= 0.35 && !MAPS[engine.mapId].isSafeZone && !engine.death) {
      const danger = (0.35 - hpRatio) / 0.35;
      const beat = 0.5 + 0.5 * Math.sin(t * 2.8);
      const alpha = Math.min(0.34, 0.12 + danger * 0.14 + beat * 0.08);
      const lowGrad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.74);
      lowGrad.addColorStop(0, 'rgba(0,0,0,0)');
      lowGrad.addColorStop(1, `rgba(185, 28, 28, ${alpha.toFixed(3)})`);
      ctx.fillStyle = lowGrad;
      ctx.fillRect(0, 0, w, h);
    }

    const isXpActive = engine.now() < engine.hero.xpActiveUntil;
    if ((isXpActive || engine.hero.xpEnergy >= 100) && !engine.death) {
      const pulse = 0.07 + Math.sin(t * 2.4) * 0.035;
      const edgeGrad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.48, w / 2, h / 2, Math.max(w, h) * 0.74);
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(
        1,
        isXpActive ? `rgba(251, 191, 36, ${pulse + 0.06})` : `rgba(220, 38, 38, ${pulse})`
      );
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (engine.death) {
      const ritualT = Math.max(0, (Date.now() - engine.death.at) / 1000);
      const fade = Math.min(1, ritualT / 1.1);
      const pulse = 0.5 + 0.5 * Math.sin(ritualT * 1.9);

      // Somber desaturated dusk veil
      ctx.fillStyle = `rgba(10, 8, 14, ${(0.52 * fade).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);

      // Deep crimson ceremonial vignette
      const deadVig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.max(w, h) * 0.72);
      deadVig.addColorStop(0, 'rgba(0,0,0,0)');
      deadVig.addColorStop(0.65, `rgba(45, 8, 14, ${(0.36 * fade).toFixed(3)})`);
      deadVig.addColorStop(1, `rgba(110, 14, 22, ${((0.64 + pulse * 0.12) * fade).toFixed(3)})`);
      ctx.fillStyle = deadVig;
      ctx.fillRect(0, 0, w, h);

      // Drifting funeral ashes / soul motes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const seed = i * 97.3;
        const px = ((seed * 3.1 + Math.sin(ritualT * 0.7 + i) * 28) % w + w) % w;
        const py = ((h - ((ritualT * (18 + (i % 5) * 6) + seed * 7) % (h + 40))) + h + 40) % (h + 40) - 20;
        const r = 1.2 + (i % 3) * 0.7;
        ctx.fillStyle = i % 4 === 0
          ? `rgba(253, 224, 71, ${(0.38 * fade).toFixed(3)})`
          : `rgba(226, 232, 240, ${(0.32 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Cinematic widescreen letterbox bars closing in
      const barH = Math.round(Math.min(46, h * 0.075) * fade);
      if (barH > 0) {
        ctx.fillStyle = '#040206';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
        ctx.fillStyle = `rgba(212, 164, 78, ${(0.35 * fade).toFixed(3)})`;
        ctx.fillRect(0, barH - 1, w, 1);
        ctx.fillRect(0, h - barH, w, 1);
      }
    }

    if (engine.screenFlashAlpha > 0) {
      // Edge-only flash vignette so the center battlefield always stays razor-sharp
      ctx.save();
      ctx.globalAlpha = Math.min(0.55, engine.screenFlashAlpha);
      const flashGrad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.34,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.76
      );
      flashGrad.addColorStop(0, 'rgba(0,0,0,0)');
      flashGrad.addColorStop(1, engine.screenFlashColor);
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  private drawOffscreenWaypoint(
    ctx: CanvasRenderingContext2D,
    engine: MoyuGameEngine,
    guide: StageGuideState,
    camX: number,
    camY: number,
    w: number,
    h: number,
    zoom: number,
    t: number
  ) {
    if (!guide.target) return;
    const distWorld = Math.hypot(guide.target.x - engine.hero.x, guide.target.y - engine.hero.y);
    const isRegularMob = guide.target.kind === 'monster';
    if (distWorld < (isRegularMob ? 360 : 200)) return;

    const sx = (guide.target.x - camX) * zoom;
    const sy = (guide.target.y - camY) * zoom;
    const isPortrait = w < h;
    const compact = w < 900 || h < 540;

    // For regular mobs, only show the edge indicator when truly outside the visible playfield.
    // For portals / NPCs / Bosses, also show it when tucked behind the top-right/top-left HUD panels.
    const occludedTopRight = !isRegularMob && !isPortrait && (compact
      ? sx > w - 216 && sy < 168
      : sx > w - 236 && sy < 420);
    const occludedTopLeft = !isRegularMob && !isPortrait && (compact
      ? sx < 236 && sy < 152
      : sx < 316 && sy < 370);
    const onScreenClear = isRegularMob
      ? sx >= 36 && sx <= w - 36 && sy >= (isPortrait ? 190 : 48) && sy <= h - (isPortrait ? 240 : 48)
      : isPortrait
      ? sx >= 54 && sx <= w - 54 && sy >= 202 && sy <= h - 250
      : sx >= 64 &&
        sx <= w - 64 &&
        sy >= 78 &&
        sy <= h - (compact ? 92 : 148) &&
        !occludedTopRight &&
        !occludedTopLeft;

    if (onScreenClear) return;

    const hx = (engine.hero.x - camX) * zoom;
    const hy = (engine.hero.y - camY) * zoom;
    const dx = sx - hx;
    const dy = sy - hy;
    const ang = Math.atan2(dy, dx);

    const accent = guide.accentColor || '#fbbf24';
    const meters = Math.max(1, Math.round(distWorld / 10));
    const dirArrow =
      Math.abs(dx) >= Math.abs(dy) * 0.55
        ? dx >= 0
          ? '→'
          : '←'
        : dy >= 0
        ? '↓'
        : '↑';
    const cleanTitle = guide.badge.replace(/\s*[→←↑↓]\s*$/, '');
    const titleText = `${cleanTitle} ${dirArrow}`;
    const subText = `${guide.shortLabel} · ${meters}m`;

    // Measure plaque size first so safe clamping leaves exact visual margin from every HUD panel
    ctx.save();
    ctx.font = compact ? '900 12px "Noto Serif SC", serif' : '900 14px "Noto Serif SC", serif';
    const tw1 = ctx.measureText(titleText).width;
    ctx.font = compact ? '700 9.5px "Noto Serif SC", serif' : '700 10.5px "Noto Serif SC", serif';
    const tw2 = ctx.measureText(subText).width;
    ctx.restore();

    const boxW = Math.max(compact ? 96 : 120, Math.max(tw1, tw2) + (compact ? 22 : 30));
    const boxH = compact ? 34 : 42;
    const halfW = boxW / 2 + 12;
    const halfH = boxH / 2 + 10;

    const padX = isPortrait ? halfW + 10 : Math.max(compact ? 72 : 92, halfW + 8);
    const padTop = isPortrait ? Math.max(214, halfH + 194) : Math.max(compact ? 84 : 98, halfH + (compact ? 64 : 68));
    const padBottom = isPortrait ? Math.max(264, halfH + 244) : Math.max(compact ? 104 : 162, halfH + (compact ? 72 : 126));

    // Intersect ray from hero screen center with inner viewport box
    let tHit = 1;
    if (Math.abs(dx) > 0.001) {
      const tx = dx > 0 ? (w - padX - hx) / dx : (padX - hx) / dx;
      if (tx > 0 && tx < tHit) tHit = tx;
    }
    if (Math.abs(dy) > 0.001) {
      const ty = dy > 0 ? (h - padBottom - hy) / dy : (padTop - hy) / dy;
      if (ty > 0 && ty < tHit) tHit = ty;
    }

    let bx = Math.max(padX, Math.min(w - padX, hx + dx * tHit));
    let by = Math.max(padTop, Math.min(h - padBottom, hy + dy * tHit));

    // Strictly avoid top-right minimap/buttons, top-left hero panel, and mobile skill wheel/joystick
    if (!isPortrait && compact) {
      const rightHudLeft = w - 216;
      const rightHudBottom = 172;
      const skillLeft = w - 244;
      const skillTop = h - 204;
      if (bx + halfW > rightHudLeft && by - halfH < rightHudBottom) {
        bx = Math.min(bx, rightHudLeft - halfW - 6);
      }
      if (bx + halfW > skillLeft && by + halfH > skillTop) {
        by = Math.min(by, skillTop - halfH - 4);
      }
      if (bx - halfW < 236 && by - halfH < 156) {
        bx = Math.max(bx, 236 + halfW + 6);
      }
      if (bx - halfW < 184 && by + halfH > h - 172) {
        by = Math.min(by, h - 172 - halfH - 4);
      }
    } else if (!isPortrait) {
      const rightHudLeft = w - 234;
      const rightHudBottom = 424;
      const leftHudRight = 316;
      const leftHudBottom = 380;
      if (bx + halfW > rightHudLeft && by - halfH < rightHudBottom) {
        bx = Math.min(bx, rightHudLeft - halfW - 8);
      }
      if (bx - halfW < leftHudRight && by - halfH < leftHudBottom) {
        bx = Math.max(bx, leftHudRight + halfW + 8);
      }
    }

    const pulse = Math.sin(t * 4.2) * 2.5;
    const drawX = bx + Math.cos(ang) * pulse;
    const drawY = by + Math.sin(ang) * pulse;

    ctx.save();
    ctx.translate(drawX, drawY);

    // Glowing gothic obsidian badge matching reference 前进 → plaque
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(11, 8, 18, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Directional outer pointer triangle flush with box perimeter along `ang`
    ctx.save();
    ctx.rotate(ang);
    const rx = boxW * 0.5 + 3;
    const ry = boxH * 0.5 + 3;
    const tipOffset = 1 / Math.max(Math.abs(Math.cos(ang)) / rx, Math.abs(Math.sin(ang)) / ry);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(tipOffset + 8, 0);
    ctx.lineTo(tipOffset - 1, -5.5);
    ctx.lineTo(tipOffset - 1, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = compact ? '900 12px "Noto Serif SC", serif' : '900 14px "Noto Serif SC", serif';
    ctx.fillStyle = guide.target.kind === 'boss' ? '#fecdd3' : '#fef08a';
    ctx.fillText(titleText, 0, compact ? -2 : -3);

    ctx.font = compact ? '700 9.5px "Noto Serif SC", serif' : '700 10.5px "Noto Serif SC", serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(subText, 0, compact ? 11 : 13);

    ctx.restore();
  }
}
