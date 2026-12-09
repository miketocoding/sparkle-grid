// Progress lives only in this device's localStorage. Every access is wrapped:
// private browsing, full storage or disabled storage must never break play.

import { GENERATOR_VERSION } from '../core/constants.ts';
import type { SerializedPuzzle } from '../core/puzzle.ts';
import type { ThemeName } from '../render/theme.ts';

const KEY = 'sparkle-grid/v1';

export interface SaveData {
  completed: string[];
  /** In-progress state per level id. */
  progress: Record<string, SerializedPuzzle>;
  /** Level index to resume on launch, or -1 for the gallery. */
  current: number;
  muted: boolean;
  /** Day or night, once the player picks one; until then the system setting decides. */
  theme?: ThemeName;
  /** Testing aid: every level can be opened without finishing the one before. */
  unlockAll?: boolean;
  gen: number;
}

function empty(): SaveData {
  return { completed: [], progress: {}, current: -1, muted: false, gen: GENERATOR_VERSION };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const data = { ...empty(), ...(JSON.parse(raw) as Partial<SaveData>) };
    // Saved games only make sense for the scramble that made them.
    if (data.gen !== GENERATOR_VERSION) {
      data.progress = {};
      data.gen = GENERATOR_VERSION;
    }
    return data;
  } catch {
    return empty();
  }
}

export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    // Quota: drop other levels' in-progress states and try once more.
    try {
      const cur = Object.entries(data.progress).slice(-1);
      localStorage.setItem(KEY, JSON.stringify({ ...data, progress: Object.fromEntries(cur) }));
      return true;
    } catch {
      return false;
    }
  }
}
