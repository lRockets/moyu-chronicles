import { validProgress, type Progress } from './world/progression';
import { validStages, type Stages } from './world/stages';
import { EUDEMON_SPECIES, HERO_CLASSES, ITEM_CATALOG, MAPS, MONSTER_TEMPLATES, QUALITY_META } from './data';
import { isValidSetId } from './equipment/sets';
import { isValidUniqueId } from './equipment/uniques';
import { validJournal, type Journal } from './quests/journal';
import type { BagItem, EquipmentItem, EquipSlot, Eudemon, HatchSlot, HeroState, MapId, OfflineRewardSummary } from './types';

export interface SavedPayload {
  version?: number;
  progress?: Progress;
  stages?: Stages;
  journal?: Journal;
  hero: HeroState;
  mapId: MapId;
  eudemons: Eudemon[];
  hatchSlots: HatchSlot[];
  bag: BagItem[];
  savedAt?: number;
  pendingOfflineReward?: OfflineRewardSummary | null;
  // Legacy saves used wall-clock deadlines. A pending boss becomes defeated for this run.
  bossRespawns?: Record<string, number>;
}

const slots: EquipSlot[] = ['weapon', 'armor', 'helmet', 'necklace', 'bracelet', 'boots'];
const known = (catalog: object, id: string) => typeof id === 'string' && Object.hasOwn(catalog, id);
const amount = (x: number) => Number.isFinite(x) && x >= 0 && x <= Number.MAX_SAFE_INTEGER;
const positive = (x: number) => amount(x) && x > 0;
const level = (x: number) => Number.isInteger(x) && x >= 1 && x <= 130;
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const unique = (ids: (number | string)[]) => new Set(ids).size === ids.length;

function validHero(h: HeroState) {
  if (!h || !known(HERO_CLASSES, h.classId) || !text(h.name) || !level(h.level) ||
      (h.skillMastery ?? 0) > 5 || h.xpEnergy > 100 || ![2, 3].includes(h.maxDeployCount) || !positive(h.maxExp) || !positive(h.maxHp) || !positive(h.maxMp) ||
      ![h.exp, h.hp, h.mp, h.gold, h.magicStones, h.xpEnergy, h.kills, h.bossKills, h.battlePower].every(amount) ||
      ![h.x, h.y, h.facing, h.animPhase].every(Number.isFinite) ||
      ![h.hatchedCount, h.evolvedCount, h.skillMastery, h.nobilityScore, h.nobilityRank, h.maxCombo,
        h.towerMaxFloor].every(n => n === undefined || (amount(n) && Number.isInteger(n))) ||
      ![h.claimedQuestIds, h.slainBossIds].every(ids => ids === undefined || (Array.isArray(ids) && ids.every(text))) ||
      (h.mountedPetId != null && !text(h.mountedPetId)) ||
      (h.nobilityTitle != null && typeof h.nobilityTitle !== 'string') ||
      !h.equipment || Object.keys(h.equipment).length !== slots.length) return false;

  return slots.every(slot => h.equipment[slot]?.slot === slot && validItem(h.equipment[slot]));
}

function validItem(eq: EquipmentItem) {
    return eq && (eq.uid === undefined || (typeof eq.uid === 'string' && eq.uid.length > 0 && eq.uid.length <= 48)) &&
      (eq.locked===undefined || typeof eq.locked==="boolean") && slots.includes(eq.slot) && text(eq.name) && known(QUALITY_META, eq.quality) &&
      [eq.baseAtk, eq.baseDef, eq.baseHp, eq.soulLevel, eq.level, eq.gemPower ?? 0, eq.sockets ?? 0].every(amount) &&
      level(eq.level) && eq.soulLevel <= 12 && (eq.sockets ?? 0) <= 3 &&
      (eq.uniqueEffect === undefined || isValidUniqueId(eq.uniqueEffect)) &&
      (eq.setId === undefined || isValidSetId(eq.setId)) &&
      (!eq.affix || (text(eq.affix.label) && text(eq.affix.stat) && amount(eq.affix.value) &&
        ['common', 'rare', 'epic', 'mythic'].includes(eq.affix.tier)));
}

function validPet(p: Eudemon) {
  return p && text(p.id) && text(p.name) && known(EUDEMON_SPECIES, p.speciesId) && level(p.level) &&
    ['rest', 'deployed', 'fused'].includes(p.state) &&
    [p.isDead, p.isThunder, p.isSupreme].every(v => typeof v === 'boolean') &&
    [p.exp, p.hp, p.maxHp, p.rebirthCount, p.mainGrowth, p.initialScore, p.subScore, p.luck, p.stars].every(amount) &&
    [p.x, p.y, p.facing, p.animPhase, p.attackCd, p.hurtFlash].every(Number.isFinite);
}

// Validate both imports and local saves before they can reach the renderer or replace a slot.
export function parseSave(raw: string): SavedPayload | null {
  try {
    const s = JSON.parse(raw) as SavedPayload;
    if (!s || ![undefined, 1, 2, 3].includes(s.version) || !validHero(s.hero) || !known(MAPS, s.mapId) ||
        (s.savedAt !== undefined && !amount(s.savedAt)) ||
        !Array.isArray(s.eudemons) || !s.eudemons.every(validPet) || !unique(s.eudemons.map(p => p.id)) ||
        s.eudemons.filter(p => p.state !== 'rest').length > s.hero.maxDeployCount ||
        !Array.isArray(s.hatchSlots) || s.hatchSlots.length > 5 || !unique(s.hatchSlots.map(h => h.slotIndex)) ||
        !s.hatchSlots.every(h => known(EUDEMON_SPECIES, h.speciesId) && Number.isInteger(h.slotIndex) &&
          h.slotIndex >= 0 && h.slotIndex < 5 && amount(h.startedAt) && positive(h.durationMs)) ||
        !Array.isArray(s.bag) || !unique(s.bag.map(b => b.itemId)) ||
        !s.bag.every(b => known(ITEM_CATALOG, b.itemId) && Number.isSafeInteger(b.count) && b.count > 0)) return null;

    if ((s.version === 3 || s.journal !== undefined) &&
        (!s.journal || !validJournal(s.journal, s.hero, s.eudemons, validItem))) return null;
    if (s.progress!==undefined && (!validProgress(s.progress,validItem)||s.progress.pets.some(skill=>!s.eudemons.some(pet=>pet.id===skill.id)))) return null;
    if (s.stages !== undefined && !validStages(s.stages)) return null;
    const reward = s.pendingOfflineReward;
    if (reward != null && (![reward.offlineSeconds, reward.cappedSeconds, reward.gold, reward.exp,
      reward.magicStones, reward.magicSoulStones, reward.soulStones].every(amount) ||
      reward.cappedSeconds !== Math.min(43200, reward.offlineSeconds))) return null;
    if (s.bossRespawns !== undefined && (!s.bossRespawns || typeof s.bossRespawns !== 'object' || Array.isArray(s.bossRespawns) ||
        !Object.entries(s.bossRespawns).every(([id, at]) => known(MONSTER_TEMPLATES, id) &&
          MONSTER_TEMPLATES[id].isBoss && amount(at)))) return null;

    s.bag = s.bag.map(({ itemId, count }) => ({ ...ITEM_CATALOG[itemId], count }));
    return s;
  } catch {
    return null;
  }
}
