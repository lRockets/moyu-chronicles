import { executeRegularSkill,executeXpUltimate } from './combat/skills';
import { addScore, buildStats, clockDay, createProgress, emptyRun, fieldEvents, indexOfField, rating, trials, week, type Progress, type Summary } from './world/progression';
import { Hunt, scaleEnemy, inflict, trialSetup } from './combat/tactics';
import { backups } from './save/backups';
import { incomingDamage, Leech } from './combat/damage';
import { spawns, fields, isField, newStage, count, invasion, type Stages } from './world/stages';
import { computeStageGuide } from './world/guidance';
import { createJournal, refreshDay, eventId, medals, type Journal } from './quests/journal';
import { clearHistory, writeSlot } from './save/backups';
import { rollGear, salvageValue } from './equipment/drops';
import { getActiveUniques, rollUniqueEffect, supportsUniqueEffect, UNIQUE_EFFECTS, type EquipUniqueId } from './equipment/uniques';
import { getActiveSkin, isSkinUnlocked, SKIN_BY_ID } from './skins';
import { Navigation } from './world/navigation';
import { ParticlePool } from './core/particles';
import { BattleMeter, makeElite } from './combat/encounters';
import { parseSave, type SavedPayload } from './save';
export type { SavedPayload } from './save';
import { sound } from './audio';
import {
  createStarterEquipment,
  EUDEMON_SPECIES,
  EUDEMON_SYNERGY_SKILLS,
  GOLD_SHOP_ITEMS,
  getNobilityTierByScore,
  getSetResonance,
  HERO_CLASSES,
  ITEM_CATALOG,
  MAPS,
  MONSTER_TEMPLATES,
  NOBILITY_TIERS,
  PROP_COLLISION_RADIUS,
  QUALITY_META,
  QUALITY_ORDER,
  QUEST_CHAIN,
  RIVAL_PROFILES,
  RIVAL_SANCTUARY_QUOTES,
  RIVAL_WILD_QUOTES,
  rollEquipmentAffix,
} from './data';
import {
  canUseAsSubEudemon,
  createEudemonFromSpecies,
  EvolutionMode,
  grantEudemonExp,
  performEudemonEvolution,
  recalcEudemonStats,
} from './eudemonSystem';
import {
  ActiveBuffSnapshot,
  ActiveQuestSnapshot,
  Afterimage,
  BagItem,
  BatchEvolutionResult,
  BossState,
  BossTelegraph,
  CharacterSlotSummary,
  ChatMessage,
  CombatRecap,
  CorpseNode,
  EquipmentItem, EquipSlot,
  Eudemon,
  EvolutionResult,
  FloatingText,
  GroundLoot,
  HatchReveal,
  HatchSlot,
  HeroActionKind,
  HeroClassId,
  HeroState,
  ItemQuality,
  MapId,
  MapNpc,
  MonsterEntity,
  OfflineRewardSummary,
  Projectile,
  RivalHeroEntity,
  StageGuideState,
  SkillDef,
  SlashEffect,
  SpeechBubble,
  SummonEntity,
  UiSnapshot,
  WorldInteractable,
} from './types';

const LEGACY_SAVE_KEY = 'moyu_chronicles_save_v1';
const SLOT_KEY_PREFIX = 'moyu_chronicles_slot_';
const MAX_SAVE_SLOTS = 3;
const OUT_OF_COMBAT_REGEN_DELAY_MS = 6000;
const OUT_OF_COMBAT_REGEN_RATE = 0.02;
const NEARBY_AUTO_ATTACK_RADIUS = 200;
const CURRENCY_MAGNET_RADIUS = 380;

const HERO_DEATH_EPITAPHS: Record<HeroClassId, string[]> = {
  warrior: [
    '圣剑折锋于血阵之中，然战魂永不屈膝。',
    '盾碎甲裂犹向前行，亚特史诗铭记此战。',
  ],
  mage: [
    '星辉暂黯于苍穹之下，奥术终将再度闪耀。',
    '雷霆散尽余烬未冷，元素之火必将重燃。',
  ],
  vampire: [
    '猩红血月暂隐长夜，暗夜血皇必将再临。',
    '绯红残影归于静寂，永夜之主不会长眠。',
  ],
  archer: [
    '长弓断弦于暗夜原野，风矢终将再度破空。',
    '箭囊已空犹未退却，圣羽之魂长存亚特。',
  ],
  gunner: [
    '枪膛余温犹在暗夜，硝烟散尽必将重鸣。',
    '弹尽炮冷犹立战阵，猎魔枪魂永不熄灭。',
  ],
  necromancer: [
    '骸骨暂归沉寂冥土，亡灵君王必将再度复苏。',
    '灵魂之火虽黯未灭，幽冥大军仍候主宰号令。',
  ],
};

const NPC_QUOTES: Record<string, string[]> = {
  npc_hatch: ['把幻兽蛋放进熔炉，祈祷至尊血脉降临吧！', '孵化出⚡雷属性幻兽可直接多加 1★ 战力！'],
  npc_evo: ['主属性幻化突破 10★，幻兽将开启二次进化！', '使用幸运草可令幻化涨星大幅飙升！'],
  npc_forge: ['魔魂+12 可激发圣焰神器光环与六翼外观！', '给装备镶嵌高级战斗力宝石，每颗直加 5 战力！'],
  npc_tp: ['迷梦沼泽的蜘蛛王后身上藏着绝版奥义技能书！', '集齐高星幻兽后再去挑战深渊混沌魔皇！'],
};

export class MoyuGameEngine {
  public slotIndex = 0;
  public hero: HeroState;
  public mapId: MapId = 'cronus';
  public eudemons: Eudemon[] = [];
  public hatchSlots: HatchSlot[] = [];
  public bag: BagItem[] = [];

  public monsters: MonsterEntity[] = [];
  public rivals: RivalHeroEntity[] = [];
  public bossStates: Map<string, BossState> = new Map();
  public pendingOfflineReward: OfflineRewardSummary | null = null;
  public telegraphs: BossTelegraph[] = [];
  public speechBubbles: SpeechBubble[] = [];
  public groundLoot: GroundLoot[] = [];
  public projectiles: Projectile[] = [];
  public summons: SummonEntity[] = [];
  public corpses: CorpseNode[] = [];
  public worldInteractables: WorldInteractable[] = [];
  public heroWard = 0;
  public xpDurationMs = 12000;
  public shrineFuryUntil = 0;
  public towerClearRecap: { floor: number; isFirst: boolean; rewards: string; recap: CombatRecap } | null = null;
  public slowMoTimer = 0;
  public slowMoDuration = 0;
  public slowMoScale = 1;
  public slowMoFocus: { x: number; y: number; name: string } | null = null;
  private uniqueCds: Partial<Record<EquipUniqueId, number>> = {};
  private arcaneSurgeUntil = 0;
  private warpathMoveTime = 0;
  private warpathReady = false;
  private necroBasicHits = 0;
  private currentSkillTag: string | null = null;
  private recapStats = {
    basicDamage: 0,
    skillDamage: 0,
    xpDamage: 0,
    petDamage: 0,
    uniqueDamage: 0,
    bySkill: {} as Record<string, number>,
    maxSingleHit: 0,
    maxSingleHitLabel: '普攻',
    hits: 0,
    crits: 0,
    damageTaken: 0,
    healed: 0,
    uniqueProcs: 0,
  };
  private pool = new ParticlePool();
  public particles = this.pool.active;
  public journal: Journal;
  public progress: Progress;
  public result: Summary | null = null;
  public trial: {
    id: number;
    wave: number;
    seconds: number;
    limit: number;
    finished: boolean;
    message: string;
    recap?: CombatRecap;
  } | null = null;
  public hits: { at: number; source: string; damage: number }[] = [];
  public build!: ReturnType<typeof buildStats>;
  private hunt = new Hunt();
  private lastKill = -100;
  private chain = 0;
  private lastSkill = -1;
  private comboUntil = 0;
  private nextPetHeal = 0;
  private get run() {
    return this.progress.runs[indexOfField(this.mapId)];
  }
  public isUnlocked(id: MapId) {
    const i = indexOfField(id);
    if (i <= 0) return true;
    const run = this.stages[fields[i]];
    return Boolean(
      this.stages[fields[i - 1]]?.cleared ||
      run?.cleared ||
      run?.defeated.length ||
      this.progress.runs[i].started ||
      this.mapId === id
    );
  }

  public travel(id: MapId, x?: number, y?: number, difficulty?: number) {
    if (this.death) return false;
    if (!this.isUnlocked(id)) {
      this.hero.targetX = this.hero.targetY = null;
      this.addFloatingText(this.hero.x, this.hero.y - 70, '请先通关上一关', '#ffe28c');
      return false;
    }
    if (isField(id) && difficulty !== undefined) {
      const i = fields.indexOf(id),
        record = this.progress.stars[i];
      const completed = !!this.stages[id]?.cleared;
      if (![0, 1, 2].includes(difficulty) || (difficulty === 1 && !completed) || (difficulty === 2 && !record[1]))
        return false;
      if (this.progress.runs[i].difficulty !== difficulty) {
        this.progress.runs[i] = { ...emptyRun(), difficulty };
        this.stages[id] = newStage(completed);
        this.initBossTrackers();
        this.enterMap(id, x, y, false, true);
        return true;
      }
    }
    this.enterMap(id, x, y);
    return true;
  }

  public meter = new BattleMeter();
  public stageClearNotice: { mapId: MapId; total: number; next?: MapId } | null = null;
  public death: {
    source: string;
    damage: number;
    at: number;
    mapName: string;
    epitaph: string;
  } | null = null;
  public fps = 0;
  public frameMs = 0;
  public aim: { index: number; angle: number } | null = null;
  public get title() { return medals[this.journal.title]?.[2] ?? ''; }
  private navigation = new Navigation('cronus');
  private clockOffset = 0;
  private pauseStart: number | null = null;
  public now() { return (this.pauseStart ?? performance.now()) - this.clockOffset; }
  public setPaused(paused: boolean) {
    if (paused && this.pauseStart === null) this.pauseStart = performance.now();
    if (!paused && this.pauseStart !== null) {
      this.clockOffset += performance.now() - this.pauseStart;
      this.pauseStart = null;
    }
  }
  public allowsLoot(item: GroundLoot) {
    return item.category === 'gold' || item.category === 'ms' ||
      QUALITY_ORDER.indexOf(item.quality) >= this.journal.settings.minQuality;
  }
  public slashes: SlashEffect[] = [];
  public afterimages: Afterimage[] = [];
  public floatingTexts: FloatingText[] = [];
  public chatLog: ChatMessage[] = [];

  public cameraX = 0;
  public cameraY = 0;
  public screenShake = 0;
  public screenFlashAlpha = 0;
  public screenFlashColor = '#fbbf24';
  public hitstopTimer = 0;

  public selectedTargetId: string | null = null;
  public autoBattle = false;
  private leech = new Leech();
  private potionUntil = 0;
  private lastCombatAt = 0;
  private outOfCombatRegenCarry = 0;
  private lastRegenFxAt = 0;
  public bossBanner: { text: string; color: string; until: number } | null = null;

  public keysDown: Set<string> = new Set();
  public joystickX = 0;
  public joystickY = 0;
  public holdingAttack = false;

  private idCounter = 1;
  public nextEffectId(){return this.idCounter++;}
  public queueCombo(hit: MoyuGameEngine['comboQueue'][number]){this.comboQueue.push(hit);}
  private chatIdCounter = 1;
  private floatIdCounter = 1;
  private comboQueue: Array<{ executeAt: number; targetId: string; skill: SkillDef; hitIdx: number }> = [];
  private stages: Stages = {};
  private lastUiPush = 0;
  private lastSaveTime = 0;
  private saveDirty = false;
  private stageGuideCache: { key: string; state: StageGuideState } | null = null;
  private npcQuoteTimer = 4;
  private worldTime = 0;

  // Infinite Magic Tower & Equipment Affix/Resonance cached combat bonuses
  private towerFloor = 1;
  private towerFloorCleared = false;
  private towerBossName = '';
  private towerRecBp = 40;
  private affixStats = {
    critPct: 0,
    patkPct: 0,
    matkPct: 0,
    lifestealPct: 0,
    hpPct: 0,
    bp: 0,
    speedPct: 0,
    dropPct: 0,
  };
  private resonanceCritPct = 0;
  private nobilityDropBonus = 0;

  private mapEpoch = 0;
  private snapCameraNextFrame = true;

  public onSaveStatus?: (success: boolean) => void;
  public onUiUpdate?: (snapshot: UiSnapshot) => void;
  public onNpcInteract?: (npc: MapNpc) => void;
  public onHatchReveal?: (reveal: HatchReveal) => void;

  constructor(classId: HeroClassId, heroName: string, restored?: SavedPayload, slotIndex = 0) {
    this.slotIndex = Math.max(0, Math.min(MAX_SAVE_SLOTS - 1, slotIndex));
    if (restored) {
      const fixedEquip = { ...restored.hero.equipment };
      (Object.keys(fixedEquip) as EquipSlot[]).forEach((slot) => {
        if (fixedEquip[slot] && fixedEquip[slot].sockets === undefined) {
          fixedEquip[slot] = { ...fixedEquip[slot], sockets: 0 };
        }
      });

      this.hero = {
        ...restored.hero,
        equipment: fixedEquip,
        slainBossIds: restored.hero.slainBossIds || [],
        hatchedCount: restored.hero.hatchedCount ?? 0,
        evolvedCount: restored.hero.evolvedCount ?? 0,
        claimedQuestIds: restored.hero.claimedQuestIds || [],
        mountedPetId: restored.hero.mountedPetId ?? null,
        skillMastery: restored.hero.skillMastery ?? 0,
        nobilityScore: restored.hero.nobilityScore ?? 0,
        nobilityRank: restored.hero.nobilityRank ?? 0,
        towerMaxFloor: restored.hero.towerMaxFloor ?? 0,
        setResonanceTier: restored.hero.setResonanceTier ?? 0,
        setResonanceLabel: restored.hero.setResonanceLabel ?? '',
        comboCount: 0,
        maxCombo: restored.hero.maxCombo ?? 0,
        skillCds: {},
        xpActiveUntil: 0,
        attackCd: 0,
        attackAnimTimer: 0,
        dashCdUntil: 0,
        invincibleUntil: 0,
        petSynergyCdUntil: 0,
        hurtFlash: 0,
        comboTimer: 0,
        comboTargetId: null,
        targetX: null,
        targetY: null,
      };
      this.mapId = restored.mapId === 'tower' ? 'cronus' : restored.mapId || 'cronus';
      if (restored.mapId === 'tower') {
        this.hero.x = MAPS.cronus.spawnX;
        this.hero.y = MAPS.cronus.spawnY + 60;
      }
      this.eudemons = restored.eudemons.map((p) => recalcEudemonStats(p));
      this.hatchSlots = restored.hatchSlots || [];
      this.bag = restored.bag || [];
    } else {
      this.hero = this.createFreshHero(classId, heroName);
      this.initStarterPack(classId);
    }

    this.journal = restored?.journal ?? createJournal(this.hero, this.eudemons);
    if (restored && !restored.journal) this.journal.guide = 5;
    refreshDay(this.journal, this.hero);
    this.stages = restored?.stages ?? {};
    this.progress=restored?.progress??createProgress();
    addScore(this.progress,0);
    for (const id of fields) {
      const stage=this.stages[id];
      if(stage&&stage.defeated.length===count(id,stage))stage.cleared=true;
      if(stage?.cleared&&!restored?.progress)this.progress.stars[fields.indexOf(id)][0]=1;
    }
    this.initBossTrackers(restored?.bossRespawns);
    if (restored?.hero.hp === 0) {
      const lines = HERO_DEATH_EPITAPHS[this.hero.classId];
      this.death = {
        source: '上次战斗',
        damage: 0,
        at: Date.now() - 3000,
        mapName: MAPS[this.mapId].name,
        epitaph: lines[0],
      };
    }
    this.pendingOfflineReward = restored?.pendingOfflineReward ?? null;
    this.recalcHeroStats();
    if (restored?.savedAt) {
      this.computeOfflineRewards(restored.savedAt);
    }
    this.enterMap(this.mapId, this.hero.x, this.hero.y, true);
    this.lastCombatAt = this.now();

    this.pushChat(
      'system',
      `欢迎踏入【${MAPS[this.mapId].name}】，勇士【${this.hero.name}】！可跟随左上角主线任务冲星、打 BOSS、按 [V] 放幻兽协战大招！`
    );
    this.pushChat(
      'eudemon',
      `进阶技巧：野外会随机出现【黄金宝藏地精】与 AI 竞争勇士抢 BOSS；按 [Shift] 闪避、[V] 幻兽协战、[R] 骑乘！`
    );
  }

  private static migrateLegacySaveIfNeeded() {
    try {
      const legacy = localStorage.getItem(LEGACY_SAVE_KEY);
      if (legacy && !localStorage.getItem(`${SLOT_KEY_PREFIX}0`)) {
        localStorage.setItem(`${SLOT_KEY_PREFIX}0`, legacy);
      }
    } catch {
      // ignore
    }
  }

  public static getSaveSlots(): Array<CharacterSlotSummary | null> {
    const result: Array<CharacterSlotSummary | null> = [];
    for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
      const payload = MoyuGameEngine.loadSlot(i);
      if (!payload) {
        result.push(null);
      } else {
        const topPet = payload.eudemons.reduce<Eudemon | undefined>(
          (best, pet) => !best || pet.stars > best.stars ? pet : best, undefined
        );
        result.push({
          slotIndex: i,
          name: payload.hero.name,
          classId: payload.hero.classId,
          skinId: payload.journal?.skinId,
          level: payload.hero.level,
          battlePower: payload.hero.battlePower,
          nobilityTitle: payload.hero.nobilityTitle || '◇ 见习骑士 ◇',
          nobilityRank: payload.hero.nobilityRank || 0,
          towerMaxFloor: payload.hero.towerMaxFloor || 0,
          magicStones: payload.hero.magicStones || 0,
          savedAt: payload.savedAt || Date.now(),
          topPetName: topPet?.name || '无幻兽',
          topPetStars: topPet?.stars || 0,
        });
      }
    }
    return result;
  }

  public static hasSave(): boolean {
    return MoyuGameEngine.getSaveSlots().some((s) => s !== null);
  }

  public static loadSlot(slotIndex: number): SavedPayload | null {
    if (slotIndex === 0) MoyuGameEngine.migrateLegacySaveIfNeeded();
    try {
      const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${slotIndex}`);
      if (!raw) return null;
      return parseSave(raw) ?? parseSave(backups(slotIndex)[0] ?? '');
    } catch {
      return null;
    }
  }

  public static loadSave(): SavedPayload | null {
    const slots = MoyuGameEngine.getSaveSlots();
    const first = slots.find((s) => s !== null);
    return first ? MoyuGameEngine.loadSlot(first.slotIndex) : null;
  }

  public static hasSlotData(slotIndex: number): boolean {
    try {
      return localStorage.getItem(`${SLOT_KEY_PREFIX}${slotIndex}`) !== null ||
        (slotIndex === 0 && localStorage.getItem(LEGACY_SAVE_KEY) !== null);
    } catch {
      return true;
    }
  }

  public static deleteSlot(slotIndex: number): boolean {
    try {
      clearHistory(slotIndex);
      localStorage.removeItem(`${SLOT_KEY_PREFIX}${slotIndex}`);
      if (slotIndex === 0) localStorage.removeItem(LEGACY_SAVE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  public static clearSave() {
    for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
      MoyuGameEngine.deleteSlot(i);
    }
  }

  public exportSaveJson(): string {
    const payload: SavedPayload = {
      version: 3,
      journal: this.journal,
      progress: this.progress,
      stages: this.stages,
      pendingOfflineReward: this.pendingOfflineReward,
      hero: this.hero,
      mapId: this.mapId,
      eudemons: this.eudemons,
      hatchSlots: this.hatchSlots,
      bag: this.bag,
      savedAt: Date.now(),
    };
    return JSON.stringify(payload);
  }

  public static importGame(raw: string, slotIndex: number): MoyuGameEngine | string {
    const saved = parseSave(raw);
    if (!saved) return '存档内容不完整或版本不兼容，原存档已保留';
    // Construct the replacement first. A failed restore must never erase the existing slot.
    saved.savedAt = Date.now();
    try {
      const engine = new MoyuGameEngine(saved.hero.classId, saved.hero.name, saved, slotIndex);
      if (!engine.saveGame()) return '无法写入存档，请检查浏览器存储空间';
      return engine;
    } catch {
      return '无法恢复角色，原存档已保留';
    }
  }

  public saveGame(): boolean {
    try {
      writeSlot(`${SLOT_KEY_PREFIX}${this.slotIndex}`, this.slotIndex, this.exportSaveJson());
    } catch {
      this.onSaveStatus?.(false);
      return false;
    }
    this.lastSaveTime = this.now();
    this.saveDirty = false;
    this.onSaveStatus?.(true);
    return true;
  }

  public computeOfflineRewards(savedAt: number) {
    const away = Math.floor((Date.now() - savedAt) / 1000);
    if (away < 60) return;
    const elapsedSec = away + (this.pendingOfflineReward?.offlineSeconds ?? 0);
    const cappedSec = Math.min(12 * 3600, elapsedSec);
    const mins = cappedSec / 60;
    const bp = this.hero.battlePower || 24;
    const tower = this.hero.towerMaxFloor || 0;

    const gold = Math.max(120, Math.round(mins * (65 + bp * 1.6 + tower * 22)));
    const exp = Math.max(80, Math.round(mins * (42 + this.hero.level * 5 + bp * 0.9)));
    const magicStones = Math.max(
      mins >= 3 ? 2 : 0,
      Math.floor((mins / 5) * (2.5 + bp / 55))
    );
    const magicSoulStones = Math.min(14, Math.floor(mins / 15));
    const soulStones = Math.min(6, Math.floor(mins / 45));

    this.pendingOfflineReward = {
      offlineSeconds: elapsedSec,
      cappedSeconds: cappedSec,
      gold,
      exp,
      magicStones,
      magicSoulStones,
      soulStones,
    };
  }

  public claimOfflineReward(): boolean {
    const rw = this.pendingOfflineReward;
    if (!rw) return false;
    this.pendingOfflineReward = null;
    this.hero.gold += rw.gold;
    this.hero.magicStones += rw.magicStones;
    this.grantHeroExp(rw.exp, false);
    if (rw.magicSoulStones > 0) this.addItemToBag('magic_soul_stone', rw.magicSoulStones);
    if (rw.soulStones > 0) this.addItemToBag('soul_stone', rw.soulStones);

    sound.playEvolutionSuccess();
    sound.vibrate([20, 18, 36]);
    this.addFloatingText(this.hero.x, this.hero.y - 95, `✦ 离线挂机收获 +${rw.gold.toLocaleString()}金币!`, '#fde047', 17, true);
    this.pushChat(
      'loot',
      `【离线挂机收益】已领取 ${rw.gold.toLocaleString()} 金币、${rw.exp.toLocaleString()} 经验、${rw.magicStones} 魔石${
        rw.magicSoulStones > 0 ? `、魔魂晶石×${rw.magicSoulStones}` : ''
      }${rw.soulStones > 0 ? `、灵魂晶石×${rw.soulStones}` : ''}！`
    );
    this.saveGame();
    this.emitUiSnapshot(true);
    return true;
  }

  private createFreshHero(classId: HeroClassId, heroName: string): HeroState {
    const def = HERO_CLASSES[classId];
    return {
      name: heroName.trim() || '亚特战神',
      classId,
      level: 10,
      exp: 0,
      maxExp: 260,
      hp: def.baseHp,
      maxHp: def.baseHp,
      mp: def.baseMp,
      maxMp: def.baseMp,
      xpEnergy: 80,
      xpActiveUntil: 0,
      gold: 3500,
      magicStones: 260,
      maxDeployCount: 2,
      kills: 0,
      bossKills: 0,
      slainBossIds: [],
      hatchedCount: 0,
      evolvedCount: 0,
      claimedQuestIds: [],
      mountedPetId: null,
      skillMastery: 0,
      x: MAPS.cronus.spawnX,
      y: MAPS.cronus.spawnY + 60,
      targetX: null,
      targetY: null,
      facing: classId === 'warrior' ? Math.PI / 4 : 0,
      isMoving: false,
      animPhase: 0,
      attackCd: 0,
      attackAnimTimer: 0,
      dashCdUntil: 0,
      invincibleUntil: 0,
      petSynergyCdUntil: 0,
      skillCds: {},
      hurtFlash: 0,
      equipment: createStarterEquipment(classId),
      totalPatk: def.basePatk,
      totalMatk: def.baseMatk,
      totalPdef: def.basePdef,
      totalMdef: def.baseMdef,
      battlePower: 24,
      nobilityTitle: '◇ 见习骑士 ◇',
      nobilityScore: 0,
      nobilityRank: 0,
      towerMaxFloor: 0,
      setResonanceTier: 0,
      setResonanceLabel: '未激活套装共鸣 (0/6 良品)',
      comboCount: 0,
      maxCombo: 0,
      comboTimer: 0,
      comboTargetId: null,
    };
  }

  private initStarterPack(classId: HeroClassId) {
    const def = HERO_CLASSES[classId];
    const mainPet = createEudemonFromSpecies(def.starterEudemonId, {
      starter: true,
      x: this.hero.x - 55,
      y: this.hero.y + 20,
    });
    mainPet.state = 'deployed';

    const tankPet = createEudemonFromSpecies('shuangfang', {
      starter: true,
      x: this.hero.x + 55,
      y: this.hero.y + 20,
    });
    tankPet.state = 'fused';

    const oPet = createEudemonFromSpecies('spirit_o', { starter: true });
    oPet.state = 'rest';

    this.eudemons = [mainPet, tankPet, oPet];

    this.addItemToBag('hp_potion', 15);
    this.addItemToBag('mp_potion', 15);
    this.addItemToBag('pet_revive', 4);
    this.addItemToBag('magic_soul_stone', 4);
    this.addItemToBag('soul_stone', 2);
    this.addItemToBag('phantom_stone', 3);
    this.addItemToBag('lucky_clover', 2);
    this.addItemToBag(`egg_${def.starterEudemonId}`, 1);
    this.addItemToBag('egg_spirit_o', 2);
  }

  private initBossTrackers(deadlines: Record<string, number> = {}) {
    this.bossStates.clear();
    for (const mapId of fields) {
      spawns[mapId].forEach(([templateId, spawnX, spawnY], i) => {
        const tpl = MONSTER_TEMPLATES[templateId];
        if (!tpl.isBoss) return;
        const run = this.stages[mapId] ??= newStage();
        if (deadlines[templateId] > Date.now() && !run.defeated.includes(i)) run.defeated.push(i);
        this.bossStates.set(templateId, {
          mapId, templateId, spawnX, spawnY, name: tpl.name, battlePower: tpl.battlePower,
          bossTier: tpl.bossTier || 'good', alive: !run.defeated.includes(i),
        });
      });
    }
  }

  public get stage() {
    const id = this.mapId;
    if (!isField(id)) return null;
    const total = count(id, this.stages[id]);
    return { total, left: total - (this.stages[id]?.defeated.length ?? 0), next: fields[fields.indexOf(id)+1] };
  }

  public getStageGuide(): StageGuideState {
    let bossCount = 0;
    for (let i = 0; i < this.monsters.length; i++) {
      if (this.monsters[i].isBoss) bossCount++;
    }
    let clearedCount = 0;
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (this.stages[f]?.cleared) clearedCount++;
    }
    const run = isField(this.mapId) ? this.stages[this.mapId] : undefined;
    const key = `${this.mapId}|${clearedCount}|${this.monsters.length}|${bossCount}|${run?.defeated.length ?? -1}|${run?.cleared ? 1 : 0}|${this.towerFloor}|${this.towerFloorCleared ? 1 : 0}|${this.hero.battlePower}|${Math.floor(this.worldTime * 8)}|${this.hero.x >> 4}|${this.hero.y >> 4}`;
    if (this.stageGuideCache && this.stageGuideCache.key === key) {
      return this.stageGuideCache.state;
    }
    const state = computeStageGuide({
      mapId: this.mapId,
      heroX: this.hero.x,
      heroY: this.hero.y,
      heroBp: this.hero.battlePower,
      stages: this.stages,
      monsters: this.monsters,
      towerFloor: this.towerFloor,
      towerFloorCleared: this.towerFloorCleared,
      towerBossName: this.towerBossName,
    });
    if(this.trial){
      const name=trials[this.trial.id];
      state.desktopText=state.mobileText=name+' · 剩余 '+this.monsters.length+' 敌';
      state.shortLabel=name;
    }
    this.stageGuideCache = { key, state };
    return state;
  }

  public followStageGuide() {
    if (this.death) return;
    sound.unlock();
    const guide = this.getStageGuide();
    if (guide.kind === 'tower_advance') {
      this.advanceTowerFloor();
      return;
    }
    if (!guide.target) {
      if (guide.recommendedStageId) {
        this.travel(guide.recommendedStageId);
      }
      return;
    }
    if (guide.target.kind === 'portal') {
      this.comboQueue = [];
      this.holdingAttack = false;
      this.selectedTargetId = null;
      this.hero.targetX = guide.target.x;
      this.hero.targetY = guide.target.y;
      this.spawnClickMarker(guide.target.x, guide.target.y);
      this.emitUiSnapshot(true);
      return;
    }
    if (guide.target.kind === 'npc') {
      if (this.mapId === 'cronus' && guide.target.mapId) {
        this.travel(guide.target.mapId);
        return;
      }
      const npc = MAPS[this.mapId].npcs.find((n) => n.id === guide.target?.id);
      if (npc) {
        this.onNpcInteract?.(npc);
      }
      return;
    }
    if (guide.target.kind === 'monster' || guide.target.kind === 'boss') {
      const mob = this.monsters.find((m) => m.id === guide.target?.id);
      if (mob) {
        this.selectedTargetId = mob.id;
        this.hero.targetX = mob.x;
        this.hero.targetY = mob.y;
        this.spawnClickMarker(mob.x, mob.y);
        this.emitUiSnapshot(true);
      }
    }
  }

  public dismissStageClearNotice() {
    if (!this.stageClearNotice && !this.result) return;
    this.result=null;
    this.stageClearNotice = null;
    this.emitUiSnapshot(true);
  }

  public restartStage() {
    if (!isField(this.mapId) || this.death || this.stage?.left !== 0) return;
    const wasCleared = Boolean(this.stages[this.mapId]?.cleared || this.stage?.left === 0);
    this.progress.runs[fields.indexOf(this.mapId)]={...emptyRun(),difficulty:this.run.difficulty};
    this.stages[this.mapId] = newStage(wasCleared);
    this.stageClearNotice = null;
    this.initBossTrackers();
    this.enterMap(this.mapId, undefined, undefined, false, true);
  }

  public previewGear(item: EquipmentItem, inherit: boolean) {
    const copy: MoyuGameEngine = Object.create(this);
    const old = this.hero.equipment[item.slot];
    const next = inherit
      ? { ...item, soulLevel: old.soulLevel, sockets: old.sockets, gemPower: old.gemPower }
      : item;
    copy.hero = { ...this.hero, equipment: { ...this.hero.equipment, [item.slot]: next } };
    copy.recalcHeroStats();
    return copy.hero;
  }

  public recalcHeroStats() {
    const def = HERO_CLASSES[this.hero.classId];
    const lv = this.hero.level;
    const isXpActive = this.now() < this.hero.xpActiveUntil;

    let eqAtk = 0;
    let eqDef = 0;
    let eqHp = 0;
    let eqBp = 0;

    const af = {
      critPct: 0,
      patkPct: 0,
      matkPct: 0,
      lifestealPct: 0,
      hpPct: 0,
      bp: 0,
      speedPct: 0,
      dropPct: 0,
    };

    Object.values(this.hero.equipment).forEach((eq) => {
      const qMeta = QUALITY_META[eq.quality];
      const lvScale = 1 + (eq.level - 8) * 0.06;
      const soulScale = 1 + eq.soulLevel * 0.14;
      const gemBonusAtk = (eq.sockets || 0) * 28;
      const gemBonusDef = (eq.sockets || 0) * 14;
      eqAtk += Math.round(eq.baseAtk * qMeta.statMult * lvScale * soulScale) + gemBonusAtk;
      eqDef += Math.round(eq.baseDef * qMeta.statMult * lvScale * soulScale) + gemBonusDef;
      eqHp += Math.round(eq.baseHp * qMeta.statMult * lvScale * soulScale) + (eq.sockets || 0) * 85;
      eqBp += qMeta.bpBonus + eq.soulLevel * 2 + (eq.gemPower || 0);

      if (eq.affix) {
        switch (eq.affix.stat) {
          case 'crit': af.critPct += eq.affix.value; break;
          case 'patkPct': af.patkPct += eq.affix.value; break;
          case 'matkPct': af.matkPct += eq.affix.value; break;
          case 'lifesteal': af.lifestealPct += eq.affix.value; break;
          case 'hpPct': af.hpPct += eq.affix.value; break;
          case 'bp': af.bp += eq.affix.value; break;
          case 'speedPct': af.speedPct += eq.affix.value; break;
          case 'dropPct': af.dropPct += eq.affix.value; break;
        }
      }
    });
    const [power, guard, agility] = this.journal.talents;
    af.patkPct += power * 4;
    af.matkPct += power * 4;
    af.hpPct += guard * 6;
    af.speedPct += agility * 3;
    if (power === 5) af.critPct += 8;
    if (guard === 5) af.lifestealPct += 4;
    const build=this.build=buildStats(this);
    af.hpPct+=build.hp;
    af.critPct+=build.crit;
    af.lifestealPct+=build.leech;
    af.patkPct+=build.attack;
    af.matkPct+=build.attack;
    if(this.hero.classId==='mage'){af.matkPct+=12;af.hpPct+=8;}
    if(this.hero.classId==='necromancer'){af.matkPct+=10;af.hpPct+=6;}
    const uniques = getActiveUniques(this.hero.equipment);
    if (uniques.warpath_momentum) {
      af.speedPct += uniques.warpath_momentum.divine ? 20 : 14;
    }
    af.bp+=this.progress.artifact+this.progress.wings+this.progress.mount+this.progress.relics.length*2;
    af.bp += this.journal.known.length * 2;
    this.affixStats = af;
    if (this.hero.mountedPetId && !this.eudemons.some(p => p.id === this.hero.mountedPetId && !p.isDead)) {
      this.hero.mountedPetId = null;
    }

    const resonance = getSetResonance(this.hero.equipment);
    this.resonanceCritPct = resonance.critPct;
    this.hero.setResonanceTier = resonance.tier;
    this.hero.setResonanceLabel = resonance.label;

    const nobility = getNobilityTierByScore(this.hero.nobilityScore || 0);
    this.hero.nobilityRank = nobility.rank;
    this.hero.nobilityTitle = nobility.title;
    this.nobilityDropBonus = nobility.dropBonusPct;

    let fusedPatk = 0;
    let fusedMatk = 0;
    let fusedPdef = 0;
    let fusedMdef = 0;
    let petBp = 0;

    this.eudemons.forEach((pet) => {
      if (pet.state === 'deployed' || pet.state === 'fused') {
        petBp += Math.floor(pet.stars * 1.6) + (pet.isThunder ? 2 : 0) + (pet.evolutionStage - 1) * 4;
      }
      if (pet.state === 'fused' && !pet.isDead) {
        fusedPatk += Math.round(pet.patk * 0.72);
        fusedMatk += Math.round(pet.matk * 0.72);
        fusedPdef += Math.round(pet.pdef * 0.68);
        fusedMdef += Math.round(pet.mdef * 0.68);
      }
    });

    const prevMaxHp = this.hero.maxHp || def.baseHp;
    const prevMaxMp = this.hero.maxMp || def.baseMp;
    const hpRatio = Math.min(1, this.hero.hp / Math.max(1, prevMaxHp));
    const mpRatio = Math.min(1, this.hero.mp / Math.max(1, prevMaxMp));

    const xpMult = isXpActive ? 1.65 : 1.0;
    const masteryMult = 1 + (this.hero.skillMastery || 0) * 0.08;
    const resMult = 1 + resonance.statPct / 100;

    this.hero.maxHp = Math.round((def.baseHp + (lv - 1) * 48 + eqHp) * (1 + af.hpPct / 100));
    this.hero.maxMp = Math.round(def.baseMp + (lv - 1) * 18 + eqHp * 0.15);
    this.hero.hp = this.death ? 0 : Math.max(1, Math.min(this.hero.maxHp, Math.round(this.hero.maxHp * hpRatio)));
    this.hero.mp = Math.max(0, Math.min(this.hero.maxMp, Math.round(this.hero.maxMp * mpRatio)));

    this.hero.totalPatk = Math.round(
      (def.basePatk + (lv - 1) * 7.5 + eqAtk + fusedPatk) * xpMult * masteryMult * resMult * (1 + af.patkPct / 100)
    );
    this.hero.totalMatk = Math.round(
      (def.baseMatk + (lv - 1) * 7.5 + eqAtk + fusedMatk) * xpMult * masteryMult * resMult * (1 + af.matkPct / 100)
    );
    this.hero.totalPdef = Math.round((def.basePdef + (lv - 1) * 3.8 + eqDef + fusedPdef) * resMult);
    this.hero.totalMdef = Math.round((def.baseMdef + (lv - 1) * 3.8 + eqDef + fusedMdef) * resMult);

    const levelBp = Math.floor(lv * 0.9) + 6;
    const activeSlotsBp = (this.hero.maxDeployCount - 2) * 10;
    const masteryBp = (this.hero.skillMastery || 0) * 6;
    this.hero.battlePower = Math.round(
      levelBp + eqBp + petBp + activeSlotsBp + masteryBp + nobility.bpBonus + resonance.bpBonus + af.bp
    );
  }

  public enterMap(mapId: MapId, spawnX?: number, spawnY?: number, silent = false, restart = false) {
    const existingRun = isField(mapId) ? this.stages[mapId] : undefined;
    const existingCleared = isField(mapId) && !!existingRun && existingRun.defeated.length >= count(mapId, existingRun);
    const autoRestartCleared =
      !silent &&
      isField(mapId) &&
      existingCleared &&
      (this.mapId !== mapId || (spawnX === undefined && spawnY === undefined));
    const shouldRestart = restart || autoRestartCleared;
    if (autoRestartCleared && isField(mapId)) {
      const idx=fields.indexOf(mapId);
      this.progress.runs[idx]={...emptyRun(),difficulty:this.progress.runs[idx].difficulty};
      this.stages[mapId] = newStage(Boolean(existingRun?.cleared || existingCleared));
      this.initBossTrackers();
    }
    const keep = !shouldRestart && this.mapEpoch > 0 && isField(mapId) && this.mapId === mapId;
    const mapDef = MAPS[mapId];
    this.stageClearNotice = null;
    this.mapEpoch += 1;
    this.snapCameraNextFrame = true;
    if(mapId!=='tower')this.trial=null;
    this.result=null;
    this.hunt.reset();
    if(!keep)this.hits=[];
    this.lastKill=-100;this.chain=0;this.comboUntil=0;
    this.mapId = mapId;
    if(this.run&&!this.run.started){
      this.run.started=true;
      this.run.event=Math.random()<.35?1+Math.floor(Math.random()*3):0;
      if(this.run.event)this.pushChat('system','地图奇遇 · '+fieldEvents[this.run.event]);
    }
    this.navigation = new Navigation(mapId);
    this.aim = null;
    const rawX = spawnX ?? mapDef.spawnX;
    const rawY = spawnY ?? mapDef.spawnY;
    this.hero.x = Math.max(60, Math.min(mapDef.width - 60, Number.isFinite(rawX) ? rawX : mapDef.spawnX));
    this.hero.y = Math.max(60, Math.min(mapDef.height - 60, Number.isFinite(rawY) ? rawY : mapDef.spawnY));
    this.resolvePropCollisions(this.hero, 18);
    this.hero.targetX = null;
    this.hero.targetY = null;
    this.hero.hurtFlash = 0;
    this.hero.attackAnimTimer = 0;
    this.hero.attackAnimDuration = 0;
    this.hero.dashAnimTimer = 0;
    this.hero.comboCount = 0;
    this.hero.comboTimer = 0;
    this.holdingAttack = false;
    this.hitstopTimer = 0;
    this.screenShake = 0;
    this.screenFlashAlpha = 0;
    this.selectedTargetId = null;
    if (!keep) this.monsters = [];
    this.telegraphs = [];
    this.speechBubbles = [];
    if (!keep) this.groundLoot = [];
    this.projectiles = [];
    this.summons = [];
    this.corpses = [];
    this.worldInteractables = [];
    this.heroWard = 0;
    this.shrineFuryUntil = 0;
    this.towerClearRecap = null;
    this.slowMoTimer = 0;
    this.slowMoDuration = 0;
    this.slowMoScale = 1;
    this.slowMoFocus = null;
    this.uniqueCds = {};
    this.arcaneSurgeUntil = 0;
    this.warpathMoveTime = 0;
    this.warpathReady = false;
    this.slashes = [];
    this.pool.reset();
    this.floatingTexts = [];
    this.bossBanner = null;
    this.afterimages = [];
    this.comboQueue = [];
    if (!keep) {
      this.meter = new BattleMeter();
      this.resetRecap();
    }

    let deployIdx = 0;
    this.eudemons.forEach((pet) => {
      if (pet.state === 'deployed') {
        const angle = deployIdx === 0 ? -2.4 : deployIdx === 1 ? 2.4 : Math.PI;
        pet.x = this.hero.x + Math.cos(angle) * 60;
        pet.y = this.hero.y + Math.sin(angle) * 45;
        deployIdx++;
      }
    });

    if (!keep) {
      this.spawnMonstersForMap(mapId);
      this.spawnRivalsForMap(mapId);
    }
    if (this.stage?.left === 0) this.autoBattle = false;
    this.updateDynamicBgm();

    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 95,
      color: '#fbbf24',
      secondaryColor: '#38bdf8',
      life: 0.55,
      maxLife: 0.55,
      kind: 'ring',
    });

    if (!silent) {
      sound.playFuse();
      this.pushChat('system',this.trial?'进入试炼 · '+trials[this.trial.id]:`已进入【${mapDef.name}】— ${mapDef.subtitle}`);
      this.saveGame();
    }
    this.emitUiSnapshot(true);
  }

  private updateDynamicBgm() {
    if (MAPS[this.mapId].isSafeZone) {
      sound.setBgmContext({ track: 'sanctuary', inCombat: false, bossEnraged: false });
      return;
    }
    const boss = this.monsters.find(
      (m) => m.isBoss && Math.hypot(m.x - this.hero.x, m.y - this.hero.y) < 480
    );
    const inCombat = this.now() - this.lastCombatAt < 4500 || this.monsters.some((m) => m.aiState === 'chase');
    sound.setBgmContext({
      track: boss ? 'boss' : 'wild',
      inCombat,
      bossEnraged: Boolean(boss?.enraged),
    });
  }

  public dismissTowerRecap() {
    this.towerClearRecap = null;
    this.emitUiSnapshot(true);
  }

  public getActiveBuffs(now = this.now()): ActiveBuffSnapshot[] {
    const buffs: ActiveBuffSnapshot[] = [];
    if (now < this.hero.xpActiveUntil) {
      buffs.push({
        id: 'xp_awaken',
        icon: '🔥',
        label: 'XP觉醒',
        color: '#fde047',
        detail: '全攻击 +65%、攻速/移速/冷却全面爆发',
        remainSec: Math.ceil((this.hero.xpActiveUntil - now) / 1000),
      });
    }
    if (now < this.shrineFuryUntil) {
      buffs.push({
        id: 'shrine_fury',
        icon: '⛩',
        label: '狂怒祭坛',
        color: '#f97316',
        detail: '神龛祝福：全伤害 +28%、暴击率 +18%',
        remainSec: Math.ceil((this.shrineFuryUntil - now) / 1000),
      });
    }
    if (this.heroWard > 0) {
      buffs.push({
        id: 'hero_ward',
        icon: '🛡',
        label: `圣盾 ${Math.round(this.heroWard)}`,
        color: '#fde047',
        detail: '不灭圣盾吸收后续受到的所有伤害',
      });
    }
    const uniques = getActiveUniques(this.hero.equipment);
    if (uniques.arcane_surge && now < this.arcaneSurgeUntil) {
      buffs.push({
        id: 'arcane_surge',
        icon: '✨',
        label: '下击必暴',
        color: '#60a5fa',
        detail: `秘法涌动：下一次攻击必定暴击并附带 +${uniques.arcane_surge.divine ? 28 : 18}% 爆伤`,
        remainSec: Math.ceil((this.arcaneSurgeUntil - now) / 1000),
      });
    }
    if (uniques.warpath_momentum && this.warpathReady && now >= (this.uniqueCds.warpath_momentum || 0)) {
      buffs.push({
        id: 'warpath_ready',
        icon: '🔥',
        label: '踏焰就绪',
        color: '#fb923c',
        detail: '踏焰冲锋靴：下一次命中将引爆烈焰范围冲击波',
      });
    }
    if (uniques.blood_frenzy) {
      const th = uniques.blood_frenzy.divine ? 10 : 15;
      if ((this.hero.comboCount || 0) >= th) {
        buffs.push({
          id: 'blood_frenzy',
          icon: '🩸',
          label: '嗜血狂热',
          color: '#ef4444',
          detail: `狂战嗜血冠：暴击 +${uniques.blood_frenzy.divine ? 18 : 14}%、伤害 +${uniques.blood_frenzy.divine ? 18 : 12}%`,
        });
      }
    }
    return buffs;
  }

  private ensureItemUid(eq: EquipmentItem): string {
    if (!eq.uid) {
      eq.uid = `eq_${Date.now().toString(36)}_${(this.idCounter++).toString(36)}`;
    }
    return eq.uid;
  }

  public saveLoadoutPreset(idx: 0 | 1, customName?: string): { ok: boolean; message: string } {
    const presets = [...(this.journal.presets || [null, null])];
    while (presets.length < 2) presets.push(null);
    const defaultName = idx === 0 ? '方案一 · 清图速刷' : '方案二 · BOSS攻坚';
    const itemUids: Partial<Record<EquipSlot, string>> = {};
    for (const [slot, eq] of Object.entries(this.hero.equipment) as Array<[EquipSlot, EquipmentItem]>) {
      itemUids[slot] = this.ensureItemUid(eq);
    }
    presets[idx] = {
      name: (customName || presets[idx]?.name || defaultName).slice(0, 24),
      itemUids,
      talents: [...this.journal.talents],
    };
    this.journal.presets = presets;
    sound.playFuse();
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: `已保存【${presets[idx]!.name}】（6 件装备与天赋分配）` };
  }

  public applyLoadoutPreset(idx: 0 | 1): { ok: boolean; message: string } {
    const preset = this.journal.presets?.[idx];
    if (!preset) {
      sound.playError();
      return { ok: false, message: '该预设槽尚未保存配装方案' };
    }
    let swapped = 0;
    let missing = 0;
    for (const [slot, targetUid] of Object.entries(preset.itemUids) as Array<[EquipSlot, string]>) {
      if (!targetUid) continue;
      if (this.hero.equipment[slot]?.uid === targetUid) continue;
      const gearIdx = this.journal.gear.findIndex((it) => it.uid === targetUid && it.slot === slot);
      if (gearIdx >= 0) {
        const nextItem = this.journal.gear[gearIdx];
        this.journal.gear[gearIdx] = this.hero.equipment[slot];
        this.hero.equipment[slot] = nextItem;
        swapped++;
        continue;
      }
      const resIdx = this.progress.reserve.findIndex((it) => it.uid === targetUid && it.slot === slot);
      if (resIdx >= 0) {
        const nextItem = this.progress.reserve[resIdx];
        this.progress.reserve[resIdx] = this.hero.equipment[slot];
        this.hero.equipment[slot] = nextItem;
        swapped++;
        continue;
      }
      missing++;
    }
    const maxPts = Math.min(15, 3 + Math.floor(Math.max(0, this.hero.level - 10) / 3));
    if (preset.talents.reduce((a, b) => a + b, 0) <= maxPts) {
      this.journal.talents = [...preset.talents];
    }
    this.recalcHeroStats();
    sound.playEvolutionSuccess();
    this.saveGame();
    this.emitUiSnapshot(true);
    return {
      ok: true,
      message: `已切换至【${preset.name}】（替换 ${swapped} 件${missing ? `，${missing} 件已分解跳过` : ''}）`,
    };
  }

  public openAllGearBoxes(): { ok: boolean; message: string; opened: number } {
    if (this.death) return { ok: false, message: '请先复活', opened: 0 };
    const total = this.getItemCount('gear_box');
    if (total <= 0) {
      sound.playError();
      return { ok: false, message: '背包中没有【神装秘匣】', opened: 0 };
    }
    let opened = 0;
    let upgradedCount = 0;
    let uniqueAwakened = 0;
    for (let i = 0; i < total; i++) {
      const slots = Object.keys(this.hero.equipment) as EquipSlot[];
      const upgradable = slots.filter((s) => {
        const eq = this.hero.equipment[s];
        return !eq.locked && (eq.quality !== 'divine' || eq.soulLevel < 12);
      });
      if (!upgradable.length) break;
      this.consumeItemFromBag('gear_box', 1);
      const pick = upgradable[Math.floor(Math.random() * upgradable.length)];
      const eq = { ...this.hero.equipment[pick] };
      this.hero.equipment[pick] = eq;
      const qIdx = QUALITY_ORDER.indexOf(eq.quality);
      if (qIdx < QUALITY_ORDER.length - 1) eq.quality = QUALITY_ORDER[qIdx + 1];
      if (supportsUniqueEffect(eq.quality) && !eq.uniqueEffect) {
        eq.uniqueEffect = rollUniqueEffect(pick);
        uniqueAwakened++;
      }
      eq.soulLevel = Math.min(12, eq.soulLevel + (Math.random() < 0.5 ? 2 : 1));
      opened++;
      upgradedCount++;
    }
    if (!opened) {
      sound.playError();
      return { ok: false, message: '当前装备均已锁定或满级，无法继续开匣', opened: 0 };
    }
    this.recalcHeroStats();
    sound.playEvolutionSuccess();
    const msg = `批量开启 ${opened} 个神装秘匣：强化晋升 ${upgradedCount} 次${uniqueAwakened ? `，觉醒 ${uniqueAwakened} 条唯一机制特效！` : '！'}`;
    this.pushChat('loot', `【批量开匣】${msg}`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: msg, opened };
  }

  public getBlackMarketStatus() {
    const today = clockDay();
    const sameDay = this.journal.blackMarketDay === today;
    return {
      soulRemain: 3 - (sameDay ? this.journal.blackMarketSoulBuys || 0 : 0),
      gemRemain: 1 - (sameDay ? this.journal.blackMarketGemBuys || 0 : 0),
      pity: this.journal.blackMarketPity || 0,
    };
  }

  public gambleBlackMarketGear(slot: EquipSlot): { ok: boolean; message: string; item?: EquipmentItem } {
    if (this.death) return { ok: false, message: '请先复活' };
    const cost = 6000;
    if (this.hero.gold < cost) {
      sound.playError();
      return { ok: false, message: `金币不足！黑市盲盒赌装需 ${cost.toLocaleString()} 金币` };
    }
    this.hero.gold -= cost;
    const pity = this.journal.blackMarketPity || 0;
    const r = Math.random();
    const rank = pity >= 4 ? (r < 0.35 ? 4 : 3) : r < 0.12 ? 4 : r < 0.5 ? 3 : 2;
    this.journal.blackMarketPity = rank >= 3 ? 0 : pity + 1;

    const starter = createStarterEquipment(this.hero.classId)[slot];
    const scale = 0.96 + Math.random() * 0.32 + rank * 0.1;
    const item: EquipmentItem = {
      ...starter,
      uid: `bm_${Date.now().toString(36)}_${(this.idCounter++).toString(36)}`,
      level: Math.min(120, Math.max(10, this.hero.level + 2)),
      name: (rank === 4 ? '黑市永夜' : rank === 3 ? '黑市黎明' : '黑市星火') + '·' + starter.name,
      quality: QUALITY_ORDER[rank],
      soulLevel: rank === 4 ? 3 : rank === 3 ? 1 : 0,
      baseAtk: Math.round(starter.baseAtk * scale),
      baseDef: Math.round(starter.baseDef * scale),
      baseHp: Math.round(starter.baseHp * scale),
      affix: rollEquipmentAffix(),
      uniqueEffect: rank >= 3 ? rollUniqueEffect(slot) : undefined,
    };
    const dest = this.journal.gear.length < 60 ? this.journal.gear : this.progress.reserve;
    dest.push(item);
    sound.playLootDrop(item.quality);
    const uTag = item.uniqueEffect ? ` · ${UNIQUE_EFFECTS[item.uniqueEffect].badge}${UNIQUE_EFFECTS[item.uniqueEffect].name}` : '';
    const msg = `黑市开出【${QUALITY_META[item.quality].label}】${item.name}${uTag}（已放入${dest === this.journal.gear ? '装备仓库' : '临时仓'}）`;
    this.pushChat('loot', `【神秘黑市】${msg}`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: msg, item };
  }

  public buyBlackMarketItem(kind: 'soul_stone' | 'bp_gem'): { ok: boolean; message: string } {
    if (this.death) return { ok: false, message: '请先复活' };
    const today = clockDay();
    if (this.journal.blackMarketDay !== today) {
      this.journal.blackMarketDay = today;
      this.journal.blackMarketSoulBuys = 0;
      this.journal.blackMarketGemBuys = 0;
    }
    if (kind === 'soul_stone') {
      const bought = this.journal.blackMarketSoulBuys || 0;
      if (bought >= 3) {
        sound.playError();
        return { ok: false, message: '今日黑市灵魂晶石已售罄（明日零点补货）' };
      }
      if (this.hero.gold < 8000) {
        sound.playError();
        return { ok: false, message: '金币不足！需 8,000 金币' };
      }
      this.hero.gold -= 8000;
      this.journal.blackMarketSoulBuys = bought + 1;
      this.addItemToBag('soul_stone', 1);
      sound.playLootDrop('elite');
      this.saveGame();
      this.emitUiSnapshot(true);
      return { ok: true, message: `购得【灵魂晶石】×1（今日剩余 ${3 - this.journal.blackMarketSoulBuys}/3）` };
    }
    const boughtGem = this.journal.blackMarketGemBuys || 0;
    if (boughtGem >= 1) {
      sound.playError();
      return { ok: false, message: '今日黑市战力宝石已售罄（明日零点补货）' };
    }
    if (this.hero.gold < 18000) {
      sound.playError();
      return { ok: false, message: '金币不足！需 18,000 金币' };
    }
    this.hero.gold -= 18000;
    this.journal.blackMarketGemBuys = 1;
    this.addItemToBag('bp_gem', 1);
    sound.playLootDrop('divine');
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: '购得【高级战斗力宝石】×1！' };
  }

  private spawnStageInteractables(mapId: MapId) {
    this.worldInteractables = [];
    if (!isField(mapId)) return;
    const mapDef = MAPS[mapId];
    const shrineKind = Math.random() < 0.55 ? 'shrine_fury' : 'shrine_spring';
    const sx = Math.round(mapDef.width * 0.38);
    const sy = Math.round(mapDef.height * 0.44);
    const cx = Math.round(mapDef.width * 0.66);
    const cy = Math.round(mapDef.height * 0.58);
    const shrine: WorldInteractable = {
      id: `inter_${this.idCounter++}`,
      kind: shrineKind,
      x: sx,
      y: sy,
      name: shrineKind === 'shrine_fury' ? '狂怒祭坛' : '圣光疗泉',
      used: false,
    };
    const chest: WorldInteractable = {
      id: `inter_${this.idCounter++}`,
      kind: 'chest_secret',
      x: cx,
      y: cy,
      name: '秘藏宝箱',
      used: false,
    };
    this.resolvePropCollisions(shrine, 24);
    this.resolvePropCollisions(chest, 24);
    this.worldInteractables.push(shrine, chest);
  }

  public activateInteractable(item: WorldInteractable): boolean {
    if (item.used || this.death) return false;
    item.used = true;
    sound.playShrineActivate();
    const now = this.now();
    if (item.kind === 'shrine_fury') {
      this.shrineFuryUntil = now + 20000;
      this.slashes.push({
        x: item.x,
        y: item.y,
        angle: 0,
        radius: 135,
        color: '#f97316',
        secondaryColor: '#fde047',
        life: 0.65,
        maxLife: 0.65,
        kind: 'soul_ring',
      });
      this.addFloatingText(this.hero.x, this.hero.y - 92, '⛩ 狂怒神龛 · 伤+28% 暴+18% (20s)', '#fb923c', 17, true);
      this.pushChat('system', '【神龛祝福】激活了【狂怒祭坛】，20 秒内全伤害 +28%、暴击率 +18%！');
    } else if (item.kind === 'shrine_spring') {
      const healHp = Math.round(this.hero.maxHp * 0.6);
      const healMp = Math.round(this.hero.maxMp * 0.6);
      this.healHeroAndFused(healHp);
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + healMp);
      this.slashes.push({
        x: item.x,
        y: item.y,
        angle: 0,
        radius: 135,
        color: '#34d399',
        secondaryColor: '#bae6fd',
        life: 0.65,
        maxLife: 0.65,
        kind: 'soul_ring',
      });
      this.addFloatingText(this.hero.x, this.hero.y - 92, '⛩ 圣光疗泉 · 血蓝大幅恢复!', '#4ade80', 17, true);
      this.pushChat('system', '【神龛祝福】沐浴【圣光疗泉】，生命与魔力大幅恢复！');
    } else {
      const idx = Math.max(0, indexOfField(this.mapId));
      const gold = 800 + idx * 350;
      this.hero.gold += gold;
      if (this.run) this.run.gold += gold;
      this.addItemToBag('magic_soul_stone', 2);
      const gotSoul = Math.random() < 0.45;
      if (gotSoul) this.addItemToBag('soul_stone', 1);
      const slotPool: EquipSlot[] = ['weapon', 'armor', 'helmet', 'necklace', 'bracelet', 'boots'];
      const slot = slotPool[Math.floor(Math.random() * slotPool.length)];
      const starter = createStarterEquipment(this.hero.classId)[slot];
      const rank = Math.random() < 0.35 ? 3 : 2;
      const bonusGear: EquipmentItem = {
        ...starter,
        level: Math.min(120, Math.max(8, this.hero.level)),
        name: (rank === 3 ? '秘藏黎明' : '秘藏星火') + '·' + starter.name,
        quality: QUALITY_ORDER[rank],
        soulLevel: 0,
        affix: rollEquipmentAffix(),
        uniqueEffect: rank >= 3 ? rollUniqueEffect(slot) : undefined,
      };
      (this.journal.gear.length < 60 ? this.journal.gear : this.progress.reserve).push(bonusGear);
      sound.playLootDrop(bonusGear.quality);
      this.slashes.push({
        x: item.x,
        y: item.y,
        angle: 0,
        radius: 140,
        color: '#fde047',
        secondaryColor: '#c084fc',
        life: 0.65,
        maxLife: 0.65,
        kind: 'ring',
      });
      this.addFloatingText(item.x, item.y - 72, `🎁 秘藏宝箱 · +${gold}金 · ${bonusGear.name}`, '#fde047', 16, true);
      this.pushChat(
        'loot',
        `【秘藏宝箱】开启野外秘藏宝箱，获得 ${gold} 金币、魔魂晶石×2${gotSoul ? '、灵魂晶石×1' : ''} 及【${QUALITY_META[bonusGear.quality].label}】${bonusGear.name}！`
      );
    }
    this.saveGame();
    this.emitUiSnapshot(true);
    return true;
  }

  public equipOrUnlockSkin(skinId: string): { ok: boolean; message: string } {
    const skin = SKIN_BY_ID[skinId];
    if (!skin || skin.classId !== this.hero.classId) {
      return { ok: false, message: '该幻化皮肤不属于当前职业' };
    }
    const unlocked = isSkinUnlocked(skin, this.hero, this.progress, this.journal.unlockedSkins);
    if (!unlocked) {
      if (this.hero.magicStones < skin.unlockCostMs) {
        sound.playError();
        return { ok: false, message: `魔石不足！提前解锁需 ${skin.unlockCostMs} 魔石，或达成条件免费解锁` };
      }
      this.hero.magicStones -= skin.unlockCostMs;
      this.journal.unlockedSkins = [...new Set([...(this.journal.unlockedSkins || []), skin.id])];
      sound.playEvolutionSuccess();
      this.pushChat('system', `【外观幻化】消耗 ${skin.unlockCostMs} 魔石解锁并穿戴【${skin.name}】！`);
    } else {
      sound.playFuse();
    }
    this.journal.skinId = skin.id;
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 86,
      color: skin.accentColor,
      secondaryColor: skin.wingColor,
      life: 0.55,
      maxLife: 0.55,
      kind: 'soul_ring',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y - 24, skin.accentColor, 22, 165);
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: `已幻化穿戴【${skin.name}】` };
  }

  private resetRecap() {
    this.recapStats = {
      basicDamage: 0,
      skillDamage: 0,
      xpDamage: 0,
      petDamage: 0,
      uniqueDamage: 0,
      bySkill: {},
      maxSingleHit: 0,
      maxSingleHitLabel: '普攻',
      hits: 0,
      crits: 0,
      damageTaken: 0,
      healed: 0,
      uniqueProcs: 0,
    };
  }

  public buildRecap(elapsedSeconds?: number): CombatRecap {
    const s = this.recapStats;
    const totalDamage = s.basicDamage + s.skillDamage + s.xpDamage + s.petDamage + s.uniqueDamage;
    const secs = Math.max(1, elapsedSeconds ?? this.run?.seconds ?? this.meter.seconds ?? 1);
    let topSkillName = '普攻';
    let topSkillDamage = s.basicDamage;
    for (const [name, dmg] of Object.entries(s.bySkill)) {
      if (dmg > topSkillDamage) {
        topSkillDamage = dmg;
        topSkillName = name;
      }
    }
    if (s.petDamage > topSkillDamage) {
      topSkillDamage = s.petDamage;
      topSkillName = this.hero.classId === 'necromancer' ? '亡灵军团 & 幻兽' : '出征幻兽';
    }
    return {
      totalDamage,
      dps: Math.round(totalDamage / secs),
      basicDamage: s.basicDamage,
      skillDamage: s.skillDamage,
      xpDamage: s.xpDamage,
      petDamage: s.petDamage,
      uniqueDamage: s.uniqueDamage,
      maxSingleHit: s.maxSingleHit,
      maxSingleHitLabel: s.maxSingleHitLabel,
      critRatePct: s.hits > 0 ? Math.round((s.crits / s.hits) * 100) : 0,
      damageTaken: Math.round(s.damageTaken),
      healed: Math.round(s.healed),
      topSkillName,
      topSkillDamage,
      uniqueProcs: s.uniqueProcs,
    };
  }

  public spawnCorpse(x: number, y: number, bossCorpse = false) {
    if (this.hero.classId !== 'necromancer') return;
    if (this.corpses.length >= 16) this.corpses.shift();
    this.corpses.push({
      id: `corpse_${this.idCounter++}`,
      x,
      y,
      radius: bossCorpse ? 24 : 16,
      power: bossCorpse ? 1.45 : 1.0,
      life: 18,
      maxLife: 18,
      bossCorpse,
    });
  }

  public spawnNecroSummon(kind: SummonEntity['kind'], x: number, y: number): SummonEntity {
    const isReaper = kind === 'reaper';
    const isMage = kind === 'bone_mage';
    const maxCap = this.now() < this.hero.xpActiveUntil ? 6 : 4;
    if (!isReaper && this.summons.filter((s) => s.kind !== 'reaper').length >= maxCap) {
      const oldestIdx = this.summons.findIndex((s) => s.kind !== 'reaper');
      if (oldestIdx >= 0) this.summons.splice(oldestIdx, 1);
    }
    const baseAtk = Math.max(this.hero.totalMatk, this.hero.totalPatk);
    const summon: SummonEntity = {
      id: `summon_${this.idCounter++}`,
      kind,
      name: isReaper ? '深渊死神' : isMage ? '幽冥骨法' : '骸骨战士',
      x,
      y,
      hp: Math.round(this.hero.maxHp * (isReaper ? 1.4 : isMage ? 0.55 : 0.78)),
      maxHp: Math.round(this.hero.maxHp * (isReaper ? 1.4 : isMage ? 0.55 : 0.78)),
      atk: Math.round(baseAtk * (isReaper ? 1.18 : isMage ? 0.62 : 0.58)),
      radius: isReaper ? 24 : 15,
      speed: isReaper ? 285 : isMage ? 245 : 275,
      attackRange: isMage ? 220 : isReaper ? 92 : 68,
      attackCd: 0.25,
      facing: this.hero.facing,
      animPhase: Math.random() * 6,
      hurtFlash: 0,
      life: isReaper ? 16 : 26,
      maxLife: isReaper ? 16 : 26,
      frenzyUntil: 0,
      color: isReaper ? '#c084fc' : isMage ? '#38bdf8' : '#2dd4bf',
    };
    this.resolvePropCollisions(summon, summon.radius);
    this.summons.push(summon);
    this.spawnBurstParticles(summon.x, summon.y - 10, summon.color, isReaper ? 24 : 12, 130);
    return summon;
  }

  private updateCorpses(dt: number) {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      this.corpses[i].life -= dt;
      if (this.corpses[i].life <= 0) this.corpses.splice(i, 1);
    }
  }

  private updateSummons(dt: number, now: number) {
    if (this.summons.length === 0) return;
    const safe = MAPS[this.mapId].isSafeZone;
    const uniques = getActiveUniques(this.hero.equipment);
    const petResCrit = uniques.pet_resonance ? (uniques.pet_resonance.divine ? 0.22 : 0.15) : 0;

    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i];
      s.life -= dt;
      if (s.life <= 0 || s.hp <= 0) {
        this.spawnBurstParticles(s.x, s.y - 10, s.color, 10, 95);
        this.summons.splice(i, 1);
        continue;
      }
      s.animPhase += dt * 7.5;
      if (s.attackCd > 0) s.attackCd = Math.max(0, s.attackCd - dt);
      if (s.hurtFlash > 0) s.hurtFlash = Math.max(0, s.hurtFlash - dt);

      const target = safe ? null : this.findNearestMonster(this.hero.x, this.hero.y, 480);
      if (target) {
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        const dist = Math.hypot(dx, dy);
        s.facing = Math.atan2(dy, dx);
        const reach = s.attackRange + target.radius;
        if (dist > reach) {
          s.x += (dx / dist) * s.speed * dt;
          s.y += (dy / dist) * s.speed * dt;
          this.resolvePropCollisions(s, s.radius);
        } else if (s.attackCd <= 0) {
          const frenzied = now < s.frenzyUntil || now < this.hero.xpActiveUntil;
          s.attackCd = (s.kind === 'reaper' ? 0.68 : s.kind === 'bone_mage' ? 0.92 : 0.78) * (frenzied ? 0.7 : 1);
          const isCrit = Math.random() < 0.16 + petResCrit;
          const dmg = Math.max(12, Math.round(s.atk * (isCrit ? 1.65 : 1) * (0.9 + Math.random() * 0.2)));
          if (s.kind === 'bone_mage') {
            this.projectiles.push({
              id: this.idCounter++,
              x: s.x,
              y: s.y - 16,
              tx: target.x,
              ty: target.y,
              targetMonsterId: target.id,
              speed: 580,
              damage: dmg,
              isCrit,
              color: '#38bdf8',
              radius: 7,
              kind: 'soul',
              fromPet: true,
              isMagic: true,
              life: 0.9,
            });
          } else {
            this.slashes.push({
              x: target.x,
              y: target.y,
              angle: s.facing,
              radius: s.kind === 'reaper' ? 88 : 54,
              color: s.color,
              secondaryColor: '#ffffff',
              life: 0.24,
              maxLife: 0.24,
              kind: s.kind === 'reaper' ? 'cross_slash' : 'claw',
            });
            if (s.kind === 'reaper') {
              for (const m of [...this.monsters]) {
                if (Math.hypot(m.x - target.x, m.y - target.y) <= 95 + m.radius) {
                  this.applyDamageToMonster(m, dmg, isCrit, false, false, true, true);
                }
              }
            } else {
              this.applyDamageToMonster(target, dmg, isCrit, false, false, true, true);
            }
          }
        }
      } else {
        const ang = this.hero.facing + Math.PI + ((i - (this.summons.length - 1) / 2) * 0.75);
        const fx = this.hero.x + Math.cos(ang) * (58 + (i % 2) * 18);
        const fy = this.hero.y + Math.sin(ang) * (44 + (i % 2) * 14);
        const d = Math.hypot(fx - s.x, fy - s.y);
        if (d > 14) {
          s.facing = Math.atan2(fy - s.y, fx - s.x);
          s.x += ((fx - s.x) / d) * Math.min(d, s.speed * dt);
          s.y += ((fy - s.y) / d) * Math.min(d, s.speed * dt);
        }
      }
    }
  }

  private spawnMonstersForMap(mapId: MapId) {
    if (mapId === 'tower'&&this.trial)return this.spawnTrial();
    if (mapId === 'tower') return this.spawnTowerFloor(this.towerFloor);
    if (!isField(mapId)) return;
    const run = this.stages[mapId] ??= newStage();
    const points = run.invasion ? spawns[mapId].concat(invasion) : spawns[mapId];
    points.forEach(([id,x,y], i) => {
      if (run.defeated.includes(i)) return;
      const m = this.spawnMonster(id,x,y);
      m.stageIndex = i;
      scaleEnemy(m,this.run.difficulty);
      if (i >= spawns[mapId].length) {
        if (!m.elite) makeElite(m);
        m.name = '入侵 · ' + m.name;
        m.aiState = 'chase';
      }
    });
    this.spawnStageInteractables(mapId);
  }

  // ==================== AI RIVAL ADVENTURERS (主城活人感 + 野外抢BOSS) ====================

  private spawnRivalsForMap(mapId: MapId) {
    this.rivals = [];
    const mapDef = MAPS[mapId];
    // 关卡/魔塔/试炼只保留怪物，不刷新 AI 冒险者角色；仅主城安全区保留巡游活人氛围
    if (!mapDef.isSafeZone) return;

    const shuffled = [...RIVAL_PROFILES].sort(() => Math.random() - 0.5);
    const count = 3;
    const baseBp = Math.max(22, mapDef.recommendedBp || 35);

    for (let i = 0; i < count; i++) {
      const prof = shuffled[i % shuffled.length];
      const tier = NOBILITY_TIERS[prof.nobilityRank] || NOBILITY_TIERS[1];
      const sx = 560 + i * 240 + (Math.random() - 0.5) * 90;
      const sy = 520 + (i % 2 === 0 ? -90 : 120);

      const maxHp = Math.round(900 + baseBp * 22);
      this.rivals.push({
        id: `rival_${this.idCounter++}`,
        name: prof.name,
        classId: prof.classId,
        level: Math.max(12, Math.round(baseBp * 0.45)),
        battlePower: Math.round(baseBp * (0.9 + Math.random() * 0.22)),
        nobilityTitle: tier.title,
        nobilityRank: tier.rank,
        petSpeciesId: prof.petSpeciesId,
        petName: prof.petName,
        x: Math.max(120, Math.min(mapDef.width - 120, sx)),
        y: Math.max(120, Math.min(mapDef.height - 120, sy)),
        targetX: sx,
        targetY: sy,
        facing: 0,
        hp: maxHp,
        maxHp,
        atk: Math.round(35 + baseBp * 0.85),
        speed: 175,
        isMoving: false,
        animPhase: Math.random() * 8,
        attackCd: 0.6,
        attackAnimTimer: 0,
        hurtFlash: 0,
        hostile: false,
        isRedName: !!prof.isRedName,
        quoteTimer: 4 + Math.random() * 8,
        respawnAt: 0,
      });
    }
  }

  private updateRivals(dt: number, now: number) {
    if (this.rivals.length === 0) return;
    const epoch = this.mapEpoch;
    const mapDef = MAPS[this.mapId];
    const safe = mapDef.isSafeZone;

    for (const r of [...this.rivals]) {
      if (this.mapEpoch !== epoch) return;
      if (r.respawnAt > 0) {
        if (now >= r.respawnAt) {
          r.respawnAt = 0;
          r.hp = r.maxHp;
          r.hostile = false;
          r.x = Math.max(200, Math.min(mapDef.width - 200, mapDef.spawnX + 260 + Math.random() * 240));
          r.y = Math.max(200, Math.min(mapDef.height - 200, mapDef.spawnY + (Math.random() - 0.5) * 280));
        }
        continue;
      }

      if (r.hurtFlash > 0) r.hurtFlash = Math.max(0, r.hurtFlash - dt);
      if (r.attackCd > 0) r.attackCd = Math.max(0, r.attackCd - dt);
      if (r.attackAnimTimer > 0) r.attackAnimTimer = Math.max(0, r.attackAnimTimer - dt);
      r.quoteTimer -= dt;

      if (safe) {
        // Stroll peacefully around Cronus Sanctuary fountain & NPCs
        const d = Math.hypot(r.targetX - r.x, r.targetY - r.y);
        if (d < 18) {
          r.isMoving = false;
          if (Math.random() < dt * 0.45) {
            const spots = [
              { x: 850 + (Math.random() - 0.5) * 320, y: 620 + (Math.random() - 0.5) * 220 },
              ...mapDef.npcs.map((n) => ({ x: n.x + (Math.random() - 0.5) * 90, y: n.y + 65 })),
            ];
            const pick = spots[Math.floor(Math.random() * spots.length)];
            r.targetX = Math.max(120, Math.min(mapDef.width - 120, pick.x));
            r.targetY = Math.max(120, Math.min(mapDef.height - 120, pick.y));
          }
        } else {
          r.isMoving = true;
          r.animPhase += dt * 8.5;
          r.x += ((r.targetX - r.x) / d) * (r.speed * 0.68) * dt;
          r.y += ((r.targetY - r.y) / d) * (r.speed * 0.68) * dt;
          this.resolvePropCollisions(r, 18);
          r.facing = Math.atan2(r.targetY - r.y, r.targetX - r.x);
        }

        if (r.quoteTimer <= 0) {
          r.quoteTimer = 11 + Math.random() * 9;
          const line = RIVAL_SANCTUARY_QUOTES[Math.floor(Math.random() * RIVAL_SANCTUARY_QUOTES.length)];
          this.addSpeechBubble(r.x, r.y - 135, `${r.name}：${line}`, '#fde68a', 3.4);
        }
        continue;
      }

      // WILD MAP AI: Duel hero if hostile, otherwise race to World BOSS or hunt mobs!
      if (r.hostile) {
        const distHero = Math.hypot(this.hero.x - r.x, this.hero.y - r.y);
        const range = r.classId === 'mage' ? 210 : 82;
        r.facing = Math.atan2(this.hero.y - r.y, this.hero.x - r.x);
        if (distHero > range) {
          r.isMoving = true;
          r.animPhase += dt * 10;
          r.x += ((this.hero.x - r.x) / distHero) * r.speed * dt;
          r.y += ((this.hero.y - r.y) / distHero) * r.speed * dt;
          this.resolvePropCollisions(r, 18);
        } else {
          r.isMoving = false;
          if (r.attackCd <= 0) {
            r.attackCd = 1.25;
            r.attackAnimTimer = 0.28;
            const cDef = HERO_CLASSES[r.classId];
            this.slashes.push(
              r.classId === 'archer' || r.classId === 'gunner'
                ? {
                    x: r.x,
                    y: r.y,
                    tx: this.hero.x,
                    ty: this.hero.y,
                    angle: r.facing,
                    radius: 56,
                    color: cDef.accentColor,
                    secondaryColor: '#fde047',
                    life: 0.28,
                    maxLife: 0.28,
                    kind: 'bolt',
                  }
                : {
                    x: this.hero.x,
                    y: this.hero.y,
                    angle: r.facing,
                    radius: 68,
                    color: cDef.accentColor,
                    secondaryColor: '#ffffff',
                    life: 0.24,
                    maxLife: 0.24,
                    kind: r.classId === 'vampire' ? 'claw' : 'arc',
                  }
            );
            this.applyDamageToHero(Math.round(r.atk * 0.85), r.battlePower, { source: r.name });
            if (this.mapEpoch !== epoch) return;
          }
        }
        continue;
      }

      // Race for World BOSS if alive and hero is also somewhat near, else patrol/hunt normal mobs
      const liveBoss = this.monsters.find((m) => m.isBoss && m.hp > 0) || null;
      let targetMob: MonsterEntity | null = liveBoss;
      if (!targetMob) {
        let bestD = 900;
        for (const m of this.monsters) {
          if (m.isTreasureGoblin) continue;
          const dm = Math.hypot(m.x - r.x, m.y - r.y);
          if (dm < bestD) {
            bestD = dm;
            targetMob = m;
          }
        }
      }

      if (targetMob) {
        const dist = Math.hypot(targetMob.x - r.x, targetMob.y - r.y);
        const range = (r.classId === 'archer' ? 235 : r.classId === 'gunner' ? 225 : r.classId === 'mage' || r.classId === 'necromancer' ? 210 : 88) + targetMob.radius;
        r.facing = Math.atan2(targetMob.y - r.y, targetMob.x - r.x);

        if (dist > range) {
          r.isMoving = true;
          r.animPhase += dt * 9.5;
          r.x += ((targetMob.x - r.x) / dist) * r.speed * dt;
          r.y += ((targetMob.y - r.y) / dist) * r.speed * dt;
          this.resolvePropCollisions(r, 18);
        } else {
          r.isMoving = false;
          if (r.attackCd <= 0) {
            r.attackCd = 1.05 + Math.random() * 0.35;
            r.attackAnimTimer = 0.28;
            const cDef = HERO_CLASSES[r.classId];
            this.slashes.push(
              r.classId === 'archer' || r.classId === 'gunner'
                ? {
                    x: r.x,
                    y: r.y,
                    tx: targetMob.x,
                    ty: targetMob.y,
                    angle: r.facing,
                    radius: 52,
                    color: cDef.accentColor,
                    secondaryColor: '#fde047',
                    life: 0.26,
                    maxLife: 0.26,
                    kind: 'bolt',
                  }
                : {
                    x: targetMob.x,
                    y: targetMob.y,
                    angle: r.facing,
                    radius: 66,
                    color: cDef.accentColor,
                    secondaryColor: '#ffffff',
                    life: 0.22,
                    maxLife: 0.22,
                    kind: r.classId === 'mage' ? 'ring' : r.classId === 'vampire' ? 'claw' : 'arc',
                  }
            );
            // Modest damage on Bosses so player can reliably contest & win ownership with skills!
            const rawDmg = targetMob.isBoss
              ? Math.max(12, Math.round(targetMob.maxHp * 0.0085))
              : Math.max(18, Math.round(r.atk * 0.9));
            this.applyRivalDamageToMonster(r, targetMob, rawDmg);
          }
        }

        if (targetMob.isBoss && r.quoteTimer <= 0 && Math.hypot(this.hero.x - r.x, this.hero.y - r.y) < 520) {
          r.quoteTimer = 12 + Math.random() * 8;
          const line = RIVAL_WILD_QUOTES[Math.floor(Math.random() * RIVAL_WILD_QUOTES.length)];
          this.addSpeechBubble(r.x, r.y - 135, `${r.name}：${line}`, '#fb7185', 3.0);
        }
      }
    }
  }

  private applyRivalDamageToMonster(rival: RivalHeroEntity, m: MonsterEntity, dmg: number) {
    if (m.hp <= 0) return;
    // Prevent rival from completely solo-killing a World Boss while player hasn't even arrived
    if (m.isBoss && (m.heroDamage || 0) === 0 && m.hp - dmg < m.maxHp * 0.65) return;
    if (m.ward) {
      const absorbed = Math.min(m.ward, dmg);
      m.ward -= absorbed;
      dmg -= absorbed;
      if (!dmg) return;
    }
    const dealt = Math.min(m.hp, dmg);
    m.hp -= dealt;
    m.hurtFlash = 0.1;
    if (m.isBoss) {
      const contributions = (m.rivalContributions ??= new Map<string, number>());
      const total = (contributions.get(rival.id) ?? 0) + dealt;
      contributions.set(rival.id, total);
      if (total > (m.rivalDamage ?? 0)) {
        m.rivalDamage = total;
        m.topRivalName = rival.name;
      }
      if (!m.enraged && m.hp > 0 && m.hp <= m.maxHp * 0.4) this.triggerBossRage(m);
    }
    if (m.hp <= 0) {
      this.handleMonsterDeath(m);
    }
  }

  public damageHostileRivals(cx: number, cy: number, radius: number, damage: number, isCrit: boolean) {
    for (const r of this.rivals) {
      if (!r.hostile || r.respawnAt > 0) continue;
      if (Math.hypot(r.x - cx, r.y - cy) <= radius + 24) {
        r.hp = Math.max(0, r.hp - damage);
        r.hurtFlash = 0.16;
        this.addFloatingText(r.x, r.y - 80, isCrit ? `暴击 ${damage}!` : `${damage}`, isCrit ? '#fbbf24' : '#fda4af', isCrit ? 19 : 15, isCrit);
        if (r.hp <= 0) {
          r.hostile = false;
          r.respawnAt = this.now() + 25000;
          const msBounty = 75 + Math.round(r.battlePower * 0.45);
          this.hero.magicStones += msBounty;
          this.addItemToBag('soul_stone', 1);
          this.grantNobilityScore(35, false);
          sound.playGemDrop(true);
          sound.vibrate([12, 20, 16]);
          this.spawnBurstParticles(r.x, r.y, '#f43f5e', 36, 220);
          this.bossBanner = {
            text: `🏆 切磋完胜！击败宿敌【${r.name}】夺得 ${msBounty} 魔石 + 灵魂晶石×1 + 35爵位值！`,
            color: '#fbbf24',
            until: this.now() + 4600,
          };
          this.pushChat('combat', `【野外切磋胜出】击败【${r.name}】，赢取悬赏 ${msBounty} 魔石、灵魂晶石×1 与 35 爵位值！`);
          this.saveGame();
        }
      }
    }
  }

  // ==================== GOLDEN TREASURE GOBLIN RANDOM ENCOUNTER ====================

  private spawnTreasureGoblin(nearX: number, nearY: number) {
    if (this.monsters.some((m) => m.isTreasureGoblin)) return;
    const mapDef = MAPS[this.mapId];
    const gx = Math.max(120, Math.min(mapDef.width - 120, nearX + (Math.random() - 0.5) * 180));
    const gy = Math.max(120, Math.min(mapDef.height - 120, nearY + (Math.random() - 0.5) * 140));
    const heroAtk = Math.max(this.hero.totalPatk, this.hero.totalMatk);
    const maxHp = Math.max(650, Math.round(heroAtk * 11));

    const goblin: MonsterEntity = {
      id: `goblin_${this.idCounter++}`,
      templateId: 'green_goblin',
      name: '💰 黄金宝藏地精',
      level: this.hero.level,
      battlePower: Math.max(10, this.hero.battlePower - 10),
      x: gx,
      y: gy,
      spawnX: gx,
      spawnY: gy,
      hp: maxHp,
      maxHp,
      atk: 1,
      def: 8,
      speed: 145,
      attackRange: 40,
      aggroRange: 999,
      expReward: 240 + this.hero.level * 12,
      goldReward: 2500 + this.hero.level * 90,
      radius: 24,
      isBoss: false,
      isTreasureGoblin: true,
      escapeTimer: 20,
      color: '#fde047',
      accentColor: '#f59e0b',
      shape: 'goblin',
      facing: 0,
      attackCd: 99,
      specialCd: 99,
      hurtFlash: 0,
      kbX: 0,
      kbY: 0,
      animPhase: 0,
      aiState: 'chase',
      wanderTargetX: gx,
      wanderTargetY: gy,
      wanderTimer: 1,
    };

    this.monsters.push(goblin);
    this.selectedTargetId = goblin.id;
    sound.playGoblinSpawn();
    sound.vibrate([12, 20, 16]);
    this.slashes.push({
      x: gx,
      y: gy,
      angle: 0,
      radius: 120,
      color: '#fde047',
      secondaryColor: '#f59e0b',
      life: 0.7,
      maxLife: 0.7,
      kind: 'ring',
    });
    this.addSpeechBubble(gx, gy - 115, '休想抢走我的魔石袋！溜了溜了！', '#fde047', 3.0);
    this.bossBanner = {
      text: '💰 【奇遇降临】黄金宝藏地精携海量魔石现身！20 秒内截杀必爆满地重宝！',
      color: '#fde047',
      until: this.now() + 5000,
    };
    this.pushChat('loot', '【野外奇遇】发现一只高速逃窜的【💰 黄金宝藏地精】！快在 20 秒内将其击杀夺取宝库！');
  }

  // ==================== EUDEMON SYNERGY ULTIMATE ACTIVE SKILL ([V]) ====================

  public getActiveSynergyPet(): Eudemon | null {
    let best: Eudemon | null = null;
    for (const pet of this.eudemons) {
      if (pet.state !== 'rest' && !pet.isDead && (!best || pet.stars > best.stars)) best = pet;
    }
    return best;
  }

  public castPetSynergy(): boolean {
    sound.unlock();
    if (MAPS[this.mapId].isSafeZone) {
      this.addFloatingText(this.hero.x, this.hero.y - 68, '安全区无法释放协战技', '#fbbf24', 13);
      return false;
    }
    const pet = this.getActiveSynergyPet();
    if (!pet) {
      sound.playError();
      this.addFloatingText(this.hero.x, this.hero.y - 68, '需先出征或合体幻兽!', '#f87171', 14);
      return false;
    }
    const now = this.now();
    if (now < (this.hero.petSynergyCdUntil || 0)) return false;

    const syn = EUDEMON_SYNERGY_SKILLS[pet.speciesId] || EUDEMON_SYNERGY_SKILLS.kailong;
    this.markCombat(now);
    this.hero.petSynergyCdUntil = now + syn.cooldown * 1000;
    this.triggerHeroAction('cast', 0.48, syn.color);

    const target =
      this.monsters.find((m) => m.id === this.selectedTargetId) ||
      this.findNearestMonster(this.hero.x, this.hero.y, 440);
    const cx = target ? target.x : this.hero.x;
    const cy = target ? target.y : this.hero.y;

    sound.playPetSynergy();
    sound.vibrate([12, 22, 16]);
    this.screenShake = 3.2;
    this.hitstopTimer = 0.024;
    this.screenFlashColor = syn.color;
    this.screenFlashAlpha = 0.22;

    this.addFloatingText(this.hero.x, this.hero.y - 98, `🐉 ${pet.name} · ${syn.name}!`, syn.color, 21, true);
    this.pushChat('eudemon', `【幻兽协战技】${pet.name} (${pet.stars.toFixed(1)}★) 发动专属奥义【${syn.name}】！`);

    // Dramatic species-specific VFX
    this.slashes.push({
      x: cx,
      y: cy,
      angle: 0,
      radius: syn.aoeRadius * 0.9,
      color: syn.color,
      secondaryColor: syn.secondaryColor,
      life: 0.78,
      maxLife: 0.78,
      kind: 'ring',
    });
    const fxCount = syn.effectKind === 'inferno' ? 8 : 6;
    for (let i = 0; i < fxCount; i++) {
      const a = (Math.PI * 2 * i) / fxCount;
      const d = 55 + Math.random() * (syn.aoeRadius * 0.65);
      this.slashes.push({
        x: cx + Math.cos(a) * d,
        y: cy + Math.sin(a) * d,
        angle: a,
        radius: 85,
        color: syn.color,
        secondaryColor: syn.secondaryColor,
        life: 0.68,
        maxLife: 0.68,
        kind: syn.effectKind === 'meteors' || syn.effectKind === 'inferno' ? 'meteor' : 'pillar',
      });
    }
    this.spawnBurstParticles(cx, cy, syn.color, 46, 280);

    const starBoost = 1 + pet.stars * 0.045;
    const totalDmg = this.damageMonstersInRadius(cx, cy, syn.aoeRadius, syn.damageMult * starBoost, 0.35, true);
    this.damageHostileRivals(cx, cy, syn.aoeRadius, Math.round(Math.max(this.hero.totalPatk, this.hero.totalMatk) * syn.damageMult * 0.75), true);

    // Unique pet utility effects!
    if (syn.effectKind === 'shield') {
      this.healHeroAndFused(Math.round(this.hero.maxHp * 0.4));
      this.hero.invincibleUntil = Math.max(this.hero.invincibleUntil, now + 3500);
      this.addFloatingText(this.hero.x, this.hero.y - 72, '🛡 圣盾金钟罩 3.5s无敌!', '#fde047', 16, true);
    } else if (syn.effectKind === 'beam' && totalDmg > 0) {
      this.lifeSteal(Math.round(totalDmg * 0.4));
    } else if (syn.effectKind === 'supernova') {
      this.healHeroAndFused(Math.round(this.hero.maxHp * 0.25));
      this.hero.mp = this.hero.maxMp;
      HERO_CLASSES[this.hero.classId].skills.forEach((sk) => {
        if (!sk.isXp) this.hero.skillCds[sk.id] = 0;
      });
      this.addFloatingText(this.hero.x, this.hero.y - 72, '✦ 奇迹刷新：满蓝 + 技能CD清零!', '#fde047', 15, true);
    } else if (syn.effectKind === 'pillars' || syn.effectKind === 'inferno') {
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + (syn.effectKind === 'inferno' ? 28 : 20));
    } else if (syn.effectKind === 'pulse') {
      this.healHeroAndFused(Math.round(this.hero.maxHp * 0.25));
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + Math.round(this.hero.maxMp * 0.3));
    }

    this.emitUiSnapshot(true);
    return true;
  }

  // ==================== INFINITE MAGIC TOWER (无限魔塔) ====================

  public startTrial(id: number) {
    if (!Number.isInteger(id) || !trials[id] || this.death || this.trial) return '当前无法进入';
    if (id === 6 && !this.progress.hidden) return '在野外触发隐月裂隙或收集三枚遗物即可解锁';
    if (id !== 5 && this.progress.claimed[id] === (id === 4 ? week() : clockDay())) return '本期已通关';
    this.trial = {
      id,
      wave: 1,
      seconds: 0,
      finished: false,
      message: '',
      limit: id === 4 ? 180 : id === 5 ? Infinity : 90,
    };
    this.towerFloor = 1;
    this.enterMap('tower');
    return '';
  }

  private spawnTrial() {
    const t = this.trial!;
    const { boss, rank, scale } = trialSetup(t.id, t.wave, this.hero.level);
    this.towerBossName = trials[t.id];
    this.towerFloorCleared = false;
    this.towerRecBp = rank * 20;
    for (let n = 0; n < 5; n++) {
      const leader = n === 4;
      const m = this.spawnMonster(
        leader ? boss : ['green_goblin', 'sand_wolf', 'shadow_wraith', 'ice_wolf'][n],
        620 + n * 110,
        410 + (n % 2) * 250
      );
      m.name = trials[t.id] + ' · ' + m.name;
      m.maxHp = m.hp = Math.round((leader ? (t.id === 4 ? 22000 : 6000) : 1000) * scale);
      m.atk = Math.round((leader ? 80 : 38) * scale);
      m.def = rank * 15;
      m.battlePower = rank * 18 + t.wave * 6;
      m.expReward = 0;
      m.goldReward = 0;
      m.aiState = 'chase';
    }
  }

  private endTrial(won: boolean) {
    const t = this.trial;
    if (!t || t.finished) return;
    this.telegraphs = [];
    this.comboQueue = [];
    this.projectiles = [];
    if (won && t.id === 5) {
      this.progress.endless = Math.max(this.progress.endless, t.wave);
      this.hero.gold += 250 * t.wave;
      addScore(this.progress, 5);
      t.wave++;
      this.spawnTrial();
      this.saveGame();
      this.emitUiSnapshot(true);
      return;
    }
    t.finished = true;
    t.recap = this.buildRecap(t.seconds);
    this.autoBattle = false;
    this.monsters = [];
    t.message = '时间耗尽，回城后可重新挑战';
    if (won) {
      this.progress.claimed[t.id] = t.id === 4 ? week() : clockDay();
      addScore(this.progress, t.id === 4 ? 80 : 20);
      if (t.id === 0) {
        this.hero.gold += 12000;
        t.message = '金币 +12,000';
      }
      if (t.id === 1) {
        const xp = this.hero.maxExp;
        this.grantHeroExp(xp, false);
        t.message = '经验 +' + xp;
      }
      if (t.id === 2) {
        this.addItemToBag('gear_box', 2);
        this.addItemToBag('magic_soul_stone', 8);
        t.message = '神装秘匣 ×2 · 魔魂晶石 ×8';
      }
      if (t.id === 3) {
        this.addItemToBag('egg_spirit_xo', 3);
        t.message = 'XO 幻兽蛋 ×3';
      }
      if (t.id === 4) {
        this.hero.magicStones += 400;
        this.addItemToBag('skill_book', 1);
        t.message = '魔石 +400 · 技能书 ×1';
      }
      if (t.id === 6) {
        this.hero.magicStones += 150;
        this.addItemToBag('egg_miracle_dragon', 1);
        t.message = '魔石 +150 · 奇迹龙蛋 ×1';
      }
    }
    this.saveGame();
    this.emitUiSnapshot(true);
  }

  public enterMagicTower(floor?: number) {
    this.trial=null;
    const maxAllowed = (this.hero.towerMaxFloor || 0) + 1;
    const targetFloor = Math.max(1, Math.min(maxAllowed, floor ?? maxAllowed));
    this.towerFloor = targetFloor;
    this.towerFloorCleared = false;
    this.enterMap('tower', MAPS.tower.spawnX, MAPS.tower.spawnY);
    this.bossBanner = {
      text: `🗼 无限魔塔 · 第 ${targetFloor} 层试炼开始！（推荐战力 ${this.towerRecBp}）`,
      color: '#c084fc',
      until: this.now() + 4200,
    };
    this.emitUiSnapshot(true);
  }

  public advanceTowerFloor() {
    if (this.mapId !== 'tower' || !this.towerFloorCleared) return;
    this.enterMagicTower(this.towerFloor + 1);
  }

  private spawnTowerFloor(floor: number) {
    this.monsters = [];
    this.telegraphs = [];
    this.towerFloorCleared = false;

    const bossCycle = [
      'boss_pumpkin',
      'boss_lich',
      'boss_spider',
      'boss_barlog',
      'boss_ice_dragon',
      'boss_demon_emperor',
    ];
    const mobCycle = [
      'green_goblin',
      'shadow_wraith',
      'swamp_witch',
      'hell_knight',
      'ice_guard',
      'fallen_angel',
    ];
    const idx = (floor - 1) % bossCycle.length;
    const cycleLap = Math.floor((floor - 1) / bossCycle.length);
    const bossTpl = MONSTER_TEMPLATES[bossCycle[idx]];
    const mobTpl = MONSTER_TEMPLATES[mobCycle[idx]];

    const recBp = 32 + (floor - 1) * 24;
    this.towerRecBp = recBp;
    this.towerBossName = `魔塔第${floor}层·${bossTpl.name}`;

    const scale = 1 + (floor - 1) * 0.36 + cycleLap * 0.9;
    const guardCoords: Array<[number, number]> = [
      [640, 390],
      [640, 730],
      [780, 560],
      [920, 360],
      [920, 760],
      [1040, 460],
      [1040, 660],
    ];

    guardCoords.forEach(([gx, gy]) => {
      const m = this.spawnMonster(mobTpl.id, gx, gy);
      m.name = `魔塔卫士·${mobTpl.name}`;
      m.level = 12 + floor * 4;
      m.battlePower = Math.max(12, recBp - 12);
      m.maxHp = Math.round(520 * scale);
      m.hp = m.maxHp;
      m.atk = Math.round(45 * (1 + (floor - 1) * 0.24));
      m.def = Math.round(14 * (1 + (floor - 1) * 0.2));
      m.expReward = Math.round(80 * scale);
      m.goldReward = Math.round(140 * scale);
      m.aiState = 'chase';
    });

    const boss = this.spawnMonster(bossTpl.id, 1140, 560);
    boss.name = this.towerBossName;
    boss.level = 15 + floor * 5;
    boss.battlePower = recBp;
    boss.maxHp = Math.round(3200 * scale * 1.15);
    boss.hp = boss.maxHp;
    boss.atk = Math.round(88 * (1 + (floor - 1) * 0.25));
    boss.def = Math.round(24 * (1 + (floor - 1) * 0.22));
    boss.expReward = Math.round(480 * scale);
    boss.goldReward = Math.round(900 * scale);
    boss.aiState = 'chase';
  }

  private handleTowerFloorCleared() {
    this.towerFloorCleared = true;
    this.telegraphs = [];
    this.hero.targetX = this.hero.targetY = null;
    this.autoBattle = false;
    for (const loot of [...this.groundLoot]) if (this.allowsLoot(loot)) this.pickupLoot(loot);
    const floor = this.towerFloor;
    const isFirstClear = floor > (this.hero.towerMaxFloor || 0);
    if (isFirstClear) {
      this.hero.towerMaxFloor = floor;
    }

    const msReward = isFirstClear ? 130 + floor * 55 : 45 + floor * 18;
    const goldReward = 1500 + floor * 850;
    const nobGain = isFirstClear ? 45 + floor * 12 : 15 + floor * 4;
    this.hero.magicStones += msReward;
    this.hero.gold += goldReward;
    this.grantNobilityScore(nobGain, false);

    const bonusItems: string[] = [];
    this.addItemToBag('magic_soul_stone', isFirstClear ? 2 : 1);
    bonusItems.push(`魔魂晶石×${isFirstClear ? 2 : 1}`);
    if (isFirstClear) {
      this.addItemToBag('soul_stone', floor >= 4 ? 2 : 1);
      bonusItems.push(`灵魂晶石×${floor >= 4 ? 2 : 1}`);
      if (floor % 2 === 0) {
        this.addItemToBag('bp_gem', 1);
        bonusItems.push('高级战力宝石×1');
      }
      if (floor % 3 === 0) {
        this.addItemToBag('egg_spirit_xo', 1);
        bonusItems.push('极品XO幻兽蛋×1');
      }
      if (floor % 5 === 0) {
        this.addItemToBag('skill_book', 1);
        bonusItems.push('绝版奥义技能书×1');
      }
    }

    sound.playEvolutionSuccess();
    sound.vibrate([12, 22, 18]);
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 150,
      color: '#fde047',
      secondaryColor: '#c084fc',
      life: 0.9,
      maxLife: 0.9,
      kind: 'pillar',
    });

    const tag = isFirstClear ? '🌟 首通纪录！' : '✦ 通关奖励';
    this.bossBanner = {
      text: `🗼 无限魔塔第 ${floor} 层通关！${tag} +${msReward}魔石 +${nobGain}爵位值！`,
      color: '#fde047',
      until: this.now() + 5000,
    };
    this.pushChat(
      'boss',
      `【无限魔塔】成功通关第 ${floor} 层（${tag}）！获得 ${msReward} 魔石、${goldReward} 金币、+${nobGain} 爵位值、${bonusItems.join('、')}！`
    );
    this.towerClearRecap = {
      floor,
      isFirst: isFirstClear,
      rewards: `+${msReward} 魔石 · +${goldReward} 金币 · +${nobGain} 爵位值 · ${bonusItems.join('、')}`,
      recap: this.buildRecap(),
    };
    this.saveGame();
    this.emitUiSnapshot(true);
  }

  // ==================== NOBILITY DONATION SYSTEM (爵位捐献) ====================

  public grantNobilityScore(points: number, announce = true) {
    if (points <= 0) return;
    const prevRank = this.hero.nobilityRank || 0;
    this.hero.nobilityScore = (this.hero.nobilityScore || 0) + points;
    this.recalcHeroStats();
    const newTier = getNobilityTierByScore(this.hero.nobilityScore);
    if (newTier.rank > prevRank) {
      sound.playEvolutionSuccess();
      sound.vibrate([12, 20, 16]);
      this.slashes.push({
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 145,
        color: newTier.color,
        secondaryColor: '#fef08a',
        life: 0.95,
        maxLife: 0.95,
        kind: 'pillar',
      });
      this.bossBanner = {
        text: `👑 爵位晋升！荣膺【${newTier.title}】战力+${newTier.bpBonus} · 极品爆率+${newTier.dropBonusPct}%！`,
        color: newTier.color,
        until: this.now() + 5200,
      };
      this.pushChat(
        'system',
        `【帝国敕封】恭喜勇士晋升为【${newTier.title}】！永久战力 +${newTier.bpBonus}、极品爆率 +${newTier.dropBonusPct}%！`
      );
    } else if (announce) {
      this.pushChat('system', `【爵位捐献】获得 +${points} 帝国爵位值（当前累计 ${this.hero.nobilityScore}）！`);
    }
  }

  public donateForNobility(currency: 'gold' | 'ms'): { ok: boolean; message: string } {
    const maxTier = NOBILITY_TIERS[NOBILITY_TIERS.length - 1];
    if ((this.hero.nobilityScore || 0) >= maxTier.scoreRequired) {
      return { ok: false, message: `你已加冕最高爵位【${maxTier.title}】，俯瞰亚特大陆！` };
    }
    if (currency === 'gold') {
      const cost = 10000;
      if (this.hero.gold < cost) {
        sound.playError();
        return { ok: false, message: `金币不足！单次金币捐献需要 ${cost.toLocaleString()} 金币` };
      }
      this.hero.gold -= cost;
      const beforeRank = this.hero.nobilityRank;
      this.grantNobilityScore(120, true);
      sound.playFuse();
      this.saveGame();
      this.emitUiSnapshot(true);
      return {
        ok: true,
        message:
          this.hero.nobilityRank > beforeRank
            ? `👑 捐献成功并晋升为【${this.hero.nobilityTitle}】！`
            : `捐献 10,000 金币成功！爵位值 +120（当前 ${this.hero.nobilityScore}）`,
      };
    }

    const msCost = 100;
    if (this.hero.magicStones < msCost) {
      sound.playError();
      return { ok: false, message: `魔石不足！单次魔石捐献需要 ${msCost} 魔石` };
    }
    this.hero.magicStones -= msCost;
    const beforeRank = this.hero.nobilityRank;
    this.grantNobilityScore(180, true);
    sound.playFuse();
    this.saveGame();
    this.emitUiSnapshot(true);
    return {
      ok: true,
      message:
        this.hero.nobilityRank > beforeRank
          ? `👑 魔石捐献荣膺【${this.hero.nobilityTitle}】！`
          : `捐献 100 魔石成功！爵位值 +180（当前 ${this.hero.nobilityScore}）`,
    };
  }

  public startInvasion() {
    let run = (this.stages.treeheart ??= newStage());
    if (run.invasion) return false;
    if (run.defeated.length === count('treeheart', run)) {
      this.progress.runs[0] = { ...emptyRun(), difficulty: this.progress.runs[0].difficulty };
      run = this.stages.treeheart = newStage(true);
      this.initBossTrackers();
    }
    run.invasion = true;
    this.enterMap('treeheart', 480, 780, true, true);
    this.pushChat('boss', '深渊入侵！四名精英已在树心城外现身，击杀必掉装备。');
    return true;
  }

  private spawnMonster(templateId: string, x: number, y: number): MonsterEntity {
    const tpl = MONSTER_TEMPLATES[templateId];
    const entity: MonsterEntity = {
      id: `mob_${this.idCounter++}`,
      templateId: tpl.id,
      name: tpl.name,
      level: tpl.level,
      battlePower: tpl.battlePower,
      x,
      y,
      spawnX: x,
      spawnY: y,
      hp: tpl.maxHp,
      maxHp: tpl.maxHp,
      atk: tpl.atk,
      def: tpl.def,
      speed: tpl.speed,
      attackRange: tpl.attackRange,
      aggroRange: tpl.aggroRange,
      expReward: tpl.expReward,
      goldReward: tpl.goldReward,
      radius: tpl.radius,
      isBoss: tpl.isBoss,
      bossTier: tpl.bossTier,
      stagger: tpl.isBoss ? 0 : undefined,
      maxStagger: tpl.isBoss ? 100 : undefined,
      color: tpl.color,
      accentColor: tpl.accentColor,
      shape: tpl.shape,
      facing: Math.random() * Math.PI * 2,
      attackCd: 0,
      specialCd: tpl.isBoss ? 3.5 : 99,
      hurtFlash: 0,
      kbX: 0,
      kbY: 0,
      animPhase: Math.random() * 10,
      aiState: 'idle',
      wanderTargetX: x,
      wanderTargetY: y,
      wanderTimer: 1 + Math.random() * 2.5,
    };
    this.resolvePropCollisions(entity, entity.radius * 0.65);
    entity.spawnX = entity.x;
    entity.spawnY = entity.y;
    entity.wanderTargetX = entity.x;
    entity.wanderTargetY = entity.y;
    if (!entity.isBoss && this.mapId !== 'tower' && Math.random() < .09) makeElite(entity);
    this.monsters.push(entity);
    return entity;
  }

  // ==================== COLLISION RESOLUTION (圆滑绕柱风筝!) ====================

  public resolvePropCollisions(pos: { x: number; y: number }, entityRadius: number) {
    const mapDef = MAPS[this.mapId];
    for (const prop of this.navigation.nearby(pos)) {
      const baseR = PROP_COLLISION_RADIUS[prop.kind] || 0;
      if (baseR <= 0) continue;
      const r = baseR * prop.scale + entityRadius;
      const dx = pos.x - prop.x;
      const dy = pos.y - prop.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < r) {
        const push = r - dist;
        pos.x += (dx / dist) * push;
        pos.y += (dy / dist) * push;
      }
    }
    pos.x = Math.max(40, Math.min(mapDef.width - 40, pos.x));
    pos.y = Math.max(40, Math.min(mapDef.height - 40, pos.y));
  }

  // ==================== INPUT, DASH, TARGET LOCK, MOUNT ====================

  public handleWorldClick(worldX: number, worldY: number, isRightClick = false) {
    sound.unlock();
    const mapDef = MAPS[this.mapId];

    for (const npc of mapDef.npcs) {
      if (Math.hypot(worldX - npc.x, worldY - npc.y) <= 55) {
        this.onNpcInteract?.(npc);
        return;
      }
    }

    for (const portal of mapDef.portals) {
      const hitCore = Math.hypot(worldX - portal.x, worldY - portal.y) <= 65;
      const hitSignpost =
        Math.abs(worldX - portal.x) <= 78 &&
        worldY >= portal.y - 182 &&
        worldY <= portal.y + 40;
      if (hitCore || hitSignpost) {
        this.comboQueue = [];
        this.holdingAttack = false;
        this.selectedTargetId = null;
        this.hero.targetX = portal.x;
        this.hero.targetY = portal.y;
        return;
      }
    }

    for (const inter of this.worldInteractables) {
      if (!inter.used && Math.hypot(worldX - inter.x, worldY - inter.y) <= 44) {
        if (Math.hypot(this.hero.x - inter.x, this.hero.y - inter.y) <= 88) {
          this.activateInteractable(inter);
          return;
        }
        this.hero.targetX = inter.x;
        this.hero.targetY = inter.y;
        return;
      }
    }

    for (const loot of this.groundLoot) {
      if (Math.hypot(worldX - loot.x, worldY - loot.y) <= 38) {
        if (Math.hypot(this.hero.x - loot.x, this.hero.y - loot.y) <= 130) {
          this.pickupLoot(loot);
          return;
        }
        this.hero.targetX = loot.x;
        this.hero.targetY = loot.y;
        return;
      }
    }

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (Math.hypot(worldX - m.x, worldY - m.y) <= m.radius + 26) {
        this.selectedTargetId = m.id;
        if (isRightClick) {
          this.castSkill(0);
        } else {
          this.hero.targetX = m.x;
          this.hero.targetY = m.y;
        }
        this.emitUiSnapshot(true);
        return;
      }
    }

    // Click an AI Rival Adventurer: greet in Cronus or start a thrilling 1v1 Duel in wild maps!
    for (const r of this.rivals) {
      if (r.respawnAt > 0) continue;
      if (Math.hypot(worldX - r.x, worldY - r.y) <= 44) {
        if (mapDef.isSafeZone) {
          this.addSpeechBubble(r.x, r.y - 135, `${r.name}：兄弟战力不错，一起去抢世界 BOSS 吗？`, '#fde68a', 3.0);
        } else {
          if (!r.hostile) {
            r.hostile = true;
            sound.playBossWarning();
            this.addSpeechBubble(r.x, r.y - 135, `${r.name}：好胆！敢向我拔剑？接招吧！`, '#f43f5e', 3.2);
            this.bossBanner = {
              text: `⚔ 野外切磋开启！击败【${r.name}】(战力${r.battlePower}) 赢取悬赏魔石与灵魂晶石！`,
              color: '#f43f5e',
              until: this.now() + 4000,
            };
            this.pushChat('combat', `【野外切磋】你向【${r.name}】发起了挑战！`);
          }
          this.markCombat();
          const { damage, isCrit } = this.calcHeroDamage(1.1, null);
          this.damageHostileRivals(r.x, r.y, 120, damage, isCrit);
          this.hero.targetX = r.x;
          this.hero.targetY = r.y;
        }
        this.emitUiSnapshot(true);
        return;
      }
    }

    this.selectedTargetId = null;
    this.hero.targetX = Math.max(40, Math.min(mapDef.width - 40, worldX));
    this.hero.targetY = Math.max(40, Math.min(mapDef.height - 40, worldY));
    this.spawnClickMarker(this.hero.targetX, this.hero.targetY);
  }

  private spawnClickMarker(x: number, y: number) {
    this.slashes.push({
      x,
      y,
      angle: 0,
      radius: 26,
      color: '#fbbf24',
      secondaryColor: '#fef08a',
      life: 0.28,
      maxLife: 0.28,
      kind: 'ring',
    });
  }

  public setJoystick(dx: number, dy: number) {
    const mag = Math.hypot(dx, dy);
    if (mag < 0.14) {
      this.joystickX = 0;
      this.joystickY = 0;
    } else {
      const clamped = Math.min(1, mag);
      this.joystickX = (dx / mag) * clamped;
      this.joystickY = (dy / mag) * clamped;
    }
  }

  public setHoldingAttack(active: boolean) {
    this.holdingAttack = active;
    if (active) {
      sound.unlock();
      this.triggerBasicAttack();
    }
  }

  public performDash(): boolean {
    sound.unlock();
    const now = this.now();
    if (now < this.hero.dashCdUntil) return false;

    const wasInDanger = this.telegraphs.some((tg) => this.isPointInsideTelegraph(this.hero.x, this.hero.y, tg));
    const dirX = Math.hypot(this.joystickX, this.joystickY) > 0.15 ? this.joystickX : Math.cos(this.hero.facing);
    const dirY = Math.hypot(this.joystickX, this.joystickY) > 0.15 ? this.joystickY : Math.sin(this.hero.facing);
    const len = Math.max(0.001, Math.hypot(dirX, dirY));
    const nx = dirX / len;
    const ny = dirY / len;

    const startX = this.hero.x;
    const startY = this.hero.y;
    const dashDist = 155;
    this.hero.dashAnimTimer = 0.24;

    for (let i = 0; i < 4; i++) {
      this.afterimages.push({
        x: startX + nx * (dashDist * (i / 4)),
        y: startY + ny * (dashDist * (i / 4)),
        facing: Math.atan2(ny, nx),
        color: '#38bdf8',
        life: 0.34 - i * 0.04,
        maxLife: 0.34,
      });
    }

    this.hero.x += nx * dashDist;
    this.hero.y += ny * dashDist;
    this.resolvePropCollisions(this.hero, 18);
    this.hero.facing = Math.atan2(ny, nx);
    this.hero.targetX = null;
    this.hero.targetY = null;
    const uniques = getActiveUniques(this.hero.equipment);
    const dashCdMs = uniques.phantom_stride
      ? Math.round(2200 * (uniques.phantom_stride.divine ? 0.55 : 0.65))
      : 2200;
    this.hero.dashCdUntil = now + dashCdMs;
    this.hero.invincibleUntil = now + 300;
    sound.playDash();

    if (uniques.phantom_stride && !MAPS[this.mapId].isSafeZone) {
      const mult = uniques.phantom_stride.divine ? 2.2 : 1.6;
      const baseAtk = this.hero.classId === 'mage' || this.hero.classId === 'necromancer'
        ? this.hero.totalMatk : this.hero.totalPatk;
      const blastDmg = Math.max(20, Math.round(baseAtk * mult));
      this.slashes.push({
        x: startX,
        y: startY,
        angle: 0,
        radius: 135,
        color: '#38bdf8',
        secondaryColor: '#c084fc',
        life: 0.45,
        maxLife: 0.45,
        kind: 'frost_ring',
      });
      this.spawnBurstParticles(startX, startY - 12, '#38bdf8', 22, 185);
      let hitAny = false;
      for (const m of [...this.monsters]) {
        if (Math.hypot(m.x - startX, m.y - startY) <= 135 + m.radius) {
          this.applyDamageToMonster(m, blastDmg, true, false, false, false, true, true, '幻影疾风残影');
          hitAny = true;
        }
      }
      if (hitAny) {
        sound.playUniqueProc('burst');
        this.addFloatingText(startX, startY - 68, '💨 幻影残影爆!', '#38bdf8', 15, true);
      }
    }

    const nowSafe = !this.telegraphs.some((tg) => this.isPointInsideTelegraph(this.hero.x, this.hero.y, tg));
    if (wasInDanger && nowSafe) {
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + 12);
      this.addFloatingText(this.hero.x, this.hero.y - 84, '✦ 极限闪避! XP+12%', '#38bdf8', 17, true);
    }

    this.emitUiSnapshot(true);
    return true;
  }

  public cycleTarget() {
    sound.unlock();
    if (this.monsters.length === 0) return;

    // Prioritize Bosses first, then sort by distance!
    const sorted = [...this.monsters].sort((a, b) => {
      if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
      return (
        Math.hypot(a.x - this.hero.x, a.y - this.hero.y) -
        Math.hypot(b.x - this.hero.x, b.y - this.hero.y)
      );
    });

    const currIdx = sorted.findIndex((m) => m.id === this.selectedTargetId);
    const next = sorted[(currIdx + 1) % sorted.length];
    if (next) {
      this.selectedTargetId = next.id;
      this.addFloatingText(
        next.x,
        next.y - next.radius - 28,
        next.isBoss ? '🎯 锁定BOSS' : '🎯 锁定目标',
        '#fbbf24',
        13
      );
      this.emitUiSnapshot(true);
    }
  }

  public getEligibleMountPet(): Eudemon | null {
    return (
      this.eudemons.find((p) => {
        if (p.isDead || this.journal.mission?.pet === p.id) return false;
        const sp = EUDEMON_SPECIES[p.speciesId];
        return Boolean(sp?.isMountable || p.stars >= 10);
      }) || null
    );
  }

  public toggleMount(): string | null {
    sound.unlock();
    if (this.hero.mountedPetId) {
      this.hero.mountedPetId = null;
      this.addFloatingText(this.hero.x, this.hero.y - 72, '已下马步行', '#cbd5e1', 13);
      this.emitUiSnapshot(true);
      return null;
    }
    const mountPet = this.getEligibleMountPet();
    if (!mountPet) {
      sound.playError();
      this.addFloatingText(this.hero.x, this.hero.y - 72, '需拥有10★幻兽或龙/年兽坐骑', '#fbbf24', 13);
      return '需要拥有任意 10★ 幻兽或魅影冥龙 / 奇迹之龙 / 烈焰年兽才可骑乘！';
    }
    this.hero.mountedPetId = mountPet.id;
    sound.playFuse();
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 82,
      color: EUDEMON_SPECIES[mountPet.speciesId]?.primaryColor || '#fbbf24',
      secondaryColor: '#fde047',
      life: 0.45,
      maxLife: 0.45,
      kind: 'ring',
    });
    this.addFloatingText(this.hero.x, this.hero.y - 84, `🐎 骑乘【${mountPet.name}】移速+38%`, '#fde047', 15, true);
    this.pushChat('eudemon', `已骑乘圣兽【${mountPet.name}】，风驰电掣移速提升 38%！`);
    this.emitUiSnapshot(true);
    return null;
  }

  public triggerBasicAttack(): boolean {
    sound.unlock();
    if (MAPS[this.mapId].isSafeZone) return false;
    const classDef = HERO_CLASSES[this.hero.classId];
    let target = this.monsters.find((m) => m.id === this.selectedTargetId) || null;
    if (!target || Math.hypot(target.x - this.hero.x, target.y - this.hero.y) > 420) {
      target = this.findNearestMonster(this.hero.x, this.hero.y, 420);
      if (target) this.selectedTargetId = target.id;
    }
    if (!target) {
      if (this.hero.attackCd <= 0) {
        this.hero.attackCd = 0.42;
        const basicKind: HeroActionKind =
          this.hero.classId === 'mage' || this.hero.classId === 'necromancer'
            ? 'cast'
            : this.hero.classId === 'archer' || this.hero.classId === 'gunner'
            ? 'shoot'
            : 'slash';
        this.triggerHeroAction(basicKind, 0.3);
        if (this.hero.classId === 'archer') {
          sound.playArrowShot(false);
          this.slashes.push({
            x: this.hero.x,
            y: this.hero.y,
            tx: this.hero.x + Math.cos(this.hero.facing) * 220,
            ty: this.hero.y + Math.sin(this.hero.facing) * 220,
            angle: this.hero.facing,
            radius: 36,
            color: '#34d399',
            secondaryColor: '#a7f3d0',
            life: 0.22,
            maxLife: 0.22,
            kind: 'bolt',
          });
        } else if (this.hero.classId === 'gunner') {
          sound.playGunshot(false);
          this.slashes.push({
            x: this.hero.x,
            y: this.hero.y,
            tx: this.hero.x + Math.cos(this.hero.facing) * 210,
            ty: this.hero.y + Math.sin(this.hero.facing) * 210,
            angle: this.hero.facing,
            radius: 38,
            color: '#fb923c',
            secondaryColor: '#a855f7',
            life: 0.2,
            maxLife: 0.2,
            kind: 'bolt',
          });
        } else {
          sound.playSlash(false);
          this.slashes.push({
            x: this.hero.x,
            y: this.hero.y,
            angle: this.hero.facing,
            radius: 75,
            color: classDef.accentColor,
            secondaryColor: '#ffffff',
            life: 0.2,
            maxLife: 0.2,
            kind: this.hero.classId === 'vampire' ? 'claw' : 'arc',
          });
        }
      }
      return false;
    }

    const dist = Math.hypot(target.x - this.hero.x, target.y - this.hero.y);
    const stopDist = classDef.attackRange + target.radius - 8;
    if (dist <= stopDist) {
      this.hero.facing = Math.atan2(target.y - this.hero.y, target.x - this.hero.x);
      if (this.hero.attackCd <= 0) {
        this.performBasicAttack(target);
        return true;
      }
    } else if (this.joystickX === 0 && this.joystickY === 0) {
      this.hero.targetX = target.x;
      this.hero.targetY = target.y;
    }
    return false;
  }

  public toggleAutoBattle() {
    if (this.trial?.finished || this.stage?.left === 0 || (this.mapId === 'tower' && this.towerFloorCleared)) return;
    this.autoBattle = !this.autoBattle;
    if (this.autoBattle && MAPS[this.mapId].isSafeZone) {
      this.pushChat('system', '提示：当前位于卡诺萨安全区，前往野外地图后自动战斗将自动寻怪、躲圈、放技能并拾取宝石！');
    } else {
      this.pushChat('system', this.autoBattle ? '已开启【自动猎魔挂机】（自动寻怪/放技能/拾取/喝药）' : '已关闭自动猎魔挂机');
    }
    this.emitUiSnapshot(true);
  }

  public pickupAllNearbyLoot(radius = 240) {
    let count = 0;
    for (let i = this.groundLoot.length - 1; i >= 0; i--) {
      const l = this.groundLoot[i];
      if (Math.hypot(l.x - this.hero.x, l.y - this.hero.y) <= radius) {
        this.pickupLoot(l);
        count++;
      }
    }
    if (count > 0) this.emitUiSnapshot(true);
  }

  // ==================== QUEST SYSTEM (主线 / 爵位引导任务链!) ====================

  public getActiveQuestSnapshot(): ActiveQuestSnapshot | null {
    const claimed = new Set(this.hero.claimedQuestIds || []);
    const nextQuest = QUEST_CHAIN.find((q) => !claimed.has(q.id));
    if (!nextQuest) return null;

    const maxSoul = Math.max(0, ...Object.values(this.hero.equipment).map((e) => e.soulLevel));
    const maxStars = this.eudemons.reduce((max, p) => Math.max(max, p.stars), 0);
    const slain = new Set(this.hero.slainBossIds || []);

    let completed = false;
    let progressText = '';

    switch (nextQuest.id) {
      case 'q_hatch1':
        completed = (this.hero.hatchedCount || 0) >= 1;
        progressText = `${Math.min(1, this.hero.hatchedCount || 0)}/1`;
        break;
      case 'q_evolve1':
        completed = (this.hero.evolvedCount || 0) >= 1;
        progressText = `${Math.min(1, this.hero.evolvedCount || 0)}/1`;
        break;
      case 'q_kill5':
        completed = this.hero.kills >= 5;
        progressText = `${Math.min(5, this.hero.kills)}/5`;
        break;
      case 'q_boss_pumpkin':
        completed = slain.has('boss_pumpkin');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_soul6':
        completed = maxSoul >= 6;
        progressText = `+${maxSoul}/+6`;
        break;
      case 'q_boss_spider':
        completed = slain.has('boss_spider');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_pet10':
        completed = maxStars >= 10;
        progressText = `${maxStars.toFixed(1)}★/10★`;
        break;
      case 'q_boss_barlog':
        completed = slain.has('boss_barlog');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_ice':
        completed = slain.has('boss_ice_dragon');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_emperor':
        completed = slain.has('boss_demon_emperor');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_ignis':
        completed = slain.has('boss_ignis');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_frostqueen':
        completed = slain.has('boss_frostqueen');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_dracula':
        completed = slain.has('boss_dracula');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_lucifer':
        completed = slain.has('boss_lucifer');
        progressText = completed ? '已击杀' : '0/1';
        break;
      case 'q_boss_chaos':
        completed = slain.has('boss_chaos');
        progressText = completed ? '已击杀' : '0/1';
        break;
    }

    return { def: nextQuest, progressText, completed };
  }

  public claimActiveQuest(): boolean {
    const active = this.getActiveQuestSnapshot();
    if (!active || !active.completed) return false;

    this.hero.claimedQuestIds = [...this.hero.claimedQuestIds, active.def.id];
    this.hero.magicStones += active.def.rewardMs;
    const itemNames: string[] = [`${active.def.rewardMs} 魔石`];
    active.def.rewardItems?.forEach((ri) => {
      this.addItemToBag(ri.itemId, ri.count);
      itemNames.push(`${ITEM_CATALOG[ri.itemId]?.name || ri.itemId}×${ri.count}`);
    });

    sound.playEvolutionSuccess();
    this.addFloatingText(this.hero.x, this.hero.y - 96, `✦ 任务达成! +${active.def.rewardMs}魔石`, '#fde047', 18, true);
    this.pushChat('system', `【主线完成】《${active.def.title}》领奖成功！获得 ${itemNames.join('、')}！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return true;
  }

  // ==================== SKILLS & COMBAT ====================

  private triggerHeroAction(kind: HeroActionKind, duration: number, afterimageColor?: string) {
    this.hero.attackAnimKind = kind;
    this.hero.attackAnimDuration = duration;
    this.hero.attackAnimTimer = duration;
    this.hero.attackAnimCombo = ((this.hero.attackAnimCombo || 0) + 1) % 3;
    if (afterimageColor) {
      this.afterimages.push({
        x: this.hero.x,
        y: this.hero.y,
        facing: this.hero.facing,
        color: afterimageColor,
        life: Math.min(0.32, duration * 0.65),
        maxLife: Math.min(0.32, duration * 0.65),
      });
    }
  }

  private getSkillActionPose(skill: SkillDef): { kind: HeroActionKind; duration: number } {
    if (skill.isXp) return { kind: 'xp', duration: 0.68 };
    switch (skill.visual) {
      case 'whirlwind':
        return { kind: 'spin', duration: 0.56 };
      case 'flying_slash':
        return { kind: 'combo', duration: 0.34 };
      case 'blood_dash':
        return { kind: 'slash', duration: 0.38 };
      case 'blood_storm':
      case 'blood_cycle':
        return { kind: 'cast', duration: 0.46 };
      case 'arrow_snipe':
      case 'gun_cannon':
        return { kind: 'heavy_shot', duration: 0.48 };
      case 'arrow_volley':
      case 'gun_buckshot':
        return { kind: 'shoot', duration: 0.34 };
      case 'fireball':
      case 'firestorm':
      case 'thunder':
      case 'arrow_rain':
      case 'gun_grenade':
      case 'necro_summon':
      case 'corpse_blast':
      case 'soul_scythe':
        return { kind: 'cast', duration: 0.46 };
      default:
        return { kind: 'slash', duration: 0.42 };
    }
  }

  public castSkill(skillIndex: number, angle?: number): boolean {
    if (this.death||this.trial?.finished) return false;
    sound.unlock();
    const classDef = HERO_CLASSES[this.hero.classId];
    const base = classDef.skills[skillIndex];
    if (!base) return false;
    const chained=this.comboUntil>this.worldTime && this.lastSkill!==skillIndex;
    const skill={...base,damageMult:base.damageMult*(1+.08*this.progress.levels[skillIndex]+(chained?.12:0))};

    if (MAPS[this.mapId].isSafeZone) {
      this.addFloatingText(this.hero.x, this.hero.y - 68, '安全区禁止动武', '#fbbf24', 14);
      return false;
    }

    const now = this.now();
    const cdEnd = this.hero.skillCds[skill.id] || 0;
    if (now < cdEnd) return false;

    if (skill.isXp) {
      if (this.hero.xpEnergy < 100) {
        this.addFloatingText(this.hero.x, this.hero.y - 68, 'XP 怒气尚未蓄满!', '#fbbf24', 14);
        sound.playError();
        return false;
      }
    } else if (this.hero.mp < skill.mpCost) {
      this.addFloatingText(this.hero.x, this.hero.y - 68, '魔力不足 (按E喝蓝)', '#60a5fa', 14);
      sound.playError();
      return false;
    }

    let target = this.monsters.find((m) => m.id === this.selectedTargetId) || null;
    if (!target || Math.hypot(target.x - this.hero.x, target.y - this.hero.y) > skill.range + 160) {
      target = this.findNearestMonster(this.hero.x, this.hero.y, skill.range + 120);
      if (target) this.selectedTargetId = target.id;
    }

    if (angle !== undefined && !skill.isXp) {
      this.hero.facing = angle;
      target = this.monsters.filter(m => {
        const dx = m.x - this.hero.x, dy = m.y - this.hero.y;
        return Math.hypot(dx,dy) <= skill.range + m.radius && Math.cos(Math.atan2(dy,dx) - angle) > .88;
      }).sort((a,b) => Math.hypot(a.x-this.hero.x,a.y-this.hero.y) - Math.hypot(b.x-this.hero.x,b.y-this.hero.y))[0] ?? null;
      this.selectedTargetId = target?.id ?? null;
    }
    if (!target && skill.visual === 'flying_slash') {
      this.addFloatingText(this.hero.x, this.hero.y - 64, '方向内没有可连击的目标', '#fde047');
      return false;
    }
    const needsTargetRange = !skill.isXp && skill.visual !== 'necro_summon' && skill.visual !== 'corpse_blast';
    if (needsTargetRange && target && Math.hypot(target.x - this.hero.x, target.y - this.hero.y) > skill.range + target.radius) {
      this.hero.targetX = target.x;
      this.hero.targetY = target.y;
      return false;
    }

    const isXpActive = now < this.hero.xpActiveUntil;
    const agility = this.journal.talents[2];
    const cdMult = (isXpActive ? .65 : 1) * (1 - agility * .04 - (agility === 5 ? .05 : 0) - this.build.cd/100) *
      (this.hero.classId==='mage'||this.hero.classId==='necromancer'?.89:1);

    this.markCombat(now);
    this.lastSkill=skillIndex;this.comboUntil=this.worldTime+2;
    if(chained)this.addFloatingText(this.hero.x,this.hero.y-95,'连携 +12%','#ffc965');
    const rune=this.progress.runes[skillIndex];
    if(rune){
      const source=skill.isXp?this.hero:target;
      if(source)for(const m of this.monsters) {
        if(m===target||Math.hypot(m.x-source.x,m.y-source.y)<skill.aoeRadius+m.radius)
          inflict(m,rune,this.worldTime,Math.max(this.hero.totalPatk,this.hero.totalMatk));
      }
    }
    const uniques = getActiveUniques(this.hero.equipment);
    this.currentSkillTag = skill.name;
    try {
      if (skill.isXp) {
        this.hero.xpEnergy = 0;
        const xpExtraMs = uniques.xp_overdrive ? (uniques.xp_overdrive.divine ? 5000 : 3000) : 0;
        this.xpDurationMs = 12000 + xpExtraMs;
        this.hero.xpActiveUntil = now + this.xpDurationMs;
        this.triggerHeroAction('xp', 0.68, skill.color);
        this.recalcHeroStats();
        sound.playXpAwaken();
        sound.vibrate([12, 24, 18]);
        this.screenShake = 3.6;
        this.screenFlashColor = skill.color;
        this.screenFlashAlpha = 0.28;
        this.addFloatingText(this.hero.x, this.hero.y - 90, `★ ${skill.name} ★`, skill.color, 24, true);
        this.pushChat('combat', `【XP觉醒】${this.hero.name} 释放了毁天灭地的【${skill.name}】！`);
        executeXpUltimate.call(this, skill);
      } else {
        this.hero.mp = Math.max(0, this.hero.mp - skill.mpCost);
        const pose = this.getSkillActionPose(skill);
        this.triggerHeroAction(pose.kind, pose.duration, pose.kind === 'slash' || pose.kind === 'spin' || pose.kind === 'heavy_shot' ? skill.color : undefined);
        executeRegularSkill.call(this, skill, target, angle !== undefined);
        if (uniques.arcane_surge && now >= (this.uniqueCds.arcane_surge || 0)) {
          this.arcaneSurgeUntil = now + 4000;
          this.uniqueCds.arcane_surge = now + (uniques.arcane_surge.divine ? 3800 : 5500);
          this.addFloatingText(this.hero.x, this.hero.y - 76, '✨ 秘法涌动 · 下击必暴', '#60a5fa', 13);
        }
      }
    } finally {
      this.currentSkillTag = null;
    }

    this.hero.skillCds[skill.id] = now + skill.cooldown * 1000 * cdMult;
    this.emitUiSnapshot(true);
    return true;
  }

  private processComboQueue(now: number) {
    while (this.comboQueue.length > 0 && this.comboQueue[0].executeAt <= now) {
      const step = this.comboQueue.shift()!;
      const target =
        this.monsters.find((m) => m.id === step.targetId) ||
        this.findNearestMonster(this.hero.x, this.hero.y, 260);
      if (!target) continue;

      this.afterimages.push({
        x: this.hero.x,
        y: this.hero.y,
        facing: this.hero.facing,
        color: step.skill.color,
        life: 0.42,
        maxLife: 0.42,
      });

      const angle = (step.hitIdx * Math.PI * 2) / step.skill.hits + 0.4;
      const offsetDist = target.radius + 32;
      this.hero.x = target.x + Math.cos(angle) * offsetDist;
      this.hero.y = target.y + Math.sin(angle) * offsetDist;
      this.resolvePropCollisions(this.hero, 18);
      this.hero.facing = Math.atan2(target.y - this.hero.y, target.x - this.hero.x);
      this.triggerHeroAction('combo', 0.34);
      this.hero.targetX = null;
      this.hero.targetY = null;

      const isFinal = step.hitIdx === step.skill.hits - 1;
      sound.playSlash(isFinal);
      if (isFinal) {
        this.screenShake = Math.max(this.screenShake, 2.2);
        this.hitstopTimer = 0.018;
      }

      this.slashes.push({
        x: target.x,
        y: target.y,
        angle: this.hero.facing + (step.hitIdx % 2 === 0 ? 0.5 : -0.5),
        radius: isFinal ? 132 : 92,
        color: step.skill.color,
        secondaryColor: step.skill.secondaryColor,
        life: isFinal ? 0.36 : 0.26,
        maxLife: isFinal ? 0.36 : 0.26,
        kind: isFinal ? 'cross_slash' : 'arc',
      });
      this.spawnBurstParticles(target.x, target.y, step.skill.color, isFinal ? 20 : 10, 150);

      const finalMult = isFinal ? step.skill.damageMult * 1.65 : step.skill.damageMult;
      const { damage, isCrit } = this.calcHeroDamage(finalMult, target, 0.22);
      const actualDamage = this.applyDamageToMonster(target, damage, isCrit, false, false, false, false, false, step.skill.name);

      if (this.hero.classId === 'vampire') {
        this.lifeSteal(Math.round(actualDamage * (0.14 + (this.hero.skillMastery || 0) * 0.02)));
      }
    }
  }

  private getComboBonuses(): { dmgMult: number; critBonus: number; pct: number } {
    const c = this.hero.comboCount || 0;
    if (c >= 100) return { dmgMult: 1.35, critBonus: 0.15, pct: 35 };
    if (c >= 50) return { dmgMult: 1.25, critBonus: 0.08, pct: 25 };
    if (c >= 25) return { dmgMult: 1.16, critBonus: 0.04, pct: 16 };
    if (c >= 10) return { dmgMult: 1.08, critBonus: 0, pct: 8 };
    return { dmgMult: 1.0, critBonus: 0, pct: 0 };
  }

  public calcHeroDamage(
    skillMult: number,
    target: MonsterEntity | null,
    extraCritChance = 0
  ): { damage: number; isCrit: boolean; suppressed: boolean; dominating: boolean } {
    const baseAtk =
      this.hero.classId === 'mage' || this.hero.classId === 'necromancer'
        ? this.hero.totalMatk
        : this.hero.totalPatk;
    const def = target ? target.def*(1-this.build.pierce/100) : 10;

    const bpDiff = target ? this.hero.battlePower - target.battlePower : 0;
    let bpMult = 1.0;
    let suppressed = false;
    let dominating = false;

    if (bpDiff >= 10) {
      bpMult = 1 + Math.min(1.4, bpDiff * 0.022);
      dominating = true;
    } else if (bpDiff <= -12) {
      bpMult = Math.max(0.28, 1 + bpDiff * 0.014);
      suppressed = true;
    }

    const uniques = getActiveUniques(this.hero.equipment);
    const combo = this.getComboBonuses();
    let uniqueDmgMult = 1.0;
    let uniqueCritBonus = 0;

    if (uniques.blood_frenzy) {
      const threshold = uniques.blood_frenzy.divine ? 10 : 15;
      if ((this.hero.comboCount || 0) >= threshold) {
        uniqueCritBonus += uniques.blood_frenzy.divine ? 0.18 : 0.14;
        uniqueDmgMult *= uniques.blood_frenzy.divine ? 1.18 : 1.12;
      }
    }
    if (uniques.executioner_edge && target && target.maxHp > 0) {
      const hpRatio = target.hp / target.maxHp;
      const line = uniques.executioner_edge.divine ? 0.42 : 0.35;
      if (hpRatio <= line) {
        uniqueDmgMult *= uniques.executioner_edge.divine ? 1.52 : 1.38;
      }
    }

    const now = this.now();
    if (now < this.shrineFuryUntil) {
      uniqueDmgMult *= 1.28;
      uniqueCritBonus += 0.18;
    }
    const surgeActive = Boolean(uniques.arcane_surge && now < this.arcaneSurgeUntil);
    if (surgeActive) {
      this.arcaneSurgeUntil = 0;
      this.recapStats.uniqueProcs += 1;
    }

    const critChance = Math.min(
      0.92,
      0.16 +
        (this.hero.classId === 'archer' ? 0.08 : 0) +
        extraCritChance +
        combo.critBonus +
        uniqueCritBonus +
        (this.affixStats.critPct + this.resonanceCritPct) / 100 +
        (dominating ? 0.12 : 0)
    );
    const isCrit = surgeActive || Math.random() < critChance;
    const critMult = isCrit
      ? 1.75 + (surgeActive ? (uniques.arcane_surge?.divine ? 0.28 : 0.18) : 0)
      : 1.0;
    const variance = 0.92 + Math.random() * 0.16;

    const raw = Math.max(baseAtk * 0.25, baseAtk - def * 0.45);
    const damage = Math.max(
      8,
      Math.round(raw * skillMult * bpMult * combo.dmgMult * uniqueDmgMult * critMult * variance * (this.run?.event===1?1.08:1))
    );
    return { damage, isCrit, suppressed, dominating };
  }

  public damageMonstersInRadius(
    cx: number,
    cy: number,
    radius: number,
    skillMult: number,
    extraCrit = 0,
    fromPet = false
  ): number {
    let total = 0;
    const list = [...this.monsters];
    for (const m of list) {
      if (Math.hypot(m.x - cx, m.y - cy) <= radius + m.radius) {
        const { damage, isCrit, suppressed } = this.calcHeroDamage(skillMult, m, extraCrit);
        total += this.applyDamageToMonster(m, damage, isCrit, false, suppressed, fromPet);
      }
    }
    const rivalHit = this.calcHeroDamage(skillMult, null, extraCrit);
    this.damageHostileRivals(cx, cy, radius, rivalHit.damage, rivalHit.isCrit);
    return total;
  }

  public applyDamageToMonster(
    monster: MonsterEntity,
    damage: number,
    isCrit: boolean,
    fromXp = false,
    suppressed = false,
    fromPet = false,
    isMagic?: boolean,
    fromUnique = false,
    skillTagOverride?: string
  ) {
    if (monster.hp <= 0 || !this.monsters.includes(monster)) return 0;
    const uniques = getActiveUniques(this.hero.equipment);
    if (fromPet) {
      const petResBonus = uniques.pet_resonance ? (uniques.pet_resonance.divine ? 42 : 28) : 0;
      damage = Math.round(damage * (1 + (this.build.petDamage + petResBonus) / 100));
    }
    if(monster.ward){
      const absorbed=Math.min(monster.ward,damage);
      monster.ward-=absorbed; damage-=absorbed;
      this.addFloatingText(monster.x,monster.y-70,'护盾 -'+absorbed,'#7dd3fc');
      if(!damage)return 0;
    }
    const hitNow = this.now();
    const bossBroken = Boolean(monster.isBoss && monster.brokenUntil && hitNow < monster.brokenUntil);
    if (bossBroken) {
      damage = Math.round(damage * 1.35);
    }
    const dealt = Math.min(monster.hp, damage);
    this.meter.hit(monster, dealt, fromPet, this.worldTime);
    monster.hp -= dealt;
    monster.heroDamage = (monster.heroDamage ?? 0) + dealt;
    monster.hurtFlash = 0.16;
    monster.aiState = 'chase';

    // Record detailed combat breakdown for stage/boss clear recap!
    const activeTag = skillTagOverride ?? this.currentSkillTag;
    if (fromUnique) {
      this.recapStats.uniqueDamage += dealt;
      this.recapStats.uniqueProcs += 1;
    } else if (fromXp) {
      this.recapStats.xpDamage += dealt;
    } else if (fromPet) {
      this.recapStats.petDamage += dealt;
    } else if (activeTag) {
      this.recapStats.skillDamage += dealt;
      this.recapStats.bySkill[activeTag] = (this.recapStats.bySkill[activeTag] || 0) + dealt;
    } else {
      this.recapStats.basicDamage += dealt;
    }
    if (!fromPet && !fromUnique) {
      this.recapStats.hits += 1;
      if (isCrit) this.recapStats.crits += 1;
    }
    if (dealt > this.recapStats.maxSingleHit) {
      this.recapStats.maxSingleHit = dealt;
      this.recapStats.maxSingleHitLabel = fromUnique
        ? activeTag || '神器特效'
        : fromXp
        ? activeTag || 'XP奥义'
        : fromPet
        ? this.hero.classId === 'necromancer' ? '亡灵/幻兽' : '出征幻兽'
        : activeTag || '普通攻击';
    }

    const magicHit = isMagic ?? ((this.hero.classId === 'mage' || this.hero.classId === 'necromancer') && !fromPet);

    // Crisp impact sparks
    this.spawnBurstParticles(
      monster.x,
      monster.y - 12,
      isCrit ? '#fde047' : magicHit ? '#38bdf8' : '#fb923c',
      isCrit ? 11 : fromPet ? 3 : 5,
      isCrit ? 155 : 95
    );

    // Crisp knockback on non-boss monsters (moderate so mobs can still trade hits clearly)
    if (!monster.isBoss) {
      const ang = Math.atan2(monster.y - this.hero.y, monster.x - this.hero.x);
      const kbForce = isCrit ? 96 : 52;
      monster.kbX = Math.cos(ang) * kbForce;
      monster.kbY = Math.sin(ang) * kbForce;
    }
    if (isCrit && !fromPet) {
      sound.playCritSparkle();
    }

    // Hero Combo Counter + Boss Ownership Tracking + Goblin Gold Spill + Affix Lifesteal!
    if (monster.isTreasureGoblin && Math.random() < 0.45) {
      const spill = 35 + Math.floor(Math.random() * 65);
      this.hero.gold += spill;
      if(this.run)this.run.gold+=spill;
      this.addFloatingText(monster.x, monster.y - 45, `+${spill} 金币`, '#fde047', 12);
    }
    if (!fromPet) {
      this.markCombat();
      this.hero.comboCount = (this.hero.comboCount || 0) + 1;
      this.hero.comboTimer = 4.2;
      if (this.hero.comboCount > (this.hero.maxCombo || 0)) {
        this.hero.maxCombo = this.hero.comboCount;
      }
      if (this.affixStats.lifestealPct > 0 && this.hero.hp < this.hero.maxHp) {
        const leech = Math.max(2, Math.round((dealt * this.affixStats.lifestealPct) / 100));
        this.lifeSteal(leech);
      }
    }

    // Boss Stagger / Break bar progression (interrupts active telegraphs & grants 2.6s +35% vulnerability!)
    if (
      monster.isBoss &&
      monster.hp > 0 &&
      monster.maxStagger &&
      !bossBroken &&
      (!monster.breakImmuneUntil || hitNow >= monster.breakImmuneUntil)
    ) {
      const chip =
        (fromXp ? 24 : activeTag ? 14 : fromPet ? 4 : 6) *
        (isCrit ? 1.5 : 1) *
        (1 + this.build.pierce / 100);
      monster.stagger = Math.min(monster.maxStagger, (monster.stagger || 0) + chip);
      if (monster.stagger >= monster.maxStagger) {
        monster.stagger = 0;
        monster.brokenUntil = hitNow + 2600;
        monster.breakImmuneUntil = hitNow + 8600;
        this.telegraphs = this.telegraphs.filter((tg) => tg.bossId !== monster.id);
        sound.playBossBreak();
        this.screenShake = Math.max(this.screenShake, 4.5);
        this.slashes.push({
          x: monster.x,
          y: monster.y,
          angle: 0,
          radius: monster.radius + 78,
          color: '#fde047',
          secondaryColor: '#ffffff',
          life: 0.62,
          maxLife: 0.62,
          kind: 'shatter',
        });
        this.spawnBurstParticles(monster.x, monster.y - 20, '#fde047', 28, 220);
        this.addFloatingText(monster.x, monster.y - monster.radius - 46, '💥 韧性击破 · 易伤+35%!', '#fde047', 20, true);
        this.pushChat('boss', `【韧性破防】打断了【${monster.name}】的蓄力架势，2.6 秒内承受伤害 +35%！`);
      }
    }

    // World BOSS Rage Phase 2 at <= 40% HP!
    if (monster.isBoss && !monster.enraged && monster.hp > 0 && monster.hp <= monster.maxHp * 0.4) {
      this.triggerBossRage(monster);
    }

    if (!fromXp && this.now() >= this.hero.xpActiveUntil) {
      const xpMult = uniques.xp_overdrive ? (uniques.xp_overdrive.divine ? 1.65 : 1.45) : 1.0;
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + (fromPet ? 1.4 : 4.2) * xpMult);
    }

    const txt = fromUnique ? `✦ ${damage}` : isCrit ? `暴击 ${damage}!` : `${damage}`;
    const color = fromUnique
      ? '#c084fc'
      : fromXp
      ? '#fde047'
      : fromPet
      ? '#38bdf8'
      : isCrit
      ? '#fbbf24'
      : suppressed
      ? '#94a3b8'
      : '#ffffff';
    this.addFloatingText(
      monster.x + (Math.random() - 0.5) * 28,
      monster.y - monster.radius - 16,
      txt,
      color,
      isCrit || fromXp ? 20 : fromUnique ? 17 : 15,
      isCrit || fromXp || fromUnique
    );

    if (suppressed && Math.random() < 0.35) {
      this.addFloatingText(monster.x, monster.y - monster.radius - 38, '战力压制!', '#f87171', 13);
    }

    const mx = monster.x;
    const my = monster.y;
    const killed = monster.hp <= 0;
    if (killed) {
      this.handleMonsterDeath(monster);
    }

    // Trigger Legendary/Mythic On-Hit Unique Passives (guarded by !fromUnique to prevent infinite loops!)
    if (!fromPet && !fromUnique) {
      const now = this.now();
      const baseAtk =
        this.hero.classId === 'mage' || this.hero.classId === 'necromancer'
          ? this.hero.totalMatk
          : this.hero.totalPatk;

      // 1. 雷神之怒: Crit releases 2~3 chain lightning jumps!
      if (isCrit && uniques.chain_thunder && now >= (this.uniqueCds.chain_thunder || 0)) {
        this.uniqueCds.chain_thunder = now + 1800;
        const maxJumps = uniques.chain_thunder.divine ? 3 : 2;
        const boltDmg = Math.max(18, Math.round(baseAtk * (uniques.chain_thunder.divine ? 0.88 : 0.65)));
        const hitSet = new Set<string>([monster.id]);
        let cx = mx;
        let cy = my;
        let jumped = 0;
        for (let j = 0; j < maxJumps; j++) {
          let nextMob: MonsterEntity | null = null;
          let bestD = 230;
          for (const cand of this.monsters) {
            if (cand.hp <= 0 || hitSet.has(cand.id)) continue;
            const d = Math.hypot(cand.x - cx, cand.y - cy);
            if (d < bestD) {
              bestD = d;
              nextMob = cand;
            }
          }
          if (!nextMob) break;
          hitSet.add(nextMob.id);
          this.slashes.push({
            x: cx,
            y: cy,
            tx: nextMob.x,
            ty: nextMob.y,
            angle: 0,
            radius: 30,
            color: '#38bdf8',
            secondaryColor: '#fde047',
            life: 0.36,
            maxLife: 0.36,
            kind: 'chain_lightning',
          });
          this.applyDamageToMonster(nextMob, boltDmg, false, false, false, false, true, true, '雷神之怒');
          cx = nextMob.x;
          cy = nextMob.y;
          jumped++;
        }
        if (jumped > 0) sound.playUniqueProc('lightning');
      }

      // 2. 回响魔核链: Skill Crit detonates astral echo nova!
      if (isCrit && (activeTag || fromXp) && uniques.crit_echo && now >= (this.uniqueCds.crit_echo || 0)) {
        this.uniqueCds.crit_echo = now + 1600;
        const echoR = uniques.crit_echo.divine ? 140 : 115;
        const echoDmg = Math.max(18, Math.round(baseAtk * (uniques.crit_echo.divine ? 0.88 : 0.62)));
        this.slashes.push({
          x: mx,
          y: my,
          angle: 0,
          radius: echoR,
          color: '#c084fc',
          secondaryColor: '#fde047',
          life: 0.42,
          maxLife: 0.42,
          kind: 'soul_ring',
        });
        sound.playUniqueProc('burst');
        for (const m of [...this.monsters]) {
          if (Math.hypot(m.x - mx, m.y - my) <= echoR + m.radius) {
            this.applyDamageToMonster(m, echoDmg, false, false, false, false, true, true, '回响魔核');
          }
        }
      }

      // 3. 踏焰冲锋靴: First hit after running >= 0.6s triggers blazing shockwave!
      if (this.warpathReady && uniques.warpath_momentum && now >= (this.uniqueCds.warpath_momentum || 0)) {
        this.warpathReady = false;
        this.warpathMoveTime = 0;
        this.uniqueCds.warpath_momentum = now + 2500;
        const waveDmg = Math.max(18, Math.round(baseAtk * (uniques.warpath_momentum.divine ? 1.1 : 0.75)));
        this.slashes.push({
          x: mx,
          y: my,
          angle: 0,
          radius: 125,
          color: '#f97316',
          secondaryColor: '#fde047',
          life: 0.4,
          maxLife: 0.4,
          kind: 'ring',
        });
        sound.playUniqueProc('burst');
        for (const m of [...this.monsters]) {
          if (Math.hypot(m.x - mx, m.y - my) <= 125 + m.radius) {
            this.applyDamageToMonster(m, waveDmg, false, false, false, false, false, true, '踏焰冲击');
          }
        }
      }
    }
    return dealt;
  }

  // ==================== BOSS RAGE PHASE 2 & TELEGRAPHED SPECIAL SKILLS! ====================

  private triggerBossRage(boss: MonsterEntity) {
    boss.enraged = true;
    if(this.run?.difficulty>0 || this.trial?.id===4) {
      boss.ward=Math.round(boss.maxHp*.08);
      for(const dx of [-95,95]){
        const add=this.spawnMonster('shadow_wraith',boss.x+dx,boss.y);
        add.summoned=true; add.name='召唤 · 幽魂'; add.aiState='chase';
        add.hp=add.maxHp=Math.round(boss.maxHp*.04);add.atk=Math.round(boss.atk*.45);
      }
      this.pushChat('boss',boss.name+' 进入狂暴，获得护盾并召唤两只幽魂！');
    }
    boss.speed = Math.round(boss.speed * 1.24);
    boss.atk = Math.round(boss.atk * 1.22);
    boss.specialCd = Math.min(boss.specialCd, 1.1);

    sound.playBossSpawn();
    sound.vibrate([14, 24, 18]);
    this.screenShake = Math.max(this.screenShake, 6.5);
    this.screenFlashColor = '#dc2626';
    this.screenFlashAlpha = Math.max(this.screenFlashAlpha, 0.28);

    this.slashes.push({
      x: boss.x,
      y: boss.y,
      angle: 0,
      radius: 170,
      color: '#ef4444',
      secondaryColor: '#fde047',
      life: 0.75,
      maxLife: 0.75,
      kind: 'ring',
    });
    this.spawnBurstParticles(boss.x, boss.y, '#ef4444', 42, 260);
    this.addSpeechBubble(boss.x, boss.y - 175, '🔥 狂暴二阶段觉醒！准备承受毁灭吧！', '#ef4444', 3.2);
    this.bossBanner = {
      text: `🔥 【狂暴二阶段】${boss.name} 血脉暴走！攻速移速提升、连环大招来袭！`,
      color: '#ef4444',
      until: this.now() + 4200,
    };
    this.pushChat('boss', `【BOSS狂暴】${boss.name} 血量跌破 40%，进入狂暴二阶段！请善用闪避躲避连环红圈！`);
  }

  private grantBossWard(boss: MonsterEntity, pct: number, color: string, label: string) {
    const shield = Math.round(boss.maxHp * pct);
    boss.ward = Math.max(boss.ward || 0, shield);
    this.addFloatingText(boss.x, boss.y - 110, `🛡 ${label} +${shield}`, color, 15, true);
    this.slashes.push({
      x: boss.x,
      y: boss.y,
      angle: 0,
      radius: boss.radius + 54,
      color,
      secondaryColor: '#ffffff',
      life: 0.52,
      maxLife: 0.52,
      kind: 'rune_circle',
    });
  }

  private blinkBossNearHero(boss: MonsterEntity, flankDist: number, color: string, vfxKind: SlashEffect['kind']) {
    const mapDef = MAPS[this.mapId];
    const oldX = boss.x;
    const oldY = boss.y;
    const sideAng = this.hero.facing + Math.PI + (Math.random() - 0.5) * 1.1;
    const tx = Math.max(90, Math.min(mapDef.width - 90, this.hero.x + Math.cos(sideAng) * flankDist));
    const ty = Math.max(90, Math.min(mapDef.height - 90, this.hero.y + Math.sin(sideAng) * flankDist));

    this.slashes.push({
      x: oldX,
      y: oldY,
      tx,
      ty,
      angle: Math.atan2(ty - oldY, tx - oldX),
      radius: 90,
      color,
      secondaryColor: '#ffffff',
      life: 0.4,
      maxLife: 0.4,
      kind: 'bolt',
    });
    this.spawnBurstParticles(oldX, oldY - 30, color, 18, 180);

    boss.x = tx;
    boss.y = ty;
    this.resolvePropCollisions(boss, boss.radius * 0.65);
    boss.facing = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x);

    this.slashes.push({
      x: boss.x,
      y: boss.y,
      angle: 0,
      radius: 120,
      color,
      secondaryColor: '#fde047',
      life: 0.48,
      maxLife: 0.48,
      kind: vfxKind,
    });
    this.spawnBurstParticles(boss.x, boss.y - 30, color, 22, 200);
  }

  private summonBossMinions(boss: MonsterEntity, templateId: string, count: number, name: string) {
    const activeSummons = this.monsters.filter((m) => m.summoned).length;
    const spawnNum = Math.min(count, Math.max(0, 2 - activeSummons));
    for (let i = 0; i < spawnNum; i++) {
      const a = (i * Math.PI) + Math.random() * 0.8;
      const add = this.spawnMonster(templateId, boss.x + Math.cos(a) * 95, boss.y + Math.sin(a) * 75);
      add.summoned = true;
      add.name = name;
      add.aiState = 'chase';
      add.hp = add.maxHp = Math.round(boss.maxHp * 0.045);
      add.atk = Math.round(boss.atk * 0.42);
      add.expReward = 0;
      add.goldReward = 0;
      this.spawnBurstParticles(add.x, add.y - 24, boss.accentColor || '#c084fc', 16, 150);
    }
  }

  private castBossTelegraph(boss: MonsterEntity) {
    const mapDef = MAPS[this.mapId];
    const step = (boss.bossSkillStep ?? 0) % 3;
    boss.bossSkillStep = step + 1;

    let ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x);
    sound.playBossWarning();

    const raged = Boolean(boss.enraged);
    const rageMult = raged ? 1.15 : 1.0;
    const durMult = raged ? 0.9 : 1.0;
    const clampX = (x: number) => Math.max(80, Math.min(mapDef.width - 80, x));
    const clampY = (y: number) => Math.max(80, Math.min(mapDef.height - 80, y));

    const pushTg = (spec: Omit<BossTelegraph, 'id' | 'elapsed' | 'attackerBp' | 'bossId'>) => {
      this.telegraphs.push({
        id: this.idCounter++,
        elapsed: 0,
        attackerBp: boss.battlePower,
        bossId: boss.id,
        ...spec,
        x: clampX(spec.x),
        y: clampY(spec.y),
      });
    };

    const shout = (text: string, color = raged ? '#ef4444' : boss.accentColor) => {
      this.addSpeechBubble(boss.x, boss.y - 165, text, color, 2.7);
    };

    switch (boss.templateId) {
      case 'boss_pumpkin': {
        if (step === 0) {
          shout(raged ? '狂暴南瓜地狱连环爆裂！' : '桀桀桀…尝尝南瓜连环爆裂！');
          const count = raged ? 3 : 2;
          for (let i = 0; i < count; i++) {
            pushTg({
              kind: 'circle',
              x: i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 260,
              y: i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 210,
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
              x: this.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 185),
              y: this.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 145),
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
            x: this.hero.x,
            y: this.hero.y,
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
          this.grantBossWard(boss, raged ? 0.12 : 0.08, '#c084fc', '白骨护盾');
          this.summonBossMinions(boss, 'shadow_wraith', raged ? 2 : 1, '招魂 · 幽魂');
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
              x: i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 380,
              y: i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 280,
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
          this.grantBossWard(boss, raged ? 0.12 : 0.08, '#38bdf8', '冰晶龙鳞盾');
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
              x: i === 0 ? this.hero.x : this.hero.x + (Math.random() - 0.5) * 320,
              y: i === 0 ? this.hero.y : this.hero.y + (Math.random() - 0.5) * 240,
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
              x: i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 410,
              y: i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 300,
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
          this.blinkBossNearHero(boss, 130, '#f43f5e', 'blood_cross');
          ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x);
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
          this.grantBossWard(boss, raged ? 0.13 : 0.09, '#7dd3fc', '永冻冰甲');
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
              x: i === 0 ? this.hero.x : this.hero.x + (Math.random() - 0.5) * 330,
              y: i === 0 ? this.hero.y : this.hero.y + (Math.random() - 0.5) * 240,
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
              x: this.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 220),
              y: this.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 180),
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
          this.blinkBossNearHero(boss, 115, '#e11d48', 'blood_moon');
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
            x: this.hero.x,
            y: this.hero.y,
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
              x: i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 420,
              y: i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 300,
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
          this.grantBossWard(boss, raged ? 0.13 : 0.09, '#fde047', '炽天圣盾');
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
              x: i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 440,
              y: i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 320,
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
          this.grantBossWard(boss, raged ? 0.12 : 0.08, '#fde047', '创世神盾');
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
          this.blinkBossNearHero(boss, 145, '#fde047', 'orbital_laser');
          ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x);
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
            x: this.hero.x,
            y: this.hero.y,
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
          x: this.hero.x,
          y: this.hero.y,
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
  }

  private isPointInsideTelegraph(px: number, py: number, tg: BossTelegraph): boolean {
    const dx = px - tg.x;
    const dy = py - tg.y;
    const dist = Math.hypot(dx, dy);

    if (tg.kind === 'circle') {
      return dist <= tg.radius;
    }
    if (tg.kind === 'donut') {
      const inner = tg.innerRadius ?? tg.radius * 0.42;
      return dist >= inner && dist <= tg.radius;
    }
    if (tg.kind === 'cone') {
      if (dist > tg.radius) return false;
      let diff = Math.atan2(dy, dx) - tg.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return Math.abs(diff) <= (tg.coneHalfAngle ?? 0.6);
    }
    // line rectangle
    const cos = Math.cos(-tg.angle);
    const sin = Math.sin(-tg.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return lx >= 0 && lx <= tg.radius && Math.abs(ly) <= (tg.width ?? 80) / 2;
  }

  private updateTelegraphs(dt: number) {
    const epoch = this.mapEpoch;
    const mapDef = MAPS[this.mapId];
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      if (this.mapEpoch !== epoch) return;
      const tg = this.telegraphs[i];
      if (!tg) continue;
      tg.elapsed += dt;

      // Active vortex / silk / singularity pull while charging!
      if (tg.pullStrength && tg.elapsed < tg.duration && this.now() >= this.hero.invincibleUntil) {
        const pdx = tg.x - this.hero.x;
        const pdy = tg.y - this.hero.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist > 28 && pdist <= tg.radius + 95) {
          const pullStep = tg.pullStrength * dt;
          this.hero.x = Math.max(55, Math.min(mapDef.width - 55, this.hero.x + (pdx / pdist) * pullStep));
          this.hero.y = Math.max(55, Math.min(mapDef.height - 55, this.hero.y + (pdy / pdist) * pullStep));
          this.resolvePropCollisions(this.hero, 18);
        }
      }

      if (tg.elapsed >= tg.duration) {
        this.telegraphs.splice(i, 1);

        const caster = tg.bossId ? this.monsters.find((m) => m.id === tg.bossId) : undefined;

        // Charge-slam dash along line telegraph!
        if (tg.chargeToEnd && caster && tg.kind === 'line') {
          const dashDist = Math.min(tg.radius * 0.88, 300);
          const nx = Math.max(80, Math.min(mapDef.width - 80, tg.x + Math.cos(tg.angle) * dashDist));
          const ny = Math.max(80, Math.min(mapDef.height - 80, tg.y + Math.sin(tg.angle) * dashDist));
          for (let stepIdx = 1; stepIdx <= 3; stepIdx++) {
            const frac = stepIdx / 4;
            this.spawnBurstParticles(
              tg.x + (nx - tg.x) * frac,
              tg.y + (ny - tg.y) * frac - 24,
              tg.color,
              10,
              150
            );
          }
          caster.x = nx;
          caster.y = ny;
          this.resolvePropCollisions(caster, caster.radius * 0.65);
          caster.facing = tg.angle;
        }

        // Detonate custom cinematic VFX!
        sound.playThunder();
        this.screenShake = Math.max(this.screenShake, 5.5);
        const vfxKind: SlashEffect['kind'] =
          tg.vfxKind ?? (tg.kind === 'circle' ? 'pillar' : tg.kind === 'donut' ? 'ring' : 'ring');
        const isLineBeam =
          tg.kind === 'line' &&
          (vfxKind === 'laser_beam' || vfxKind === 'beam' || vfxKind === 'bolt');

        if (isLineBeam) {
          this.slashes.push({
            x: tg.x,
            y: tg.y,
            tx: tg.x + Math.cos(tg.angle) * tg.radius,
            ty: tg.y + Math.sin(tg.angle) * tg.radius,
            angle: tg.angle,
            radius: tg.width ?? 90,
            color: tg.color,
            secondaryColor: tg.secondaryColor || '#fef08a',
            life: 0.56,
            maxLife: 0.56,
            kind: vfxKind,
          });
        } else {
          this.slashes.push({
            x: tg.kind === 'line' ? tg.x + Math.cos(tg.angle) * (tg.radius * 0.5) : tg.x,
            y: tg.kind === 'line' ? tg.y + Math.sin(tg.angle) * (tg.radius * 0.5) : tg.y,
            angle: tg.angle,
            radius: tg.kind === 'line' ? tg.radius * 0.5 : tg.radius,
            color: tg.color,
            secondaryColor: tg.secondaryColor || '#fef08a',
            life: 0.58,
            maxLife: 0.58,
            kind: vfxKind,
          });
        }
        this.spawnBurstParticles(tg.x, tg.y, tg.color, 30, 220);

        if (this.isPointInsideTelegraph(this.hero.x, this.hero.y, tg)) {
          if (this.now() < this.hero.invincibleUntil) {
            this.addFloatingText(this.hero.x, this.hero.y - 84, '✦ 无敌闪避!', '#38bdf8', 17, true);
          } else {
            const beforeHp = this.hero.hp;
            this.applyDamageToHero(tg.damage, tg.attackerBp, { isBoss: true, heavy: true, source: tg.label });
            if (this.mapEpoch !== epoch) return;

            // Optional knockback blast on impact
            if (tg.knockback && this.hero.hp > 0) {
              const kdx = this.hero.x - tg.x;
              const kdy = this.hero.y - tg.y;
              const kdist = Math.max(1, Math.hypot(kdx, kdy));
              const push = Math.min(85, tg.knockback * 0.42);
              this.hero.x = Math.max(55, Math.min(mapDef.width - 55, this.hero.x + (kdx / kdist) * push));
              this.hero.y = Math.max(55, Math.min(mapDef.height - 55, this.hero.y + (kdy / kdist) * push));
              this.resolvePropCollisions(this.hero, 18);
            }

            // Optional boss lifesteal drain beam on impact
            if (tg.lifestealPct && caster && caster.hp > 0 && this.hero.hp < beforeHp) {
              const heal = Math.round(caster.maxHp * tg.lifestealPct);
              caster.hp = Math.min(caster.maxHp, caster.hp + heal);
              this.addFloatingText(caster.x, caster.y - 115, `🩸 汲血 +${heal}`, '#fb7185', 15, true);
              this.slashes.push({
                x: this.hero.x,
                y: this.hero.y,
                tx: caster.x,
                ty: caster.y,
                angle: Math.atan2(caster.y - this.hero.y, caster.x - this.hero.x),
                radius: 40,
                color: '#f43f5e',
                secondaryColor: '#fda4af',
                life: 0.46,
                maxLife: 0.46,
                kind: 'drain_beam',
              });
            }
          }
        }
      }
    }
  }

  private handleMonsterDeath(monster: MonsterEntity) {
    const idx = this.monsters.findIndex((m) => m.id === monster.id);
    if (idx === -1) return;
    this.monsters.splice(idx, 1);
    if (this.selectedTargetId === monster.id) {
      this.selectedTargetId = null;
      this.hero.targetX = null;
      this.hero.targetY = null;
    }

    if(monster.summoned)return;
    if(monster.isBoss)this.monsters=this.monsters.filter(m=>!m.summoned);
    if(this.trial){
      if(this.monsters.length===0)this.endTrial(true);
      return;
    }
    const tpl = MONSTER_TEMPLATES[monster.templateId];
    if (isField(this.mapId) && monster.stageIndex !== undefined) {
      this.stages[this.mapId]!.defeated.push(monster.stageIndex);
      const boss = this.bossStates.get(monster.templateId);
      if (boss) boss.alive = false;
      if (!monster.heroDamage) {
        this.finishFieldKill(monster.isBoss);
        return;
      }
    }
    this.chain=this.worldTime-this.lastKill<5?this.chain+1:1;
    this.lastKill=this.worldTime;
    if(this.chain%5===0){
      const bonus=this.chain*20;
      this.hero.gold+=bonus;
      if(this.run)this.run.gold+=bonus;
      this.addFloatingText(this.hero.x,this.hero.y-100,this.chain+' 连杀 · 金币 +'+bonus,'#ffd66a',18,true);
    }
    this.hero.kills += 1;

    // Necromancer: leave glowing corpse node for Corpse Explosion chains!
    if (this.hero.classId === 'necromancer') {
      this.spawnCorpse(monster.x, monster.y, monster.isBoss);
    }

    // Legendary On-Kill Unique Passives (executioner_edge heal + soul_harvest MP & CD refund!)
    const killUniques = getActiveUniques(this.hero.equipment);
    if (killUniques.executioner_edge && this.hero.hp < this.hero.maxHp) {
      const healAmt = Math.round(this.hero.maxHp * 0.06);
      this.healHeroAndFused(healAmt);
      this.recapStats.uniqueProcs += 1;
    }
    if (killUniques.soul_harvest) {
      const mpPct = killUniques.soul_harvest.divine ? 0.16 : 0.12;
      const cdCutMs = killUniques.soul_harvest.divine ? 900 : 600;
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + Math.round(this.hero.maxMp * mpPct));
      const nowMs = this.now();
      for (const sk of HERO_CLASSES[this.hero.classId].skills) {
        if (!sk.isXp && (this.hero.skillCds[sk.id] || 0) > nowMs) {
          this.hero.skillCds[sk.id] = Math.max(nowMs, this.hero.skillCds[sk.id] - cdCutMs);
        }
      }
      this.recapStats.uniqueProcs += 1;
      sound.playUniqueProc('harvest');
    }

    if (this.now() >= this.hero.xpActiveUntil) {
      const xpMult = killUniques.xp_overdrive ? (killUniques.xp_overdrive.divine ? 1.65 : 1.45) : 1.0;
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + (monster.isBoss ? 40 : 10) * xpMult);
    }

    if(this.run)this.run.exp+=monster.expReward;
    this.grantHeroExp(monster.expReward, false);
    this.eudemons.forEach((pet) => {
      if ((pet.state === 'deployed' || pet.state === 'fused') && !pet.isDead) {
        const petLeveled = grantEudemonExp(pet, Math.round(monster.expReward * 1.15));
        if (petLeveled) {
          this.addFloatingText(
            pet.state === 'deployed' ? pet.x : this.hero.x,
            (pet.state === 'deployed' ? pet.y : this.hero.y) - 65,
            `${pet.name} Lv.${pet.level}!`,
            '#38bdf8',
            16,
            true
          );
          this.recalcHeroStats();
        }
      }
    });

    this.spawnBurstParticles(
      monster.x,
      monster.y,
      monster.isBoss ? '#fbbf24' : monster.color,
      monster.isBoss ? 65 : 18,
      monster.isBoss ? 300 : 135
    );

    if (monster.isTreasureGoblin) {
      this.hitstopTimer = 0.024;
      this.screenShake = 6.5;
      this.screenFlashColor = '#fde047';
      this.screenFlashAlpha = 0.3;
      sound.playGemDrop(true);
      sound.vibrate([12, 22, 18]);
      this.grantNobilityScore(55, false);

      const msJackpot = 180 + Math.floor(Math.random() * 140) + this.hero.level * 3;
      const now = this.now();
      const jackpotItems = [
        { itemId: 'ms', name: `${msJackpot} 魔石`, category: 'ms' as const, count: msJackpot, quality: 'divine' as const },
        { itemId: 'soul_stone', name: '灵魂晶石', category: 'gem' as const, count: 2, quality: 'elite' as const },
        { itemId: 'magic_soul_stone', name: '魔魂晶石', category: 'gem' as const, count: 3, quality: 'superior' as const },
        { itemId: 'lucky_clover', name: '幸运草', category: 'material' as const, count: 1, quality: 'superior' as const },
        ...(Math.random() < 0.65
          ? [{ itemId: 'egg_spirit_xo', name: '极品XO幻兽蛋', category: 'egg' as const, speciesId: 'spirit_xo', count: 1, quality: 'elite' as const }]
          : []),
        ...(Math.random() < 0.5
          ? [{ itemId: 'bp_gem', name: '高级战斗力宝石', category: 'gem' as const, count: 1, quality: 'divine' as const }]
          : []),
      ];
      const start = this.groundLoot.length;
      jackpotItems.forEach((d, i) => {
        const ang = (Math.PI * 2 * i) / jackpotItems.length;
        const dist = 42 + Math.random() * 75;
        this.groundLoot.push({
          id: `loot_${this.idCounter++}`,
          x: monster.x,
          y: monster.y,
          startX: monster.x,
          startY: monster.y,
          targetX: monster.x + Math.cos(ang) * dist,
          targetY: monster.y + Math.sin(ang) * dist,
          spawnTime: now,
          ...d,
        });
      });
      this.bossBanner = {
        text: `💰 截杀黄金宝藏地精大丰收！${msJackpot} 魔石与重宝已收取！`,
        color: '#fde047',
        until: now + 5000,
      };
      for(const drop of this.groundLoot.slice(start))this.pickupLoot(drop);
      this.saveGame();
      this.pushChat('loot', `【宝藏地精大捷】成功截杀【💰 黄金宝藏地精】，爆出 ${msJackpot} 魔石、灵魂晶石×2、魔魂晶石×3 与大量重宝！`);
      return;
    }

    if (this.mapId === 'tower') {
      if (monster.isBoss) {
        this.triggerBossKillSlowMo(monster);
      }
      this.spawnMonsterLoot(monster, tpl);
      if (this.monsters.length === 0 && !this.towerFloorCleared) {
        this.handleTowerFloorCleared();
      }
      return;
    }

    if (monster.isBoss) {
      this.hero.bossKills += 1;
      if (!this.hero.slainBossIds.includes(monster.templateId)) {
        this.hero.slainBossIds = [...this.hero.slainBossIds, monster.templateId];
      }
      const rivalDmg = monster.rivalDamage || 0;
      const heroDmg = monster.heroDamage || 0;
      const heroWonRace = rivalDmg === 0 || heroDmg >= rivalDmg;
      if (rivalDmg > 0 && heroWonRace) {
        if(this.run)this.run.items++;
        const bonusMs = 60 + Math.round(monster.battlePower * 0.35);
        this.hero.magicStones += bonusMs;
        if(this.run)this.run.stones+=bonusMs;
        this.addItemToBag('soul_stone', 1);
        this.pushChat(
          'boss',
          `【🏆 抢BOSS归属胜出】你压制了竞争对手【${monster.topRivalName || '宿敌'}】，独占归属权额外奖励 +${bonusMs} 魔石、灵魂晶石×1！`
        );
      } else if (rivalDmg > 0 && !heroWonRace) {
        this.pushChat(
          'boss',
          `【归属被抢】${monster.topRivalName || '竞争勇士'} 抢走了最高输出归属权，你获得了参与击杀奖励！下次用 XP 或幻兽协战技抢先爆发！`
        );
      }
      this.grantNobilityScore(45, false);
      this.triggerBossKillSlowMo(monster);

      const tierLabel =
        monster.bossTier === 'mythic'
          ? '神话BOSS'
          : monster.bossTier === 'elite'
          ? '精品BOSS'
          : monster.bossTier === 'superior'
          ? '上品BOSS'
          : '良品BOSS';
      this.pushChat(
        'boss',
        `【击杀捷报】勇士 ${this.hero.name} 击杀了 [${tierLabel}·${monster.name}]！战利品已自动收取！`
      );
      this.bossBanner = {
        text: `✦ 击杀 [${tierLabel}] ${monster.name} — 战利品已收取 ✦`,
        color: '#fbbf24',
        until: this.now() + 4500,
      };
      this.updateDynamicBgm();
    } else if (isField(this.mapId)) {
      const run = this.stages[this.mapId]!;
      if (!run.bonus && this.stage?.left && (Math.random() < 0.14 || run.defeated.length >= 8)) {
        run.bonus = true;
        this.spawnTreasureGoblin(monster.x, monster.y);
      }
    }

    this.spawnMonsterLoot(monster, tpl);
    this.finishFieldKill(monster.isBoss);
  }

  private settleStage(first: boolean) {
    const index = indexOfField(this.mapId),
      r = this.run,
      p = this.progress;
    const stars = rating(r, index, this.hero.hp / this.hero.maxHp);
    const best = p.stars[index];
    const newTier = !best[r.difficulty];
    best[r.difficulty] = Math.max(stars, best[r.difficulty]);
    let prize = '';
    if (first || newTier) {
      this.addItemToBag('gear_box', 1);
      this.addItemToBag('egg_spirit_xo', 1);
      r.items += 2;
      prize = '首通宝箱 · 神装秘匣、XO 蛋各一件';
    }
    if (stars === 3 && !p.relics.includes(index)) {
      p.relics.push(index);
      prize += '　获得遗物 · 永久战力 +2';
      this.recalcHeroStats();
    }
    if (p.relics.length >= 3 || r.event === 3) p.hidden = true;
    const gold = (r.event === 2 ? 1000 : 0) + (r.difficulty + 1) * 200 * (index + 1);
    this.hero.gold += gold;
    r.gold += gold;
    addScore(p, stars * 5 * (1 + r.difficulty));
    this.result = { ...r, map: MAPS[this.mapId].name, stars, first, prize, recap: this.buildRecap(r.seconds) };
  }

  private triggerBossKillSlowMo(boss: MonsterEntity) {
    this.hitstopTimer = 0.04;
    this.slowMoDuration = 1.35;
    this.slowMoTimer = 1.35;
    this.slowMoScale = 0.2;
    this.slowMoFocus = { x: boss.x, y: boss.y, name: boss.name };
    this.screenShake = 8.0;
    this.screenFlashColor = '#fde047';
    this.screenFlashAlpha = 0.38;
    this.slashes.push(
      {
        x: boss.x,
        y: boss.y,
        angle: 0,
        radius: 210,
        color: '#fde047',
        secondaryColor: '#f43f5e',
        life: 0.9,
        maxLife: 0.9,
        kind: 'ring',
      },
      {
        x: boss.x,
        y: boss.y,
        angle: 0,
        radius: 175,
        color: '#fbbf24',
        secondaryColor: '#ffffff',
        life: 0.78,
        maxLife: 0.78,
        kind: 'shatter',
      }
    );
    sound.playBossKillSlowMo();
    sound.vibrate([16, 26, 24]);
  }

  private finishFieldKill(forceSave = false) {
    let clearedNow = false;
    if (this.stage?.left === 0 && isField(this.mapId)) {
      clearedNow = true;
      const run = this.stages[this.mapId]!;
      const firstClear = !run.cleared;
      run.cleared = true;
      this.monsters = [];
      this.selectedTargetId = null;
      this.autoBattle = false;
      this.comboQueue = [];
      this.hero.targetX = this.hero.targetY = null;
      this.telegraphs = [];
      for (const loot of [...this.groundLoot]) if (this.allowsLoot(loot)) this.pickupLoot(loot);
      this.settleStage(firstClear);
      if (firstClear) {
        this.stageClearNotice = { mapId: this.mapId, total: this.stage.total, next: this.stage.next };
        this.pushChat('system', '本关首次清空！可前往下一关、回城，之后重进本图可随时再战。');
      } else {
        this.stageClearNotice = null;
        this.addFloatingText(this.hero.x, this.hero.y - 84, '✦ 本轮已清空 ✦', '#fde047', 16, true);
        this.pushChat('system', `【${MAPS[this.mapId].name}】本轮已清空，下次进入本图会自动刷新怪物。`);
      }
    }
    if(clearedNow)this.emitUiSnapshot(true);
    if (clearedNow || forceSave) {
      this.saveGame();
    } else {
      this.saveDirty = true;
    }
  }

  private spawnMonsterLoot(monster: MonsterEntity, tpl: (typeof MONSTER_TEMPLATES)[string]) {
    const now = this.now();
    const drops: Array<Omit<GroundLoot, 'id' | 'x' | 'y' | 'startX' | 'startY' | 'targetX' | 'targetY' | 'spawnTime'>> = [];

    drops.push({
      itemId: 'gold',
      name: `${monster.goldReward} 金币`,
      category: 'gold',
      count: monster.goldReward,
      quality: 'normal',
    });

    if (monster.isBoss) {
      const msAmt =
        monster.bossTier === 'mythic'
          ? 800
          : monster.templateId === 'boss_ice_dragon'
          ? 420
          : monster.bossTier === 'elite'
          ? 280
          : monster.templateId === 'boss_spider'
          ? 185
          : monster.bossTier === 'superior'
          ? 140
          : 75;
      drops.push({
        itemId: 'ms',
        name: `${msAmt} 魔石`,
        category: 'ms',
        count: msAmt,
        quality: 'divine',
      });
      drops.push({
        itemId: 'hp_potion',
        name: '生命药水',
        category: 'potion',
        count: 2,
        quality: 'good',
      });
    } else {
      if (monster.elite) {
        drops.push({
          itemId: 'hp_potion',
          name: '生命药水',
          category: 'potion',
          count: 1,
          quality: 'good',
        });
      }
      if (Math.random() < 0.22) {
        const msAmt = Math.round(8 + monster.level * 0.45);
        drops.push({
          itemId: 'ms',
          name: `${msAmt} 魔石`,
          category: 'ms',
          count: msAmt,
          quality: 'elite',
        });
      }
    }

    let droppedRare = false;
    let divineHighlightName: string | null = null;
    const dropRateMult = (1 + (this.nobilityDropBonus + this.affixStats.dropPct) / 100) * (eventId() % 3 === 1 ? 2 : 1);
    const equipment = rollGear(this.hero.classId, monster, dropRateMult*(1+(this.run?.difficulty??0)*.4));
    if (equipment) {
      drops.push({ itemId: 'equipment', category: 'equipment', equipment, count: 1,
        name: equipment.name, quality: equipment.quality });
      droppedRare = true;
    }
    tpl.lootTable.forEach((entry) => {
      if (Math.random() <= Math.min(1, entry.chance * dropRateMult)) {
        const meta = ITEM_CATALOG[entry.itemId];
        if (!meta) return;
        const min = entry.minCount ?? 1;
        const max = entry.maxCount ?? min;
        const count = min + Math.floor(Math.random() * (max - min + 1));

        const pieces = monster.isBoss ? count : 1;
        const perPiece = monster.isBoss ? 1 : count;
        for (let p = 0; p < pieces; p++) {
          drops.push({
            itemId: meta.itemId,
            name: meta.name,
            category: meta.category,
            speciesId: meta.speciesId,
            count: perPiece,
            quality: meta.quality,
          });
        }
        if (meta.quality === 'elite' || meta.quality === 'divine') droppedRare = true;
        if (
          meta.itemId === 'egg_nianshou' ||
          meta.itemId === 'egg_miracle_dragon' ||
          meta.itemId === 'skill_book'
        ) {
          divineHighlightName = meta.name;
        }
      }
    });

    if (divineHighlightName) {
      this.bossBanner = {
        text: `🌟 鸿运冲天！爆出绝世珍宝【${divineHighlightName}】！ 🌟`,
        color: '#fde047',
        until: now + 4800,
      };
    }

    let highestQIdx = -1;
    for (const d of drops) {
      const qi = QUALITY_ORDER.indexOf(d.quality);
      if (qi > highestQIdx) highestQIdx = qi;
    }
    if (highestQIdx >= 0 && !monster.isBoss && (droppedRare || drops.length > 1)) {
      sound.playLootDrop(QUALITY_ORDER[highestQIdx]);
    }

    const lootOffset=this.groundLoot.length;
    const scatterRadius = monster.isBoss ? 132 : 62;
    drops.forEach((d, idx) => {
      const angle = (Math.PI * 2 * idx) / Math.max(1, drops.length) + (Math.random() - 0.5) * 0.5;
      const dist = 28 + Math.random() * scatterRadius;
      const tx = monster.x + Math.cos(angle) * dist;
      const ty = monster.y + Math.sin(angle) * dist;
      this.groundLoot.push({
        id: `loot_${this.idCounter++}`,
        x: monster.x,
        y: monster.y,
        startX: monster.x,
        startY: monster.y,
        targetX: tx,
        targetY: ty,
        spawnTime: now,
        ...d,
      });
    });
    // Boss drops and new gear settle before the kill is committed, including on reload.
    for(const drop of this.groundLoot.slice(lootOffset)){
      if(monster.isBoss || drop.equipment && this.allowsLoot(drop))this.pickupLoot(drop);
    }
  }

  public pickupLoot(loot: GroundLoot) {
    const idx = this.groundLoot.findIndex((l) => l.id === loot.id);
    if (idx === -1) return;
    this.groundLoot.splice(idx, 1);

    sound.playPickup();
    if(this.run) {
      if(loot.category==='gold')this.run.gold+=loot.count;
      else if(loot.category==='ms')this.run.stones+=loot.count;
      else this.run.items+=loot.count;
    }
    if (loot.equipment) {
      if (this.journal.gear.length < 60) {
        this.journal.gear.push(loot.equipment);
        this.pushChat('loot', '新装备 · ' + loot.name + ' 已放入装备仓库');
      } else {
        this.progress.reserve.push(loot.equipment);
        this.pushChat('loot','仓库已满，'+loot.name+' 已转入临时仓库');
      }
    } else if (loot.category === 'gold') {
      this.hero.gold += loot.count;
      this.addFloatingText(this.hero.x, this.hero.y - 52, `+${loot.count} 金币`, '#fde047', 13);
    } else if (loot.category === 'ms') {
      this.hero.magicStones += loot.count;
      this.addFloatingText(this.hero.x, this.hero.y - 58, `+${loot.count} 魔石`, '#fbbf24', 15, true);
      this.pushChat('loot', `拾取了 【${loot.count} 魔石】！`);
    } else {
      this.addItemToBag(loot.itemId, loot.count);
      const qColor = QUALITY_META[loot.quality].color;
      this.addFloatingText(
        this.hero.x,
        this.hero.y - 62,
        `+${loot.count} ${loot.name}`,
        qColor,
        loot.quality === 'elite' || loot.quality === 'divine' ? 16 : 14,
        loot.quality === 'divine'
      );
      if (loot.quality !== 'normal' && loot.quality !== 'good') {
        this.pushChat('loot', `获得珍稀掉落：【${loot.name}】 ×${loot.count}`);
      }
    }
  }

  private grantHeroExp(amount: number, saveOnLevel = true) {
    this.hero.exp += amount;
    let leveled = false;
    while (this.hero.exp >= this.hero.maxExp && this.hero.level < 130) {
      this.hero.exp -= this.hero.maxExp;
      this.hero.level += 1;
      this.hero.maxExp = Math.round(260 * Math.pow(1.16, this.hero.level - 10));
      leveled = true;
    }
    if (leveled) {
      this.recalcHeroStats();
      if (!this.death && MAPS[this.mapId].isSafeZone) this.hero.hp = this.hero.maxHp;
      this.hero.mp = this.hero.maxMp;
      sound.playLevelUp();
      this.slashes.push({
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 130,
        color: '#fde047',
        secondaryColor: '#f59e0b',
        life: 0.9,
        maxLife: 0.9,
        kind: 'pillar',
      });
      this.addFloatingText(this.hero.x, this.hero.y - 95, `LEVEL UP! Lv.${this.hero.level}`, '#fde047', 22, true);
      this.pushChat('system', `恭喜升级！当前等级 Lv.${this.hero.level}，战斗力提升至 ${this.hero.battlePower}！`);
      if (saveOnLevel) this.saveGame();
    }
  }

  private applyDamageToHero(
    rawDamage: number,
    attackerBp: number,
    opts: { isBoss?: boolean; heavy?: boolean; source?: string } = {}
  ) {
    if (this.death || MAPS[this.mapId].isSafeZone || rawDamage <= 0 || this.now() < this.hero.invincibleUntil) return;
    this.markCombat();
    if(this.build.dodge>0 && Math.random()*100<this.build.dodge){
      this.addFloatingText(this.hero.x,this.hero.y-60,'闪避','#99f6e4');return;
    }
    let remaining = incomingDamage(this.hero, rawDamage, attackerBp);
    if(this.build.block>0 && Math.random()*100<this.build.block){
      remaining=Math.ceil(remaining*.55);
      this.addFloatingText(this.hero.x,this.hero.y-86,'格挡','#a5f3fc');
    }
    let shield = Math.floor(remaining * .35);

    this.hero.hurtFlash = 0.12;

    let absorbedAny = false;
    let shatteredAny = false;
    const fusedPets = this.eudemons.filter((p) => p.state === 'fused' && !p.isDead);
    for (let i = fusedPets.length - 1; i >= 0 && shield > 0; i--) {
      const pet = fusedPets[i];
      const absorbed = Math.min(Math.ceil(pet.hp), shield);
      shield -= absorbed;
      pet.hp -= absorbed;
      remaining -= absorbed;
      pet.hurtFlash = 0.18;
      absorbedAny = true;

      this.addFloatingText(
        this.hero.x + (Math.random() - 0.5) * 26,
        this.hero.y - 68,
        `合体抵挡 -${absorbed}`,
        '#38bdf8',
        13
      );

      if (pet.hp <= 0) {
        pet.hp = 0;
        pet.isDead = true;
        pet.state = 'rest';
        shatteredAny = true;
        this.recalcHeroStats();
        sound.playShieldShatter();
        this.slashes.push({
          x: this.hero.x,
          y: this.hero.y,
          angle: 0,
          radius: 95,
          color: '#38bdf8',
          secondaryColor: '#ffffff',
          life: 0.45,
          maxLife: 0.45,
          kind: 'shatter',
        });
        this.spawnBurstParticles(this.hero.x, this.hero.y, '#7dd3fc', 26, 200);
        this.pushChat('eudemon', `【护盾碎裂】合体幻兽 [${pet.name}] 替主人力竭阵亡，已自动解体！`);
        this.addFloatingText(this.hero.x, this.hero.y - 90, `💥 ${pet.name} 护盾碎裂!`, '#f87171', 16, true);
      }
    }

    if (absorbedAny && !shatteredAny) {
      this.spawnBurstParticles(this.hero.x, this.hero.y - 16, '#38bdf8', 7, 110);
    }

    if (this.heroWard > 0 && remaining > 0) {
      const wardAbsorb = Math.min(this.heroWard, remaining);
      this.heroWard = Math.max(0, this.heroWard - wardAbsorb);
      remaining -= wardAbsorb;
      this.addFloatingText(this.hero.x, this.hero.y - 78, `圣盾抵挡 -${Math.round(wardAbsorb)}`, '#fde047', 14, true);
    }

    if (remaining > 0) {
      this.recapStats.damageTaken += Math.min(remaining, Math.ceil(this.hero.hp));
      this.hits=[{at:this.worldTime,source:opts.source??'敌方攻击',damage:Math.min(remaining,Math.ceil(this.hero.hp))},...this.hits].slice(0,8);
      this.hero.hp = Math.max(0, this.hero.hp - remaining);
      const isHeavyHit = !!(opts.heavy || opts.isBoss || remaining >= this.hero.maxHp * 0.2);
      this.addFloatingText(this.hero.x + (Math.random() - 0.5) * 18, this.hero.y - 46, `-${remaining}`, '#ff4d4f', isHeavyHit ? 19 : 16, true);
      if (isHeavyHit) {
        this.screenShake = Math.max(this.screenShake, 3.0);
      }
      this.screenFlashColor = '#dc2626';
      this.screenFlashAlpha = Math.max(this.screenFlashAlpha, isHeavyHit ? 0.22 : 0.11);
      this.spawnBurstParticles(this.hero.x, this.hero.y - 20, '#ef4444', isHeavyHit ? 16 : 9, isHeavyHit ? 165 : 130);
      this.slashes.push({
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: isHeavyHit ? 64 : 44,
        color: '#ef4444',
        secondaryColor: '#fca5a5',
        life: 0.24,
        maxLife: 0.24,
        kind: 'ring',
      });
      if (this.hero.hp > 0) {
        sound.playSoftImpact(isHeavyHit);
        if (isHeavyHit) {
          sound.vibrate(16, 600);
        }
        const defUniques = getActiveUniques(this.hero.equipment);
        const now = this.now();
        // 不灭圣盾: Auto-shield + knockback when HP drops below 32%!
        if (
          defUniques.immortal_aegis &&
          this.hero.hp <= this.hero.maxHp * 0.32 &&
          now >= (this.uniqueCds.immortal_aegis || 0)
        ) {
          const divine = defUniques.immortal_aegis.divine;
          this.heroWard = Math.round(this.hero.maxHp * (divine ? 0.38 : 0.28));
          this.uniqueCds.immortal_aegis = now + (divine ? 18000 : 22000);
          this.recapStats.uniqueProcs += 1;
          sound.playUniqueProc('shield');
          this.slashes.push({
            x: this.hero.x,
            y: this.hero.y,
            angle: 0,
            radius: 145,
            color: '#fde047',
            secondaryColor: '#ffffff',
            life: 0.55,
            maxLife: 0.55,
            kind: 'soul_ring',
          });
          this.addFloatingText(this.hero.x, this.hero.y - 96, `🛡 不灭圣盾 +${this.heroWard}`, '#fde047', 17, true);
          for (const m of this.monsters) {
            const d = Math.hypot(m.x - this.hero.x, m.y - this.hero.y);
            if (!m.isBoss && d > 1 && d <= 165) {
              m.kbX += ((m.x - this.hero.x) / d) * 240;
              m.kbY += ((m.y - this.hero.y) / d) * 240;
            }
          }
        }
        // 荆棘灾焰甲: Fiery retaliation nova on taking hit!
        if (defUniques.thorn_nova && now >= (this.uniqueCds.thorn_nova || 0)) {
          const divine = defUniques.thorn_nova.divine;
          this.uniqueCds.thorn_nova = now + 3200;
          const thornBase = Math.max(this.hero.totalPatk, this.hero.totalMatk) + this.hero.totalPdef;
          const thornDmg = Math.max(22, Math.round(thornBase * (divine ? 1.7 : 1.25)));
          this.slashes.push({
            x: this.hero.x,
            y: this.hero.y,
            angle: 0,
            radius: 145,
            color: '#fb923c',
            secondaryColor: '#ef4444',
            life: 0.44,
            maxLife: 0.44,
            kind: 'ring',
          });
          sound.playUniqueProc('burst');
          for (const m of [...this.monsters]) {
            if (Math.hypot(m.x - this.hero.x, m.y - this.hero.y) <= 145 + m.radius) {
              this.applyDamageToMonster(m, thornDmg, divine, false, false, false, false, true, '荆棘灾焰甲');
            }
          }
        }
      }
    }

    if (this.hero.hp <= 0) {
      const source = opts.source ?? '敌方攻击';
      const fatalDamage = Math.ceil(remaining);
      const mapName = this.trial ? trials[this.trial.id] : this.mapId === 'tower' ? `无限魔塔 · 第 ${this.towerFloor} 层` : MAPS[this.mapId].name;
      const lines = HERO_DEATH_EPITAPHS[this.hero.classId];
      const epitaph = lines[(this.hero.kills + this.hero.level) % lines.length];
      if(this.run)this.run.falls++;
      if(this.trial){this.trial.finished=true;this.trial.message='挑战失败，回城后可再试';}
      this.death = { source, damage: fatalDamage, at: Date.now(), mapName, epitaph };
      this.mapEpoch++;
      this.autoBattle = false;
      this.comboQueue = [];
      this.keysDown.clear();
      this.setJoystick(0,0);
      this.holdingAttack = false;
      this.hero.targetX = this.hero.targetY = null;
      this.selectedTargetId = null;

      // Ceremonial fall SFX, camera shake, crimson veil flash & ascending soul embers
      sound.playHeroFall();
      sound.vibrate([45, 55, 110]);
      this.screenShake = 6;
      this.screenFlashColor = '#7f1d1d';
      this.screenFlashAlpha = 0.45;
      this.slashes.push(
        {
          x: this.hero.x,
          y: this.hero.y,
          angle: 0,
          radius: 135,
          color: '#dc2626',
          secondaryColor: '#fde047',
          life: 1.1,
          maxLife: 1.1,
          kind: 'ring',
        },
        {
          x: this.hero.x,
          y: this.hero.y,
          angle: 0,
          radius: 95,
          color: '#cbd5e1',
          secondaryColor: '#f43f5e',
          life: 1.25,
          maxLife: 1.25,
          kind: 'pillar',
        }
      );
      this.spawnBurstParticles(this.hero.x, this.hero.y - 18, '#dc2626', 22, 165);
      for (let i = 0; i < 20; i++) {
        this.particles.push({
          x: this.hero.x + (Math.random() - 0.5) * 44,
          y: this.hero.y + (Math.random() - 0.5) * 20,
          z: 8 + Math.random() * 24,
          vx: (Math.random() - 0.5) * 26,
          vy: -14 - Math.random() * 22,
          vz: 38 + Math.random() * 44,
          size: 2.4 + Math.random() * 2.6,
          color: i % 3 === 0 ? '#fde68a' : '#e2e8f0',
          alpha: 0.92,
          life: 1.1 + Math.random() * 0.9,
          maxLife: 2.0,
          glow: true,
        });
      }
      this.addFloatingText(this.hero.x, this.hero.y - 96, '† 英魂陨落 †', '#fca5a5', 22, true);
      this.pushChat(
        'combat',
        `【陨落碑铭】${this.hero.nobilityTitle}·${this.hero.name} 在【${mapName}】力战「${source}」不幸牺牲（致命一击 -${fatalDamage}）……`
      );
      this.saveGame();
      this.emitUiSnapshot(true);
    }
  }

  public revive(here: boolean) {
    if (!this.death || (here && (this.trial||this.hero.magicStones < 20))) return false;
    this.death = null;
    if (here) this.hero.magicStones -= 20;
    this.hero.hp = this.hero.maxHp;
    this.hero.mp = this.hero.maxMp;
    this.hero.invincibleUntil = this.now() + 3000;
    this.lastCombatAt = this.now();
    this.outOfCombatRegenCarry = 0;
    for (const p of this.eudemons) { p.isDead = false; p.hp = p.maxHp; }
    if (!here) this.enterMap('cronus', MAPS.cronus.spawnX, MAPS.cronus.spawnY + 95);

    const place = this.trial ? trials[this.trial.id] : this.mapId === 'tower' ? `无限魔塔 · 第 ${this.towerFloor} 层` : MAPS[this.mapId].name;
    sound.playRevive();
    sound.vibrate([16, 20, 28]);
    this.screenFlashColor = '#fde68a';
    this.screenFlashAlpha = 0.34;
    this.slashes.push(
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 145,
        color: '#fde047',
        secondaryColor: '#ffffff',
        life: 0.95,
        maxLife: 0.95,
        kind: 'pillar',
      },
      {
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 120,
        color: '#38bdf8',
        secondaryColor: '#fef08a',
        life: 0.75,
        maxLife: 0.75,
        kind: 'ring',
      }
    );
    this.spawnBurstParticles(this.hero.x, this.hero.y - 16, '#fde047', 34, 210);
    this.addFloatingText(this.hero.x, this.hero.y - 94, '✦ 圣光重生 · 3秒神佑 ✦', '#fde047', 19, true);
    this.pushChat('system', `【圣光重生】${this.hero.name} 重燃战魂，于【${place}】再度归来！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return true;
  }

  public lifeSteal(amount: number) {
    const value = this.leech.take(this.hero, amount, this.now());
    if (value > 0) this.healHeroAndFused(value);
  }

  public healHeroAndFused(amount: number) {
    if (this.death) return;
    const recovered = Math.min(this.hero.maxHp - this.hero.hp, amount);
    this.hero.hp += recovered;
    if (recovered > 0) this.recapStats.healed += recovered;
    this.eudemons.forEach((p) => {
      if ((p.state === 'fused' || p.state === 'deployed') && !p.isDead) {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(amount * 0.85));
      }
    });
    if (recovered > 0) this.addFloatingText(this.hero.x, this.hero.y - 56, `+${Math.round(recovered)}`, '#4ade80', 14);
  }

  // ==================== EUDEMON ACTIONS (出征 / 合体 / 批量孵化 / 幻化) ====================

  public getActiveEudemons(): Eudemon[] {
    return this.eudemons.filter((p) => p.state === 'deployed' || p.state === 'fused');
  }

  public deployEudemon(petId: string): string | null {
    const pet = this.eudemons.find((p) => p.id === petId);
    if (!pet) return '未找到该幻兽';
    if (this.journal.mission?.pet === petId) return '该幻兽正在远征';
    if (pet.isDead) return '幻兽已阵亡，请先使用圣泉露复活或回卡诺萨圣泉';

    if (pet.state === 'rest') {
      if (this.getActiveEudemons().length >= this.hero.maxDeployCount) {
        sound.playError();
        return `当前最多同时出征/合体 ${this.hero.maxDeployCount} 只幻兽（使用三宠契约卷轴可解锁 3 宠）`;
      }
    }

    pet.state = 'deployed';
    pet.x = this.hero.x + (Math.random() - 0.5) * 90;
    pet.y = this.hero.y + 45;
    this.recalcHeroStats();
    sound.playFuse();
    this.slashes.push({
      x: pet.x,
      y: pet.y,
      angle: 0,
      radius: 56,
      color: EUDEMON_SPECIES[pet.speciesId]?.primaryColor || '#fbbf24',
      secondaryColor: '#ffffff',
      life: 0.45,
      maxLife: 0.45,
      kind: 'ring',
    });
    this.pushChat('eudemon', `幻兽【${pet.name}】(${pet.stars.toFixed(2)}★) 已出征护主！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return null;
  }

  public fuseEudemon(petId: string): string | null {
    const pet = this.eudemons.find((p) => p.id === petId);
    if (!pet) return '未找到该幻兽';
    if (this.journal.mission?.pet === petId) return '该幻兽正在远征';
    if (pet.isDead) return '幻兽已阵亡，无法合体';

    if (pet.state === 'rest') {
      if (this.getActiveEudemons().length >= this.hero.maxDeployCount) {
        sound.playError();
        return `已达出征/合体上限 (${this.hero.maxDeployCount} 只)`;
      }
    }

    pet.state = 'fused';
    this.recalcHeroStats();
    sound.playFuse();
    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 95,
      color: EUDEMON_SPECIES[pet.speciesId]?.auraColor || '#fbbf24',
      secondaryColor: '#fde047',
      life: 0.55,
      maxLife: 0.55,
      kind: 'ring',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y, '#fbbf24', 24, 150);
    this.addFloatingText(this.hero.x, this.hero.y - 84, `★ 合体: ${pet.name} ★`, '#fbbf24', 17, true);
    this.pushChat('eudemon', `【合体成功】${pet.name} 融入体内！攻防与战斗力飙升，合体幻兽合计最多分担 35% 伤害！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return null;
  }

  public recallEudemon(petId: string) {
    const pet = this.eudemons.find((p) => p.id === petId);
    if (!pet) return;
    pet.state = 'rest';
    this.recalcHeroStats();
    this.pushChat('eudemon', `幻兽【${pet.name}】已召回休息。`);
    this.saveGame();
    this.emitUiSnapshot(true);
  }

  public toggleQuickFuse(slotIdx: number) {
    const active = this.getActiveEudemons();
    const pet = active[slotIdx];
    if (!pet) return;
    if (pet.state === 'deployed') this.fuseEudemon(pet.id);
    else if (pet.state === 'fused') this.deployEudemon(pet.id);
  }

  public startHatchingEgg(eggItemId: string, batch = false): string | null {
    const meta = ITEM_CATALOG[eggItemId];
    if (!meta || meta.category !== 'egg' || !meta.speciesId) return '无效的幻兽蛋';
    if (this.getItemCount(eggItemId) <= 0) return '背包中没有该幻兽蛋';
    if (this.hatchSlots.length >= 5) return '孵化所 5 个槽位已满，请先收取或极速孵化';

    const sp = EUDEMON_SPECIES[meta.speciesId];
    if (!sp) return '未知幻兽品种';

    this.consumeItemFromBag(eggItemId, 1);
    const usedSlots = new Set(this.hatchSlots.map((s) => s.slotIndex));
    let slotIndex = 0;
    while (usedSlots.has(slotIndex)) slotIndex++;

    this.hatchSlots = [...this.hatchSlots, {
      slotIndex,
      speciesId: sp.id,
      startedAt: Date.now(),
      durationMs: sp.hatchSeconds * 1000,
    }];

    sound.playPickup();
    this.pushChat('eudemon', `【孵化所】已放入 [${meta.name}]，预计 ${sp.hatchSeconds} 秒后破壳！`);
    if (!batch) this.commitHatch();
    return null;
  }

  private commitHatch() {
    this.saveGame();
    this.emitUiSnapshot(true);
  }

  public batchStartHatching(): { added: number; message: string } {
    let added = 0;
    while (this.hatchSlots.length < 5) {
      const egg = this.bag.find((b) => b.category === 'egg' && b.count > 0);
      if (!egg) break;
      const err = this.startHatchingEgg(egg.itemId, true);
      if (err) break;
      added++;
    }
    if (added) this.commitHatch();
    return {
      added,
      message: added > 0 ? `已一键放入 ${added} 颗幻兽蛋至孵化熔炉！` : '没有空闲孵化位或背包中无剩余幻兽蛋',
    };
  }

  public claimHatchedEgg(slotIndex: number, instantWithMs = false, silentReveal = false): HatchReveal | string {
    const idx = this.hatchSlots.findIndex((s) => s.slotIndex === slotIndex);
    if (idx === -1) return '孵化槽为空';
    const slot = this.hatchSlots[idx];
    const ready = Date.now() >= slot.startedAt + slot.durationMs;

    if (!ready) {
      if (!instantWithMs) return '尚未孵化完成';
      const cost = 20;
      if (this.hero.magicStones < cost) {
        sound.playError();
        return `魔石不足（极速孵化需 ${cost} 魔石）`;
      }
      this.hero.magicStones -= cost;
    }

    this.hatchSlots = this.hatchSlots.filter(s => s !== slot);
    const newPet = createEudemonFromSpecies(slot.speciesId, {
      x: this.hero.x,
      y: this.hero.y,
    });
    this.eudemons.push(newPet);
    if (!this.journal.known.includes(newPet.speciesId)) {
      this.journal.known.push(newPet.speciesId);
      this.recalcHeroStats();
      this.pushChat('eudemon', '图鉴解锁 · ' + newPet.name + ' · 永久战力 +2');
    }
    this.hero.hatchedCount = (this.hero.hatchedCount || 0) + 1;
    sound.playEvolutionSuccess();

    const tags = [newPet.isSupreme ? '★至尊属性★' : '', newPet.isThunder ? '⚡稀有雷属性(+1★)' : '']
      .filter(Boolean)
      .join(' ');

    this.pushChat(
      'eudemon',
      `【孵化破壳】恭喜获得 [${newPet.name}] 初始 ${newPet.stars.toFixed(2)}★ (评分 ${newPet.starScore}) ${tags}！`
    );
    const reveal: HatchReveal = { eudemon: newPet, isNewRecord: newPet.isSupreme || newPet.isThunder };
    if (!silentReveal) {
      this.onHatchReveal?.(reveal);
      this.commitHatch();
    }
    return reveal;
  }

  public batchClaimHatched(): { claimed: number; message: string } {
    const readySlots = this.hatchSlots
      .filter((s) => Date.now() >= s.startedAt + s.durationMs)
      .map((s) => s.slotIndex);
    if (readySlots.length === 0) {
      return { claimed: 0, message: '暂无已破壳就绪的幻兽蛋' };
    }
    let lastReveal: HatchReveal | null = null;
    readySlots.forEach((slotIdx) => {
      const r = this.claimHatchedEgg(slotIdx, false, true);
      if (typeof r !== 'string') lastReveal = r;
    });
    if (lastReveal) {
      this.onHatchReveal?.(lastReveal);
      this.commitHatch();
    }
    return {
      claimed: readySlots.length,
      message: `一键领取了 ${readySlots.length} 只新破壳幻兽！`,
    };
  }

  public evolveEudemon(
    mainPetId: string,
    subPetId: string,
    mode: EvolutionMode,
    useClover: boolean
  ): EvolutionResult | string {
    const mainPet = this.eudemons.find((p) => p.id === mainPetId);
    const subPet = this.eudemons.find((p) => p.id === subPetId);
    if (!mainPet || !subPet) return '请选择主幻兽与副幻兽';
    if ([mainPetId, subPetId].includes(this.journal.mission?.pet ?? '')) return '远征中的幻兽无法参与幻化';
    if (!canUseAsSubEudemon(mainPet, subPet)) {
      return '副幻兽必须处于休息状态，且为同类幻兽或 O型/XO型 万能副宠';
    }

    const actuallyUseClover = useClover && this.getItemCount('lucky_clover') > 0;
    if (actuallyUseClover) {
      this.consumeItemFromBag('lucky_clover', 1);
    }

    const subIdx = this.eudemons.findIndex((p) => p.id === subPet.id);
    if (subIdx !== -1) {
      const [used] = this.eudemons.splice(subIdx, 1);
      this.progress.pets = this.progress.pets.filter(skill => skill.id !== used.id);
    }

    const result = performEudemonEvolution(mainPet, subPet, mode, actuallyUseClover);
    this.hero.evolvedCount = (this.hero.evolvedCount || 0) + 1;
    this.recalcHeroStats();
    sound.playEvolutionSuccess();

    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 135,
      color: '#fbbf24',
      secondaryColor: '#c084fc',
      life: 0.9,
      maxLife: 0.9,
      kind: 'pillar',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y, '#fde047', 40, 230);

    this.pushChat(
      'eudemon',
      `【幻化冲星】恭喜 ${this.hero.name} 幻化 [${mainPet.name}] 成功！${result.mainBeforeStars.toFixed(
        2
      )}★ → ${result.mainAfterStars.toFixed(2)}★，当前总战力 ${this.hero.battlePower}！`
    );
    this.saveGame();
    this.emitUiSnapshot(true);
    return result;
  }

  public batchEvolveEudemon(
    mainPetId: string,
    mode: EvolutionMode,
    useClover: boolean
  ): BatchEvolutionResult | string {
    const mainPet = this.eudemons.find((p) => p.id === mainPetId);
    if (!mainPet) return '请先选择主幻兽';
    if (this.journal.mission?.pet === mainPetId) return '远征中的幻兽无法参与幻化';

    // Select eligible resting sub-pets sorted lowest-star first (protect high-star >=8★ mains)
    const candidates = this.eudemons
      .filter((p) => p.id !== this.journal.mission?.pet && p.id !== mainPet.id && canUseAsSubEudemon(mainPet, p) && p.stars < 8)
      .sort((a, b) => a.stars - b.stars);

    if (candidates.length === 0) {
      sound.playError();
      return '暂无可批量消耗的 8★ 以下休息中副幻兽（高星幻兽已自动受保护）';
    }

    const beforeStars = mainPet.stars;
    let totalScoreGain = 0;
    let evolvedStageUp = false;
    let becameThunder = false;
    let consumedCount = 0;

    for (const sub of candidates) {
      const actuallyUseClover = useClover && this.getItemCount('lucky_clover') > 0;
      if (actuallyUseClover) this.consumeItemFromBag('lucky_clover', 1);

      const subIdx = this.eudemons.findIndex((p) => p.id === sub.id);
      if (subIdx !== -1) {
      const [used] = this.eudemons.splice(subIdx, 1);
      this.progress.pets = this.progress.pets.filter(skill => skill.id !== used.id);
    }

      const r = performEudemonEvolution(mainPet, sub, mode, actuallyUseClover);
      totalScoreGain += r.scoreGain;
      if (r.evolvedStageUp) evolvedStageUp = true;
      if (r.becameThunder) becameThunder = true;
      consumedCount++;
      this.hero.evolvedCount = (this.hero.evolvedCount || 0) + 1;
    }

    this.recalcHeroStats();
    sound.playEvolutionSuccess();
    sound.vibrate([12, 22, 18]);

    this.slashes.push({
      x: this.hero.x,
      y: this.hero.y,
      angle: 0,
      radius: 155,
      color: '#fde047',
      secondaryColor: '#c084fc',
      life: 1.0,
      maxLife: 1.0,
      kind: 'pillar',
    });
    this.spawnBurstParticles(this.hero.x, this.hero.y, '#fde047', 52, 260);

    const msg = `⚡ 一键批量幻化消耗 ${consumedCount} 只低星副宠！【${mainPet.name}】${beforeStars.toFixed(
      2
    )}★ → ${mainPet.stars.toFixed(2)}★（总评分 +${totalScoreGain}${
      evolvedStageUp ? ' · 触发形态进化!' : ''
    }${becameThunder ? ' · 觉醒⚡雷属性!' : ''}）`;
    this.pushChat('eudemon', `【批量冲星】${msg}`);
    this.saveGame();
    this.emitUiSnapshot(true);

    return {
      consumedCount,
      mainBeforeStars: beforeStars,
      mainAfterStars: mainPet.stars,
      totalScoreGain,
      evolvedStageUp,
      becameThunder,
      message: msg,
    };
  }

  public buyEggFromShop(speciesId: string): string | null {
    const sp = EUDEMON_SPECIES[speciesId];
    if (!sp) return '商品不存在';
    if (this.hero.magicStones < sp.msPrice) {
      sound.playError();
      return `魔石不足！需要 ${sp.msPrice} 魔石`;
    }
    this.hero.magicStones -= sp.msPrice;
    const eggId = `egg_${speciesId}`;
    this.addItemToBag(eggId, 1);
    sound.playPickup();
    this.pushChat('system', `消耗 ${sp.msPrice} 魔石购得【${ITEM_CATALOG[eggId]?.name || sp.name + '蛋'}】！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return null;
  }

  public buyItemFromShop(itemId: string, msCost: number): string | null {
    if (this.hero.magicStones < msCost) {
      sound.playError();
      return `魔石不足！需要 ${msCost} 魔石`;
    }
    this.hero.magicStones -= msCost;
    this.addItemToBag(itemId, 1);
    sound.playPickup();
    this.pushChat('system', `消耗 ${msCost} 魔石购得【${ITEM_CATALOG[itemId]?.name}】！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return null;
  }

  public buyItemWithGold(itemId: string, count = 1): string | null {
    const unitCost = GOLD_SHOP_ITEMS[itemId];
    const meta = ITEM_CATALOG[itemId];
    if (!unitCost || !meta || !Number.isInteger(count) || count <= 0) {
      return '商品不存在或数量无效';
    }
    const totalCost = unitCost * count;
    if (this.hero.gold < totalCost) {
      sound.playError();
      return `金币不足！需要 ${totalCost.toLocaleString()} 金币`;
    }
    this.hero.gold -= totalCost;
    this.addItemToBag(itemId, count);
    sound.playPickup();
    this.pushChat('system', `消耗 ${totalCost.toLocaleString()} 金币购得【${meta.name}】×${count}！`);
    this.saveGame();
    this.emitUiSnapshot(true);
    return null;
  }

  // ==================== BAG, FORGE, GEM SOCKETS & SKILL BOOKS ====================

  public getItemCount(itemId: string): number {
    return this.bag.find((b) => b.itemId === itemId)?.count || 0;
  }

  public addItemToBag(itemId: string, count: number) {
    const meta = ITEM_CATALOG[itemId];
    if (!meta || count <= 0) return;
    const existing = this.bag.find((b) => b.itemId === itemId);
    this.bag = existing
      ? this.bag.map(b => b === existing ? { ...b, count: b.count + count } : b)
      : [...this.bag, { ...meta, count }];
  }

  public consumeItemFromBag(itemId: string, count: number): boolean {
    const idx = this.bag.findIndex((b) => b.itemId === itemId);
    if (idx === -1 || this.bag[idx].count < count) return false;
    const remaining = this.bag[idx].count - count;
    this.bag = remaining === 0
      ? this.bag.filter((_, i) => i !== idx)
      : this.bag.map((b, i) => i === idx ? { ...b, count: remaining } : b);
    return true;
  }

  public useBagItem(itemId: string): string | null {
    if (this.getItemCount(itemId) <= 0) {
      if (itemId === 'hp_potion' || itemId === 'mp_potion') {
        sound.playError();
        this.addFloatingText(this.hero.x, this.hero.y - 68, `${ITEM_CATALOG[itemId]?.name || '药水'}不足（可在商城用金币购买）`, '#fbbf24', 13);
      }
      return '物品数量不足';
    }

    if (this.death) return '请先复活';
    if (itemId === 'hp_potion') {
      if (this.hero.hp >= this.hero.maxHp) return '生命已满';
      if (this.now() < this.potionUntil) return '圣血魔药冷却中';
      this.potionUntil = this.now() + 6000;
      this.consumeItemFromBag(itemId, 1);
      this.healHeroAndFused(Math.round(this.hero.maxHp * 0.25));
      sound.playPickup();
      this.emitUiSnapshot(true);
      return null;
    }
    if (itemId === 'mp_potion') {
      this.consumeItemFromBag(itemId, 1);
      const rec = Math.round(this.hero.maxMp * 0.6);
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + rec);
      this.addFloatingText(this.hero.x, this.hero.y - 56, `+${rec} MP`, '#60a5fa', 14);
      sound.playPickup();
      this.emitUiSnapshot(true);
      return null;
    }
    if (itemId === 'pet_revive') {
      this.consumeItemFromBag(itemId, 1);
      this.eudemons.forEach((p) => {
        p.isDead = false;
        p.hp = p.maxHp;
      });
      sound.playEvolutionSuccess();
      this.pushChat('eudemon', '使用了【幻兽圣泉露】，所有幻兽已复活并恢复满血！');
      this.emitUiSnapshot(true);
      return null;
    }
    if (itemId === 'deploy_scroll') {
      if (this.hero.maxDeployCount >= 3) return '你已解锁最高 3 宠出征/合体权限！';
      this.consumeItemFromBag(itemId, 1);
      this.hero.maxDeployCount = 3;
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      this.pushChat('eudemon', '【神圣契约】成功开启【三宠合体/出征】特权！战斗力大幅跃升！');
      this.saveGame();
      this.emitUiSnapshot(true);
      return null;
    }
    if (itemId === 'skill_book') {
      if ((this.hero.skillMastery || 0) >= 5) return '你的职业绝版奥义已修炼至满级 Lv.5！';
      this.consumeItemFromBag(itemId, 1);
      this.hero.skillMastery = (this.hero.skillMastery || 0) + 1;
      this.recalcHeroStats();
      const title = HERO_CLASSES[this.hero.classId].masteryTitle;
      sound.playEvolutionSuccess();
      this.pushChat(
        'system',
        `【奥义突破】研读绝版技能书成功！习得【${title} Lv.${this.hero.skillMastery}】，战斗力 +6、招牌技能连段与威力暴涨！`
      );
      this.addFloatingText(this.hero.x, this.hero.y - 96, `📕 ${title} Lv.${this.hero.skillMastery}!`, '#fde047', 19, true);
      this.saveGame();
      this.emitUiSnapshot(true);
      return null;
    }
    if (itemId === 'gear_box') {
      const slots = Object.keys(this.hero.equipment) as EquipSlot[];
      const upgradable = slots.filter(s => {
        const eq = this.hero.equipment[s];
        return !eq.locked && (eq.quality !== 'divine' || eq.soulLevel < 12);
      });
      if (!upgradable.length) return '当前装备均已锁定或满级';
      this.consumeItemFromBag(itemId, 1);
      const pick = upgradable[Math.floor(Math.random() * upgradable.length)];
      const eq = { ...this.hero.equipment[pick] };
      this.hero.equipment[pick] = eq;
      const qIdx = QUALITY_ORDER.indexOf(eq.quality);
      if (qIdx < QUALITY_ORDER.length - 1) eq.quality = QUALITY_ORDER[qIdx + 1];
      if (supportsUniqueEffect(eq.quality) && !eq.uniqueEffect) {
        eq.uniqueEffect = rollUniqueEffect(pick);
      }
      eq.soulLevel = Math.min(12, eq.soulLevel + (Math.random() < 0.5 ? 2 : 1));
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      this.pushChat(
        'loot',
        `【神装开匣】获得极品神装传承！【${eq.name}】跃升为【${QUALITY_META[eq.quality].label} · 魔魂+${eq.soulLevel}】！`
      );
      this.saveGame();
      this.emitUiSnapshot(true);
      return null;
    }

    const meta = ITEM_CATALOG[itemId];
    if (meta?.category === 'egg') return this.startHatchingEgg(itemId);

    return '该晶石请在【神圣锻造】或【幻兽幻化】界面中使用';
  }

  public forgeEquipment(
    slot: EquipSlot,
    type: 'soul' | 'quality' | 'level' | 'gem' | 'reforge' | 'reforge_unique'
  ): { ok: boolean; message: string } {
    if (!this.hero.equipment[slot]) return { ok: false, message: '装备槽位异常' };
    if(this.hero.equipment[slot].locked)return {ok:false,message:'请先解锁装备'};
    const eq = { ...this.hero.equipment[slot] };
    this.hero.equipment[slot] = eq;

    if (type === 'reforge_unique') {
      if (!supportsUniqueEffect(eq.quality)) {
        sound.playError();
        return { ok: false, message: '仅【精品】或【极品神器】可觉醒/重铸唯一机制特效！' };
      }
      const cost = 4500;
      if (this.hero.gold < cost) {
        sound.playError();
        return { ok: false, message: `金币不足！重铸唯一特效需要 ${cost.toLocaleString()} 金币` };
      }
      this.hero.gold -= cost;
      const nextUid = rollUniqueEffect(slot, eq.uniqueEffect);
      eq.uniqueEffect = nextUid;
      const def = UNIQUE_EFFECTS[nextUid];
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      sound.vibrate(12);
      this.pushChat('system', `【唯一特效重铸】${eq.name} 觉醒唯一特效【${def.name}】：${def.shortDesc}！`);
      this.saveGame();
      this.emitUiSnapshot(true);
      return { ok: true, message: `觉醒成功！获得唯一特效【${def.name}】· ${def.shortDesc}` };
    }

    if (type === 'reforge') {
      const cost = 3000;
      if (this.hero.gold < cost) {
        sound.playError();
        return { ok: false, message: `金币不足！洗炼装备词条需要 ${cost.toLocaleString()} 金币` };
      }
      this.hero.gold -= cost;
      const affix = rollEquipmentAffix();
      eq.affix = affix;
      this.recalcHeroStats();
      if (affix.tier === 'mythic' || affix.tier === 'epic') {
        sound.playEvolutionSuccess();
        sound.vibrate(12);
      } else {
        sound.playFuse();
      }
      const tierNames = { common: '普通', rare: '稀有', epic: '史诗', mythic: '神话' };
      this.pushChat(
        'system',
        `【词条洗炼】${eq.name} 洗出【${tierNames[affix.tier]}】词条：${affix.label}！`
      );
      this.saveGame();
      this.emitUiSnapshot(true);
      return {
        ok: true,
        message: `洗炼成功！获得 [${tierNames[affix.tier]}] ${affix.label}`,
      };
    }

    if (type === 'gem') {
      if ((eq.sockets || 0) >= 3) return { ok: false, message: '该装备已镶嵌满 3 颗高级战斗力宝石！' };
      if (!this.consumeItemFromBag('bp_gem', 1)) {
        sound.playError();
        return { ok: false, message: '缺少【高级战斗力宝石】，击杀沼泽/戈壁/冰原/深渊 BOSS 掉落或在魔石商店购买！' };
      }
      eq.sockets = (eq.sockets || 0) + 1;
      eq.gemPower = (eq.gemPower || 0) + 5;
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      this.pushChat(
        'system',
        `【宝石开洞】${eq.name} 成功镶嵌第 ${eq.sockets} 颗高级战斗力宝石（战力 +5），当前总战力 ${this.hero.battlePower}！`
      );
      this.saveGame();
      this.emitUiSnapshot(true);
      return { ok: true, message: `镶嵌成功！${eq.name} 宝石孔 (${eq.sockets}/3)，永久战力 +5！` };
    }

    if (type === 'soul') {
      if (eq.soulLevel >= 12) return { ok: false, message: '已达最高魔魂 +12 巅峰！' };
      if (!this.consumeItemFromBag('magic_soul_stone', 1)) {
        sound.playError();
        return { ok: false, message: '缺少【魔魂晶石】，请击杀野外怪物/BOSS获取！' };
      }
      const successRate = eq.soulLevel < 5 ? 1.0 : eq.soulLevel < 9 ? 0.85 : 0.72;
      const idx=['weapon','armor','helmet','necklace','bracelet','boots'].indexOf(slot);
      if (this.progress.pity[idx]>=3||Math.random() <= successRate) {
        this.progress.pity[idx]=0;
        eq.soulLevel += 1;
        this.recalcHeroStats();
        sound.playEvolutionSuccess();
        const glowNote =
          eq.soulLevel === 12
            ? '🔥 激发终极【魔魂+12 圣焰神器光环】！'
            : eq.soulLevel === 9
            ? '✨ 激发【魔魂+9 紫金神辉】！'
            : '';
        this.pushChat('system', `【锻造成功】${eq.name} 魔魂晋升至 +${eq.soulLevel}！${glowNote}`);
        this.saveGame();
        this.emitUiSnapshot(true);
        return { ok: true, message: `锻造成功！${eq.name} 晋升至 魔魂+${eq.soulLevel} ${glowNote}` };
      } else {
        this.progress.pity[idx]++;
        sound.playError();
        this.saveGame();
        this.emitUiSnapshot(true);
        return { ok: false, message: `本次强化未提升 · 连续失败 ${this.progress.pity[idx]}/3，满三次下次必成` };
      }
    }

    if (type === 'quality') {
      const qIdx = QUALITY_ORDER.indexOf(eq.quality);
      if (qIdx >= QUALITY_ORDER.length - 1) return { ok: false, message: '已是最高【极品神器】品质！' };
      if (!this.consumeItemFromBag('soul_stone', 1)) {
        sound.playError();
        return { ok: false, message: '缺少【灵魂晶石】，击杀野外 BOSS 必爆灵魂晶石！' };
      }
      eq.quality = QUALITY_ORDER[qIdx + 1] as ItemQuality;
      let uniqueNote = '';
      if (supportsUniqueEffect(eq.quality) && !eq.uniqueEffect) {
        eq.uniqueEffect = rollUniqueEffect(slot);
        const uDef = UNIQUE_EFFECTS[eq.uniqueEffect];
        uniqueNote = ` 并觉醒唯一特效【${uDef.name}】`;
      }
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      const label = QUALITY_META[eq.quality].label;
      this.pushChat('system', `【灵魂升品】恭喜！${eq.name} 蜕变为【${label}】${uniqueNote}，战斗力暴涨至 ${this.hero.battlePower}！`);
      this.saveGame();
      this.emitUiSnapshot(true);
      return { ok: true, message: `品质突破成功！晋升为【${label}】${uniqueNote}！` };
    }

    if (eq.level >= 120) return { ok: false, message: '装备等级已满！' };
    if (!this.consumeItemFromBag('phantom_stone', 1)) {
      sound.playError();
      return { ok: false, message: '缺少【幻魔晶石】' };
    }
    eq.level = Math.min(120,eq.level+5);
    this.recalcHeroStats();
    sound.playPickup();
    this.saveGame();
    this.emitUiSnapshot(true);
    return { ok: true, message: `${eq.name} 等级提升至 Lv.${eq.level}！` };
  }

  // ==================== MAIN 60FPS UPDATE LOOP ====================

  public updateDeathVfx(dt: number, viewportW: number, viewportH: number) {
    if (!this.death) return;
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    this.updateVfx(clampedDt);

    if (Math.random() < clampedDt * 8) {
      this.particles.push({
        x: this.hero.x + (Math.random() - 0.5) * 46,
        y: this.hero.y + (Math.random() - 0.5) * 18,
        z: 6 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 12,
        vy: -8 - Math.random() * 10,
        vz: 26 + Math.random() * 24,
        size: 1.9 + Math.random() * 2.1,
        color: Math.random() < 0.35 ? '#fde68a' : '#cbd5e1',
        alpha: 0.78,
        life: 1.15,
        maxLife: 1.15,
        glow: true,
      });
    }

    const mapDef = MAPS[this.mapId];
    const desiredCamX = Math.max(0, Math.min(mapDef.width - viewportW, this.hero.x - viewportW / 2));
    const desiredCamY = Math.max(0, Math.min(mapDef.height - viewportH, this.hero.y - viewportH / 2));
    if (mapDef.width >= viewportW) this.cameraX += (desiredCamX - this.cameraX) * Math.min(1, clampedDt * 4);
    if (mapDef.height >= viewportH) this.cameraY += (desiredCamY - this.cameraY) * Math.min(1, clampedDt * 4);

    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 18);
    if (this.screenFlashAlpha > 0) this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - clampedDt * 0.75);
  }

  public update(dt: number, viewportW: number, viewportH: number) {
    if (this.death || this.trial?.finished || this.pauseStart !== null) return;
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    const now = this.now();

    // Hitstop micro-freeze for crunchy ARPG impact feel!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 20);
      return;
    }

    // Boss-kill bullet-time slow-motion (smoothly eases from 0.20x back to 1.0x over 1.35s)
    let simDt = clampedDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - clampedDt);
      const progress = 1 - this.slowMoTimer / Math.max(0.01, this.slowMoDuration);
      const ease = progress < 0.55 ? 0 : Math.pow((progress - 0.55) / 0.45, 2);
      this.slowMoScale = 0.2 + 0.8 * ease;
      simDt = clampedDt * this.slowMoScale;
      if (this.slowMoTimer <= 0) {
        this.slowMoScale = 1;
        this.slowMoFocus = null;
      }
    } else {
      this.slowMoScale = 1;
    }

    this.worldTime += simDt;
    if(this.run&&this.stage?.left)this.run.seconds+=simDt;
    if(this.trial){
      this.trial.seconds+=simDt;
      if(this.trial.seconds>=this.trial.limit){this.endTrial(false);return;}
    }
    if(this.build.healing && this.worldTime>=this.nextPetHeal && this.hero.hp<this.hero.maxHp){
      this.nextPetHeal=this.worldTime+6;
      this.healHeroAndFused(Math.ceil(this.hero.maxHp*.008*this.build.healing));
    }

    if (this.hero.xpActiveUntil > 0 && now >= this.hero.xpActiveUntil) {
      this.hero.xpActiveUntil = 0;
      this.recalcHeroStats();
    }

    this.processComboQueue(now);
    this.updateHero(simDt, now);
    this.updateDeployedPets(simDt);
    this.updateSummons(simDt, now);
    this.updateCorpses(simDt);
    this.updateMonsters(simDt, now);
    if (this.death) return;
    if (this.stage?.left !== 0) this.updateRivals(simDt, now);
    if (this.death) return;
    this.updateTelegraphs(simDt);
    if (this.death) return;
    this.updateProjectiles(simDt);
    this.updateLoot(simDt, now);
    this.updateVfx(simDt);
    this.updateNpcQuotes(simDt);

    const mapDef = MAPS[this.mapId];
    // Anchor camera to combo target during rapid multi-hit dashes so screen doesn't snap back and forth
    const comboAnchor =
      this.comboQueue.length > 0
        ? this.monsters.find((m) => m.id === this.comboQueue[0].targetId) || null
        : null;
    const focusX = comboAnchor ? comboAnchor.x : this.hero.x;
    const focusY = comboAnchor ? comboAnchor.y : this.hero.y;
    const desiredCamX = Math.max(0, Math.min(mapDef.width - viewportW, focusX - viewportW / 2));
    const desiredCamY = Math.max(0, Math.min(mapDef.height - viewportH, focusY - viewportH / 2));
    if (this.snapCameraNextFrame || !Number.isFinite(this.cameraX) || !Number.isFinite(this.cameraY)) {
      this.cameraX = desiredCamX;
      this.cameraY = desiredCamY;
      this.snapCameraNextFrame = false;
    } else {
      this.cameraX += (desiredCamX - this.cameraX) * Math.min(1, clampedDt * 8);
      this.cameraY += (desiredCamY - this.cameraY) * Math.min(1, clampedDt * 8);
    }
    if (mapDef.width < viewportW) this.cameraX = -(viewportW - mapDef.width) / 2;
    if (mapDef.height < viewportH) this.cameraY = -(viewportH - mapDef.height) / 2;

    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 36);
    if (this.screenFlashAlpha > 0) this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - clampedDt * 2.4);

    if (now - this.lastUiPush > 115) {
      refreshDay(this.journal, this.hero);
      this.updateDynamicBgm();
      this.emitUiSnapshot(false);
      this.lastUiPush = now;
    }

    const saveInterval = this.saveDirty ? 2500 : 7000;
    if (now - this.lastSaveTime > saveInterval) {
      this.lastSaveTime = now;
      this.saveGame();
    }
  }

  private updateNpcQuotes(dt: number) {
    const npcs = MAPS[this.mapId].npcs;
    if (npcs.length === 0) return;
    this.npcQuoteTimer -= dt;
    if (this.npcQuoteTimer <= 0) {
      this.npcQuoteTimer = 6.5 + Math.random() * 4;
      const npc = npcs[Math.floor(Math.random() * npcs.length)];
      const lines = NPC_QUOTES[npc.id];
      if (lines?.length) {
        this.addSpeechBubble(npc.x, npc.y - 138, lines[Math.floor(Math.random() * lines.length)], npc.color, 3.6);
      }
    }
  }

  private markCombat(now = this.now()) {
    this.lastCombatAt = now;
    this.outOfCombatRegenCarry = 0;
  }

  private isOutOfCombat(now: number): boolean {
    if (this.death || this.comboQueue.length > 0) return false;
    return now - this.lastCombatAt >= OUT_OF_COMBAT_REGEN_DELAY_MS;
  }

  private findNearbyAutoTarget(attackRange: number): MonsterEntity | null {
    let bestInRange: MonsterEntity | null = null;
    let bestInRangeDist = Infinity;
    let bestNearby: MonsterEntity | null = null;
    let bestNearbyDist = Infinity;

    for (const m of this.monsters) {
      if (m.hp <= 0) continue;
      const dist = Math.hypot(m.x - this.hero.x, m.y - this.hero.y);
      const stopDist = attackRange + m.radius - 10;
      if (dist <= stopDist && dist < bestInRangeDist) {
        bestInRange = m;
        bestInRangeDist = dist;
      }
      const engageDist = m.aiState === 'chase'
        ? Math.max(NEARBY_AUTO_ATTACK_RADIUS, m.attackRange + m.radius + 24)
        : NEARBY_AUTO_ATTACK_RADIUS;
      if (dist <= engageDist && dist < bestNearbyDist) {
        bestNearby = m;
        bestNearbyDist = dist;
      }
    }
    return bestInRange ?? bestNearby;
  }

  private updateHero(dt: number, now: number) {
    const mapDef = MAPS[this.mapId];
    const classDef = HERO_CLASSES[this.hero.classId];
    const mountMult = this.hero.mountedPetId ? 1.38+this.progress.mount*.03 : 1.0;
    const speed =
      classDef.moveSpeed *
      (now < this.hero.xpActiveUntil ? 1.24 : 1.0) *
      mountMult *
      (1 + this.affixStats.speedPct / 100);

    if (this.hero.comboTimer > 0) {
      this.hero.comboTimer = Math.max(0, this.hero.comboTimer - dt);
      if (this.hero.comboTimer <= 0) {
        this.hero.comboCount = 0;
      }
    }

    if (mapDef.isSafeZone) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * 0.25 * dt);
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + this.hero.maxMp * 0.3 * dt);
      this.eudemons.forEach((p) => {
        if (p.isDead) p.isDead = false;
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3 * dt);
      });
      this.outOfCombatRegenCarry = 0;
    } else {
      this.hero.mp = Math.min(this.hero.maxMp, this.hero.mp + 8 * dt);
      if (this.isOutOfCombat(now)) {
        if (this.hero.hp < this.hero.maxHp) {
          const beforeHp = this.hero.hp;
          this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * OUT_OF_COMBAT_REGEN_RATE * dt);
          this.outOfCombatRegenCarry += this.hero.hp - beforeHp;
          if (this.outOfCombatRegenCarry >= 1 && (now - this.lastRegenFxAt >= 2000 || this.hero.hp >= this.hero.maxHp)) {
            this.addFloatingText(this.hero.x, this.hero.y - 56, `+${Math.round(this.outOfCombatRegenCarry)}`, '#4ade80', 13);
            this.outOfCombatRegenCarry = 0;
            this.lastRegenFxAt = now;
          }
          if (Math.random() < dt * 2.5) {
            this.particles.push({
              x: this.hero.x + (Math.random() - 0.5) * 34,
              y: this.hero.y + (Math.random() - 0.5) * 14,
              z: 6,
              vx: (Math.random() - 0.5) * 14,
              vy: -10 - Math.random() * 14,
              vz: 32,
              size: 2.6,
              color: '#4ade80',
              alpha: 0.8,
              life: 0.55,
              maxLife: 0.55,
              glow: true,
            });
          }
        } else {
          this.outOfCombatRegenCarry = 0;
        }
        this.eudemons.forEach((p) => {
          if ((p.state === 'fused' || p.state === 'deployed') && !p.isDead && p.hp < p.maxHp) {
            p.hp = Math.min(p.maxHp, p.hp + p.maxHp * OUT_OF_COMBAT_REGEN_RATE * dt);
          }
        });
      } else {
        this.outOfCombatRegenCarry = 0;
      }
    }

    if (this.hero.hurtFlash > 0) this.hero.hurtFlash = Math.max(0, this.hero.hurtFlash - dt);
    if (this.hero.attackCd > 0) this.hero.attackCd = Math.max(0, this.hero.attackCd - dt);
    if (this.hero.attackAnimTimer > 0) this.hero.attackAnimTimer = Math.max(0, this.hero.attackAnimTimer - dt);
    if ((this.hero.dashAnimTimer || 0) > 0) {
      this.hero.dashAnimTimer = Math.max(0, (this.hero.dashAnimTimer || 0) - dt);
    }

    let kx = this.joystickX;
    let ky = this.joystickY;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ky -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ky += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;

    const manualMove = Math.hypot(kx, ky) > 0.08;
    // An explicit portal click takes priority over combat until the player steers away.
    const requestedPortal = !manualMove && this.hero.targetX !== null
      ? mapDef.portals.find(p => p.x === this.hero.targetX && p.y === this.hero.targetY)
      : undefined;
    if (manualMove) {
      const len = Math.max(1, Math.hypot(kx, ky));
      this.hero.x += (kx / len) * speed * dt;
      this.hero.y += (ky / len) * speed * dt;
      this.resolvePropCollisions(this.hero, 18);
      this.hero.facing = Math.atan2(ky, kx);
      this.hero.targetX = null;
      this.hero.targetY = null;
      this.hero.isMoving = true;
      this.hero.animPhase += dt * (this.hero.mountedPetId ? 13 : 11);

      if (this.holdingAttack && this.hero.attackCd <= 0 && !mapDef.isSafeZone) {
        this.triggerBasicAttack();
      }
    } else {
      if (this.holdingAttack && !mapDef.isSafeZone) {
        this.triggerBasicAttack();
      }

      if (this.autoBattle && !mapDef.isSafeZone && !requestedPortal) {
        this.runAutoBattleTick(now);
      }

      let targetMonster = this.monsters.find((m) => m.id === this.selectedTargetId) || null;
      if (!this.autoBattle && !mapDef.isSafeZone && !requestedPortal && dt > 0 && this.hero.targetX === null) {
        const targetInRange =
          targetMonster !== null &&
          Math.hypot(targetMonster.x - this.hero.x, targetMonster.y - this.hero.y) <=
            classDef.attackRange + targetMonster.radius - 10;
        if (!targetInRange) {
          const nearby = this.findNearbyAutoTarget(classDef.attackRange);
          if (nearby) {
            this.selectedTargetId = nearby.id;
            targetMonster = nearby;
            const nearbyDist = Math.hypot(nearby.x - this.hero.x, nearby.y - this.hero.y);
            if (nearbyDist > classDef.attackRange + nearby.radius - 10) {
              this.hero.targetX = nearby.x;
              this.hero.targetY = nearby.y;
            }
          }
        }
      }

      if (targetMonster && !mapDef.isSafeZone) {
        const dist = Math.hypot(targetMonster.x - this.hero.x, targetMonster.y - this.hero.y);
        const stopDist = classDef.attackRange + targetMonster.radius - 10;
        if (dist <= stopDist) {
          this.hero.isMoving = false;
          this.hero.targetX = null;
          this.hero.targetY = null;
          this.hero.facing = Math.atan2(targetMonster.y - this.hero.y, targetMonster.x - this.hero.x);
          if (this.hero.attackCd <= 0) {
            this.performBasicAttack(targetMonster);
          }
        } else if (this.hero.targetX !== null || this.autoBattle) {
          this.hero.targetX = targetMonster.x;
          this.hero.targetY = targetMonster.y;
        }
      }

      if (this.hero.targetX !== null && this.hero.targetY !== null) {
        const waypoint = this.navigation.steer(this.hero, { x: this.hero.targetX, y: this.hero.targetY }, now);
        const dx = waypoint.x - this.hero.x;
        const dy = waypoint.y - this.hero.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 3) {
          const step = Math.min(dist, speed * dt);
          this.hero.x += (dx / dist) * step;
          this.hero.y += (dy / dist) * step;
          this.resolvePropCollisions(this.hero, 18);
          this.hero.facing = Math.atan2(dy, dx);
          this.hero.isMoving = true;
          this.hero.animPhase += dt * (this.hero.mountedPetId ? 13 : 11);
        } else {
          this.hero.targetX = null;
          this.hero.targetY = null;
          this.hero.isMoving = false;
        }
      } else {
        this.hero.isMoving = false;
        this.hero.animPhase += dt * 2.5;
      }
    }

    for (const inter of this.worldInteractables) {
      if (!inter.used && Math.hypot(this.hero.x - inter.x, this.hero.y - inter.y) <= 58) {
        this.activateInteractable(inter);
      }
    }

    for (const portal of mapDef.portals) {
      // Pursuing a monster or a drop must not send an idle player into a harder map.
      if (!manualMove && requestedPortal !== portal) continue;
      if (Math.hypot(this.hero.x - portal.x, this.hero.y - portal.y) <= 44) {
        this.travel(portal.targetMap,portal.targetX,portal.targetY);
        return;
      }
    }

    if (this.hero.isMoving) {
      this.warpathMoveTime += dt;
      if (this.warpathMoveTime >= 0.6) this.warpathReady = true;
    } else if (!this.warpathReady) {
      this.warpathMoveTime = Math.max(0, this.warpathMoveTime - dt * 0.5);
    }

    if (this.hero.isMoving && Math.random() < (this.hero.mountedPetId ? 0.55 : 0.28)) {
      this.particles.push({
        x: this.hero.x + (Math.random() - 0.5) * 20,
        y: this.hero.y + 2,
        z: 2,
        vx: -Math.cos(this.hero.facing) * (24 + Math.random() * 24),
        vy: -Math.sin(this.hero.facing) * 14,
        vz: 20 + Math.random() * 20,
        size: this.hero.mountedPetId ? 3.2 : 2.2 + Math.random() * 2,
        color: this.hero.mountedPetId
          ? '#fbbf24'
          : this.mapId === 'icefield'
          ? '#bae6fd'
          : this.mapId === 'swamp'
          ? '#a855f7'
          : '#d6c3a5',
        alpha: this.hero.mountedPetId ? 0.72 : 0.45,
        life: 0.36,
        maxLife: 0.36,
        glow: Boolean(this.hero.mountedPetId),
      });
    }

    if (now < this.hero.xpActiveUntil && Math.random() < 0.45) {
      this.particles.push({
        x: this.hero.x + (Math.random() - 0.5) * 44,
        y: this.hero.y + (Math.random() - 0.5) * 24,
        z: 10,
        vx: (Math.random() - 0.5) * 25,
        vy: -15 - Math.random() * 25,
        vz: 45,
        size: 3 + Math.random() * 3,
        color: HERO_CLASSES[this.hero.classId].accentColor,
        alpha: 0.9,
        life: 0.5,
        maxLife: 0.5,
        glow: true,
      });
    }
  }

  private runAutoBattleTick(now: number) {
    // Smart auto-dodge Boss red zones!
    const danger = this.telegraphs.find(
      (tg) => tg.elapsed / tg.duration > 0.5 && this.isPointInsideTelegraph(this.hero.x, this.hero.y, tg)
    );
    if (danger && now >= this.hero.dashCdUntil) {
      if (danger.kind === 'donut') {
        const dCenter = Math.hypot(this.hero.x - danger.x, this.hero.y - danger.y);
        const inner = danger.innerRadius ?? danger.radius * 0.42;
        const dashInward = dCenter - inner < danger.radius - dCenter;
        this.hero.facing = dashInward
          ? Math.atan2(danger.y - this.hero.y, danger.x - this.hero.x)
          : Math.atan2(this.hero.y - danger.y, this.hero.x - danger.x);
      } else {
        this.hero.facing = Math.atan2(this.hero.y - danger.y, this.hero.x - danger.x);
      }
      this.performDash();
      return;
    }

    const settings = this.journal.settings;
    if (now >= this.potionUntil && this.hero.hp / this.hero.maxHp < (settings.strategy===3?Math.max(settings.hp,72):settings.hp) / 100 && this.getItemCount('hp_potion') > 0) {
      this.useBagItem('hp_potion');
    }
    if (this.hero.mp / this.hero.maxMp < settings.mp / 100 && this.getItemCount('mp_potion') > 0) {
      this.useBagItem('mp_potion');
    }

    const nearbyLoot = this.groundLoot.find((l) => {
      if (!this.allowsLoot(l)) return false;
      const dist = Math.hypot(l.x - this.hero.x, l.y - this.hero.y);
      if ((l.category === 'gold' || l.category === 'ms') && (l.magnetized || dist <= CURRENCY_MAGNET_RADIUS)) {
        return false;
      }
      return dist < Math.min(360, settings.radius);
    });
    if (nearbyLoot) {
      this.selectedTargetId = null;
      this.hero.targetX = nearbyLoot.x;
      this.hero.targetY = nearbyLoot.y;
      return;
    }

    let target = this.monsters.find((m) => m.id === this.selectedTargetId) || null;
    target=this.hunt.choose(this.monsters,this.hero,target,settings.radius,settings.strategy,now,msg=>{
      this.pushChat('system',msg);this.addFloatingText(this.hero.x,this.hero.y-74,msg,'#fdba74',12);
    });
    this.selectedTargetId=target?.id??null;
    if(!target)this.hero.targetX=this.hero.targetY=null;
    if (!target) return;

    const dist = Math.hypot(target.x - this.hero.x, target.y - this.hero.y);
    const classDef = HERO_CLASSES[this.hero.classId];

    if (this.hero.xpEnergy >= 100 && dist < 380) {
      this.castSkill(3);
      return;
    }

    // Auto-cast Eudemon Synergy Ultimate on Bosses or Treasure Goblin!
    if ((target.isBoss || target.isTreasureGoblin) && dist < 290 && now >= (this.hero.petSynergyCdUntil || 0)) {
      if (this.castPetSynergy()) return;
    }

    // Necromancer Smart Auto-Battle Priority: raise undead army first, detonate >=2 corpses before raw rotation!
    if (this.hero.classId === 'necromancer') {
      const summonSkill = classDef.skills[0];
      const armyCount = this.summons.filter((s) => s.kind !== 'reaper').length;
      if (
        armyCount < 2 &&
        now >= (this.hero.skillCds[summonSkill.id] ?? 0) &&
        this.hero.mp >= summonSkill.mpCost &&
        this.castSkill(0)
      ) {
        return;
      }
      const corpseSkill = classDef.skills[1];
      const nearbyCorpses = this.corpses.filter((c) => Math.hypot(c.x - target.x, c.y - target.y) <= 280).length;
      if (
        nearbyCorpses >= 2 &&
        dist <= corpseSkill.range + target.radius &&
        now >= (this.hero.skillCds[corpseSkill.id] ?? 0) &&
        this.hero.mp >= corpseSkill.mpCost &&
        this.castSkill(1)
      ) {
        return;
      }
    }

    for (const number of settings.order) {
      const idx = Number(number) - 1;
      const skill = classDef.skills[idx];
      if (dist <= skill.range + target.radius && now >= (this.hero.skillCds[skill.id] ?? 0) &&
          this.hero.mp >= skill.mpCost && this.castSkill(idx)) return;
    }

    if (dist > classDef.attackRange + target.radius - 12) {
      this.hero.targetX = target.x;
      this.hero.targetY = target.y;
    }
  }

  private performBasicAttack(target: MonsterEntity) {
    this.markCombat();
    const isXp = this.now() < this.hero.xpActiveUntil;
    this.hero.attackCd =
      (this.hero.classId === 'gunner'
        ? 0.34
        : this.hero.classId === 'vampire'
        ? 0.42
        : this.hero.classId === 'archer'
        ? 0.44
        : 0.56) * (isXp ? 0.72 : 1.0);
    if(target.elite && Math.random()*100>=this.build.hit){
      this.addFloatingText(target.x,target.y-52,'未命中','#cbd5e1');
      return;
    }
    const basicKind: HeroActionKind =
      this.hero.classId === 'mage' || this.hero.classId === 'necromancer'
        ? 'cast'
        : this.hero.classId === 'archer' || this.hero.classId === 'gunner'
        ? 'shoot'
        : 'slash';
    this.triggerHeroAction(basicKind, this.hero.classId === 'gunner' ? 0.25 : 0.34);
    const classDef = HERO_CLASSES[this.hero.classId];
    const { damage, isCrit, suppressed } = this.calcHeroDamage(this.hero.classId === 'gunner' ? 0.86 : 1.0, target);

    if (this.hero.classId === 'mage') {
      sound.playSlash(false);
      this.projectiles.push({
        id: this.idCounter++,
        x: this.hero.x,
        y: this.hero.y - 16,
        tx: target.x,
        ty: target.y,
        targetMonsterId: target.id,
        speed: 560,
        damage,
        isCrit,
        color: '#38bdf8',
        radius: 8,
        kind: 'orb',
        isMagic: true,
        life: 1.0,
      });
    } else if (this.hero.classId === 'necromancer') {
      sound.playSlash(false);
      this.necroBasicHits++;
      const cap = isXp ? 6 : 4;
      if (this.necroBasicHits % 4 === 0 && this.summons.filter((s) => s.kind !== 'reaper').length < cap) {
        this.spawnNecroSummon('skeleton', this.hero.x + (Math.random() - 0.5) * 70, this.hero.y + (Math.random() - 0.5) * 50);
      }
      this.projectiles.push({
        id: this.idCounter++,
        x: this.hero.x,
        y: this.hero.y - 16,
        tx: target.x,
        ty: target.y,
        targetMonsterId: target.id,
        speed: 580,
        damage,
        isCrit,
        color: isCrit ? '#c084fc' : '#2dd4bf',
        radius: 9,
        kind: 'soul',
        isMagic: true,
        life: 1.0,
      });
    } else if (this.hero.classId === 'archer') {
      sound.playArrowShot(false);
      this.projectiles.push({
        id: this.idCounter++,
        x: this.hero.x,
        y: this.hero.y - 16,
        tx: target.x,
        ty: target.y,
        targetMonsterId: target.id,
        speed: 800,
        damage,
        isCrit,
        color: isCrit ? '#fde047' : '#34d399',
        radius: 9,
        kind: 'arrow',
        isMagic: false,
        life: 0.9,
      });
    } else if (this.hero.classId === 'gunner') {
      sound.playGunshot(false);
      this.spawnBurstParticles(
        this.hero.x + Math.cos(this.hero.facing) * 20,
        this.hero.y - 18 + Math.sin(this.hero.facing) * 10,
        '#fde047',
        3,
        90
      );
      this.projectiles.push({
        id: this.idCounter++,
        x: this.hero.x + Math.cos(this.hero.facing) * 16,
        y: this.hero.y - 18 + Math.sin(this.hero.facing) * 10,
        tx: target.x,
        ty: target.y,
        targetMonsterId: target.id,
        speed: 960,
        damage,
        isCrit,
        color: isCrit ? '#fde047' : '#c084fc',
        radius: 8,
        kind: 'bullet',
        isMagic: false,
        life: 0.75,
      });
    } else {
      sound.playSlash(false);
      this.slashes.push({
        x: this.hero.x,
        y: this.hero.y,
        angle: this.hero.facing,
        radius: 75,
        color: classDef.accentColor,
        secondaryColor: '#ffffff',
        life: 0.2,
        maxLife: 0.2,
        kind: this.hero.classId === 'vampire' ? 'claw' : 'arc',
      });
      const actualDamage = this.applyDamageToMonster(target, damage, isCrit, false, suppressed, false, false);
      if (this.hero.classId === 'vampire') {
        this.lifeSteal(Math.round(actualDamage * 0.08));
      }
    }
  }

  private updateDeployedPets(dt: number) {
    const deployed = this.eudemons.filter((p) => p.state === 'deployed' && !p.isDead);
    const safe = MAPS[this.mapId].isSafeZone;

    deployed.forEach((pet, idx) => {
      const sp = EUDEMON_SPECIES[pet.speciesId] || EUDEMON_SPECIES.kailong;
      pet.animPhase += dt * 7;
      if (pet.attackCd > 0) pet.attackCd = Math.max(0, pet.attackCd - dt);
      if (pet.hurtFlash > 0) pet.hurtFlash = Math.max(0, pet.hurtFlash - dt);

      const formAngle = this.hero.facing + Math.PI + (idx === 0 ? -0.75 : idx === 1 ? 0.75 : 0);
      const guardX = this.hero.x + Math.cos(formAngle) * 68;
      const guardY = this.hero.y + Math.sin(formAngle) * 52;

      let target: MonsterEntity | null = null;
      if (!safe) {
        const selected = this.monsters.find((m) => m.id === this.selectedTargetId);
        if (selected && Math.hypot(selected.x - this.hero.x, selected.y - this.hero.y) < 420) {
          target = selected;
        } else {
          target = this.findNearestMonster(this.hero.x, this.hero.y, 340);
        }
      }

      if (target) {
        const dist = Math.hypot(target.x - pet.x, target.y - pet.y);
        pet.facing = Math.atan2(target.y - pet.y, target.x - pet.x);

        if (dist > sp.skillRange + target.radius - 10) {
          const speed = 265;
          pet.x += ((target.x - pet.x) / dist) * speed * dt;
          pet.y += ((target.y - pet.y) / dist) * speed * dt;
        } else if (pet.attackCd <= 0) {
          pet.attackCd = 0.85;
          const petAtk = Math.max(pet.patk, pet.matk);
          const isCrit = Math.random() < 0.22 + (pet.luck - 50) * 0.002;
          const dmg = Math.max(12, Math.round((petAtk * 1.15 - target.def * 0.35) * (isCrit ? 1.65 : 1.0)));

          if (sp.skillRange > 120) {
            this.projectiles.push({
              id: this.idCounter++,
              x: pet.x,
              y: pet.y - 14,
              tx: target.x,
              ty: target.y,
              targetMonsterId: target.id,
              speed: 520,
              damage: dmg,
              isCrit,
              color: sp.primaryColor,
              radius: 9,
              fromPet: true,
              aoeRadius: sp.id === 'nianshou' || sp.id === 'miracle_dragon' ? 75 : 0,
              life: 1.0,
            });
          } else {
            this.slashes.push({
              x: pet.x,
              y: pet.y,
              angle: pet.facing,
              radius: 62,
              color: sp.primaryColor,
              secondaryColor: sp.auraColor,
              life: 0.24,
              maxLife: 0.24,
              kind: 'arc',
            });
            this.applyDamageToMonster(target, dmg, isCrit, false, false, true, false);
          }
        }
      } else {
        const dx = guardX - pet.x;
        const dy = guardY - pet.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 340) {
          pet.x = guardX;
          pet.y = guardY;
        } else if (dist > 6) {
          const speed = Math.min(310, dist * 4.5);
          pet.x += (dx / dist) * speed * dt;
          pet.y += (dy / dist) * speed * dt;
          pet.facing = Math.atan2(dy, dx);
        }
      }
    });
  }

  private updateMonsters(dt: number, _now: number) {
    const epoch = this.mapEpoch;
    const mapDef = MAPS[this.mapId];
    if (mapDef.isSafeZone) return;

    for (let idx = this.monsters.length - 1; idx >= 0; idx--) {
      if (this.mapEpoch !== epoch) return;
      const m = this.monsters[idx];
      if (!m) continue;
      if (m.isBoss && m.brokenUntil && this.now() < m.brokenUntil) {
        m.isMoving = false;
        if (m.hurtFlash > 0) m.hurtFlash = Math.max(0, m.hurtFlash - dt);
        continue;
      }
      const status=m.effect;
      if(status){
        if(status.until<=this.worldTime)m.effect=undefined;
        else if(status.damage>0 && this.worldTime>=status.next){
          status.next+=1;
          this.applyDamageToMonster(m,status.damage,false,true);
          if(m.hp<=0)continue;
        }else if(status.name==='眩晕'||status.name==='冰冻')continue;
      }
      m.animPhase += dt * (m.isBoss ? 4.2 : m.isTreasureGoblin ? 10.5 : 6.0);
      if (m.hurtFlash > 0) m.hurtFlash = Math.max(0, m.hurtFlash - dt);
      if (m.attackCd > 0) m.attackCd = Math.max(0, m.attackCd - dt);
      if (m.attackAnimTimer && m.attackAnimTimer > 0) {
        m.attackAnimTimer = Math.max(0, m.attackAnimTimer - dt);
      }
      if ((m.isBoss || m.elite) && m.specialCd > 0) m.specialCd = Math.max(0, m.specialCd - dt);
      m.isMoving = false;

      // Golden Treasure Goblin Fleeing AI!
      if (m.isTreasureGoblin) {
        m.escapeTimer = (m.escapeTimer ?? 20) - dt;
        if (Math.random() < dt * 7) {
          this.particles.push({
            x: m.x + (Math.random() - 0.5) * 18,
            y: m.y - 8,
            z: 8,
            vx: (Math.random() - 0.5) * 40,
            vy: (Math.random() - 0.5) * 30,
            vz: 40 + Math.random() * 45,
            size: 3.2,
            color: '#fde047',
            alpha: 1,
            life: 0.45,
            maxLife: 0.45,
            glow: true,
          });
        }
        if (m.escapeTimer <= 0) {
          this.slashes.push({
            x: m.x,
            y: m.y,
            angle: 0,
            radius: 75,
            color: '#fde047',
            secondaryColor: '#f59e0b',
            life: 0.5,
            maxLife: 0.5,
            kind: 'ring',
          });
          this.addFloatingText(m.x, m.y - 60, '💰 宝藏地精钻入传送门逃走了!', '#fde047', 15, true);
          this.pushChat('system', '【奇遇结束】黄金宝藏地精打开空间门逃走了！下次看到记得第一时间开加速追击！');
          if (this.selectedTargetId === m.id) this.selectedTargetId = null;
          this.monsters.splice(idx, 1);
          continue;
        }
        const awayX = m.x - this.hero.x;
        const awayY = m.y - this.hero.y;
        const dist = Math.max(1, Math.hypot(awayX, awayY));
        const spd = m.hurtFlash > 0 ? m.speed * 0.62 : m.speed;
        let vx = (awayX / dist) * spd;
        let vy = (awayY / dist) * spd;
        // Gently steer away from map edges so it runs in a playable loop
        if (m.x < 160) vx = Math.abs(vx) + 60;
        if (m.x > mapDef.width - 160) vx = -Math.abs(vx) - 60;
        if (m.y < 160) vy = Math.abs(vy) + 60;
        if (m.y > mapDef.height - 160) vy = -Math.abs(vy) - 60;
        const vLen = Math.max(1, Math.hypot(vx, vy));
        m.x = Math.max(70, Math.min(mapDef.width - 70, m.x + (vx / vLen) * spd * dt));
        m.y = Math.max(70, Math.min(mapDef.height - 70, m.y + (vy / vLen) * spd * dt));
        this.resolvePropCollisions(m, m.radius * 0.65);
        m.isMoving = true;
        if (Math.abs(vx) > 10 || Math.abs(vy) > 10) m.facing = Math.atan2(vy, vx);
        continue;
      }

      // Apply knockback decay
      if (Math.hypot(m.kbX, m.kbY) > 6) {
        m.x += m.kbX * dt;
        m.y += m.kbY * dt;
        m.kbX *= Math.pow(0.08, dt);
        m.kbY *= Math.pow(0.08, dt);
        this.resolvePropCollisions(m, m.radius * 0.65);
      }

      const distHero = Math.hypot(this.hero.x - m.x, this.hero.y - m.y);
      const distSpawn = Math.hypot(m.spawnX - m.x, m.spawnY - m.y);

      // Leash hysteresis: once pulled past 680px, calmly return to <=340px before re-aggroing
      if (m.leashReturning) {
        if (distSpawn <= 340) {
          m.leashReturning = false;
        } else {
          m.aiState = 'wander';
          m.wanderTargetX = m.spawnX;
          m.wanderTargetY = m.spawnY;
        }
      }
      if (!m.leashReturning) {
        if (distSpawn > 680 && !m.isBoss) {
          m.leashReturning = true;
          m.aiState = 'wander';
          m.wanderTargetX = m.spawnX;
          m.wanderTargetY = m.spawnY;
        } else if (distHero <= m.aggroRange || m.hurtFlash > 0) {
          m.aiState = 'chase';
        }
      }

      if (m.aiState === 'chase' || m.aiState === 'attack') {
        const stopAttackDist = m.attackRange + m.radius + 18;
        const resumeChaseDist = stopAttackDist + 16;
        // Trigger Boss Telegraphed AoE Skill!
        if (m.elite && m.specialCd <= 0 && distHero < 240) {
          m.specialCd = 6;
          this.telegraphs.push({ id: this.idCounter++, kind: 'circle', x: this.hero.x, y: this.hero.y,
            angle: 0, radius: m.elite === '磐石' ? 105 : 75, elapsed: 0, duration: m.elite === '急袭' ? .7 : 1.2,
            damage: m.atk * 1.5, attackerBp: m.battlePower, color: '#fb923c', label: m.name + '·震击' });
        } else if (m.isBoss && m.specialCd <= 0 && distHero <= 380) {
          m.specialCd = m.enraged ? 4.4 + Math.random() * 1.4 : 5.2 + Math.random() * 1.6;
          m.attackCd = 1.25;
          this.castBossTelegraph(m);
        } else if (distHero > m.aggroRange * 1.9 && !m.isBoss) {
          m.aiState = 'idle';
        } else if (distHero <= (m.aiState === 'attack' ? resumeChaseDist : stopAttackDist)) {
          m.aiState = 'attack';
          const hdx = this.hero.x - m.x;
          const hdy = this.hero.y - m.y;
          if (Math.abs(hdx) > 10 || Math.abs(hdy) > 10) {
            m.facing = Math.atan2(hdy, hdx);
          }
          if (m.attackCd <= 0) {
            m.attackCd = m.isBoss ? 1.15 : 1.35;
            m.attackAnimDuration = 0.3;
            m.attackAnimTimer = 0.3;
            const beforeHit=this.hero.hp;
            this.applyDamageToHero(m.atk, m.battlePower, { isBoss: m.isBoss, source: m.name });
            if(m.elite==='汲血' && this.hero.hp<beforeHit) m.hp=Math.min(m.maxHp,m.hp+Math.round(m.maxHp*.02));
            if (this.mapEpoch !== epoch) return;
            if (m.attackRange >= 140 && distHero > 75) {
              this.slashes.push({
                x: m.x,
                y: m.y,
                tx: this.hero.x,
                ty: this.hero.y,
                angle: m.facing,
                radius: m.isBoss ? 78 : 54,
                color: m.accentColor || m.color,
                secondaryColor: '#ef4444',
                life: 0.34,
                maxLife: 0.34,
                kind: 'bolt',
              });
            } else {
              this.slashes.push({
                x: this.hero.x,
                y: this.hero.y,
                angle: m.facing,
                radius: m.isBoss ? 86 : 58,
                color: '#ef4444',
                secondaryColor: m.accentColor || '#fca5a5',
                life: 0.32,
                maxLife: 0.32,
                kind: 'claw',
              });
            }
            if (m.isBoss) {
              this.slashes.push({
                x: this.hero.x,
                y: this.hero.y,
                angle: 0,
                radius: 82,
                color: m.color,
                secondaryColor: '#ef4444',
                life: 0.34,
                maxLife: 0.34,
                kind: 'ring',
              });
            }
          }
        } else {
          m.aiState = 'chase';
          const dx = this.hero.x - m.x;
          const dy = this.hero.y - m.y;
          const prevX = m.x;
          const prevY = m.y;
          const step = Math.min(Math.max(0, distHero - stopAttackDist * 0.85), m.speed * dt);
          if (step > 0.1) {
            m.x += (dx / distHero) * step;
            m.y += (dy / distHero) * step;
            this.resolvePropCollisions(m, m.radius * 0.65);
            m.isMoving = Math.hypot(m.x - prevX, m.y - prevY) > 0.15;
          }
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            m.facing = Math.atan2(dy, dx);
          }
        }
      } else {
        m.wanderTimer -= dt;
        if (m.wanderTimer <= 0) {
          m.wanderTimer = 2.4 + Math.random() * 3.5;
          const ang = Math.random() * Math.PI * 2;
          const r = 40 + Math.random() * 110;
          m.wanderTargetX = Math.max(80, Math.min(mapDef.width - 80, m.spawnX + Math.cos(ang) * r));
          m.wanderTargetY = Math.max(80, Math.min(mapDef.height - 80, m.spawnY + Math.sin(ang) * r));
        }
        const dx = m.wanderTargetX - m.x;
        const dy = m.wanderTargetY - m.y;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          const prevX = m.x;
          const prevY = m.y;
          const step = Math.min(d, m.speed * 0.45 * dt);
          m.x += (dx / d) * step;
          m.y += (dy / d) * step;
          this.resolvePropCollisions(m, m.radius * 0.65);
          const moved = Math.hypot(m.x - prevX, m.y - prevY);
          if (moved < step * 0.25 && !m.leashReturning) {
            // Avoid oscillating against a rock/tree: stop cleanly and pick a new destination later
            m.wanderTargetX = m.x;
            m.wanderTargetY = m.y;
            m.wanderTimer = Math.min(m.wanderTimer, 1.1);
            m.isMoving = false;
          } else {
            m.isMoving = moved > 0.12;
            if (Math.abs(dx) > 10 || Math.abs(dy) > 10) m.facing = Math.atan2(dy, dx);
          }
        }
      }
    }

    // Gentle monster-monster separation prevents overlapping sprites from Z-fighting/flickering
    const count = this.monsters.length;
    for (let i = 0; i < count; i++) {
      const a = this.monsters[i];
      if (a.isTreasureGoblin) continue;
      for (let j = i + 1; j < count; j++) {
        const b = this.monsters[j];
        if (b.isTreasureGoblin) continue;
        const minDist = (a.radius + b.radius) * 0.78;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) >= minDist || Math.abs(dy) >= minDist) continue;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;
        const overlap = Math.min(minDist - dist, 95 * dt);
        const nx = dist > 0.01 ? dx / dist : (i % 2 ? 1 : -1);
        const ny = dist > 0.01 ? dy / dist : 0.35;
        const push = overlap * 0.5;
        if (!a.isBoss) {
          a.x = Math.max(60, Math.min(mapDef.width - 60, a.x - nx * push));
          a.y = Math.max(60, Math.min(mapDef.height - 60, a.y - ny * push));
        }
        if (!b.isBoss) {
          b.x = Math.max(60, Math.min(mapDef.width - 60, b.x + nx * push));
          b.y = Math.max(60, Math.min(mapDef.height - 60, b.y + ny * push));
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      // A previous impact can finish a trial and remove every projectile.
      if (!p) break;
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.pierce && p.vx !== undefined && p.vy !== undefined) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const hitIds = (p.hitIds ??= []);
        for (const m of [...this.monsters]) {
          if (hitIds.includes(m.id)) continue;
          if (Math.hypot(m.x - p.x, m.y - (p.y + 12)) <= m.radius + p.radius + 14) {
            hitIds.push(m.id);
            this.spawnBurstParticles(m.x, m.y - 12, p.color, 7, 105);
            if (p.knockback && !m.isBoss) {
              const spd = Math.max(1, Math.hypot(p.vx, p.vy));
              m.kbX += (p.vx / spd) * p.knockback;
              m.kbY += (p.vy / spd) * p.knockback;
            }
            const wasAlive = m.hp > 0;
            const dealt = this.applyDamageToMonster(m, p.damage, p.isCrit, false, false, p.fromPet, p.isMagic ?? false, false, p.skillTag);
            if (p.lifestealPct && dealt > 0) {
              this.lifeSteal(Math.round(dealt * p.lifestealPct));
            }
            if (p.raiseSkeletonOnKill && wasAlive && m.hp <= 0) {
              this.spawnNecroSummon('skeleton', m.x, m.y);
            }
          }
        }
        continue;
      }

      const target = p.targetMonsterId ? this.monsters.find((m) => m.id === p.targetMonsterId) : null;
      if (target) {
        p.tx = target.x;
        p.ty = target.y;
      }

      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      const isMagic = p.isMagic ?? true;

      if (dist <= step + 18) {
        this.spawnBurstParticles(p.tx, p.ty, p.color, p.frostNova ? 18 : 10, p.frostNova ? 150 : 110);
        if (p.aoeRadius && p.aoeRadius > 0) {
          this.slashes.push({
            x: p.tx,
            y: p.ty,
            angle: 0,
            radius: p.aoeRadius,
            color: p.color,
            secondaryColor: p.frostNova ? '#bae6fd' : '#ffffff',
            life: p.frostNova ? 0.42 : 0.28,
            maxLife: p.frostNova ? 0.42 : 0.28,
            kind: p.frostNova ? 'frost_ring' : 'ring',
          });
          [...this.monsters].forEach((m) => {
            const md = Math.hypot(m.x - p.tx, m.y - p.ty);
            if (md <= p.aoeRadius! + m.radius) {
              if (p.knockback && !m.isBoss && md > 1) {
                m.kbX += ((m.x - p.tx) / md) * p.knockback;
                m.kbY += ((m.y - p.ty) / md) * p.knockback;
              }
              this.applyDamageToMonster(m, p.damage, p.isCrit, false, false, p.fromPet, isMagic);
            }
          });
        } else if (target) {
          const dealt = this.applyDamageToMonster(target, p.damage, p.isCrit, false, false, p.fromPet, isMagic);
          if (p.lifestealPct && dealt > 0) {
            this.lifeSteal(Math.round(dealt * p.lifestealPct));
            this.slashes.push({
              x: target.x,
              y: target.y,
              tx: this.hero.x,
              ty: this.hero.y,
              angle: 0,
              radius: 26,
              color: '#f43f5e',
              secondaryColor: '#fda4af',
              life: 0.28,
              maxLife: 0.28,
              kind: 'drain_beam',
            });
          }
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
  }

  private updateLoot(dt: number, now: number) {
    for (let i = this.groundLoot.length - 1; i >= 0; i--) {
      const l = this.groundLoot[i];
      const elapsed = now - l.spawnTime;
      if (elapsed > 180000 && !this.allowsLoot(l)) {
        this.groundLoot.splice(i, 1);
        continue;
      }

      const isCurrency = l.category === 'gold' || l.category === 'ms';
      if (elapsed < 420) {
        const ease = 1 - Math.pow(1 - elapsed / 420, 3);
        l.x = l.startX + (l.targetX - l.startX) * ease;
        l.y = l.startY + (l.targetY - l.startY) * ease;
      } else if (isCurrency) {
        const dx = this.hero.x - l.x;
        const dy = this.hero.y - l.y;
        const dist = Math.hypot(dx, dy);
        if (l.magnetized || dist <= CURRENCY_MAGNET_RADIUS) {
          l.magnetized = true;
          if (dist <= 44) {
            this.pickupLoot(l);
            continue;
          }
          const pullSpeed =
            420 +
            Math.min(480, (elapsed - 420) * 0.45) +
            (1 - Math.min(1, dist / CURRENCY_MAGNET_RADIUS)) * 280;
          const step = pullSpeed * dt;
          if (step >= dist - 28) {
            this.pickupLoot(l);
            continue;
          }
          l.x += (dx / dist) * step;
          l.y += (dy / dist) * step;
          l.targetX = l.x;
          l.targetY = l.y;
          if (Math.random() < dt * 16) {
            this.particles.push({
              x: l.x,
              y: l.y - 6,
              z: 10,
              vx: -(dx / dist) * 28,
              vy: -(dy / dist) * 20,
              vz: 18,
              size: l.category === 'ms' ? 2.6 : 2.0,
              color: l.category === 'ms' ? '#fbbf24' : '#fef08a',
              alpha: 0.78,
              life: 0.24,
              maxLife: 0.24,
              glow: true,
            });
          }
          continue;
        }
        l.x = l.targetX;
        l.y = l.targetY;
      } else {
        l.x = l.targetX;
        l.y = l.targetY;
      }

      if (this.allowsLoot(l) && elapsed >= 420 * 0.85 && Math.hypot(this.hero.x - l.x, this.hero.y - l.y) <= 72) {
        this.pickupLoot(l);
      }
    }
  }

  private updateVfx(dt: number) {
    this.pool.step(dt);

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    if (this.slashes.length > 36) {
      this.slashes.splice(0, this.slashes.length - 36);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
    if (this.afterimages.length > 14) {
      this.afterimages.splice(0, this.afterimages.length - 14);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      this.speechBubbles[i].life -= dt;
      if (this.speechBubbles[i].life <= 0) this.speechBubbles.splice(i, 1);
    }
  }

  public spawnBurstParticles(x: number, y: number, color: string, count: number, speed: number) {
    const { quality, effects } = this.journal.settings;
    count = Math.min([90, 180, 320][quality] - this.particles.length, Math.round(count * effects / 100));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.7);
      const particle = this.pool.take();
      Object.assign(particle, {
        x,
        y,
        z: 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.7,
        vz: 70 + Math.random() * 110,
        size: 2.5 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        glow: true,
      });
      this.particles.push(particle);
    }
  }

  public addSpeechBubble(x: number, y: number, text: string, color: string, duration = 3.0) {
    this.speechBubbles.push({
      id: this.idCounter++,
      x,
      y,
      text,
      color,
      life: duration,
      maxLife: duration,
    });
    if (this.speechBubbles.length > 4) this.speechBubbles.shift();
  }

  public addFloatingText(x: number, y: number, text: string, color: string, size = 15, isCrit = false) {
    if(!this.journal.settings.numbers && /^(暴击 |[-+]?\d|合体抵挡)/.test(text))return;
    if (this.floatingTexts.length >= 36) {
      const nonCritIdx = this.floatingTexts.findIndex((f) => !f.isCrit);
      this.floatingTexts.splice(nonCritIdx >= 0 ? nonCritIdx : 0, 1);
    }
    this.floatingTexts.push({
      id: this.floatIdCounter++,
      x,
      y,
      vy: isCrit ? -68 : -44,
      text,
      color,
      size,
      isCrit,
      life: isCrit ? 1.1 : 0.85,
      maxLife: isCrit ? 1.1 : 0.85,
    });
  }

  public pushChat(channel: ChatMessage['channel'], text: string) {
    const d = new Date();
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
      d.getSeconds()
    ).padStart(2, '0')}`;
    this.chatLog = [...this.chatLog.slice(-39), { id: this.chatIdCounter++, time, channel, text }];
  }

  public findNearestMonster(x: number, y: number, maxRange: number): MonsterEntity | null {
    let best: MonsterEntity | null = null;
    let bestDist = maxRange;
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    return best;
  }

  public getWorldTime(): number {
    return this.worldTime;
  }

  private roster: UiSnapshot['eudemons'] = [];

  // Level and rebirth changes recalculate the derived stats. Walking alone should
  // not invalidate the panel's sorted roster or its list of evolution candidates.
  private snapshotRoster() {
    const old = this.roster;
    let next = old;
    for (let i = 0; i < this.eudemons.length; i++) {
      const pet = this.eudemons[i];
      const prev = old[i];
      if (prev && prev.id === pet.id && prev.state === pet.state && prev.hp === pet.hp &&
          prev.isDead === pet.isDead && prev.level === pet.level && prev.exp === pet.exp &&
          prev.rebirthCount === pet.rebirthCount) continue;
      if (next === old) next = old.slice();
      next[i] = { ...pet };
    }
    if (next.length !== this.eudemons.length) next = next.slice(0, this.eudemons.length);
    this.roster = next;
    return next;
  }

  public emitUiSnapshot(force = false) {
    if (!this.onUiUpdate) return;
    if (force) this.lastUiPush = this.now();

    const target = this.monsters.find((m) => m.id === this.selectedTargetId) || null;
    const now = this.now();
    const activeBanner = this.bossBanner && now < this.bossBanner.until ? this.bossBanner : null;
    addScore(this.progress,0);
    const mountedPet = this.hero.mountedPetId
      ? this.eudemons.find((p) => p.id === this.hero.mountedPetId) || null
      : null;

    const synPet = this.getActiveSynergyPet();
    const synSkill = synPet ? EUDEMON_SYNERGY_SKILLS[synPet.speciesId] || EUDEMON_SYNERGY_SKILLS.kailong : null;
    const activeGoblin = this.monsters.find((m) => m.isTreasureGoblin) || null;
    const totalBossDmg = target && target.isBoss ? (target.heroDamage || 0) + (target.rivalDamage || 0) : 0;

    this.onUiUpdate({
      settings: { ...this.journal.settings }, clock: this.now(),
      potionSeconds: Math.max(0, Math.ceil((this.potionUntil - this.now()) / 1000)), missionPet: this.journal.mission?.pet,
      hero: { ...this.hero, skillCds: { ...this.hero.skillCds }, equipment: { ...this.hero.equipment } },
      mapId: this.mapId,
      eudemons: this.snapshotRoster(),
      hatchSlots: this.hatchSlots,
      bag: this.bag,
      positions:this.progress.positions,
      stages: fields.map(id => ({
        id,unlocked:this.isUnlocked(id),difficulty:this.progress.runs[fields.indexOf(id)].difficulty,stars:[...this.progress.stars[fields.indexOf(id)]],
        total: count(id, this.stages[id]),
        defeated: this.stages[id]?.defeated.length ?? 0,
        cleared: Boolean(this.stages[id]?.cleared || (this.stages[id]?.defeated.length ?? 0) >= count(id, this.stages[id])),
      })),
      bossStates: Array.from(this.bossStates.values()).map((b) => ({ ...b })),
      selectedTarget: target
        ? {
            id: target.id,
            name: target.name,
            level: target.level,
            battlePower: target.battlePower,
            hp: target.hp,
            maxHp: target.maxHp,
            isBoss: target.isBoss,
            bossTier: target.bossTier,
            enraged: target.enraged,
            stagger: target.stagger,
            maxStagger: target.maxStagger,
            broken: Boolean(target.brokenUntil && now < target.brokenUntil),
            isTreasureGoblin: target.isTreasureGoblin,
            escapeTimer: target.escapeTimer,
            leadingRace: (target.heroDamage ?? 0) >= (target.rivalDamage ?? 0),
            heroDamageShare:
              target.isBoss && (target.rivalDamage || 0) > 0 && totalBossDmg > 0
                ? Math.round(((target.heroDamage || 0) / totalBossDmg) * 100)
                : undefined,
            topRivalName: target.topRivalName,
          }
        : null,
      chatLog: this.chatLog,
      autoBattle: this.autoBattle,
      soundMuted: sound.muted,
      bgmMuted: sound.bgmMuted,
      hapticsEnabled: sound.hapticsEnabled,
      canMount: Boolean(this.getEligibleMountPet()),
      mountedPetName: mountedPet?.name || null,
      activeQuest: this.getActiveQuestSnapshot(),
      stageGuide: this.getStageGuide(),
      bossBanner: activeBanner,
      tower:
        this.mapId === 'tower'
          ? {
              trial:this.trial?(trials[this.trial.id]+' · '+(this.trial.id===5?'第 '+this.trial.wave+' 波':Math.ceil(this.trial.limit-this.trial.seconds)+'s')):undefined,
              floor: this.towerFloor,
              maxFloor: this.hero.towerMaxFloor || 0,
              remainingEnemies: this.monsters.length,
              floorCleared: this.towerFloorCleared,
              bossName: this.towerBossName,
              recommendedBp: this.towerRecBp,
            }
          : null,
      comboBonusPct: this.getComboBonuses().pct,
      nobilityDropBonus: this.nobilityDropBonus + this.affixStats.dropPct,
      petSynergy:
        synPet && synSkill
          ? {
              petName: synPet.name,
              petPortrait: EUDEMON_SPECIES[synPet.speciesId]?.portrait || './assets/pet_kailong.webp',
              petStars: synPet.stars,
              skill: synSkill,
              cdRemain: Math.max(0, ((this.hero.petSynergyCdUntil || 0) - now) / 1000),
            }
          : null,
      pendingOfflineReward: this.pendingOfflineReward ? { ...this.pendingOfflineReward } : null,
      goblinAlert: activeGoblin ? { remainingSec: Math.max(0, activeGoblin.escapeTimer || 0) } : null,
      minimapMonsters: this.monsters.map((m) => ({
        x: m.x,
        y: m.y,
        isBoss: m.isBoss,
        isGoblin: m.isTreasureGoblin,
      })),
      minimapRivals: this.rivals
        .filter((r) => r.respawnAt === 0)
        .map((r) => ({ x: r.x, y: r.y, hostile: r.hostile })),
      minimapPets: this.eudemons
        .filter((p) => p.state === 'deployed' && !p.isDead)
        .map((p) => ({ x: p.x, y: p.y })),
      minimapLootCount: this.groundLoot.length,
      heroWard: Math.round(this.heroWard),
      activeSkinId: getActiveSkin(this.hero.classId, this.journal.skinId).id,
      summonCount: this.summons.length,
      corpseCount: this.corpses.length,
      xpDurationMs: this.xpDurationMs,
      activeBuffs: this.getActiveBuffs(now),
      towerRecap: this.towerClearRecap,
    });
  }
}
