import { SimulationState } from './types';

const STORAGE_KEY = 'petro_cutaway_save_v1';

export function saveGameState(state: SimulationState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore storage quota or SSR errors
  }
}

export function loadGameState(): SimulationState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SimulationState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.buildings)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGameState(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
