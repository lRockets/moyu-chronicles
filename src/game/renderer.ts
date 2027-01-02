import type { WarriorView } from './render/warrior/view';
import {drawHeroWeaponMotion} from './render/weapon';
import { EUDEMON_SPECIES, HERO_CLASSES, MAPS, NOBILITY_TIERS, QUALITY_META } from './data';
import { getActiveEquipmentSets } from './equipment/sets';
import { getActiveSkin } from './skins';
import { MoyuGameEngine } from './gameEngine';
import {
  BossTelegraph,
  CorpseNode,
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
  SummonEntity,
  WorldInteractable,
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
  hero_necromancer: './assets/sprites/hero_necromancer.webp',
  hero_necromancer_walk: './assets/sprites/hero_necromancer_walk.webp',
  hero_necromancer_atk: './assets/sprites/hero_necromancer_atk.webp',

  // NPC & Eudemons
  npc_royal: './assets/sprites/npc_royal.webp',
  pet_kailong: './assets/sprites/pet_kailong.webp',
  pet_kailong_atk: './assets/sprites/pet_kailong_atk.webp',
  pet_shafei: './assets/sprites/pet_shafei.webp',
  pet_shafei_atk: './assets/sprites/pet_shafei_atk.webp',
  pet_shuangfang: './assets/sprites/pet_shuangfang.webp',
  pet_shuangfang_atk: './assets/sprites/pet_shuangfang_atk.webp',
  pet_miracle_dragon: './assets/sprites/pet_miracle_dragon.webp',
  pet_miracle_dragon_atk: './assets/sprites/pet_miracle_dragon_atk.webp',
  pet_nianshou: './assets/sprites/pet_nianshou.webp',
  pet_nianshou_atk: './assets/sprites/pet_nianshou_atk.webp',
  pet_shadow_dragon: './assets/sprites/pet_shadow_dragon.webp',
  pet_shadow_dragon_atk: './assets/sprites/pet_shadow_dragon_atk.webp',

  // Monsters & 9 Unique World Bosses
  mob_goblin: './assets/sprites/mob_goblin.webp',
  mob_wraith: './assets/sprites/mob_wraith.webp',
  mob_swamp_witch: './assets/sprites/mob_swamp_witch.webp',
  mob_wolf: './assets/sprites/mob_wolf.webp',
  mob_hell_knight: './assets/sprites/mob_hell_knight.webp',
  mob_ice_guard: './assets/sprites/mob_ice_guard.webp',
  mob_fallen_angel: './assets/sprites/mob_fallen_angel.webp',
  boss_pumpkin: './assets/sprites/boss_pumpkin.webp',
  boss_pumpkin_atk: './assets/sprites/boss_pumpkin_atk.webp',
  boss_lich: './assets/sprites/boss_lich.webp',
  boss_lich_atk: './assets/sprites/boss_lich_atk.webp',
  boss_spider: './assets/sprites/boss_spider.webp',
  boss_spider_atk: './assets/sprites/boss_spider_atk.webp',
  boss_barlog: './assets/sprites/boss_barlog.webp',
  boss_barlog_atk: './assets/sprites/boss_barlog_atk.webp',
  boss_ice_dragon: './assets/sprites/boss_ice_dragon.webp',
  boss_ice_dragon_atk: './assets/sprites/boss_ice_dragon_atk.webp',
  boss_demon_emperor: './assets/sprites/boss_demon_emperor.webp',
  boss_demon_emperor_atk: './assets/sprites/boss_demon_emperor_atk.webp',
  boss_lucifer: './assets/sprites/boss_lucifer.webp',
  boss_lucifer_atk: './assets/sprites/boss_lucifer_atk.webp',
  boss_dracula: './assets/sprites/boss_dracula.webp',
  boss_dracula_atk: './assets/sprites/boss_dracula_atk.webp',
  boss_frostqueen: './assets/sprites/boss_frostqueen.webp',
  boss_frostqueen_atk: './assets/sprites/boss_frostqueen_atk.webp',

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
  treeheart: ['prop_tree', 'prop_mushroom', 'prop_pillar', 'mob_goblin', 'mob_wraith', 'boss_pumpkin', 'boss_pumpkin_atk', 'boss_lich', 'boss_lich_atk'],
  swamp: ['prop_swamp_ruin', 'prop_tree', 'prop_mushroom', 'mob_swamp_witch', 'mob_wraith', 'boss_spider', 'boss_spider_atk'],
  gobi: ['prop_rock', 'prop_brazier', 'prop_pillar', 'mob_wolf', 'mob_hell_knight', 'boss_barlog', 'boss_barlog_atk'],
  icefield: ['prop_ice_spire', 'prop_rock', 'prop_pillar', 'mob_ice_guard', 'mob_wolf', 'boss_ice_dragon', 'boss_ice_dragon_atk'],
  abyss: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_fallen_angel', 'mob_hell_knight', 'boss_demon_emperor', 'boss_demon_emperor_atk'],
  volcano: ['prop_rock', 'prop_brazier', 'mob_wolf', 'mob_hell_knight', 'boss_barlog', 'boss_barlog_atk'],
  frostpeak: ['prop_ice_spire', 'prop_pillar', 'prop_statue', 'mob_wolf', 'mob_ice_guard', 'boss_frostqueen', 'boss_frostqueen_atk'],
  citadel: ['prop_swamp_ruin', 'prop_pillar', 'prop_brazier', 'prop_statue', 'mob_swamp_witch', 'mob_hell_knight', 'boss_dracula', 'boss_dracula_atk'],
  sanctum: ['prop_pillar', 'prop_statue', 'prop_ice_spire', 'mob_fallen_angel', 'mob_wraith', 'boss_lucifer', 'boss_lucifer_atk'],
  throne: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_fallen_angel', 'mob_hell_knight', 'boss_demon_emperor', 'boss_demon_emperor_atk'],
  tower: ['prop_pillar', 'prop_brazier', 'prop_statue', 'mob_goblin', 'mob_hell_knight', 'mob_ice_guard', 'mob_fallen_angel', 'boss_pumpkin', 'boss_pumpkin_atk', 'boss_lich', 'boss_lich_atk', 'boss_spider', 'boss_spider_atk', 'boss_barlog', 'boss_barlog_atk', 'boss_ice_dragon', 'boss_ice_dragon_atk', 'boss_demon_emperor', 'boss_demon_emperor_atk', 'boss_frostqueen', 'boss_frostqueen_atk', 'boss_dracula', 'boss_dracula_atk', 'boss_lucifer', 'boss_lucifer_atk'],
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

type DepthDrawEntry =
  | { y: number; kind: 0; ref: MapProp }
  | { y: number; kind: 1; ref: MapNpc; guided: boolean }
  | { y: number; kind: 2; ref: MonsterEntity; selected: boolean }
  | { y: number; kind: 3; ref: RivalHeroEntity }
  | { y: number; kind: 4; ref: Eudemon }
  | { y: number; kind: 5 }
  | { y: number; kind: 6; ref: SummonEntity };

export class MoyuRenderer {
  private tileImages: Map<string, HTMLImageElement> = new Map();
  private tintedTiles: Map<string, HTMLCanvasElement> = new Map();
  private skinnedSprites: Map<string, HTMLCanvasElement> = new Map();
  private glowSprites: Map<string, HTMLCanvasElement> = new Map();
  private beamSprites: Map<string, HTMLCanvasElement> = new Map();
  private vignetteCache: Map<string, HTMLCanvasElement> = new Map();
  private textWidthCache: Map<string, number> = new Map();
  private sprites: Map<string, HTMLImageElement> = new Map();
  private inflight: Map<string, Promise<void>> = new Map();
  private weatherMotes: WeatherMote[] = [];
  private drawQueue: DepthDrawEntry[] = [];
  private visibleLootBuf: GroundLoot[] = [];
  private facingLeftCache: Map<string, boolean> = new Map();
  private bgPreloadStarted = false;

  private resolveFaceLeft(key: string, facing: number): boolean {
    const c = Math.cos(facing);
    const prev = this.facingLeftCache.get(key);
    let next = prev ?? c < 0;
    if (c < -0.22) next = true;
    else if (c > 0.22) next = false;
    if (this.facingLeftCache.size > 256) this.facingLeftCache.clear();
    this.facingLeftCache.set(key, next);
    return next;
  }

  private warrior?: WarriorView;
  private warriorRequested = false;
  private disposed = false;

  private loadWarrior() {
    if (this.warriorRequested || !this.canUseOffscreen() || this.disposed) return;
    this.warriorRequested = true;
    void import('./render/warrior/view').then(({ WarriorView }) => {
      if (!this.disposed) this.warrior = new WarriorView();
    }).catch(error => console.warn('战士模型加载失败，使用原贴图', error));
  }

  private renderWarrior(engine: MoyuGameEngine, time: number, death: number | null) {
    const settings = engine.journal.settings;
    if (engine.hero.classId !== 'warrior' || !settings.warrior3d) return;
    this.loadWarrior();
    try {
      const isXp = engine.now() < engine.hero.xpActiveUntil;
      if (this.warrior?.render(engine.hero, time, death, settings.economy || !settings.quality, isXp)) {
        return this.warrior;
      }
    } catch (error) {
      console.warn('战士渲染失败，使用原贴图', error);
      this.warrior?.dispose();
      this.warrior = undefined;
    }
  }

  public dispose() {
    this.disposed = true;
    this.warrior?.dispose();
    this.warrior = undefined;
    for(const cache of [this.tileImages,this.tintedTiles,this.glowSprites,this.vignetteCache,this.textWidthCache,this.sprites,this.inflight,this.facingLeftCache])cache.clear();
    this.drawQueue.length=this.visibleLootBuf.length=this.weatherMotes.length=0;
  }

  private canUseOffscreen(): boolean {
    return typeof document !== 'undefined' && typeof document.createElement === 'function';
  }

  private getBeamSprite(color: string): HTMLCanvasElement | null {
    if (!this.canUseOffscreen()) return null;
    const cached = this.beamSprites.get(color);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 180;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createLinearGradient(0, 180, 0, 0);
    grad.addColorStop(0, '#ffffffdd');
    grad.addColorStop(0.16, color + 'dd');
    grad.addColorStop(0.62, color + '55');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 24, 180);
    if (this.beamSprites.size > 24) this.beamSprites.clear();
    this.beamSprites.set(color, c);
    return c;
  }

  private getGlowSprite(color: string): HTMLCanvasElement | null {
    if (!this.canUseOffscreen()) return null;
    const cached = this.glowSprites.get(color);
    if (cached) return cached;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.38, 'rgba(255,255,255,0.44)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, size, size);
    if (this.glowSprites.size >= 48) this.glowSprites.clear();
    this.glowSprites.set(color, c);
    return c;
  }

  private getTintedTile(mapDef: (typeof MAPS)[keyof typeof MAPS], img: HTMLImageElement): HTMLCanvasElement | null {
    if (!this.canUseOffscreen()) return null;
    const key = `${mapDef.id}:${mapDef.tileAsset}:${mapDef.ambientTint}`;
    const cached = this.tintedTiles.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 360;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(img, 0, 0, 360, 360);
    if (mapDef.ambientTint) {
      g.fillStyle = mapDef.ambientTint;
      g.fillRect(0, 0, 360, 360);
    }
    this.tintedTiles.set(key, c);
    return c;
  }

  private getVignetteCanvas(key: string, innerStop: number, edgeColor: string, midColor?: string): HTMLCanvasElement | null {
    if (!this.canUseOffscreen()) return null;
    const cached = this.vignetteCache.get(key);
    if (cached) return cached;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, size * innerStop, half, half, size * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    if (midColor) grad.addColorStop(0.65, midColor);
    grad.addColorStop(1, edgeColor);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    if (this.vignetteCache.size >= 24) this.vignetteCache.clear();
    this.vignetteCache.set(key, c);
    return c;
  }

  private measureCachedText(ctx: CanvasRenderingContext2D, font: string, text: string): number {
    ctx.font = font;
    const key = `${font}|${text}`;
    const hit = this.textWidthCache.get(key);
    if (hit !== undefined) return hit;
    const w = ctx.measureText(text).width;
    if (this.textWidthCache.size >= 600) this.textWidthCache.clear();
    this.textWidthCache.set(key, w);
    return w;
  }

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
      case 'boss_lucifer':
        return 'boss_lucifer';
      case 'boss_dracula':
        return 'boss_dracula';
      case 'boss_frostqueen':
        return 'boss_frostqueen';
      default:
        return 'mob_goblin';
    }
  }

  private getSkinnedSprite(
    key: string,
    img: HTMLImageElement | undefined,
    filter?: string
  ): HTMLImageElement | HTMLCanvasElement | undefined {
    if (!img || !filter || !this.canUseOffscreen()) return img;
    const cacheKey = `${key}|${filter}`;
    const cached = this.skinnedSprites.get(cacheKey);
    if (cached) return cached;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return img;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return img;
    g.filter = filter;
    g.drawImage(img, 0, 0);
    g.filter = 'none';
    if (this.skinnedSprites.size > 48) this.skinnedSprites.clear();
    this.skinnedSprites.set(cacheKey, c);
    return c;
  }

  private drawAnchoredSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | HTMLCanvasElement,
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
    const iw = 'naturalWidth' in img ? img.naturalWidth : img.width;
    const ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
    const aspect = iw / Math.max(1, ih);
    const drawH = targetHeight;
    const drawW = targetHeight * aspect;

    ctx.save();
    if (options?.alpha !== undefined) ctx.globalAlpha *= options.alpha;
    ctx.translate(0, options?.offsetY ?? 0);
    if (options?.flipX) ctx.scale(-1, 1);
    if (options?.tilt) ctx.rotate(options.tilt);
    ctx.scale(options?.scaleX ?? 1, options?.scaleY ?? 1);

    const drawTop = -drawH + (options?.footSink ?? 6);
    if (options?.glowColor && !options?.hurtFlash) {
      const glow = this.getGlowSprite(options.glowColor);
      if (glow) {
        const blur = options.glowBlur ?? 16;
        const pad = Math.min(44, blur * 1.35);
        const prevOp = ctx.globalCompositeOperation;
        const prevAlpha = ctx.globalAlpha;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = prevAlpha * Math.min(0.68, 0.24 + blur * 0.015);
        ctx.drawImage(glow, -drawW / 2 - pad, drawTop - pad * 0.7, drawW + pad * 2, drawH + pad * 1.4);
        ctx.globalCompositeOperation = prevOp;
        ctx.globalAlpha = prevAlpha;
      }
    }

    ctx.drawImage(img, -drawW / 2, drawTop, drawW, drawH);

    // Zero-ctx.filter additive hit flash (30x faster than canvas brightness filter)
    if (options?.hurtFlash) {
      const prevOp = ctx.globalCompositeOperation;
      const prevAlpha = ctx.globalAlpha;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * 0.3;
      ctx.drawImage(img, -drawW / 2, drawTop, drawW, drawH);
      ctx.globalCompositeOperation = prevOp;
      ctx.globalAlpha = prevAlpha;
    }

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

    const shakeCap = !engine.journal.settings.shake ? 0 : engine.death ? 5.0 : 3.0;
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

    // 2.5 Boss Telegraphed Danger Zones (红圈 / 环形安全区 / 扇形 / 直线预警!)
    for (let i = 0; i < engine.telegraphs.length; i++) {
      const tg = engine.telegraphs[i];
      if (visible(tg, tg.radius + 80)) this.drawBossTelegraph(ctx, tg, t);
    }

    // 2.6 Necromancer Corpse Nodes & Interactive Field Shrines / Secret Chests!
    for (let i = 0; i < engine.worldInteractables.length; i++) {
      const inter = engine.worldInteractables[i];
      if (!inter.used && visible(inter, 160)) this.drawInteractable(ctx, inter, t);
    }
    for (let i = 0; i < engine.corpses.length; i++) {
      const c = engine.corpses[i];
      if (visible(c, 120)) this.drawCorpse(ctx, c, t);
    }

    // 3. Ground Loot + Vertical Light Beams (reusing buffer to avoid per-frame allocations)
    const visibleLoot = this.visibleLootBuf;
    visibleLoot.length = 0;
    const hideLow = engine.journal.settings.hideLow;
    const clockNow = engine.now();
    for (let i = 0; i < engine.groundLoot.length; i++) {
      const loot = engine.groundLoot[i];
      if (visible(loot) && (!hideLow || engine.allowsLoot(loot))) {
        visibleLoot.push(loot);
        this.drawGroundLoot(ctx, loot, t, clockNow);
      }
    }

    // 4. True-Silhouette Action Afterimages (飞天连斩 / 血影轮回!)
    const warrior = this.renderWarrior(engine, t, engine.death ? ritualT : null);
    const heroAtkSprite =
      this.sprites.get(`hero_${engine.hero.classId}_atk`) ||
      this.sprites.get(`hero_${engine.hero.classId}`);
    for (let i = 0; i < engine.afterimages.length; i++) {
      const ai = engine.afterimages[i];
      if (!visible(ai)) continue;
      const alpha = (ai.life / ai.maxLife) * 0.65;
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.globalCompositeOperation = 'lighter';
      if (warrior) {
        warrior.draw(ctx, 0, alpha, ai.color);
      } else if (heroAtkSprite) {
        this.drawAnchoredSprite(ctx, heroAtkSprite, 118, {
          flipX: Math.cos(ai.facing) < 0,
          alpha,
          glowColor: ai.color,
          glowBlur: 20,
        });
      }
      ctx.restore();
    }

    // 4.5 Boss Dash / Shadow-Step Silhouette Afterimages!
    for (let i = 0; i < engine.bossAfterimages.length; i++) {
      const bi = engine.bossAfterimages[i];
      if (!visible(bi, 240)) continue;
      const baseKey = this.getMonsterSpriteKey(bi.shape);
      const sp = (bi.atk ? this.sprites.get(`${baseKey}_atk`) : null) || this.sprites.get(baseKey);
      if (!sp) continue;
      const bH =
        bi.shape === 'boss_demon_emperor'
          ? 218
          : bi.shape === 'boss_lucifer'
          ? 212
          : bi.shape === 'boss_ice_dragon'
          ? 204
          : bi.shape === 'boss_barlog' || bi.shape === 'boss_dracula'
          ? 196
          : bi.shape === 'boss_frostqueen'
          ? 188
          : bi.shape === 'boss_spider'
          ? 172
          : bi.shape === 'boss_lich'
          ? 162
          : 152;
      const alpha = (bi.life / bi.maxLife) * 0.48;
      ctx.save();
      ctx.translate(Math.round(bi.x), Math.round(bi.y));
      ctx.globalCompositeOperation = 'lighter';
      this.drawAnchoredSprite(ctx, sp, bH, {
        flipX: Math.cos(bi.facing) < 0,
        offsetY: -(bi.jumpZ || 0),
        alpha,
        glowColor: bi.color,
        glowBlur: 18,
      });
      ctx.restore();
    }

    // 5. Depth Y-Sorted Renderables: Reusable queue (zero per-frame closures!)
    const drawList = this.drawQueue;
    drawList.length = 0;

    for (let i = 0; i < mapDef.props.length; i++) {
      const prop = mapDef.props[i];
      if (visible(prop, 260 * Math.max(1, prop.scale))) {
        drawList.push({ y: prop.y, kind: 0, ref: prop });
      }
    }

    const canGuideNpc = !engine.death && engine.mapId !== 'cronus' && stageGuide.target?.kind === 'npc';
    const guidedNpcId = canGuideNpc ? stageGuide.target!.id : '';
    for (let i = 0; i < mapDef.npcs.length; i++) {
      const npc = mapDef.npcs[i];
      if (visible(npc)) {
        drawList.push({ y: npc.y, kind: 1, ref: npc, guided: canGuideNpc && guidedNpcId === npc.id });
      }
    }

    for (let i = 0; i < engine.monsters.length; i++) {
      const m = engine.monsters[i];
      if (visible(m, m.isBoss ? 320 : 210)) {
        drawList.push({ y: m.y, kind: 2, ref: m, selected: engine.selectedTargetId === m.id });
      }
    }

    for (let i = 0; i < engine.rivals.length; i++) {
      const r = engine.rivals[i];
      if (r.respawnAt === 0 && visible(r)) {
        drawList.push({ y: r.y, kind: 3, ref: r });
      }
    }

    for (let i = 0; i < engine.eudemons.length; i++) {
      const pet = engine.eudemons[i];
      if (pet.state === 'deployed' && !pet.isDead && visible(pet)) {
        drawList.push({ y: pet.y, kind: 4, ref: pet });
      }
    }

    for (let i = 0; i < engine.summons.length; i++) {
      const s = engine.summons[i];
      if (visible(s, 140)) {
        drawList.push({ y: s.y, kind: 6, ref: s });
      }
    }

    drawList.push({ y: engine.hero.y, kind: 5 });

    drawList.sort((a, b) => {
      const dy = Math.round(a.y) - Math.round(b.y);
      if (dy !== 0) return dy;
      if (a.kind !== b.kind) return a.kind - b.kind;
      if (a.kind === 2 && b.kind === 2) return a.ref.id.localeCompare(b.ref.id);
      return 0;
    });
    for (let i = 0; i < drawList.length; i++) {
      const item = drawList[i];
      if (item.kind === 0) this.drawProp(ctx, item.ref, t);
      else if (item.kind === 1) this.drawNpc(ctx, item.ref, t, item.guided, stageGuide.badge);
      else if (item.kind === 2) this.drawMonster(ctx, item.ref, item.selected, t, clockNow);
      else if (item.kind === 3) this.drawRival(ctx, item.ref, t);
      else if (item.kind === 4) this.drawDeployedPet(ctx, item.ref, t);
      else if (item.kind === 6) this.drawSummon(ctx, item.ref, t);
      else this.drawHero(ctx, engine, t, warrior);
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

        // Twin flapping gothic bat wings (cached glow sprite instead of shadowBlur!)
        const batGlow = this.getGlowSprite('#f43f5e');
        if (batGlow) {
          ctx.drawImage(batGlow, -24, -24, 48, 48);
        }
        ctx.fillStyle = p.color;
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
      } else if (p.kind === 'scythe') {
        // Spinning Giant Spectral Bone Scythe Boomerang!
        ctx.translate(p.x, p.y);
        ctx.rotate(t * 22 + p.id);
        const sGlow = this.getGlowSprite('#2dd4bf');
        if (sGlow) ctx.drawImage(sGlow, -42, -42, 84, 84);
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.92, -0.4, Math.PI * 1.15);
        ctx.stroke();
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.98, -0.35, Math.PI * 1.05);
        ctx.stroke();
        ctx.fillStyle = '#ecfeff';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'soul') {
        // Ghostly Necromantic Soul Wisp Bolt!
        const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        const tail = ctx.createLinearGradient(-32, 0, 8, 0);
        tail.addColorStop(0, 'rgba(45,212,191,0)');
        tail.addColorStop(0.55, p.color + 'cc');
        tail.addColorStop(1, '#ffffff');
        ctx.strokeStyle = tail;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-32, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        const sGlow = this.getGlowSprite(p.color);
        if (sGlow) ctx.drawImage(sGlow, -18, -18, 36, 36);
        ctx.fillStyle = '#f0fdfa';
        ctx.beginPath();
        ctx.arc(4, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const orbGlow = this.getGlowSprite(p.color);
        const r = p.radius * 2.3;
        if (orbGlow) {
          ctx.drawImage(orbGlow, p.x - r, p.y - r, r * 2, r * 2);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, p.radius * 0.55), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.4, p.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    });

    // 7. Skill Slash / Lightning / Meteor / Pillar VFX (with viewport culling!)
    for (let i = 0; i < engine.slashes.length; i++) {
      const s = engine.slashes[i];
      const pad = Math.max(360, s.radius + 140);
      if (visible(s, pad) || (s.tx !== undefined && s.ty !== undefined && visible({ x: s.tx, y: s.ty }, pad))) {
        this.drawSlashEffect(ctx, s);
      }
    }

    // 8. Batched Particles (2 passes total instead of 500x save/restore!)
    if (engine.particles.length > 0) {
      ctx.save();
      let hasGlow = false;
      for (let i = 0; i < engine.particles.length; i++) {
        const p = engine.particles[i];
        if (p.glow) {
          hasGlow = true;
          continue;
        }
        if (p.alpha <= 0.02 || !visible(p, Math.abs(p.z) + p.size + 10)) continue;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        const r = p.size;
        ctx.fillRect(p.x - r, p.y - p.z - r, r * 2, r * 2);
      }
      if (hasGlow) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < engine.particles.length; i++) {
          const p = engine.particles[i];
          if (!p.glow || p.alpha <= 0.02 || !visible(p, Math.abs(p.z) + p.size + 10)) continue;
          ctx.globalAlpha = p.alpha;
          const py = p.y - p.z;
          const r = p.size;
          if (r <= 3.2) {
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - r, py - r, r * 2, r * 2);
          } else {
            const gSprite = this.getGlowSprite(p.color);
            if (gSprite) {
              const dr = r * 2.1;
              ctx.drawImage(gSprite, p.x - dr, py - dr, dr * 2, dr * 2);
            } else {
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, py, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      ctx.restore();
    }

    // 9. Loot Nameplates & NPC/Boss Speech Bubbles
    for (let i = 0; i < visibleLoot.length; i++) {
      this.drawLootLabel(ctx, visibleLoot[i]);
    }
    for (let i = 0; i < engine.speechBubbles.length; i++) {
      const sb = engine.speechBubbles[i];
      if (visible(sb, 200)) this.drawSpeechBubble(ctx, sb);
    }

    // 10. Floating Combat Damage / Crit / System Text (sleek compact numbers, minimized state switches!)
    if (engine.floatingTexts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      let lastFontSize = -1;
      for (let i = 0; i < engine.floatingTexts.length; i++) {
        const ft = engine.floatingTexts[i];
        if (!visible(ft, ft.text.length * ft.size + 20)) continue;
        const lifeFrac = ft.life / Math.max(0.01, ft.maxLife);
        const alpha = Math.min(ft.isCombatNum ? 0.9 : 0.96, lifeFrac * 1.85);
        if (alpha <= 0.02) continue;
        if (ft.size !== lastFontSize) {
          lastFontSize = ft.size;
          ctx.font = `800 ${ft.size}px "Cinzel", "Noto Serif SC", sans-serif`;
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = ft.color;
        if (ft.isCrit) {
          const scale = 1 + Math.sin((1 - lifeFrac) * Math.PI) * 0.12;
          ctx.save();
          ctx.translate(ft.x, ft.y);
          ctx.scale(scale, scale);
          ctx.strokeText(ft.text, 0, 0);
          ctx.fillText(ft.text, 0, 0);
          ctx.restore();
        } else {
          ctx.strokeText(ft.text, ft.x, ft.y);
          ctx.fillText(ft.text, ft.x, ft.y);
        }
      }
      ctx.restore();
    }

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

    const colA = weather === 'snow' ? '#e0f2fe' : weather === 'embers' ? '#fbbf24' : '#a855f7';
    const colB = weather === 'snow' ? '#e0f2fe' : weather === 'embers' ? '#ef4444' : '#38bdf8';
    const alphaMul = weather === 'snow' ? 0.78 : weather === 'embers' ? 0.72 : 0.55;

    for (let i = 0; i < this.weatherMotes.length; i++) {
      const m = this.weatherMotes[i];
      let px: number;
      let py: number;
      if (weather === 'snow') {
        px = (((m.x + t * (0.025 + m.vx) + Math.sin(t * 1.5 + m.phase) * 0.015) % 1) + 1) % 1;
        py = (((m.y + t * (m.vy * 1.35)) % 1) + 1) % 1;
      } else if (weather === 'embers') {
        px = (((m.x + Math.sin(t * 1.8 + m.phase) * 0.025 + t * m.vx) % 1) + 1) % 1;
        py = (((m.y - t * (m.vy * 1.25)) % 1) + 1) % 1;
      } else {
        px = (((m.x + Math.sin(t * 0.8 + m.phase) * 0.03) % 1) + 1) % 1;
        py = (((m.y - t * (m.vy * 0.45)) % 1) + 1) % 1;
      }

      ctx.fillStyle = m.phase > 3.1 ? colA : colB;
      ctx.globalAlpha = m.alpha * alphaMul;
      const r = m.size;
      ctx.fillRect(px * w - r, py * h - r, r * 2, r * 2);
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
      const baked = this.getTintedTile(mapDef, img);
      const src = baked || img;
      for (let x = startX; x < endX; x += tileSize) {
        for (let y = startY; y < endY; y += tileSize) {
          ctx.drawImage(src, x, y, tileSize, tileSize);
        }
      }
      if (!baked && mapDef.ambientTint) {
        ctx.fillStyle = mapDef.ambientTint;
        ctx.fillRect(startX, startY, endX - startX, endY - startY);
      }
    } else {
      ctx.fillStyle = mapDef.fogColor;
      ctx.fillRect(startX, startY, Math.max(0, endX - startX), Math.max(0, endY - startY));
    }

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

    const font = '900 15px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const boxW = Math.max(114, this.measureCachedText(ctx, font, text) + 38);
    const boxH = 34;

    // Soft golden ambient halo behind signpost (zero shadowBlur)
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.24 * pulse;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2 - 2, -boxH - 2, boxW + 4, boxH + 4, 6);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(18, 12, 23, 0.95)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH, boxW, boxH, 4);
    ctx.fill();
    ctx.stroke();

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
    const pFont = '700 13px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const textW = this.measureCachedText(ctx, pFont, p.label) + 20;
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
      const subFont = '700 11px "Noto Serif SC", serif';
      const subW = this.measureCachedText(ctx, subFont, hint.subtag) + 18;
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

    // Dynamic ambient light glow UNDER glowing props (cached glow sprite!)
    if (prop.kind === 'brazier') {
      const r = 84 * prop.scale + Math.sin(t * 13 + prop.x) * 6;
      const g = this.getGlowSprite('#f97316');
      if (g) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.52;
        ctx.drawImage(g, -r, -h * 0.55 - r, r * 2, r * 2);
        ctx.restore();
      }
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
      const r = 62 * prop.scale;
      const g = this.getGlowSprite(prop.kind === 'swamp_ruin' ? '#a855f7' : '#38bdf8');
      if (g) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.34;
        ctx.drawImage(g, -r, -h * 0.45 - r, r * 2, r * 2);
        ctx.restore();
      }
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

  private drawHero(ctx: CanvasRenderingContext2D, engine: MoyuGameEngine, t: number, warrior?: WarriorView) {
    const hero = engine.hero;
    const classDef = HERO_CLASSES[hero.classId];
    const activeSkin = getActiveSkin(hero.classId, engine.journal.skinId);
    const isXp = engine.now() < hero.xpActiveUntil;
    const fusedPets = engine.eudemons.filter((p) => p.state === 'fused' && !p.isDead);
    const maxSoul = Math.max(...Object.values(hero.equipment).map((e) => e.soulLevel));
    const faceLeft = this.resolveFaceLeft('hero', hero.facing);
    const faceDir = faceLeft ? -1 : 1;

    // Multi-Phase Keyframe Combat & Locomotion Kinematics
    const isAttacking = hero.attackAnimTimer > 0;
    const isDashing = (hero.dashAnimTimer || 0) > 0;
    const animDur = Math.max(0.18, hero.attackAnimDuration || 0.34);
    const actionP = isAttacking ? Math.max(0, Math.min(1, 1 - hero.attackAnimTimer / animDur)) : 0;
    const actionKind = hero.attackAnimKind || 'slash';
    const comboStep = hero.attackAnimCombo || 0;
    const strideFrame = hero.isMoving && Math.sin(hero.animPhase) > 0;

    const standRaw = this.sprites.get(`hero_${hero.classId}`);
    const walkRaw = this.sprites.get(`hero_${hero.classId}_walk`) || standRaw;
    const atkRaw = this.sprites.get(`hero_${hero.classId}_atk`) || standRaw;
    const standSprite = this.getSkinnedSprite(`hero_${hero.classId}`, standRaw, activeSkin.spriteFilter);
    const walkSprite = this.getSkinnedSprite(`hero_${hero.classId}_walk`, walkRaw, activeSkin.spriteFilter);
    const atkSprite = this.getSkinnedSprite(`hero_${hero.classId}_atk`, atkRaw, activeSkin.spriteFilter);

    let lungeDist = 0;
    let bodyTilt = 0;
    let bodyJumpY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let spriteFlipX = faceLeft;
    let useAtkPose = false;

    if (warrior) {
      bodyJumpY = warrior.lift;
    } else if (isAttacking) {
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
      if (warrior) {
        warrior.draw(ctx, 0, 1 - easeFall * 0.35);
      } else if (standSprite) {
        this.drawAnchoredSprite(ctx, standSprite, 114, {
          flipX: faceLeft,
          offsetY: easeFall * 22,
          tilt: easeFall * (faceLeft ? -1.32 : 1.32),
          alpha: 0.9 - easeFall * 0.42,
        });
      }

      // Gothic memorial sword planted beside the fallen hero
      if (!warrior && easeFall > 0.25) {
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
      if (soulRise > 0 && (standSprite || warrior)) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const beamGrad = ctx.createLinearGradient(0, 6, 0, -165);
        beamGrad.addColorStop(0, `rgba(226, 232, 240, ${(0.28 * soulRise).toFixed(3)})`);
        beamGrad.addColorStop(0.55, `rgba(253, 230, 138, ${(0.16 * soulRise).toFixed(3)})`);
        beamGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(-18, -165, 36, 171);

        if (warrior) {
          warrior.draw(ctx, -18 - soulRise * 34 + soulHover, soulRise * 0.28, '#e2e8f0');
        } else if (standSprite) this.drawAnchoredSprite(ctx, standSprite, 108, {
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

    const eqSets = getActiveEquipmentSets(hero.equipment);
    const perfectDodgeGlow = engine.now() < engine.perfectDodgeUntil;
    const auraRadius = isXp ? 66 : eqSets.auraSet ? 60 : maxSoul >= 12 ? 56 : maxSoul >= 9 ? 48 : 42;
    const auraColor = isXp
      ? '#fde047'
      : perfectDodgeGlow
      ? '#38bdf8'
      : eqSets.auraSet
      ? eqSets.auraSet.color
      : maxSoul >= 12
      ? '#f43f5e'
      : maxSoul >= 9
      ? '#c084fc'
      : activeSkin.auraColor || classDef.accentColor;

    const footGlow = this.getGlowSprite(auraColor);
    if (footGlow) {
      ctx.globalAlpha = 0.42;
      ctx.drawImage(footGlow, -auraRadius, -auraRadius, auraRadius * 2, auraRadius * 2);
      ctx.globalAlpha = 1;
    } else {
      const footGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, auraRadius);
      footGrad.addColorStop(0, auraColor + '55');
      footGrad.addColorStop(0.7, auraColor + '22');
      footGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = footGrad;
      ctx.beginPath();
      ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
      ctx.fill();
    }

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
    const wingColor = engine.progress.wings>=8 ? '#8be9ff' : isXp ? '#fde047' : maxSoul >= 12 ? '#f43f5e' : activeSkin.wingColor || classDef.wingColor;

    ctx.save();
    ctx.translate(0, -68 - strideBob);
    const size = wingFlare * (1 + engine.progress.wings * .02);
    ctx.scale(size, size);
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
        this.drawAnchoredSprite(ctx, mountImg, 96 + engine.progress.mount * 1.5, {
          flipX: faceLeft,
          offsetY: -strideBob * 0.7 + 10,
          tilt: walkTilt * 0.8,
          glowColor: mountSp?.auraColor || '#fbbf24',
          glowBlur: 18,
          alpha: 0.94,
        });
      }
    }

    const isInvincible = engine.now() < hero.invincibleUntil;
    if (warrior) {
      const glow = isInvincible ? '#38bdf8' : isXp ? '#fde047' : isAttacking ? classDef.accentColor : maxSoul >= 9 ? auraColor : undefined;
      warrior.draw(ctx, -mountElevation, isInvincible ? 0.78 : 1, glow);
    } else if (activeSprite) {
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

    if (isAttacking && !warrior) {
      drawHeroWeaponMotion(
        ctx,
        hero.classId,
        actionKind,
        actionP,
        comboStep,
        faceLeft,
        activeSkin.accentColor || classDef.accentColor,
        strideBob + mountElevation
      );
    }

    // 4.5 Immortal Aegis Legendary Golden Shield Dome
    if (engine.heroWard > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -56 - strideBob, 42 + Math.sin(t * 7) * 2, 58 + Math.sin(t * 7) * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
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
    if (engine.heroWard > 0) {
      const wardRatio = Math.min(1, engine.heroWard / Math.max(1, hero.maxHp));
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-barW / 2, topY + 2, barW * wardRatio, 2.5);
    }

    fusedPets.forEach((fp, i) => {
      const y = topY + 10 + i * 4;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(-barW / 2 - 1, y, barW + 2, 3.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-barW / 2, y + 0.5, barW * Math.max(0, fp.hp / fp.maxHp), 2.5);
    });

    ctx.restore();
  }

  private drawInteractable(ctx: CanvasRenderingContext2D, item: WorldInteractable, t: number) {
    const isChest = item.kind === 'chest_secret';
    const isFury = item.kind === 'shrine_fury';
    const isCursed = item.kind === 'cursed_altar';
    const isSmith = item.kind === 'wandering_smith';
    const color = isChest
      ? '#fde047'
      : isCursed
      ? '#e879f9'
      : isSmith
      ? '#fbbf24'
      : isFury
      ? '#f97316'
      : '#34d399';
    const pulse = 0.72 + Math.sin(t * 4.5 + item.x) * 0.28;
    const bob = Math.sin(t * 3.2) * 4;

    ctx.save();
    ctx.translate(item.x, item.y);

    // Tall vertical beacon beam using cached beam sprite
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42 * pulse;
    const beam = this.getBeamSprite(color);
    if (beam) ctx.drawImage(beam, -16, -150, 32, 150);
    ctx.restore();

    // Ground rune halo
    ctx.save();
    ctx.scale(1, 0.52);
    ctx.globalCompositeOperation = 'lighter';
    const glow = this.getGlowSprite(color);
    if (glow) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(glow, -40, -40, 80, 80);
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.rotate(t * (isCursed ? -1.8 : 1.4));
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Pedestal / Chest / Anvil / Cursed Altar silhouette
    if (isChest) {
      ctx.fillStyle = '#5c3317';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -26 + bob * 0.3, 36, 24, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-18, -16 + bob * 0.3, 36, 4);
      ctx.fillRect(-4, -19 + bob * 0.3, 8, 9);
    } else if (isSmith) {
      // Runic Golden Anvil silhouette
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-22, -22);
      ctx.lineTo(22, -22);
      ctx.lineTo(14, -10);
      ctx.lineTo(18, 0);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-14, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -32 + bob * 0.6, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (isCursed) {
      // Obsidian Cursed Ritual Altar + Crimson-Violet Orb
      ctx.fillStyle = '#1f102e';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-13, -38);
      ctx.lineTo(13, -38);
      ctx.lineTo(18, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -54 + bob, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5d0fe';
      ctx.stroke();
    } else {
      // Gothic Shrine Obelisk + Levitating Crystal
      ctx.fillStyle = '#251c33';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-9, -46);
      ctx.lineTo(9, -46);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -72 + bob);
      ctx.lineTo(10, -56 + bob);
      ctx.lineTo(0, -44 + bob);
      ctx.lineTo(-10, -56 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // Overhead interactive prompt
    const topY = isChest ? -38 : isSmith ? -48 : isCursed ? -74 + bob : -84 + bob;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.94)';
    ctx.font = '800 12px "Noto Serif SC", serif';
    const icon = isChest ? '🎁' : isCursed ? '☠' : isSmith ? '⚒' : '⛩';
    const label = `${icon} ${item.name}`;
    ctx.strokeText(label, 0, topY);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, topY);
    ctx.font = '700 9.5px "Noto Serif SC", serif';
    ctx.strokeText(isCursed ? '[高危试炼 · 点击开启]' : isSmith ? '[免费强化 · 点击赐福]' : '[触碰 / 点击开启]', 0, topY + 13);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('[触碰 / 点击开启]', 0, topY + 13);

    ctx.restore();
  }

  private drawCorpse(ctx: CanvasRenderingContext2D, c: CorpseNode, t: number) {
    const fade = Math.min(1, c.life / 3);
    const pulse = 0.65 + 0.35 * Math.sin(t * 5.2 + c.x * 0.05);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.globalAlpha = fade;

    ctx.save();
    ctx.scale(1, 0.52);
    ctx.globalCompositeOperation = 'lighter';
    const r = c.radius * (1.25 + pulse * 0.25);
    const cGlow = this.getGlowSprite(c.bossCorpse ? '#c084fc' : '#2dd4bf');
    if (cGlow) {
      ctx.globalAlpha = fade * 0.6;
      ctx.drawImage(cGlow, -r, -r, r * 2, r * 2);
      ctx.globalAlpha = fade;
    }
    ctx.strokeStyle = c.bossCorpse ? '#c084fc' : '#2dd4bf';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(-4, -1, 7, 3, -0.3, 0, Math.PI * 2);
    ctx.ellipse(5, 1, 6, 2.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -6, c.bossCorpse ? 6.5 : 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(-2.5, -7, 1.8, 1.8);
    ctx.fillRect(0.9, -7, 1.8, 1.8);

    ctx.globalCompositeOperation = 'lighter';
    const wy = -14 - Math.sin(t * 4 + c.y) * 5;
    const wg = this.getGlowSprite(c.bossCorpse ? '#c084fc' : '#2dd4bf');
    if (wg) ctx.drawImage(wg, -13, wy - 13, 26, 26);

    ctx.restore();
  }

  private drawSummon(ctx: CanvasRenderingContext2D, s: SummonEntity, t: number) {
    const faceLeft = this.resolveFaceLeft(s.id, s.facing);
    const bob = Math.abs(Math.sin(s.animPhase)) * (s.kind === 'bone_mage' ? 6 : 4);
    const isReaper = s.kind === 'reaper';
    const isMage = s.kind === 'bone_mage';
    const sprite = this.sprites.get(isReaper ? 'boss_lich' : 'mob_wraith');
    const targetH = isReaper ? 114 : isMage ? 76 : 70;

    ctx.save();
    ctx.translate(s.x, s.y);

    ctx.save();
    ctx.scale(1, 0.5);
    ctx.globalCompositeOperation = 'lighter';
    const r = isReaper ? 34 : 21;
    ctx.strokeStyle = s.color + 'cc';
    ctx.lineWidth = isReaper ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 3, isReaper ? 22 : 14, isReaper ? 9 : 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (sprite) {
      const filter = isReaper
        ? 'hue-rotate(15deg) saturate(1.45) brightness(1.12)'
        : isMage
        ? 'hue-rotate(140deg) saturate(1.35) brightness(1.1)'
        : 'hue-rotate(85deg) saturate(1.3) brightness(1.12)';
      const skinned = this.getSkinnedSprite(`summon_${s.kind}`, sprite, filter) || sprite;
      this.drawAnchoredSprite(ctx, skinned, targetH, {
        flipX: faceLeft,
        offsetY: -bob - (isMage ? 8 : 0),
        glowColor: s.color,
        glowBlur: isReaper ? 18 : 10,
        alpha: Math.min(0.95, 0.4 + s.life / 3),
      });
    }

    const topY = -targetH - bob - 6;
    ctx.textAlign = 'center';
    ctx.font = isReaper ? '800 11px "Noto Serif SC", serif' : '700 9.5px "Noto Serif SC", serif';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(s.name, 0, topY);
    ctx.fillStyle = s.color;
    ctx.fillText(s.name, 0, topY);

    const bw = isReaper ? 48 : 32;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(-bw / 2, topY + 3, bw, 3.5);
    ctx.fillStyle = s.color;
    ctx.fillRect(-bw / 2, topY + 3, bw * Math.max(0, Math.min(1, s.life / s.maxLife)), 3.5);

    ctx.restore();
  }

  private drawDeployedPet(ctx: CanvasRenderingContext2D, pet: Eudemon, t: number) {
    const sp = EUDEMON_SPECIES[pet.speciesId] || EUDEMON_SPECIES.kailong;
    const hover = Math.sin(pet.animPhase) * 6;
    const targetH = pet.evolutionStage === 3 ? 112 : pet.evolutionStage === 2 ? 98 : 88;
    const faceLeft = this.resolveFaceLeft('pet:' + pet.id, pet.facing);

    ctx.save();
    ctx.translate(Math.round(pet.x), Math.round(pet.y));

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

    const petBaseKey = this.getPetSpriteKey(pet.speciesId);
    const petIdleImg = this.sprites.get(petBaseKey);
    const petAtkImg = this.sprites.get(`${petBaseKey}_atk`) || petIdleImg;
    const isPetStriking = pet.attackCd > 0.52;
    const strikeP = isPetStriking ? Math.min(1, Math.max(0, (pet.attackCd - 0.52) / 0.42)) : 0;
    const strikePulse = Math.sin(strikeP * Math.PI);
    const petImg = isPetStriking ? petAtkImg : petIdleImg;
    const lungeX = isPetStriking ? Math.round(Math.cos(pet.facing) * 18 * strikePulse) : 0;
    const lungeY = isPetStriking ? Math.round(Math.sin(pet.facing) * 11 * strikePulse) : 0;
    const attackTilt = isPetStriking ? (faceLeft ? -0.18 : 0.18) * strikePulse : 0;
    if (petImg) {
      if (isPetStriking && strikePulse > 0.2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        this.drawAnchoredSprite(ctx, petImg, targetH, {
          flipX: faceLeft,
          offsetY: -8 + hover,
          alpha: 0.28 * strikePulse,
          glowColor: sp.auraColor,
          glowBlur: 14,
        });
        ctx.restore();
      }
      ctx.save();
      ctx.translate(lungeX, lungeY);
      this.drawAnchoredSprite(ctx, petImg, targetH, {
        flipX: faceLeft,
        offsetY: -8 + hover - Math.round(strikePulse * 6),
        tilt: attackTilt,
        scaleX: (1 + Math.sin(t * 3.5 + pet.animPhase) * 0.015) * (1 + strikePulse * 0.09),
        scaleY: (1 - Math.sin(t * 3.5 + pet.animPhase) * 0.015) * (1 - strikePulse * 0.05),
        hurtFlash: pet.hurtFlash > 0,
        glowColor: isPetStriking || pet.evolutionStage >= 2 ? sp.auraColor : undefined,
        glowBlur: pet.evolutionStage === 3 || isPetStriking ? 20 : 12,
      });
      ctx.restore();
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
    const faceLeft = this.resolveFaceLeft('rival:' + r.id, r.facing);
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
      const rKind = r.classId === 'mage' || r.classId === 'necromancer' ? 'cast' : r.classId === 'archer' || r.classId === 'gunner' ? 'shoot' : 'slash';
      drawHeroWeaponMotion(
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

  private drawMonster(ctx: CanvasRenderingContext2D, m: MonsterEntity, selected: boolean, t: number, clockNow = 0) {
    const faceLeft = this.resolveFaceLeft('mob:' + m.id, m.facing);
    const isMoving = Boolean(m.isMoving);
    const bob = isMoving ? Math.abs(Math.sin(m.animPhase)) * (m.isBoss ? 5 : 4) : Math.sin(m.animPhase * 0.45) * 1.4;
    const walkTilt = isMoving ? Math.sin(m.animPhase) * 0.032 : 0;

    const targetH =
      m.shape === 'boss_demon_emperor'
        ? 218
        : m.shape === 'boss_lucifer'
        ? 212
        : m.shape === 'boss_ice_dragon'
        ? 204
        : m.shape === 'boss_barlog' || m.shape === 'boss_dracula'
        ? 196
        : m.shape === 'boss_frostqueen'
        ? 188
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
    ctx.translate(Math.round(m.x), Math.round(m.y));

    if (selected || m.isBoss || m.rallyHunt) {
      ctx.save();
      ctx.scale(1, 0.52);
      ctx.strokeStyle = selected ? '#ef4444' : m.isBoss ? m.accentColor : '#f43f5e';
      ctx.lineWidth = selected ? 3.2 : m.isBoss ? 2.5 : 2.6;
      if (m.isBoss) {
        ctx.globalCompositeOperation = 'lighter';
        const bossBroken = Boolean(m.brokenUntil && clockNow < m.brokenUntil);
        const auraR = m.radius + 30;
        const bossGlow = this.getGlowSprite(bossBroken ? '#fde047' : m.color);
        if (bossGlow) {
          ctx.globalAlpha = bossBroken ? 0.68 : 0.44;
          ctx.drawImage(bossGlow, -auraR, -auraR, auraR * 2, auraR * 2);
          ctx.globalAlpha = 1;
        }
        if (bossBroken) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3.6;
        }
        ctx.rotate(-t * (bossBroken ? 3.2 : 1.1));
        ctx.setLineDash([18, 9]);
      } else if (m.rallyHunt) {
        const rallyGlow = this.getGlowSprite('#ef4444');
        if (rallyGlow) {
          const rg = m.radius + 20;
          ctx.globalAlpha = 0.28 + Math.sin(t * 9) * 0.08;
          ctx.drawImage(rallyGlow, -rg, -rg, rg * 2, rg * 2);
          ctx.globalAlpha = 1;
        }
        if (!selected) {
          ctx.rotate(t * 3.4);
          ctx.setLineDash([10, 6]);
        }
      }
      ctx.beginPath();
      ctx.arc(0, 0, m.radius + (m.isBoss ? 16 : 13), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const bossBroken = Boolean(m.isBoss && m.brokenUntil && clockNow < m.brokenUntil);
    const act = m.isBoss ? m.bossAction : undefined;
    const baseKey = this.getMonsterSpriteKey(m.shape);
    const idleImg = this.sprites.get(baseKey);
    const atkImg = m.isBoss ? this.sprites.get(`${baseKey}_atk`) : undefined;

    let useAtkSprite = false;
    let lungeX = 0;
    let lungeY = 0;
    let jumpZ = 0;
    let extraOffsetY = 0;
    let actionTilt = 0;
    let actionScaleX = 1;
    let actionScaleY = 1;
    let chargePulse = 0;
    let chargeColor = m.accentColor || m.color;
    const sign = faceLeft ? -1 : 1;

    if (m.isBoss && bossBroken) {
      // Stagger-broken slumped posture: hunch forward, low center of gravity, intermittent tremor
      const tremor = Math.sin(t * 28) * 1.8;
      lungeX = Math.round(tremor);
      extraOffsetY = 11;
      actionTilt = sign * 0.14;
      actionScaleX = 1.07;
      actionScaleY = 0.87;
    } else if (m.isBoss && act) {
      const p = Math.max(0, Math.min(1, act.elapsed / Math.max(0.05, act.duration)));
      const dirX = Math.cos(act.angle);
      const dirY = Math.sin(act.angle);

      if (act.kind === 'melee_windup') {
        const pull = Math.sin(p * Math.PI * 0.5);
        lungeX = Math.round(-dirX * 14 * pull);
        lungeY = Math.round(-dirY * 8 * pull);
        actionTilt = -sign * 0.13 * pull;
        actionScaleX = 1.05 * (1 - 0.04) + 0.04 * pull;
        actionScaleY = 1 - 0.07 * pull;
        chargePulse = pull * 0.55;
        chargeColor = '#fde047';
      } else if (act.kind === 'melee_strike') {
        useAtkSprite = p < 0.82;
        const thrust = p < 0.25 ? p / 0.25 : Math.pow(1 - (p - 0.25) / 0.75, 1.4);
        lungeX = Math.round(dirX * 32 * thrust);
        lungeY = Math.round(dirY * 18 * thrust);
        jumpZ = Math.round(Math.sin(p * Math.PI) * 8);
        actionTilt = sign * 0.11 * thrust;
        actionScaleX = 1 + 0.09 * thrust;
        actionScaleY = 1 - 0.05 * thrust;
      } else if (act.kind === 'dash_windup') {
        const coil = Math.min(1, p * 1.15);
        const shake = Math.sin(t * 42) * 2.2 * coil;
        lungeX = Math.round(-dirX * 16 * coil + shake);
        lungeY = Math.round(-dirY * 10 * coil);
        extraOffsetY = Math.round(8 * coil);
        actionTilt = -sign * 0.12 * coil;
        actionScaleX = 1 + 0.1 * coil;
        actionScaleY = 1 - 0.11 * coil;
        chargePulse = coil;
        chargeColor = '#f97316';
      } else if (act.kind === 'dash_charge') {
        useAtkSprite = true;
        const rushP = Math.min(1, p / 0.55);
        const ease = 1 - Math.pow(1 - rushP, 3);
        if (act.startX !== undefined && act.startY !== undefined && act.targetX !== undefined && act.targetY !== undefined) {
          lungeX = Math.round((act.startX - act.targetX) * (1 - ease));
          lungeY = Math.round((act.startY - act.targetY) * (1 - ease));
        }
        const streak = 1 - ease;
        jumpZ = Math.round(Math.sin(rushP * Math.PI) * 12);
        actionTilt = sign * 0.16 * (0.4 + streak * 0.6);
        actionScaleX = 1 + 0.14 * streak;
        actionScaleY = 1 - 0.08 * streak;
      } else if (act.kind === 'cast_charge') {
        const rise = Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.5);
        const vib = Math.sin(t * 36) * 1.6 * rise;
        useAtkSprite = p > 0.72;
        if (act.style === 'beam') {
          lungeX = Math.round(-dirX * 14 * rise + vib);
          lungeY = Math.round(-dirY * 8 * rise);
          jumpZ = Math.round(10 * rise);
          actionTilt = -sign * 0.12 * rise;
          actionScaleX = 1 - 0.04 * rise;
          actionScaleY = 1 + 0.07 * rise;
        } else {
          lungeX = Math.round(vib);
          jumpZ = Math.round(30 * rise);
          actionTilt = -sign * 0.07 * rise;
          actionScaleX = 1 + 0.05 * rise;
          actionScaleY = 1 + 0.06 * rise;
        }
        chargePulse = 0.35 + rise * 0.65;
      } else if (act.kind === 'leap_slam') {
        useAtkSprite = p < 0.85;
        if (p < 0.24) {
          const drop = p / 0.24;
          jumpZ = Math.round(30 * (1 - drop * drop));
          actionScaleX = 0.96 + 0.06 * drop;
          actionScaleY = 1.06 - 0.1 * drop;
        } else {
          const squashP = Math.min(1, (p - 0.24) / 0.76);
          const squash = Math.exp(-squashP * 4.5);
          extraOffsetY = Math.round(7 * squash);
          actionScaleX = 1 + 0.15 * squash;
          actionScaleY = 1 - 0.14 * squash;
          actionTilt = sign * 0.09 * squash;
        }
      } else if (act.kind === 'cast_release') {
        useAtkSprite = p < 0.82;
        const burst = Math.sin(Math.min(1, p / 0.7) * Math.PI);
        lungeX = Math.round(dirX * 24 * burst);
        lungeY = Math.round(dirY * 14 * burst);
        jumpZ = Math.round(8 * burst);
        actionTilt = sign * 0.11 * burst;
        actionScaleX = 1 + 0.08 * burst;
        actionScaleY = 1 - 0.04 * burst;
      } else if (act.kind === 'rage_roar') {
        useAtkSprite = true;
        const swell = Math.sin(p * Math.PI);
        lungeX = Math.round(Math.sin(t * 46) * 2.5 * swell);
        jumpZ = Math.round(16 * swell);
        actionScaleX = 1 + 0.12 * swell;
        actionScaleY = 1 + 0.1 * swell;
        chargePulse = swell;
        chargeColor = '#ef4444';
      }
    } else {
      const atkDur = Math.max(0.18, m.attackAnimDuration || 0.3);
      const atkRem = m.attackAnimTimer ?? 0;
      const isStriking = atkRem > 0;
      const strikeP = isStriking ? Math.max(0, Math.min(1, 1 - atkRem / atkDur)) : 0;
      const strikePulse = isStriking ? Math.sin(strikeP * Math.PI) : 0;
      const inAttackPose = m.aiState === 'attack' && !isStriking;
      const windupWindow = inAttackPose && m.attackCd > 0 && m.attackCd <= 0.24 ? Math.sin((1 - m.attackCd / 0.24) * Math.PI) : 0;
      const lungeAmp = isStriking ? (m.isBoss ? 22 : 14) * strikePulse : -3.5 * windupWindow;
      lungeX = Math.round(Math.cos(m.facing) * lungeAmp);
      lungeY = Math.round(Math.sin(m.facing) * lungeAmp * 0.6);
      actionTilt = isStriking
        ? (faceLeft ? -0.16 : 0.16) * strikePulse
        : (faceLeft ? 0.05 : -0.05) * windupWindow;
      actionScaleX = 1 + strikePulse * 0.08;
      actionScaleY = 1 - strikePulse * 0.05;
    }

    // Weighty Boss stride: heavier downward stomp squash instead of floaty bounce
    const heavyBob =
      m.isBoss && isMoving && !act && !bossBroken
        ? Math.pow(Math.abs(Math.sin(m.animPhase)), 1.6) * 6.5
        : act || bossBroken
        ? 0
        : bob;
    const stompSquash =
      m.isBoss && isMoving && !act && !bossBroken
        ? Math.max(0, 1 - Math.abs(Math.sin(m.animPhase)) * 3.2) * 0.045
        : 0;

    // Altitude-coupled contact shadow (shrinks realistically as Boss leaps/levitates!)
    const shadowScale = Math.max(0.5, 1 - jumpZ / 105);
    ctx.fillStyle = `rgba(0,0,0,${(0.62 * shadowScale).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(lungeX, 5 + lungeY * 0.35, m.radius * 1.05 * shadowScale, m.radius * 0.48 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Converging Boss cast/charge aura rings anchored directly to Boss torso
    if (chargePulse > 0.05) {
      ctx.save();
      ctx.translate(lungeX, lungeY - targetH * 0.46 - jumpZ);
      ctx.globalCompositeOperation = 'lighter';
      const chargeGlow = this.getGlowSprite(chargeColor);
      if (chargeGlow) {
        const gR = m.radius * (1.2 + chargePulse * 0.65);
        ctx.globalAlpha = 0.42 * chargePulse;
        ctx.drawImage(chargeGlow, -gR, -gR, gR * 2, gR * 2);
      }
      ctx.globalAlpha = 0.65 * chargePulse;
      ctx.strokeStyle = chargeColor;
      ctx.lineWidth = 2.4;
      const ringR = m.radius * (1.55 - chargePulse * 0.72);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(12, ringR), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const mobImg = (useAtkSprite && atkImg) || idleImg;
    const breatheX = 1 + Math.sin(m.animPhase * 0.5) * 0.012;
    const breatheY = 1 - Math.sin(m.animPhase * 0.5) * 0.012;
    const rageScale = m.enraged ? 1.05 : 1;

    ctx.save();
    ctx.translate(lungeX, lungeY);
    if (mobImg) {
      this.drawAnchoredSprite(ctx, mobImg, m.isTreasureGoblin ? 92 : targetH, {
        flipX: faceLeft,
        offsetY: -Math.round(heavyBob + jumpZ) + extraOffsetY,
        tilt: (act || bossBroken ? 0 : walkTilt) + actionTilt,
        scaleX: breatheX * rageScale * (actionScaleX + stompSquash),
        scaleY: breatheY * rageScale * (actionScaleY - stompSquash),
        hurtFlash: m.hurtFlash > 0,
        alpha: bossBroken ? 0.88 : 1,
        glowColor: m.isTreasureGoblin
          ? '#fde047'
          : bossBroken
          ? '#fde047'
          : m.enraged
          ? '#ef4444'
          : m.isBoss
          ? m.color
          : undefined,
        glowBlur: m.isTreasureGoblin ? 22 : m.enraged ? 24 : m.bossTier === 'mythic' ? 22 : m.isBoss ? 18 : 0,
      });
    } else {
      ctx.fillStyle = useAtkSprite ? '#ef4444' : m.color;
      ctx.beginPath();
      ctx.arc(0, -30 - jumpZ, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Orbiting golden stun stars above a stagger-broken Boss
    if (bossBroken) {
      ctx.save();
      ctx.translate(lungeX, -targetH + 14 + extraOffsetY);
      ctx.fillStyle = '#fde047';
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const sa = t * 4.5 + (sIdx * Math.PI * 2) / 3;
        const sx = Math.cos(sa) * 32;
        const sy = Math.sin(sa) * 9;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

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

    const topY = -targetH - 14 - Math.round(heavyBob * 0.4 + jumpZ);
    ctx.textAlign = 'center';
    // When Boss is actively engaged/selected, top HUD already renders tier, BP & HP bar — keep world nameplate sleek so Boss silhouette & actions stay unobstructed!
    const compactBossPlate = Boolean(m.isBoss && (selected || m.hp < m.maxHp || m.enraged));

    if (m.isTreasureGoblin) {
      ctx.font = '900 12.5px "Noto Serif SC", serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.95)';
      const gLabel = `💰 黄金宝藏地精 (逃跑 ${Math.max(0, m.escapeTimer || 0).toFixed(1)}s)`;
      ctx.strokeText(gLabel, 0, topY - 12);
      ctx.fillStyle = '#fde047';
      ctx.fillText(gLabel, 0, topY - 12);
    } else if (m.isBoss && !compactBossPlate) {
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

    ctx.font = m.isBoss ? '900 13.5px "Noto Serif SC", serif' : '700 11.5px "Noto Serif SC", serif';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(0,0,0,0.95)';
    const bossBrokenNow = Boolean(m.isBoss && m.brokenUntil && clockNow < m.brokenUntil);
    if (m.ward || m.effect || bossBrokenNow) {
      const status = [bossBrokenNow ? '💥 破防 +35%' : '', m.ward ? '盾 ' + Math.ceil(m.ward) : '', m.effect?.name]
        .filter(Boolean)
        .join(' · ');
      const y = topY - (m.isBoss ? (compactBossPlate ? 17 : 34) : 15);
      ctx.strokeText(status, 0, y);
      ctx.fillStyle = '#9feaff';
      ctx.fillText(status, 0, y);
    }
    const label = m.isBoss
      ? `${m.enraged && compactBossPlate ? '🔥 ' : ''}${m.name}`
      : `${m.rallyHunt ? '🔥 ' : ''}${m.name} Lv.${m.level}`;
    ctx.strokeText(label, 0, topY);
    ctx.fillStyle = m.isBoss ? (m.enraged ? '#fecaca' : '#fef08a') : m.rallyHunt ? '#fda4af' : '#fca5a5';
    ctx.fillText(label, 0, topY);

    if (!compactBossPlate) {
      const bw = m.isBoss ? 104 : 48;
      const bh = m.isBoss ? 7 : 4.5;
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillRect(-bw / 2 - 1, topY + 5, bw + 2, bh + 2);
      ctx.fillStyle = m.bossTier === 'mythic' ? '#f43f5e' : m.isBoss ? '#ef4444' : '#dc2626';
      ctx.fillRect(-bw / 2, topY + 6, bw * Math.max(0, m.hp / m.maxHp), bh);
    }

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
      const mgSprite = this.getGlowSprite(glowColor);
      if (mgSprite) {
        ctx.drawImage(mgSprite, -20, -arcZ - 26, 40, 40);
      }
      ctx.restore();
    }

    if (loot.category !== 'gold') {
      const beamH =
        loot.quality === 'divine' ? 225 : loot.quality === 'elite' ? 180 : loot.quality === 'superior' ? 115 : 80;
      const beamW = loot.quality === 'divine' ? 24 : loot.quality === 'elite' ? 17 : 12;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.8 + Math.sin(t * 6 + loot.x) * 0.2;
      ctx.globalAlpha = pulse;
      const cachedBeam = this.getBeamSprite(qMeta.color);
      if (cachedBeam) {
        ctx.drawImage(cachedBeam, -beamW / 2, -beamH, beamW, beamH);
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, -beamH);
        grad.addColorStop(0, '#ffffffdd');
        grad.addColorStop(0.15, qMeta.color + 'dd');
        grad.addColorStop(0.6, qMeta.color + '55');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(-beamW / 2, -beamH, beamW, beamH);
      }

      ctx.scale(1, 0.55);
      const rgSprite = this.getGlowSprite(qMeta.color);
      if (rgSprite) {
        ctx.drawImage(rgSprite, -24, -24, 48, 48);
      } else {
        const rg = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.4, qMeta.color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
      }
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
    const font = '700 11px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const text = loot.count > 1 && loot.category !== 'ms' ? `${loot.name}×${loot.count}` : loot.name;
    const tw = this.measureCachedText(ctx, font, text) + 12;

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
      ctx.lineCap = 'round';
      // Wide additive outer bloom (replaces expensive shadowBlur!)
      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 30 * alpha;
      ctx.beginPath();
      ctx.arc(0, -28, r, -1.05, 1.05);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 15 * alpha;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 * alpha;
      ctx.beginPath();
      ctx.arc(0, -28, r * 1.03, -0.82, 0.82);
      ctx.stroke();
    } else if (s.kind === 'claw') {
      ctx.rotate(s.angle);
      ctx.lineCap = 'round';
      for (const offset of [-14, 0, 14]) {
        ctx.beginPath();
        ctx.moveTo(-s.radius * 0.32, offset - 28);
        ctx.quadraticCurveTo(s.radius * 0.25, offset - 40, s.radius * 0.9, offset - 20);
        ctx.globalAlpha = alpha * 0.32;
        ctx.strokeStyle = s.secondaryColor;
        ctx.lineWidth = 12 * alpha;
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 5.5 * alpha;
        ctx.stroke();
      }
    } else if (s.kind === 'cross_slash') {
      // Colossal glowing X-slash burst (zero shadowBlur!)
      const r = s.radius * (0.55 + progress * 0.55);
      ctx.translate(0, -34);
      const glow = this.getGlowSprite(s.secondaryColor);
      if (glow) ctx.drawImage(glow, -r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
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
      if (!glow) {
        const core = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.42);
        core.addColorStop(0, '#ffffff');
        core.addColorStop(0.5, s.color + 'cc');
        core.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.kind === 'vortex') {
      // Warrior: 360-degree molten blade hurricane vortex!
      ctx.scale(1, 0.58);
      const rot = progress * Math.PI * 6;
      const r = s.radius * (0.52 + progress * 0.55);
      const vGlow = this.getGlowSprite(s.secondaryColor);
      if (vGlow) {
        ctx.globalAlpha = alpha * 0.45;
        ctx.drawImage(vGlow, -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
        ctx.globalAlpha = alpha;
      }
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
      const sGlow = this.getGlowSprite(s.secondaryColor);
      if (sGlow) ctx.drawImage(sGlow, -52, -168, 104, 180);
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
      const fGlow = this.getGlowSprite('#38bdf8');
      if (fGlow) {
        ctx.globalAlpha = alpha * 0.45;
        ctx.drawImage(fGlow, -r, -r, r * 2, r * 2);
        ctx.globalAlpha = alpha;
      }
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
      const tGlow = this.getGlowSprite('#f97316');
      if (tGlow) {
        ctx.globalAlpha = alpha * 0.4;
        ctx.drawImage(tGlow, -s.radius * 0.85, -h, s.radius * 1.7, h + 24);
        ctx.globalAlpha = alpha;
      }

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
      // Mage [3] & Gunner [2]: Jagged Multi-Segment Electric Arc (layered additive bloom, zero shadowBlur!)
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      const segs = 7;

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

      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));

      ctx.globalAlpha = alpha * 0.32;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 18 * alpha;
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8.5 * alpha;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * alpha;
      ctx.stroke();

      // Static discharge burst at target endpoint
      const sr = s.radius * 0.88;
      const lGlow = this.getGlowSprite(s.color);
      if (lGlow) {
        ctx.drawImage(lGlow, dx - sr, dy - 34 - sr, sr * 2, sr * 2);
      } else {
        const spark = ctx.createRadialGradient(dx, dy - 34, 2, dx, dy - 34, sr);
        spark.addColorStop(0, '#ffffff');
        spark.addColorStop(0.5, s.color + 'cc');
        spark.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = spark;
        ctx.beginPath();
        ctx.arc(dx, dy - 34, sr, 0, Math.PI * 2);
        ctx.fill();
      }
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
      const hr = 28 * alpha + 6;
      const hGlow = this.getGlowSprite(s.color);
      if (hGlow) {
        ctx.drawImage(hGlow, sx - hr * 1.4, sy - hr * 1.4, hr * 2.8, hr * 2.8);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, hr * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const head = ctx.createRadialGradient(sx, sy, 2, sx, sy, hr);
        head.addColorStop(0, '#ffffff');
        head.addColorStop(0.45, s.color);
        head.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = head;
        ctx.beginPath();
        ctx.arc(sx, sy, hr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground impact nova once landed
      if (fly >= 0.85) {
        const hitU = Math.min(1, (progress - 0.38) / 0.62);
        ctx.save();
        ctx.scale(1, 0.56);
        const br = s.radius * (0.4 + hitU * 0.7);
        const bGlow = this.getGlowSprite(s.color);
        if (bGlow) ctx.drawImage(bGlow, -br, -br, br * 2, br * 2);
        ctx.strokeStyle = s.secondaryColor;
        ctx.lineWidth = 5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (s.kind === 'rune_circle') {
      // Ornate Rotating Hexagram Magic Circle on the ground!
      ctx.save();
      ctx.scale(1, 0.56);
      const r = s.radius * (0.72 + progress * 0.32);
      ctx.globalAlpha = alpha * 0.28;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 11 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3.5 * alpha;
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
      const crossY = -h * 0.56;
      const cGlow = this.getGlowSprite('#f43f5e');
      if (cGlow) {
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(cGlow, -armW * 0.85, crossY - h * 0.55, armW * 1.7, h * 1.1);
        ctx.globalAlpha = alpha;
      }

      // Vertical crimson cross shaft
      const vGrad = ctx.createLinearGradient(0, 8, 0, -h);
      vGrad.addColorStop(0, '#fff1f2');
      vGrad.addColorStop(0.35, s.color);
      vGrad.addColorStop(1, 'rgba(159, 18, 57, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(-beamW / 2, -h, beamW, h + 8);

      // Horizontal gothic cross bar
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
      const mGlow = this.getGlowSprite('#f43f5e');
      if (mGlow) {
        ctx.drawImage(mGlow, -moonR * 2.4, moonY - moonR * 2.4, moonR * 4.8, moonR * 4.8);
      } else {
        const halo = ctx.createRadialGradient(0, moonY, moonR * 0.6, 0, moonY, moonR * 2.4);
        halo.addColorStop(0, '#f43f5ecc');
        halo.addColorStop(0.45, '#9f123988');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, moonY, moonR * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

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
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(mx, my, dx, dy - 38);

      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 14 * alpha;
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 6.5 * alpha;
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
        ctx.lineWidth = 4.6 * alpha;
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

      // Wide outer energy sheath (soft additive gradient replaces shadowBlur!)
      const outer = ctx.createLinearGradient(0, -beamW * 1.45, 0, beamW * 1.45);
      outer.addColorStop(0, 'rgba(0,0,0,0)');
      outer.addColorStop(0.32, s.color + '88');
      outer.addColorStop(0.5, s.color);
      outer.addColorStop(0.68, s.color + '88');
      outer.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = outer;
      ctx.fillRect(0, -beamW * 1.45, len, beamW * 2.9);

      // Blinding white plasma core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -beamW * 0.28, len, beamW * 0.56);

      // Spiraling helix energy ribbon along the beam!
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 3.2 * alpha;
      ctx.beginPath();
      const steps = 18;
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
      const pGlow = this.getGlowSprite(s.color);
      if (pGlow) {
        ctx.drawImage(pGlow, -r, -r, r * 2, r * 2);
      } else {
        const dome = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
        dome.addColorStop(0, '#ffffffdd');
        dome.addColorStop(0.38, s.secondaryColor + 'bb');
        dome.addColorStop(0.75, s.color + '88');
        dome.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = dome;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }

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
    } else if (s.kind === 'corpse_nova') {
      ctx.save();
      ctx.scale(1, 0.58);
      const r = s.radius * (0.25 + progress * 0.92);
      const cGlow = this.getGlowSprite(s.color);
      if (cGlow) {
        ctx.globalAlpha = alpha * 0.72;
        ctx.drawImage(cGlow, -r, -r, r * 2, r * 2);
      }
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 10 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4.5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + progress * 1.4;
        const d1 = r * 0.4;
        const d2 = r * 1.04;
        ctx.strokeStyle = i % 2 === 0 ? '#e2e8f0' : s.color;
        ctx.lineWidth = 3 * alpha;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * d1, Math.sin(a) * d1);
        ctx.lineTo(Math.cos(a) * d2, Math.sin(a) * d2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.kind === 'soul_ring') {
      ctx.save();
      ctx.scale(1, 0.56);
      const r = s.radius * (0.3 + progress * 0.85);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 5.5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 2.6 * alpha;
      ctx.setLineDash([12, 8]);
      ctx.rotate(progress * 3.5);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (s.kind === 'ring') {
      ctx.scale(1, 0.6);
      const r = s.radius * (0.3 + progress * 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.globalAlpha = alpha * 0.32;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 18 * alpha;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8 * alpha;
      ctx.stroke();
    } else if (s.kind === 'lightning') {
      ctx.beginPath();
      ctx.moveTo(0, -350);
      let cy = -350;
      let cx = 0;
      let idx = 0;
      while (cy < 0) {
        cy += 42;
        idx++;
        cx = cy >= 0 ? 0 : Math.sin(progress * 32 + idx * 4.3 + s.x) * 22;
        ctx.lineTo(cx, cy);
      }
      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 22 * alpha;
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 10 * alpha;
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
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = s.secondaryColor;
      ctx.lineWidth = 14 * alpha;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 7 * alpha;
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

  private drawBossTelegraph(ctx: CanvasRenderingContext2D, tg: BossTelegraph, t: number) {
    const pct = Math.min(1, tg.elapsed / Math.max(0.01, tg.duration));
    ctx.save();
    ctx.translate(tg.x, tg.y);

    if (tg.kind === 'donut') {
      const inner = tg.innerRadius ?? tg.radius * 0.42;
      const curR = inner + (tg.radius - inner) * pct;

      // Danger ring fill (evenodd annulus leaves safe eye clean)
      ctx.fillStyle = tg.color + '28';
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.arc(0, 0, inner, 0, Math.PI * 2, true);
      ctx.fill('evenodd');

      // Expanding detonation progress ring
      ctx.fillStyle = tg.color + '5a';
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.arc(0, 0, inner, 0, Math.PI * 2, true);
      ctx.fill('evenodd');

      // Outer danger border
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner safe-eye dashed green-cyan ring
      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, inner, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Optional inward vortex streaks if pullStrength active
      if (tg.pullStrength) {
        ctx.strokeStyle = '#fef08a99';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 6; i++) {
          const a = t * 3.2 + (i * Math.PI) / 3;
          const rStart = tg.radius * (0.95 - ((t * 0.9 + i * 0.17) % 0.65));
          const rEnd = Math.max(inner * 0.5, rStart - 42);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rStart, Math.sin(a) * rStart);
          ctx.lineTo(Math.cos(a + 0.25) * rEnd, Math.sin(a + 0.25) * rEnd);
          ctx.stroke();
        }
      }

      ctx.font = '900 11.5px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      const ringText = `⚠ ${tg.label}（贴内圈安全）`;
      ctx.strokeText(ringText, 0, -inner - 10);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(ringText, 0, -inner - 10);
    } else if (tg.kind === 'circle') {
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

      // Rotating vortex gravity streams when pulling
      if (tg.pullStrength) {
        ctx.strokeStyle = '#fef08acc';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 6; i++) {
          const a = t * 4.0 + (i * Math.PI) / 3;
          const r1 = tg.radius * (0.96 - ((t * 1.1 + i * 0.16) % 0.72));
          const r2 = Math.max(12, r1 - 38);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a + 0.32) * r2, Math.sin(a + 0.32) * r2);
          ctx.stroke();
        }
      }

      // Warning text
      ctx.font = '900 12px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      const tag = tg.pullStrength ? `🌀 ${tg.label}` : `⚠ ${tg.label}`;
      ctx.strokeText(tag, 0, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(tag, 0, 4);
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

      const lx = Math.cos(tg.angle) * (tg.radius * 0.56);
      const ly = Math.sin(tg.angle) * (tg.radius * 0.56);
      ctx.font = '900 11.5px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(`⚠ ${tg.label}`, lx, ly);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`⚠ ${tg.label}`, lx, ly);
    } else {
      // Line beam / charge-slam telegraph
      const halfW = (tg.width ?? 86) / 2;
      ctx.rotate(tg.angle);
      ctx.fillStyle = tg.color + '26';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.6;
      ctx.fillRect(0, -halfW, tg.radius, halfW * 2);
      ctx.strokeRect(0, -halfW, tg.radius, halfW * 2);

      ctx.fillStyle = tg.color + '58';
      ctx.fillRect(0, -halfW, tg.radius * pct, halfW * 2);

      // Animated directional chevrons for boss charge-slam telegraphs
      if (tg.chargeToEnd) {
        ctx.strokeStyle = '#fef08add';
        ctx.lineWidth = 2.6;
        const offset = (t * 240) % 52;
        for (let cx = 24 + offset; cx < tg.radius - 20; cx += 52) {
          ctx.beginPath();
          ctx.moveTo(cx - 12, -halfW * 0.48);
          ctx.lineTo(cx + 6, 0);
          ctx.lineTo(cx - 12, halfW * 0.48);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  private drawSpeechBubble(ctx: CanvasRenderingContext2D, sb: SpeechBubble) {
    const alpha = Math.min(1, sb.life * 2, (sb.maxLife - sb.life) * 4 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(sb.x, sb.y);
    const font = '700 11.5px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    const tw = Math.min(260, this.measureCachedText(ctx, font, sb.text) + 20);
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
    const baseVig = this.getVignetteCanvas('base_vig', 0.34, 'rgba(4, 2, 8, 0.62)');
    if (baseVig) {
      ctx.drawImage(baseVig, 0, 0, w, h);
    } else {
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4, 2, 8, 0.62)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    // Low-HP Arterial Crimson Breathing Vignette (<= 35% HP, gentle pulse)
    const hpRatio = engine.hero.hp / Math.max(1, engine.hero.maxHp);
    if (hpRatio <= 0.35 && !MAPS[engine.mapId].isSafeZone && !engine.death) {
      const danger = (0.35 - hpRatio) / 0.35;
      const beat = 0.5 + 0.5 * Math.sin(t * 2.8);
      const alpha = Math.min(0.34, 0.12 + danger * 0.14 + beat * 0.08);
      const lowVig = this.getVignetteCanvas('low_hp', 0.42, 'rgba(185, 28, 28, 1)');
      if (lowVig) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(lowVig, 0, 0, w, h);
        ctx.restore();
      }
    }

    const isXpActive = engine.now() < engine.hero.xpActiveUntil;
    if ((isXpActive || engine.hero.xpEnergy >= 100) && !engine.death) {
      const pulse = 0.07 + Math.sin(t * 2.4) * 0.035;
      const xpVig = isXpActive
        ? this.getVignetteCanvas('xp_active', 0.46, 'rgba(251, 191, 36, 1)')
        : this.getVignetteCanvas('xp_ready', 0.46, 'rgba(220, 38, 38, 1)');
      if (xpVig) {
        ctx.save();
        ctx.globalAlpha = isXpActive ? pulse + 0.06 : pulse;
        ctx.drawImage(xpVig, 0, 0, w, h);
        ctx.restore();
      }
    }

    if (engine.slowMoTimer > 0 && engine.slowMoDuration > 0 && !engine.death && engine.slowMoFocus) {
      const p = 1 - engine.slowMoTimer / engine.slowMoDuration;
      const intensity = Math.sin(Math.min(1, p) * Math.PI);
      ctx.save();
      ctx.globalAlpha = Math.min(1, intensity * 1.4);
      ctx.textAlign = 'center';
      ctx.font = '900 18px "Noto Serif SC", "Cinzel", serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
      const caption = `✦ 终结斩杀 · ${engine.slowMoFocus.name} ✦`;
      ctx.strokeText(caption, w / 2, 74);
      ctx.fillStyle = '#fde047';
      ctx.fillText(caption, w / 2, 74);
      ctx.restore();
    }

    if (engine.death) {
      const ritualT = Math.max(0, (Date.now() - engine.death.at) / 1000);
      const fade = Math.min(1, ritualT / 1.1);
      const pulse = 0.5 + 0.5 * Math.sin(ritualT * 1.9);

      // Somber desaturated dusk veil
      ctx.fillStyle = `rgba(10, 8, 14, ${(0.52 * fade).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);

      // Deep crimson ceremonial vignette
      const deadVig = this.getVignetteCanvas('death_vig', 0.22, 'rgba(110, 14, 22, 0.85)', 'rgba(45, 8, 14, 0.45)');
      if (deadVig) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (0.76 + pulse * 0.14) * fade);
        ctx.drawImage(deadVig, 0, 0, w, h);
        ctx.restore();
      }

      // Drifting funeral ashes / soul motes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const seed = i * 97.3;
        const px = ((seed * 3.1 + Math.sin(ritualT * 0.7 + i) * 28) % w + w) % w;
        const py = ((h - ((ritualT * (18 + (i % 5) * 6) + seed * 7) % (h + 40))) + h + 40) % (h + 40) - 20;
        const r = 1.2 + (i % 3) * 0.7;
        ctx.fillStyle = i % 4 === 0 ? '#fde047' : '#e2e8f0';
        ctx.globalAlpha = (i % 4 === 0 ? 0.38 : 0.32) * fade;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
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
      const flashVig = this.getVignetteCanvas(`flash:${engine.screenFlashColor}`, 0.34, engine.screenFlashColor);
      if (flashVig) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.55, engine.screenFlashAlpha);
        ctx.drawImage(flashVig, 0, 0, w, h);
        ctx.restore();
      }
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
    const titleFont = compact ? '900 12px "Noto Serif SC", serif' : '900 14px "Noto Serif SC", serif';
    const subFont = compact ? '700 9.5px "Noto Serif SC", serif' : '700 10.5px "Noto Serif SC", serif';
    const tw1 = this.measureCachedText(ctx, titleFont, titleText);
    const tw2 = this.measureCachedText(ctx, subFont, subText);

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

    // Glowing gothic obsidian badge matching reference 前进 → plaque (zero shadowBlur!)
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2 - 2, -boxH / 2 - 2, boxW + 4, boxH + 4, 7);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(11, 8, 18, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 5);
    ctx.fill();
    ctx.stroke();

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

const rendererHot = (import.meta as unknown as { hot?: { accept: (cb: () => void) => void } }).hot;
if (rendererHot && typeof window !== 'undefined') {
  rendererHot.accept(() => window.location.reload());
}
