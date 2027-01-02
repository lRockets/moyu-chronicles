import type { EquipUniqueId } from './equipment/uniques';

export type HeroClassId = 'warrior' | 'mage' | 'vampire' | 'archer' | 'gunner' | 'necromancer';

export type MapId =
  | 'cronus'
  | 'treeheart'
  | 'swamp'
  | 'gobi'
  | 'icefield'
  | 'abyss'
  | 'volcano'
  | 'frostpeak'
  | 'citadel'
  | 'sanctum'
  | 'throne'
  | 'tower';

export type EquipSlot =
  | 'weapon'
  | 'armor'
  | 'helmet'
  | 'necklace'
  | 'bracelet'
  | 'boots';

export type ItemQuality = 'normal' | 'good' | 'superior' | 'elite' | 'divine';

export type BossTier = 'good' | 'superior' | 'elite' | 'mythic';

export type EudemonRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type EudemonRole = 'patk' | 'matk' | 'def' | 'hybrid';

export type EudemonState = 'rest' | 'deployed' | 'fused';

export interface SkillDef {
  id: string;
  key: string;
  name: string;
  shortName: string;
  description: string;
  mpCost: number;
  cooldown: number; // seconds
  range: number;
  damageMult: number;
  hits: number;
  aoeRadius: number;
  isXp: boolean;
  color: string;
  secondaryColor: string;
  visual:
    | 'slash'
    | 'whirlwind'
    | 'flying_slash'
    | 'xp_warrior'
    | 'fireball'
    | 'thunder'
    | 'firestorm'
    | 'xp_mage'
    | 'blood_dash'
    | 'blood_storm'
    | 'blood_cycle'
    | 'xp_vampire'
    | 'arrow_volley'
    | 'arrow_rain'
    | 'arrow_snipe'
    | 'xp_archer'
    | 'gun_buckshot'
    | 'gun_grenade'
    | 'gun_cannon'
    | 'xp_gunner'
    | 'necro_summon'
    | 'corpse_blast'
    | 'soul_scythe'
    | 'xp_necro';
}

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  title: string;
  subtitle: string;
  description: string;
  portrait: string;
  accentColor: string;
  wingColor: string;
  baseHp: number;
  baseMp: number;
  basePatk: number;
  baseMatk: number;
  basePdef: number;
  baseMdef: number;
  attackRange: number;
  moveSpeed: number;
  starterEudemonId: string;
  masteryTitle: string;
  skills: SkillDef[];
}

export interface EudemonSynergyDef {
  speciesId: string;
  name: string;
  shortName: string;
  description: string;
  cooldown: number;
  damageMult: number;
  aoeRadius: number;
  color: string;
  secondaryColor: string;
  effectKind: 'pillars' | 'meteors' | 'shield' | 'beam' | 'supernova' | 'inferno' | 'pulse';
}

export interface CharacterSlotSummary {
  slotIndex: number;
  name: string;
  classId: HeroClassId;
  skinId?: string;
  mapId?: MapId;
  level: number;
  battlePower: number;
  nobilityTitle: string;
  nobilityRank: number;
  towerMaxFloor: number;
  magicStones: number;
  savedAt: number;
  topPetName: string;
  topPetStars: number;
}

export interface OfflineRewardSummary {
  offlineSeconds: number;
  cappedSeconds: number;
  gold: number;
  exp: number;
  magicStones: number;
  magicSoulStones: number;
  soulStones: number;
}

export interface RivalHeroEntity {
  id: string;
  name: string;
  classId: HeroClassId;
  level: number;
  battlePower: number;
  nobilityTitle: string;
  nobilityRank: number;
  petSpeciesId: string;
  petName: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  isMoving: boolean;
  animPhase: number;
  attackCd: number;
  attackAnimTimer: number;
  hurtFlash: number;
  hostile: boolean; // true when challenged to a wild duel!
  isRedName: boolean;
  quoteTimer: number;
  respawnAt: number;
}

export interface EudemonSpecies {
  id: string;
  name: string;
  title: string;
  role: EudemonRole;
  rarity: EudemonRarity;
  portrait: string;
  primaryColor: string;
  auraColor: string;
  shape: 'knight' | 'fairy' | 'guardian' | 'dragon' | 'beast' | 'shadow_dragon' | 'spirit_o';
  isUniversalSub?: boolean;
  isMountable?: boolean;
  hatchSeconds: number;
  msPrice: number;
  baseHp: number;
  basePatk: number;
  baseMatk: number;
  basePdef: number;
  baseMdef: number;
  baseGrowth: number;
  skillName: string;
  skillRange: number;
  description: string;
}

export interface Eudemon {
  id: string;
  speciesId: string;
  name: string;
  level: number;
  exp: number;
  maxExp: number;
  hp: number;
  maxHp: number;
  state: EudemonState;
  isDead: boolean;
  rebirthCount: number;
  luck: number;
  isThunder: boolean;
  isSupreme: boolean;
  mainGrowth: number;
  initialScore: number;
  subScore: number;
  starScore: number;
  stars: number;
  patk: number;
  matk: number;
  pdef: number;
  mdef: number;
  evolutionStage: 1 | 2 | 3;
  x: number;
  y: number;
  facing: number;
  attackCd: number;
  hurtFlash: number;
  animPhase: number;
}

export interface HatchSlot {
  slotIndex: number;
  speciesId: string;
  startedAt: number;
  durationMs: number;
}

export interface EquipAffix {
  id: string;
  name: string;
  stat: 'crit' | 'patkPct' | 'matkPct' | 'lifesteal' | 'hpPct' | 'bp' | 'speedPct' | 'dropPct';
  value: number;
  tier: 'common' | 'rare' | 'epic' | 'mythic';
  label: string;
}

export interface NobilityTierDef {
  rank: number;
  title: string;
  badge: string;
  scoreRequired: number;
  bpBonus: number;
  dropBonusPct: number;
  color: string;
  auraColor: string;
}

export interface SetResonanceInfo {
  tier: 0 | 1 | 2 | 3 | 4;
  label: string;
  minQuality: ItemQuality;
  bpBonus: number;
  statPct: number;
  critPct: number;
  color: string;
  nextHint: string;
}

export type EquipmentSetId = 'inferno' | 'frost_dragon' | 'crimson_night' | 'celestial';

export interface EquipmentItem {
  uid?: string;
  locked?: boolean;
  slot: EquipSlot;
  name: string;
  level: number;
  quality: ItemQuality;
  soulLevel: number;
  gemPower: number; // +5 BP per socketed Battle Power Gem
  sockets: number; // 0 ~ 3 gems socketed
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  affix?: EquipAffix;
  uniqueEffect?: EquipUniqueId;
  setId?: EquipmentSetId;
}

export interface BagItem {
  itemId: string;
  category: 'gem' | 'egg' | 'potion' | 'material';
  name: string;
  speciesId?: string;
  count: number;
  quality: ItemQuality;
  description: string;
  icon: string;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  actionHint: 'hatchery' | 'evolution' | 'forge' | 'map' | MapId;
  rewardMs: number;
  rewardItems?: Array<{ itemId: string; count: number }>;
}

export type HeroActionKind = 'slash' | 'spin' | 'combo' | 'cast' | 'shoot' | 'heavy_shot' | 'xp';

export interface HeroState {
  name: string;
  classId: HeroClassId;
  level: number;
  exp: number;
  maxExp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  xpEnergy: number;
  xpActiveUntil: number;
  gold: number;
  magicStones: number;
  maxDeployCount: number;
  kills: number;
  bossKills: number;
  slainBossIds: string[];
  hatchedCount: number;
  evolvedCount: number;
  claimedQuestIds: string[];
  mountedPetId: string | null;
  skillMastery: number; // 0 ~ 5 from 绝版奥义技能书
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  facing: number;
  isMoving: boolean;
  animPhase: number;
  attackCd: number;
  attackAnimTimer: number;
  attackAnimDuration?: number;
  attackAnimKind?: HeroActionKind;
  attackAnimCombo?: number;
  dashAnimTimer?: number;
  dashCdUntil: number;
  invincibleUntil: number;
  petSynergyCdUntil: number;
  skillCds: Record<string, number>;
  hurtFlash: number;
  equipment: Record<EquipSlot, EquipmentItem>;
  totalPatk: number;
  totalMatk: number;
  totalPdef: number;
  totalMdef: number;
  battlePower: number;
  nobilityTitle: string;
  nobilityScore: number;
  nobilityRank: number;
  towerMaxFloor: number;
  setResonanceTier: 0 | 1 | 2 | 3 | 4;
  setResonanceLabel: string;
  comboCount: number;
  maxCombo: number;
  comboTimer: number;
  comboTargetId: string | null;
}

export type MonsterShape =
  | 'goblin'
  | 'wraith'
  | 'swamp_witch'
  | 'wolf'
  | 'demon_knight'
  | 'ice_guard'
  | 'fallen_angel'
  | 'boss_pumpkin'
  | 'boss_lich'
  | 'boss_spider'
  | 'boss_barlog'
  | 'boss_ice_dragon'
  | 'boss_demon_emperor'
  | 'boss_lucifer'
  | 'boss_dracula'
  | 'boss_frostqueen';

export interface MonsterTemplate {
  id: string;
  name: string;
  mapId: MapId;
  level: number;
  battlePower: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  attackRange: number;
  aggroRange: number;
  expReward: number;
  goldReward: number;
  radius: number;
  isBoss: boolean;
  bossTier?: BossTier;
  color: string;
  accentColor: string;
  shape: MonsterShape;
  lootTable: Array<{
    itemId: string;
    chance: number;
    minCount?: number;
    maxCount?: number;
  }>;
}

export type BossActionKind =
  | 'melee_windup'
  | 'melee_strike'
  | 'cast_charge'
  | 'cast_release'
  | 'dash_windup'
  | 'dash_charge'
  | 'leap_slam'
  | 'rage_roar';

export interface BossActionState {
  kind: BossActionKind;
  elapsed: number;
  duration: number;
  angle: number;
  startX?: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  hitApplied?: boolean;
  style?: 'slam' | 'beam' | 'vortex';
}

export interface BossAfterimage {
  x: number;
  y: number;
  shape: MonsterShape;
  atk: boolean;
  facing: number;
  color: string;
  life: number;
  maxLife: number;
  jumpZ?: number;
}

export interface MonsterEntity {
  effect?: {name:string; until:number; next:number; damage:number};
  ward?: number;
  summoned?: boolean;
  stageIndex?: number;
  elite?: '急袭' | '磐石' | '汲血';
  firstHit?: number;
  petDamage?: number;
  id: string;
  templateId: string;
  name: string;
  level: number;
  battlePower: number;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  attackRange: number;
  aggroRange: number;
  expReward: number;
  goldReward: number;
  radius: number;
  isBoss: boolean;
  bossTier?: BossTier;
  enraged?: boolean;
  stagger?: number;
  maxStagger?: number;
  brokenUntil?: number;
  breakImmuneUntil?: number;
  isTreasureGoblin?: boolean;
  escapeTimer?: number;
  heroDamage?: number;
  rivalDamage?: number; // Highest damage by one rival, used for ownership.
  rivalContributions?: Map<string, number>;
  topRivalName?: string;
  color: string;
  accentColor: string;
  shape: MonsterShape;
  facing: number;
  attackCd: number;
  specialCd: number;
  hurtFlash: number;
  kbX: number;
  kbY: number;
  animPhase: number;
  aiState: 'idle' | 'wander' | 'chase' | 'attack';
  isMoving?: boolean;
  leashReturning?: boolean;
  rallyHunt?: boolean;
  attackAnimTimer?: number;
  attackAnimDuration?: number;
  bossAction?: BossActionState;
  footstepCycle?: number;
  bossSkillStep?: number;
  cursedWave?: boolean;
  wanderTargetX: number;
  wanderTargetY: number;
  wanderTimer: number;
}

export interface BossTelegraph {
  id: number;
  kind: 'circle' | 'cone' | 'line' | 'donut';
  x: number;
  y: number;
  angle: number;
  radius: number;
  innerRadius?: number;
  width?: number;
  coneHalfAngle?: number;
  elapsed: number;
  duration: number;
  damage: number;
  attackerBp: number;
  color: string;
  secondaryColor?: string;
  label: string;
  vfxKind?: SlashEffect['kind'];
  bossId?: string;
  pullStrength?: number;
  lifestealPct?: number;
  knockback?: number;
  chargeToEnd?: boolean;
}

export interface SpeechBubble {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BossState {
  templateId: string;
  mapId: MapId;
  name: string;
  bossTier: BossTier;
  battlePower: number;
  alive: boolean;
  spawnX: number;
  spawnY: number;
}

export interface GroundLoot {
  equipment?: EquipmentItem;
  id: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  spawnTime: number;
  itemId: string;
  name: string;
  category: 'gem' | 'egg' | 'potion' | 'material' | 'gold' | 'ms' | 'equipment';
  speciesId?: string;
  count: number;
  quality: ItemQuality;
  magnetized?: boolean;
}

export interface MapPortal {
  id: string;
  x: number;
  y: number;
  targetMap: MapId;
  targetX: number;
  targetY: number;
  label: string;
  color: string;
}

export interface MapNpc {
  id: string;
  name: string;
  title: string;
  x: number;
  y: number;
  action: 'hatchery' | 'evolution' | 'forge' | 'teleport' | 'heal';
  color: string;
}

export interface MapProp {
  x: number;
  y: number;
  kind:
    | 'pillar'
    | 'brazier'
    | 'statue'
    | 'tree'
    | 'mushroom'
    | 'rock'
    | 'lava_altar'
    | 'fountain'
    | 'ice_spire'
    | 'swamp_ruin';
  scale: number;
}

export interface MapDef {
  id: MapId;
  stageNum: number;
  name: string;
  subtitle: string;
  recommendedBp: number;
  isSafeZone: boolean;
  ambientWeather: 'none' | 'spores' | 'snow' | 'embers';
  width: number;
  height: number;
  tileAsset: string;
  ambientTint: string;
  fogColor: string;
  spawnX: number;
  spawnY: number;
  portals: MapPortal[];
  npcs: MapNpc[];
  props: MapProp[];
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vx?: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  isCrit?: boolean;
  isCombatNum?: boolean;
  targetKey?: string;
  amount?: number;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  glow?: boolean;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  kind:
    | 'arc'
    | 'ring'
    | 'lightning'
    | 'pillar'
    | 'meteor'
    | 'claw'
    | 'beam'
    | 'bolt'
    | 'shatter'
    | 'vortex'
    | 'cross_slash'
    | 'sword_fall'
    | 'frost_ring'
    | 'tornado'
    | 'chain_lightning'
    | 'comet'
    | 'rune_circle'
    | 'blood_cross'
    | 'blood_moon'
    | 'drain_beam'
    | 'arrow_barrage'
    | 'laser_beam'
    | 'plasma_mine'
    | 'orbital_laser'
    | 'corpse_nova'
    | 'soul_ring';
  tx?: number;
  ty?: number;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetMonsterId?: string;
  speed: number;
  damage: number;
  isCrit: boolean;
  color: string;
  radius: number;
  fromPet?: boolean;
  aoeRadius?: number;
  kind?: 'orb' | 'arrow' | 'bullet' | 'bat' | 'soul' | 'scythe';
  lifestealPct?: number;
  knockback?: number;
  frostNova?: boolean;
  pierce?: boolean;
  hitIds?: string[];
  vx?: number;
  vy?: number;
  isMagic?: boolean;
  raiseSkeletonOnKill?: boolean;
  skillTag?: string;
  life: number;
}

export interface SummonEntity {
  id: string;
  kind: 'skeleton' | 'bone_mage' | 'reaper';
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  speed: number;
  attackRange: number;
  attackCd: number;
  facing: number;
  animPhase: number;
  hurtFlash: number;
  life: number;
  maxLife: number;
  frenzyUntil: number;
  color: string;
}

export interface CorpseNode {
  id: string;
  x: number;
  y: number;
  radius: number;
  power: number;
  life: number;
  maxLife: number;
  bossCorpse?: boolean;
}

export interface CombatRecap {
  totalDamage: number;
  dps: number;
  basicDamage: number;
  skillDamage: number;
  xpDamage: number;
  petDamage: number;
  uniqueDamage: number;
  maxSingleHit: number;
  maxSingleHitLabel: string;
  critRatePct: number;
  damageTaken: number;
  healed: number;
  topSkillName: string;
  topSkillDamage: number;
  uniqueProcs: number;
}

export interface WorldInteractable {
  id: string;
  kind: 'shrine_fury' | 'shrine_spring' | 'chest_secret' | 'cursed_altar' | 'wandering_smith';
  x: number;
  y: number;
  name: string;
  used: boolean;
}

export interface ActiveBuffSnapshot {
  id: string;
  icon: string;
  label: string;
  color: string;
  detail: string;
  remainSec?: number;
}

export interface LoadoutPreset {
  name: string;
  itemUids: Partial<Record<EquipSlot, string>>;
  talents: number[];
}

export interface ChatMessage {
  id: number;
  time: string;
  channel: 'system' | 'loot' | 'boss' | 'eudemon' | 'combat';
  text: string;
}

export interface HatchReveal {
  eudemon: Eudemon;
  isNewRecord?: boolean;
}

export interface EvolutionResult {
  success: boolean;
  mainBeforeStars: number;
  mainAfterStars: number;
  scoreGain: number;
  evolvedStageUp: boolean;
  becameThunder: boolean;
  message: string;
}

export interface BatchEvolutionResult {
  consumedCount: number;
  mainBeforeStars: number;
  mainAfterStars: number;
  totalScoreGain: number;
  evolvedStageUp: boolean;
  becameThunder: boolean;
  message: string;
}

export interface TowerStateSnapshot {
  trial?: string;
  floor: number;
  maxFloor: number;
  remainingEnemies: number;
  floorCleared: boolean;
  bossName: string;
  recommendedBp: number;
}

export interface ActiveQuestSnapshot {
  def: QuestDef;
  progressText: string;
  completed: boolean;
}

export interface StageGuidePortalHint {
  role: 'recommended' | 'locked_hint' | 'return';
  badge?: string;
  subtag?: string;
}

export interface StageGuideState {
  kind: 'enter_stage' | 'clear_mobs' | 'slay_boss' | 'stage_clear' | 'tower_fight' | 'tower_advance' | 'all_clear';
  badge: string;
  shortLabel: string;
  desktopText: string;
  mobileText: string;
  actionLabel: string;
  accentColor: string;
  target: {
    x: number;
    y: number;
    kind: 'portal' | 'npc' | 'monster' | 'boss';
    id?: string;
    mapId?: MapId;
  } | null;
  recommendedStageId: MapId | null;
  portalHints: Record<string, StageGuidePortalHint>;
}

// Live positions are published separately for the minimap.
export type RosterPet = Omit<Eudemon, 'x' | 'y' | 'facing' | 'attackCd' | 'hurtFlash' | 'animPhase'>;

export interface UiSnapshot {
  clock: number;
  potionSeconds: number;
  missionPet?: string;
  settings: import('./quests/journal').Preferences;
  hero: HeroState;
  mapId: MapId;
  eudemons: RosterPet[];
  hatchSlots: HatchSlot[];
  bag: BagItem[];
  positions: {right:number;bottom:number}[];
  stages: { unlocked:boolean; difficulty:number; stars:number[]; id: MapId; total: number; defeated: number; cleared?: boolean }[];
  bossStates: BossState[];
  selectedTarget: {
    id: string;
    name: string;
    level: number;
    battlePower: number;
    hp: number;
    maxHp: number;
    isBoss: boolean;
    bossTier?: BossTier;
    enraged?: boolean;
    stagger?: number;
    maxStagger?: number;
    broken?: boolean;
    isTreasureGoblin?: boolean;
    escapeTimer?: number;
    heroDamageShare?: number;
    leadingRace?: boolean;
    topRivalName?: string;
  } | null;
  chatLog: ChatMessage[];
  autoBattle: boolean;
  soundMuted: boolean;
  bgmMuted: boolean;
  hapticsEnabled: boolean;
  canMount: boolean;
  mountedPetName: string | null;
  activeQuest: ActiveQuestSnapshot | null;
  stageGuide: StageGuideState;
  bossBanner: { text: string; color: string; until: number } | null;
  tower: TowerStateSnapshot | null;
  comboBonusPct: number;
  nobilityDropBonus: number;
  petSynergy: {
    petName: string;
    petPortrait: string;
    petStars: number;
    skill: EudemonSynergyDef;
    cdRemain: number;
  } | null;
  pendingOfflineReward: OfflineRewardSummary | null;
  goblinAlert: { remainingSec: number } | null;
  minimapMonsters: Array<{ x: number; y: number; isBoss: boolean; isGoblin?: boolean }>;
  minimapRivals: Array<{ x: number; y: number; hostile: boolean }>;
  minimapPets: Array<{ x: number; y: number }>;
  minimapLootCount: number;
  heroWard?: number;
  activeSkinId?: string;
  summonCount?: number;
  corpseCount?: number;
  xpDurationMs?: number;
  activeBuffs?: ActiveBuffSnapshot[];
  towerRecap?: { floor: number; isFirst: boolean; rewards: string; recap: CombatRecap } | null;
}
