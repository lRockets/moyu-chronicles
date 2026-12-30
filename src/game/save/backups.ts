import { parseSave } from '../save';

const historyKey = (slot: number) => 'moyu_history_' + slot;

export function backups(slot: number): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(historyKey(slot)) || '[]');
    return Array.isArray(list) ? list.filter(v => typeof v === 'string' && parseSave(v)).slice(0,3) : [];
  } catch { return []; }
}

export function clearHistory(slot: number) {
  localStorage.removeItem(historyKey(slot));
}

// The primary write is atomic. Optional history cannot block saving the active character.
export function writeSlot(key: string, slot: number, json: string) {
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, json);
  if (previous && previous !== json && parseSave(previous)) {
    try {
      const history = [previous, ...backups(slot).filter(v => v !== previous)].slice(0, 3);
      localStorage.setItem(historyKey(slot), JSON.stringify(history));
    } catch { console.warn('历史备份空间不足，当前角色已保存'); }
  }
}
