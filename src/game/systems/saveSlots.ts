import { backups, clearHistory } from '../save/backups';
import { parseSave, type SavedPayload } from '../save';
import type { CharacterSlotSummary, Eudemon, HeroClassId } from '../types';

export const LEGACY_SAVE_KEY = 'moyu_chronicles_save_v1';
export const SLOT_KEY_PREFIX = 'moyu_chronicles_slot_';
export const CLASS_SLOT_ORDER: HeroClassId[] = [
  'warrior',
  'mage',
  'vampire',
  'archer',
  'gunner',
  'necromancer',
];
export const MAX_SAVE_SLOTS = CLASS_SLOT_ORDER.length;

export function getSlotIndexForClass(classId: HeroClassId): number {
  const idx = CLASS_SLOT_ORDER.indexOf(classId);
  return idx >= 0 ? idx : 0;
}

function migrateLegacySaveIfNeeded() {
  try {
    const legacy = localStorage.getItem(LEGACY_SAVE_KEY);
    if (legacy) {
      const parsed = parseSave(legacy);
      const targetSlot = parsed ? getSlotIndexForClass(parsed.hero.classId) : 0;
      if (!localStorage.getItem(`${SLOT_KEY_PREFIX}${targetSlot}`)) {
        localStorage.setItem(`${SLOT_KEY_PREFIX}${targetSlot}`, legacy);
      }
      if (parsed) localStorage.removeItem(LEGACY_SAVE_KEY);
    }
  } catch {
    // ignore storage errors safely
  }
}

/**
 * Losslessly migrates legacy 3-slot saves (where e.g. necromancer could sit in slot 2)
 * into dedicated per-class slots (warrior=0, mage=1, vampire=2, archer=3, gunner=4, necromancer=5).
 * Fast-paths with 0 writes when all existing slots already match their class index.
 */
export function migrateLegacySlotsToPerClass() {
  migrateLegacySaveIfNeeded();
  try {
    type Entry = { fromIdx: number; targetIdx: number; raw: string; parsed: SavedPayload; historyRaw: string | null };
    const entries: Entry[] = [];
    let hasMisplaced = false;

    for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
      const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${i}`);
      if (!raw) continue;
      const parsed = parseSave(raw) ?? parseSave(backups(i)[0] ?? '');
      if (!parsed) continue;
      const targetIdx = getSlotIndexForClass(parsed.hero.classId);
      if (targetIdx !== i) hasMisplaced = true;
      entries.push({
        fromIdx: i,
        targetIdx,
        raw,
        parsed,
        historyRaw: localStorage.getItem(`moyu_history_${i}`),
      });
    }

    if (!hasMisplaced) return;

    const rankEntry = (a: Entry, b: Entry) => {
      if (a.parsed.hero.battlePower !== b.parsed.hero.battlePower) {
        return a.parsed.hero.battlePower - b.parsed.hero.battlePower;
      }
      if (a.parsed.hero.level !== b.parsed.hero.level) {
        return a.parsed.hero.level - b.parsed.hero.level;
      }
      return (a.parsed.savedAt || 0) - (b.parsed.savedAt || 0);
    };

    const winners = new Map<number, Entry>();
    for (const entry of entries) {
      const cur = winners.get(entry.targetIdx);
      if (!cur || rankEntry(entry, cur) > 0) {
        winners.set(entry.targetIdx, entry);
      }
    }

    // Write destination slots first so a storage error never discards old data
    for (const [targetIdx, entry] of winners.entries()) {
      if (entry.fromIdx !== targetIdx) {
        localStorage.setItem(`${SLOT_KEY_PREFIX}${targetIdx}`, entry.raw);
        if (entry.historyRaw) {
          localStorage.setItem(`moyu_history_${targetIdx}`, entry.historyRaw);
        }
      }
    }

    // Clear old source slots that are no longer occupied by their own class
    for (const entry of entries) {
      if (!winners.has(entry.fromIdx)) {
        localStorage.removeItem(`${SLOT_KEY_PREFIX}${entry.fromIdx}`);
        localStorage.removeItem(`moyu_history_${entry.fromIdx}`);
      }
    }
  } catch {
    // ignore storage migration errors safely
  }
}

export function loadSlotRaw(slotIndex: number): SavedPayload | null {
  try {
    const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${slotIndex}`);
    if (!raw) return null;
    return parseSave(raw) ?? parseSave(backups(slotIndex)[0] ?? '');
  } catch {
    return null;
  }
}

export function getAllSaveSlots(): Array<CharacterSlotSummary | null> {
  migrateLegacySlotsToPerClass();
  const result: Array<CharacterSlotSummary | null> = [];
  for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
    const payload = loadSlotRaw(i);
    if (!payload) {
      result.push(null);
    } else {
      const topPet = payload.eudemons.reduce<Eudemon | undefined>(
        (best, pet) => (!best || pet.stars > best.stars ? pet : best),
        undefined
      );
      result.push({
        slotIndex: i,
        name: payload.hero.name,
        classId: payload.hero.classId,
        skinId: payload.journal?.skinId,
        mapId: payload.mapId,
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

export function loadSaveSlot(slotIndex: number): SavedPayload | null {
  migrateLegacySlotsToPerClass();
  return loadSlotRaw(slotIndex);
}

export function hasSaveSlotData(slotIndex: number): boolean {
  migrateLegacySlotsToPerClass();
  try {
    return (
      localStorage.getItem(`${SLOT_KEY_PREFIX}${slotIndex}`) !== null ||
      (slotIndex === 0 && localStorage.getItem(LEGACY_SAVE_KEY) !== null)
    );
  } catch {
    return true;
  }
}

export function deleteSaveSlot(slotIndex: number): boolean {
  try {
    clearHistory(slotIndex);
    localStorage.removeItem(`${SLOT_KEY_PREFIX}${slotIndex}`);
    if (slotIndex === 0) localStorage.removeItem(LEGACY_SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearAllSaveSlots() {
  for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
    deleteSaveSlot(i);
  }
}
