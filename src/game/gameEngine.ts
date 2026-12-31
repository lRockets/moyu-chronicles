import { incomingDamage, Leech } from './combat/damage';
import { spawns, fields, isField, newStage, count, invasion, type Stages } from './world/stages';
import { computeStageGuide } from './world/guidance';
import { createJournal, refreshDay, eventId, medals, type Journal } from './quests/journal';
import { clearHistory, writeSlot } from './save/backups';
import { rollGear, salvageValue } from './equipment/drops';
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
  ActiveQuestSnapshot,
  Afterimage,
  BagItem,
  BatchEvolutionResult,
  BossState,
  BossTelegraph,
  CharacterSlotSummary,
  ChatMessage,
  EquipSlot,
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
  UiSnapshot,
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
  private pool = new ParticlePool();
  public particles = this.pool.active;
  public journal: Journal;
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
  private chatIdCounter = 1;
  private floatIdCounter = 1;
  private comboQueue: Array<{ executeAt: number; targetId: string; skill: SkillDef; hitIdx: number }> = [];
  private stages: Stages = {};
  private lastUiPush = 0;
  private lastSaveTime = 0;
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
      return parseSave(raw);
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
      facing: 0,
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
    return computeStageGuide({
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
        this.enterMap(guide.recommendedStageId);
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
        this.enterMap(guide.target.mapId);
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
    if (!this.stageClearNotice) return;
    this.stageClearNotice = null;
    this.emitUiSnapshot(true);
  }

  public restartStage() {
    if (!isField(this.mapId) || this.death || this.stage?.left !== 0) return;
    const wasCleared = Boolean(this.stages[this.mapId]?.cleared || this.stage?.left === 0);
    this.stages[this.mapId] = newStage(wasCleared);
    this.stageClearNotice = null;
    this.initBossTrackers();
    this.enterMap(this.mapId, undefined, undefined, false, true);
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
      this.stages[mapId] = newStage(Boolean(existingRun?.cleared || existingCleared));
      this.initBossTrackers();
    }
    const keep = !shouldRestart && this.mapEpoch > 0 && isField(mapId) && this.mapId === mapId;
    const mapDef = MAPS[mapId];
    this.stageClearNotice = null;
    this.mapEpoch += 1;
    this.snapCameraNextFrame = true;
    this.mapId = mapId;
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
    this.slashes = [];
    this.pool.reset();
    this.floatingTexts = [];
    this.bossBanner = null;
    this.afterimages = [];
    this.comboQueue = [];
    if (!keep) this.meter = new BattleMeter();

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
      this.pushChat('system', `已进入【${mapDef.name}】— ${mapDef.subtitle}`);
      this.saveGame();
    }
    this.emitUiSnapshot(true);
  }

  private updateDynamicBgm() {
    if (MAPS[this.mapId].isSafeZone) {
      sound.setBgmTrack('sanctuary');
      return;
    }
    const nearBoss = this.monsters.some(
      (m) => m.isBoss && Math.hypot(m.x - this.hero.x, m.y - this.hero.y) < 460
    );
    sound.setBgmTrack(nearBoss ? 'boss' : 'wild');
  }

  private spawnMonstersForMap(mapId: MapId) {
    if (mapId === 'tower') return this.spawnTowerFloor(this.towerFloor);
    if (!isField(mapId)) return;
    const run = this.stages[mapId] ??= newStage();
    const points = run.invasion ? spawns[mapId].concat(invasion) : spawns[mapId];
    points.forEach(([id,x,y], i) => {
      if (run.defeated.includes(i)) return;
      const m = this.spawnMonster(id,x,y);
      m.stageIndex = i;
      if (i >= spawns[mapId].length) {
        if (!m.elite) makeElite(m);
        m.name = '入侵 · ' + m.name;
        m.aiState = 'chase';
      }
    });
  }

  // ==================== AI RIVAL ADVENTURERS (主城活人感 + 野外抢BOSS) ====================

  private spawnRivalsForMap(mapId: MapId) {
    this.rivals = [];
    if (mapId === 'tower') return;

    const mapDef = MAPS[mapId];
    const shuffled = [...RIVAL_PROFILES].sort(() => Math.random() - 0.5);
    const count = mapId === 'cronus' ? 3 : 2;
    const baseBp = Math.max(22, mapDef.recommendedBp || 35);

    for (let i = 0; i < count; i++) {
      const prof = shuffled[i % shuffled.length];
      const tier = NOBILITY_TIERS[prof.nobilityRank] || NOBILITY_TIERS[1];
      const sx =
        mapId === 'cronus'
          ? 560 + i * 240 + (Math.random() - 0.5) * 90
          : 520 + i * 480 + (Math.random() - 0.5) * 140;
      const sy =
        mapId === 'cronus'
          ? 520 + (i % 2 === 0 ? -90 : 120)
          : 460 + i * 260;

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
        const range = (r.classId === 'archer' ? 235 : r.classId === 'gunner' ? 225 : r.classId === 'mage' ? 210 : 88) + targetMob.radius;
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

  private damageHostileRivals(cx: number, cy: number, radius: number, damage: number, isCrit: boolean) {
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

  public enterMagicTower(floor?: number) {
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
      [680, 410],
      [680, 710],
      [940, 380],
      [940, 740],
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
    const run = this.stages.treeheart ??= newStage();
    if (run.invasion) return false;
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
    if (!entity.isBoss && this.mapId !== 'tower' && Math.random() < .09) makeElite(entity);
    this.monsters.push(entity);
    return entity;
  }

  // ==================== COLLISION RESOLUTION (圆滑绕柱风筝!) ====================

  private resolvePropCollisions(pos: { x: number; y: number }, entityRadius: number) {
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
    this.hero.dashCdUntil = now + 2200;
    this.hero.invincibleUntil = now + 300;
    sound.playDash();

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
          this.hero.classId === 'mage'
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
    if (this.stage?.left === 0 || (this.mapId === 'tower' && this.towerFloorCleared)) return;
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
        return { kind: 'cast', duration: 0.46 };
      default:
        return { kind: 'slash', duration: 0.42 };
    }
  }

  public castSkill(skillIndex: number, angle?: number): boolean {
    if (this.death) return false;
    sound.unlock();
    const classDef = HERO_CLASSES[this.hero.classId];
    const skill = classDef.skills[skillIndex];
    if (!skill) return false;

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
    if (!skill.isXp && target && Math.hypot(target.x - this.hero.x, target.y - this.hero.y) > skill.range + target.radius) {
      this.hero.targetX = target.x;
      this.hero.targetY = target.y;
      return false;
    }

    const isXpActive = now < this.hero.xpActiveUntil;
    const agility = this.journal.talents[2];
    const cdMult = (isXpActive ? .65 : 1) * (1 - agility * .04 - (agility === 5 ? .05 : 0));

    this.markCombat(now);
    if (skill.isXp) {
      this.hero.xpEnergy = 0;
      this.hero.xpActiveUntil = now + 12000;
      this.triggerHeroAction('xp', 0.68, skill.color);
      this.recalcHeroStats();
      sound.playXpAwaken();
      sound.vibrate([12, 24, 18]);
      this.screenShake = 3.6;
      this.screenFlashColor = skill.color;
      this.screenFlashAlpha = 0.28;
      this.addFloatingText(this.hero.x, this.hero.y - 90, `★ ${skill.name} ★`, skill.color, 24, true);
      this.pushChat('combat', `【XP觉醒】${this.hero.name} 释放了毁天灭地的【${skill.name}】！`);
      this.executeXpUltimate(skill);
    } else {
      this.hero.mp = Math.max(0, this.hero.mp - skill.mpCost);
      const pose = this.getSkillActionPose(skill);
      this.triggerHeroAction(pose.kind, pose.duration, pose.kind === 'slash' || pose.kind === 'spin' || pose.kind === 'heavy_shot' ? skill.color : undefined);
      this.executeRegularSkill(skill, target, angle !== undefined);
    }

    this.hero.skillCds[skill.id] = now + skill.cooldown * 1000 * cdMult;
    this.emitUiSnapshot(true);
    return true;
  }

  private executeRegularSkill(skill: SkillDef, target: MonsterEntity | null, aimed: boolean) {
    const reach = aimed ? skill.range : 125;
    const tx = target ? target.x : this.hero.x + Math.cos(this.hero.facing) * reach;
    const ty = target ? target.y : this.hero.y + Math.sin(this.hero.facing) * reach;
    this.hero.facing = Math.atan2(ty - this.hero.y, tx - this.hero.x);
    const mastery = this.hero.skillMastery || 0;
    const classDef = HERO_CLASSES[this.hero.classId];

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
        this.comboQueue.push({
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
          totalDealt += Math.min(m.hp, damage);
          this.applyDamageToMonster(m, damage, isCrit, false, suppressed, false, false);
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
          id: this.idCounter++,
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
          id: this.idCounter++,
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
          id: this.idCounter++,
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
            id: this.idCounter++,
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
        id: this.idCounter++,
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

  private executeXpUltimate(skill: SkillDef) {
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
      totalDealt += Math.min(m.hp, damage);
      this.applyDamageToMonster(m, damage, isCrit, true);
    });

    if (this.hero.classId === 'vampire' && totalDealt > 0) {
      this.lifeSteal(Math.round(totalDealt * 0.25));
    }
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
      const actualDamage = Math.min(target.hp, damage);
      this.applyDamageToMonster(target, damage, isCrit);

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

  private calcHeroDamage(
    skillMult: number,
    target: MonsterEntity | null,
    extraCritChance = 0
  ): { damage: number; isCrit: boolean; suppressed: boolean; dominating: boolean } {
    const baseAtk = this.hero.classId === 'mage' ? this.hero.totalMatk : this.hero.totalPatk;
    const def = target ? target.def : 10;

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

    const combo = this.getComboBonuses();
    const critChance = Math.min(
      0.85,
      0.16 +
        (this.hero.classId === 'archer' ? 0.08 : 0) +
        extraCritChance +
        combo.critBonus +
        (this.affixStats.critPct + this.resonanceCritPct) / 100 +
        (dominating ? 0.12 : 0)
    );
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? 1.75 : 1.0;
    const variance = 0.92 + Math.random() * 0.16;

    const raw = Math.max(baseAtk * 0.25, baseAtk - def * 0.45);
    const damage = Math.max(8, Math.round(raw * skillMult * bpMult * combo.dmgMult * critMult * variance));
    return { damage, isCrit, suppressed, dominating };
  }

  private damageMonstersInRadius(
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
        total += Math.min(m.hp, damage);
        this.applyDamageToMonster(m, damage, isCrit, false, suppressed, fromPet);
      }
    }
    const rivalHit = this.calcHeroDamage(skillMult, null, extraCrit);
    this.damageHostileRivals(cx, cy, radius, rivalHit.damage, rivalHit.isCrit);
    return total;
  }

  private applyDamageToMonster(
    monster: MonsterEntity,
    damage: number,
    isCrit: boolean,
    fromXp = false,
    suppressed = false,
    fromPet = false,
    isMagic?: boolean
  ) {
    if (monster.hp <= 0) return;
    const dealt = Math.min(monster.hp, damage);
    this.meter.hit(monster, dealt, fromPet, this.worldTime);
    monster.hp -= dealt;
    monster.heroDamage = (monster.heroDamage ?? 0) + dealt;
    monster.hurtFlash = 0.16;
    monster.aiState = 'chase';

    const magicHit = isMagic ?? (this.hero.classId === 'mage' && !fromPet);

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

    // World BOSS Rage Phase 2 at <= 40% HP!
    if (monster.isBoss && !monster.enraged && monster.hp > 0 && monster.hp <= monster.maxHp * 0.4) {
      this.triggerBossRage(monster);
    }

    if (!fromXp && this.now() >= this.hero.xpActiveUntil) {
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + (fromPet ? 1.4 : 4.2));
    }

    const txt = isCrit ? `暴击 ${damage}!` : `${damage}`;
    const color = fromXp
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
      isCrit || fromXp ? 20 : 15,
      isCrit || fromXp
    );

    if (suppressed && Math.random() < 0.35) {
      this.addFloatingText(monster.x, monster.y - monster.radius - 38, '战力压制!', '#f87171', 13);
    }

    if (monster.hp <= 0) {
      this.handleMonsterDeath(monster);
    }
  }

  // ==================== BOSS RAGE PHASE 2 & TELEGRAPHED SPECIAL SKILLS! ====================

  private triggerBossRage(boss: MonsterEntity) {
    boss.enraged = true;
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

  private castBossTelegraph(boss: MonsterEntity) {
    const ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x);
    sound.playBossWarning();

    const rageMult = boss.enraged ? 1.18 : 1.0;
    const durMult = boss.enraged ? 0.88 : 1.0;

    const shouts: Record<string, string> = {
      boss_pumpkin: boss.enraged ? '狂暴南瓜地狱连环爆裂！' : '桀桀桀…尝尝南瓜爆裂震击吧！',
      boss_lich: boss.enraged ? '深渊亡灵三重死域降临！' : '亡灵死域降临，无处可逃！',
      boss_spider: boss.enraged ? '狂暴剧毒蛛网·双重封锁！' : '领教蜘蛛王后的剧毒蛛网！',
      boss_barlog: boss.enraged ? '炎魔狂暴！熔岩地狱双环震裂！' : '蝼蚁，在炼狱熔岩中化为灰烬吧！',
      boss_ice_dragon: boss.enraged ? '极寒龙息·冰封十字灭绝！' : '接受极寒冰息的永恒冻结吧！',
      boss_demon_emperor: boss.enraged ? '混沌灭世狂潮·六星陨石雨！' : '跪伏吧！混沌陨石灭世降临！',
      boss_ignis: boss.enraged ? '炽焰狂暴！炼狱龙息焚尽裂谷！' : '在熔岩炎龙的吐息中融化吧！',
      boss_frostqueen: boss.enraged ? '永冻极光·绝对零度冰牢！' : '霜魂之令，冰封万物！',
      boss_dracula: boss.enraged ? '血月降临·猩红死域全开！' : '献上你的鲜血，凡人！',
      boss_lucifer: boss.enraged ? '炽天审判·星穹十字神罚！' : '感受陨落圣光的制裁吧！',
      boss_chaos: boss.enraged ? '创世终焉·星陨与神罚齐降！' : '吾即创世与毁灭，臣服吧！',
    };

    this.addSpeechBubble(boss.x, boss.y - 165, shouts[boss.templateId] || '毁灭降临！', boss.enraged ? '#ef4444' : boss.accentColor, 2.6);

    if (boss.templateId === 'boss_spider') {
      const angles = boss.enraged ? [ang - 0.35, ang + 0.35] : [ang];
      angles.forEach((a, i) => {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'cone',
          x: boss.x,
          y: boss.y,
          angle: a,
          radius: 260,
          coneHalfAngle: boss.enraged ? 0.54 : 0.62,
          elapsed: 0,
          duration: (1.2 + i * 0.18) * durMult,
          damage: Math.round(boss.atk * 2.1 * rageMult),
          attackerBp: boss.battlePower,
          color: boss.enraged ? '#ec4899' : '#a855f7',
          label: boss.enraged ? '狂暴毒网' : '剧毒蛛网',
        });
      });
    } else if (boss.templateId === 'boss_ice_dragon') {
      const angles = boss.enraged ? [ang, ang + Math.PI / 2, ang - Math.PI / 2] : [ang];
      angles.forEach((a, i) => {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: a,
          radius: 350,
          width: boss.enraged ? 96 : 92,
          elapsed: 0,
          duration: (1.25 + i * 0.12) * durMult,
          damage: Math.round(boss.atk * 2.3 * rageMult),
          attackerBp: boss.battlePower,
          color: '#38bdf8',
          label: boss.enraged ? '狂暴极寒龙息' : '极寒冰息',
        });
      });
    } else if (boss.templateId === 'boss_lich') {
      const count = boss.enraged ? 3 : 2;
      for (let i = 0; i < count; i++) {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: this.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 165),
          y: this.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 130),
          angle: 0,
          radius: 108,
          elapsed: 0,
          duration: (1.25 + i * 0.18) * durMult,
          damage: Math.round(boss.atk * 2.0 * rageMult),
          attackerBp: boss.battlePower,
          color: '#c084fc',
          label: boss.enraged ? '狂暴死灵阵' : '死灵暗影阵',
        });
      }
    } else if (boss.templateId === 'boss_demon_emperor') {
      const count = boss.enraged ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const ox = i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 400;
        const oy = i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 300;
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: ox,
          y: oy,
          angle: 0,
          radius: 118,
          elapsed: 0,
          duration: (1.25 + i * 0.14) * durMult,
          damage: Math.round(boss.atk * 2.4 * rageMult),
          attackerBp: boss.battlePower,
          color: '#f43f5e',
          label: boss.enraged ? '灭世狂暴陨石' : '混沌陨石',
        });
      }
    } else if (boss.templateId === 'boss_ignis') {
      const angles = boss.enraged ? [ang - 0.35, ang, ang + 0.35] : [ang];
      angles.forEach((a, i) => {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'cone',
          x: boss.x,
          y: boss.y,
          angle: a,
          radius: 280,
          coneHalfAngle: 0.52,
          elapsed: 0,
          duration: (1.2 + i * 0.14) * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          attackerBp: boss.battlePower,
          color: '#f97316',
          label: boss.enraged ? '狂暴熔岩吐息' : '熔岩吐息',
        });
      });
    } else if (boss.templateId === 'boss_frostqueen') {
      const angles = boss.enraged ? [ang, ang + Math.PI / 2, ang - Math.PI / 2, ang + Math.PI] : [ang, ang + Math.PI / 2];
      angles.forEach((a, i) => {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: a,
          radius: 360,
          width: 90,
          elapsed: 0,
          duration: (1.25 + i * 0.1) * durMult,
          damage: Math.round(boss.atk * 2.3 * rageMult),
          attackerBp: boss.battlePower,
          color: '#38bdf8',
          label: boss.enraged ? '绝对零度射线' : '霜魂极光',
        });
      });
    } else if (boss.templateId === 'boss_dracula') {
      const count = boss.enraged ? 4 : 3;
      for (let i = 0; i < count; i++) {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: this.hero.x + (i === 0 ? 0 : (Math.random() - 0.5) * 200),
          y: this.hero.y + (i === 0 ? 0 : (Math.random() - 0.5) * 160),
          angle: 0,
          radius: 112,
          elapsed: 0,
          duration: (1.2 + i * 0.15) * durMult,
          damage: Math.round(boss.atk * 2.25 * rageMult),
          attackerBp: boss.battlePower,
          color: '#e11d48',
          label: boss.enraged ? '血月狂潮' : '猩红血阵',
        });
      }
    } else if (boss.templateId === 'boss_lucifer') {
      const dirs = boss.enraged ? [ang, ang + Math.PI / 2, ang + Math.PI, ang - Math.PI / 2] : [ang, ang + Math.PI];
      dirs.forEach((a, i) => {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: a,
          radius: 390,
          width: 94,
          elapsed: 0,
          duration: (1.25 + i * 0.1) * durMult,
          damage: Math.round(boss.atk * 2.35 * rageMult),
          attackerBp: boss.battlePower,
          color: '#818cf8',
          label: '星穹神罚',
        });
      });
      this.telegraphs.push({
        id: this.idCounter++,
        kind: 'circle',
        x: this.hero.x,
        y: this.hero.y,
        angle: 0,
        radius: 118,
        elapsed: 0,
        duration: 1.35 * durMult,
        damage: Math.round(boss.atk * 2.3 * rageMult),
        attackerBp: boss.battlePower,
        color: '#fde047',
        label: '圣光陨落',
      });
    } else if (boss.templateId === 'boss_chaos') {
      const count = boss.enraged ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const ox = i === 0 ? this.hero.x : boss.x + (Math.random() - 0.5) * 440;
        const oy = i === 0 ? this.hero.y : boss.y + (Math.random() - 0.5) * 320;
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: ox,
          y: oy,
          angle: 0,
          radius: 122,
          elapsed: 0,
          duration: (1.25 + i * 0.12) * durMult,
          damage: Math.round(boss.atk * 2.45 * rageMult),
          attackerBp: boss.battlePower,
          color: i % 2 === 0 ? '#fde047' : '#f43f5e',
          label: boss.enraged ? '创世星陨' : '终焉陨石',
        });
      }
      if (boss.enraged) {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'line',
          x: boss.x,
          y: boss.y,
          angle: ang,
          radius: 420,
          width: 102,
          elapsed: 0,
          duration: 1.35 * durMult,
          damage: Math.round(boss.atk * 2.5 * rageMult),
          attackerBp: boss.battlePower,
          color: '#fde047',
          label: '创世神光',
        });
      }
    } else if (boss.templateId === 'boss_barlog') {
      this.telegraphs.push({
        id: this.idCounter++,
        kind: 'circle',
        x: boss.x,
        y: boss.y,
        angle: 0,
        radius: 210,
        elapsed: 0,
        duration: 1.3 * durMult,
        damage: Math.round(boss.atk * 2.25 * rageMult),
        attackerBp: boss.battlePower,
        color: '#f97316',
        label: '熔岩地震',
      });
      if (boss.enraged) {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: this.hero.x,
          y: this.hero.y,
          angle: 0,
          radius: 120,
          elapsed: 0,
          duration: 1.45 * durMult,
          damage: Math.round(boss.atk * 2.2 * rageMult),
          attackerBp: boss.battlePower,
          color: '#ef4444',
          label: '追踪熔岩柱',
        });
      }
    } else {
      const count = boss.enraged ? 2 : 1;
      for (let i = 0; i < count; i++) {
        this.telegraphs.push({
          id: this.idCounter++,
          kind: 'circle',
          x: i === 0 ? boss.x : this.hero.x,
          y: i === 0 ? boss.y : this.hero.y,
          angle: 0,
          radius: i === 0 ? 155 : 105,
          elapsed: 0,
          duration: (1.15 + i * 0.22) * durMult,
          damage: Math.round(boss.atk * 1.9 * rageMult),
          attackerBp: boss.battlePower,
          color: '#f97316',
          label: boss.enraged ? '狂暴南瓜爆裂' : '南瓜爆裂',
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
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      if (this.mapEpoch !== epoch) return;
      const tg = this.telegraphs[i];
      if (!tg) continue;
      tg.elapsed += dt;
      if (tg.elapsed >= tg.duration) {
        this.telegraphs.splice(i, 1);

        // Detonate dramatic VFX!
        sound.playThunder();
        this.screenShake = Math.max(this.screenShake, 5.5);
        this.slashes.push({
          x: tg.kind === 'line' ? tg.x + Math.cos(tg.angle) * (tg.radius * 0.5) : tg.x,
          y: tg.kind === 'line' ? tg.y + Math.sin(tg.angle) * (tg.radius * 0.5) : tg.y,
          angle: tg.angle,
          radius: tg.kind === 'line' ? tg.radius * 0.5 : tg.radius,
          color: tg.color,
          secondaryColor: '#fef08a',
          life: 0.55,
          maxLife: 0.55,
          kind: tg.kind === 'circle' ? 'pillar' : 'ring',
        });
        this.spawnBurstParticles(tg.x, tg.y, tg.color, 30, 220);

        if (this.isPointInsideTelegraph(this.hero.x, this.hero.y, tg)) {
          if (this.now() < this.hero.invincibleUntil) {
            this.addFloatingText(this.hero.x, this.hero.y - 84, '✦ 无敌闪避!', '#38bdf8', 17, true);
          } else {
            this.applyDamageToHero(tg.damage, tg.attackerBp, { isBoss: true, heavy: true, source: tg.label });
            if (this.mapEpoch !== epoch) return;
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

    const tpl = MONSTER_TEMPLATES[monster.templateId];
    if (isField(this.mapId) && monster.stageIndex !== undefined) {
      this.stages[this.mapId]!.defeated.push(monster.stageIndex);
      const boss = this.bossStates.get(monster.templateId);
      if (boss) boss.alive = false;
      if (!monster.heroDamage) {
        this.finishFieldKill();
        return;
      }
    }
    this.hero.kills += 1;

    if (this.now() >= this.hero.xpActiveUntil) {
      this.hero.xpEnergy = Math.min(100, this.hero.xpEnergy + (monster.isBoss ? 40 : 10));
    }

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
        text: `💰 截杀黄金宝藏地精大丰收！满地 ${msJackpot} 魔石 + 灵魂晶石 + 珍稀重宝爆落！`,
        color: '#fde047',
        until: now + 5000,
      };
      this.pushChat('loot', `【宝藏地精大捷】成功截杀【💰 黄金宝藏地精】，爆出 ${msJackpot} 魔石、灵魂晶石×2、魔魂晶石×3 与大量重宝！`);
      return;
    }

    if (this.mapId === 'tower') {
      if (monster.isBoss) {
        this.hitstopTimer = 0.026;
        this.screenShake = 7;
        sound.playGemDrop(true);
        sound.vibrate([12, 22, 18]);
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
        const bonusMs = 60 + Math.round(monster.battlePower * 0.35);
        this.hero.magicStones += bonusMs;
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
      this.hitstopTimer = 0.03;
      this.screenShake = 7.5;
      this.screenFlashColor = '#fbbf24';
      this.screenFlashAlpha = 0.32;
      sound.playGemDrop(true);
      sound.vibrate([14, 24, 20]);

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
        `【首杀捷报】勇士 ${this.hero.name} 击杀了 [${tierLabel}·${monster.name}]！满地极品宝石、神装与幻兽蛋爆落！`
      );
      this.bossBanner = {
        text: `✦ 击杀 [${tierLabel}] ${monster.name} — 满地光柱爆落! ✦`,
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
    this.finishFieldKill();
  }

  private finishFieldKill() {
    if (this.stage?.left === 0 && isField(this.mapId)) {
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
      if (firstClear) {
        this.stageClearNotice = { mapId: this.mapId, total: this.stage.total, next: this.stage.next };
        this.pushChat('system', '本关首次清空！可前往下一关、回城，之后重进本图可随时再战。');
      } else {
        this.stageClearNotice = null;
        this.addFloatingText(this.hero.x, this.hero.y - 84, '✦ 本轮已清空 ✦', '#fde047', 16, true);
        this.pushChat('system', `【${MAPS[this.mapId].name}】本轮已清空，下次进入本图会自动刷新怪物。`);
      }
    }
    this.saveGame();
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
    } else if (Math.random() < 0.22) {
      const msAmt = Math.round(8 + monster.level * 0.45);
      drops.push({
        itemId: 'ms',
        name: `${msAmt} 魔石`,
        category: 'ms',
        count: msAmt,
        quality: 'elite',
      });
    }

    let droppedRare = false;
    let divineHighlightName: string | null = null;
    const dropRateMult = (1 + (this.nobilityDropBonus + this.affixStats.dropPct) / 100) * (eventId() % 3 === 1 ? 2 : 1);
    const equipment = rollGear(this.hero.classId, monster, dropRateMult);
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

    if (droppedRare && !monster.isBoss) {
      sound.playGemDrop(true);
    } else if (drops.length > 1) {
      sound.playGemDrop(false);
    }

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
  }

  public pickupLoot(loot: GroundLoot) {
    const idx = this.groundLoot.findIndex((l) => l.id === loot.id);
    if (idx === -1) return;
    this.groundLoot.splice(idx, 1);

    sound.playPickup();
    if (loot.equipment) {
      if (this.journal.gear.length < 60) {
        this.journal.gear.push(loot.equipment);
        this.pushChat('loot', '新装备 · ' + loot.name + ' 已放入装备仓库');
      } else {
        const count = salvageValue(loot.equipment);
        this.addItemToBag('magic_soul_stone', count);
        this.pushChat('loot', '装备仓库已满，新掉落自动分解 · 魔魂晶石 ×' + count);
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
    let remaining = incomingDamage(this.hero, rawDamage, attackerBp);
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

    if (remaining > 0) {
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
      }
    }

    if (this.hero.hp <= 0) {
      const source = opts.source ?? '敌方攻击';
      const fatalDamage = Math.ceil(remaining);
      const mapName = this.mapId === 'tower' ? `无限魔塔 · 第 ${this.towerFloor} 层` : MAPS[this.mapId].name;
      const lines = HERO_DEATH_EPITAPHS[this.hero.classId];
      const epitaph = lines[(this.hero.kills + this.hero.level) % lines.length];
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
    if (!this.death || (here && this.hero.magicStones < 20)) return false;
    this.death = null;
    if (here) this.hero.magicStones -= 20;
    this.hero.hp = this.hero.maxHp;
    this.hero.mp = this.hero.maxMp;
    this.hero.invincibleUntil = this.now() + 3000;
    this.lastCombatAt = this.now();
    this.outOfCombatRegenCarry = 0;
    for (const p of this.eudemons) { p.isDead = false; p.hp = p.maxHp; }
    if (!here) this.enterMap('cronus', MAPS.cronus.spawnX, MAPS.cronus.spawnY + 95);

    const place = this.mapId === 'tower' ? `无限魔塔 · 第 ${this.towerFloor} 层` : MAPS[this.mapId].name;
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

  private lifeSteal(amount: number) {
    const value = this.leech.take(this.hero, amount, this.now());
    if (value > 0) this.healHeroAndFused(value);
  }

  public healHeroAndFused(amount: number) {
    if (this.death) return;
    const recovered = Math.min(this.hero.maxHp - this.hero.hp, amount);
    this.hero.hp += recovered;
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
    if (subIdx !== -1) this.eudemons.splice(subIdx, 1);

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
      if (subIdx !== -1) this.eudemons.splice(subIdx, 1);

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
      this.consumeItemFromBag(itemId, 1);
      const slots = Object.keys(this.hero.equipment) as EquipSlot[];
      const upgradable = slots.filter((s) => this.hero.equipment[s].quality !== 'divine' || this.hero.equipment[s].soulLevel < 12);
      const pick = upgradable.length ? upgradable[Math.floor(Math.random() * upgradable.length)] : 'weapon';
      const eq = { ...this.hero.equipment[pick] };
      this.hero.equipment[pick] = eq;
      const qIdx = QUALITY_ORDER.indexOf(eq.quality);
      if (qIdx < QUALITY_ORDER.length - 1) eq.quality = QUALITY_ORDER[qIdx + 1];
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
    type: 'soul' | 'quality' | 'level' | 'gem' | 'reforge'
  ): { ok: boolean; message: string } {
    if (!this.hero.equipment[slot]) return { ok: false, message: '装备槽位异常' };
    const eq = { ...this.hero.equipment[slot] };
    this.hero.equipment[slot] = eq;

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
      if (Math.random() <= successRate) {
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
        sound.playError();
        this.saveGame();
        this.emitUiSnapshot(true);
        return { ok: false, message: `魔魂晶石能量逸散，本次强化未提升（圣殿保护未掉级）` };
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
      this.recalcHeroStats();
      sound.playEvolutionSuccess();
      const label = QUALITY_META[eq.quality].label;
      this.pushChat('system', `【灵魂升品】恭喜！${eq.name} 蜕变为【${label}】，战斗力暴涨至 ${this.hero.battlePower}！`);
      this.saveGame();
      this.emitUiSnapshot(true);
      return { ok: true, message: `品质突破成功！晋升为【${label}】！` };
    }

    if (eq.level >= 120) return { ok: false, message: '装备等级已满！' };
    if (!this.consumeItemFromBag('phantom_stone', 1)) {
      sound.playError();
      return { ok: false, message: '缺少【幻魔晶石】' };
    }
    eq.level += 5;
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
    if (this.death || this.pauseStart !== null) return;
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    const now = this.now();

    // Hitstop micro-freeze for crunchy ARPG impact feel!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 20);
      return;
    }

    this.worldTime += clampedDt;

    if (this.hero.xpActiveUntil > 0 && now >= this.hero.xpActiveUntil) {
      this.hero.xpActiveUntil = 0;
      this.recalcHeroStats();
    }

    this.processComboQueue(now);
    this.updateHero(clampedDt, now);
    this.updateDeployedPets(clampedDt);
    this.updateMonsters(clampedDt, now);
    if (this.death) return;
    if (this.stage?.left !== 0) this.updateRivals(clampedDt, now);
    if (this.death) return;
    this.updateTelegraphs(clampedDt);
    if (this.death) return;
    this.updateProjectiles(clampedDt);
    this.updateLoot(clampedDt, now);
    this.updateVfx(clampedDt);
    this.updateNpcQuotes(clampedDt);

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

    if (now - this.lastUiPush > 85) {
      refreshDay(this.journal, this.hero);
      this.updateDynamicBgm();
      this.emitUiSnapshot(false);
      this.lastUiPush = now;
    }

    if (now - this.lastSaveTime > 7000) {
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
    const mountMult = this.hero.mountedPetId ? 1.38 : 1.0;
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

    for (const portal of mapDef.portals) {
      // Pursuing a monster or a drop must not send an idle player into a harder map.
      if (!manualMove && requestedPortal !== portal) continue;
      if (Math.hypot(this.hero.x - portal.x, this.hero.y - portal.y) <= 44) {
        this.enterMap(portal.targetMap, portal.targetX, portal.targetY);
        return;
      }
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
      this.hero.facing = Math.atan2(this.hero.y - danger.y, this.hero.x - danger.x);
      this.performDash();
      return;
    }

    const settings = this.journal.settings;
    if (now >= this.potionUntil && this.hero.hp / this.hero.maxHp < settings.hp / 100 && this.getItemCount('hp_potion') > 0) {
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
    const withinRange = (m: MonsterEntity) => Math.hypot(m.x - this.hero.x, m.y - this.hero.y) <= settings.radius;
    if (target && !withinRange(target)) {
      target = null;
      this.selectedTargetId = null;
      this.hero.targetX = this.hero.targetY = null;
    }
    const activeGoblin = this.monsters.find((m) => m.isTreasureGoblin && withinRange(m)) || null;
    if (activeGoblin) {
      target = activeGoblin;
      this.selectedTargetId = activeGoblin.id;
    } else if (!target) {
      target = this.findNearestMonster(this.hero.x, this.hero.y, settings.radius);
      if (target) this.selectedTargetId = target.id;
    }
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
    const basicKind: HeroActionKind =
      this.hero.classId === 'mage'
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
      const actualDamage = Math.min(target.hp, damage);
      this.applyDamageToMonster(target, damage, isCrit, false, suppressed, false, false);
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
      m.animPhase += dt * (m.isBoss ? 4.5 : m.isTreasureGoblin ? 11 : 6.5);
      if (m.hurtFlash > 0) m.hurtFlash = Math.max(0, m.hurtFlash - dt);
      if (m.attackCd > 0) m.attackCd = Math.max(0, m.attackCd - dt);
      if ((m.isBoss || m.elite) && m.specialCd > 0) m.specialCd = Math.max(0, m.specialCd - dt);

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
        m.facing = Math.atan2(vy, vx);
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

      if (distSpawn > 650) {
        m.aiState = 'wander';
        m.wanderTargetX = m.spawnX;
        m.wanderTargetY = m.spawnY;
      } else if (distHero <= m.aggroRange || m.hurtFlash > 0) {
        m.aiState = 'chase';
      }

      if (m.aiState === 'chase') {
        // Trigger Boss Telegraphed AoE Skill!
        if (m.elite && m.specialCd <= 0 && distHero < 240) {
          m.specialCd = 6;
          this.telegraphs.push({ id: this.idCounter++, kind: 'circle', x: this.hero.x, y: this.hero.y,
            angle: 0, radius: m.elite === '磐石' ? 105 : 75, elapsed: 0, duration: m.elite === '急袭' ? .7 : 1.2,
            damage: m.atk * 1.5, attackerBp: m.battlePower, color: '#fb923c', label: m.name + '·震击' });
        } else if (m.isBoss && m.specialCd <= 0 && distHero <= 340) {
          m.specialCd = 6.2 + Math.random() * 2.0;
          m.attackCd = 1.4;
          this.castBossTelegraph(m);
        } else if (distHero > m.aggroRange * 1.9 && !m.isBoss) {
          m.aiState = 'idle';
        } else if (distHero <= m.attackRange + m.radius + 18) {
          m.facing = Math.atan2(this.hero.y - m.y, this.hero.x - m.x);
          if (m.attackCd <= 0) {
            m.attackCd = m.isBoss ? 1.15 : 1.35;
            if (m.elite === '汲血') m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * .08));
            this.applyDamageToHero(m.atk, m.battlePower, { isBoss: m.isBoss, source: m.name });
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
          const dx = this.hero.x - m.x;
          const dy = this.hero.y - m.y;
          m.x += (dx / distHero) * m.speed * dt;
          m.y += (dy / distHero) * m.speed * dt;
          this.resolvePropCollisions(m, m.radius * 0.65);
          m.facing = Math.atan2(dy, dx);
        }
      } else {
        m.wanderTimer -= dt;
        if (m.wanderTimer <= 0) {
          m.wanderTimer = 2 + Math.random() * 3.5;
          const ang = Math.random() * Math.PI * 2;
          const r = 40 + Math.random() * 110;
          m.wanderTargetX = Math.max(80, Math.min(mapDef.width - 80, m.spawnX + Math.cos(ang) * r));
          m.wanderTargetY = Math.max(80, Math.min(mapDef.height - 80, m.spawnY + Math.sin(ang) * r));
        }
        const dx = m.wanderTargetX - m.x;
        const dy = m.wanderTargetY - m.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          m.x += (dx / d) * m.speed * 0.45 * dt;
          m.y += (dy / d) * m.speed * 0.45 * dt;
          this.resolvePropCollisions(m, m.radius * 0.65);
          m.facing = Math.atan2(dy, dx);
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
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
            this.applyDamageToMonster(m, p.damage, p.isCrit, false, false, p.fromPet, p.isMagic ?? false);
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
          const dealt = Math.min(target.hp, p.damage);
          this.applyDamageToMonster(target, p.damage, p.isCrit, false, false, p.fromPet, isMagic);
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

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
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

  private spawnBurstParticles(x: number, y: number, color: string, count: number, speed: number) {
    const { quality, effects } = this.journal.settings;
    count = Math.min([120, 260, 512][quality] - this.particles.length, Math.round(count * effects / 100));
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

  private findNearestMonster(x: number, y: number, maxRange: number): MonsterEntity | null {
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
      stages: fields.map(id => ({
        id,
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
    });
  }
}
