import { bloomDB } from './db';
import {
  createSeedJournalLogs,
  DEFAULT_USER_PREFERENCES,
  SEED_BEANS,
  SEED_RECIPES,
} from '../data/seedRecipes';
import type {
  BrewSessionLog,
  CoffeeBeanProfile,
  PersistedTimerState,
  Recipe,
  UserPreferences,
} from '../types';

const PREFS_KEY = 'bloom_user_preferences_v1';
const TIMER_STATE_KEY = 'bloom_active_timer_v1';
const SEEDED_FLAG_KEY = 'bloom_db_seeded_v1';

/**
 * Storage abstraction layer.
 * Isolates Dexie IndexedDB and localStorage so a future Capacitor native app
 * can swap in Capacitor SQLite / Preferences without changing UI or engines.
 */
export interface IStorageRepository {
  initializeIfNeeded(): Promise<void>;
  getRecipes(): Promise<Recipe[]>;
  saveRecipe(recipe: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  toggleFavoriteRecipe(id: string): Promise<Recipe | undefined>;
  getBeans(): Promise<CoffeeBeanProfile[]>;
  saveBean(bean: CoffeeBeanProfile): Promise<void>;
  deleteBean(id: string): Promise<void>;
  getJournalLogs(): Promise<BrewSessionLog[]>;
  saveJournalLog(log: BrewSessionLog): Promise<void>;
  deleteJournalLog(id: string): Promise<void>;
  getPreferences(): UserPreferences;
  savePreferences(prefs: UserPreferences): void;
  getPersistedTimerState(): PersistedTimerState | null;
  savePersistedTimerState(state: PersistedTimerState | null): void;
}

class WebIndexedDBRepository implements IStorageRepository {
  public async initializeIfNeeded(): Promise<void> {
    try {
      const existingRecipeCount = await bloomDB.recipes.count();
      if (existingRecipeCount === 0) {
        await bloomDB.recipes.bulkPut(SEED_RECIPES);
      } else {
        // Ensure all core source-verified seed recipes exist and carry updated categories
        for (const seed of SEED_RECIPES) {
          const exists = await bloomDB.recipes.get(seed.id);
          if (!exists) {
            await bloomDB.recipes.put(seed);
          } else if (
            exists.provenance !== 'user-created' &&
            seed.categories.includes('Champion') &&
            !exists.categories.includes('Champion')
          ) {
            await bloomDB.recipes.put({
              ...exists,
              categories: ['Champion', ...exists.categories],
            });
          }
        }
      }

      const alreadySeeded =
        typeof window !== 'undefined' &&
        window.localStorage.getItem(SEEDED_FLAG_KEY) === 'true';

      if (!alreadySeeded) {
        const beanCount = await bloomDB.beans.count();
        if (beanCount === 0) {
          await bloomDB.beans.bulkPut(SEED_BEANS);
        }
        const journalCount = await bloomDB.journal.count();
        if (journalCount === 0) {
          await bloomDB.journal.bulkPut(createSeedJournalLogs());
        }
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(SEEDED_FLAG_KEY, 'true');
        }
      }
    } catch {
      // IndexedDB may be unavailable in restricted contexts; fallback handled by callers
    }
  }

  public async getRecipes(): Promise<Recipe[]> {
    try {
      const all = await bloomDB.recipes.toArray();
      if (all.length === 0) return [...SEED_RECIPES];
      return all.sort((a, b) => {
        if (a.provenance === 'user-created' && b.provenance !== 'user-created') return -1;
        if (a.provenance !== 'user-created' && b.provenance === 'user-created') return 1;
        return a.name.localeCompare(b.name);
      });
    } catch {
      return [...SEED_RECIPES];
    }
  }

  public async saveRecipe(recipe: Recipe): Promise<void> {
    await bloomDB.recipes.put(recipe);
  }

  public async deleteRecipe(id: string): Promise<void> {
    await bloomDB.recipes.delete(id);
  }

  public async toggleFavoriteRecipe(id: string): Promise<Recipe | undefined> {
    const existing = await bloomDB.recipes.get(id);
    if (!existing) return undefined;
    const updated: Recipe = {
      ...existing,
      isFavorite: !existing.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    await bloomDB.recipes.put(updated);
    return updated;
  }

  public async getBeans(): Promise<CoffeeBeanProfile[]> {
    try {
      const beans = await bloomDB.beans.toArray();
      return beans.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return [...SEED_BEANS];
    }
  }

  public async saveBean(bean: CoffeeBeanProfile): Promise<void> {
    await bloomDB.beans.put(bean);
  }

  public async deleteBean(id: string): Promise<void> {
    await bloomDB.beans.delete(id);
  }

  public async getJournalLogs(): Promise<BrewSessionLog[]> {
    try {
      const logs = await bloomDB.journal.toArray();
      return logs.sort(
        (a, b) => new Date(b.brewedAt).getTime() - new Date(a.brewedAt).getTime()
      );
    } catch {
      return [];
    }
  }

  public async saveJournalLog(log: BrewSessionLog): Promise<void> {
    await bloomDB.journal.put(log);
  }

  public async deleteJournalLog(id: string): Promise<void> {
    await bloomDB.journal.delete(id);
  }

  public getPreferences(): UserPreferences {
    if (typeof window === 'undefined') return { ...DEFAULT_USER_PREFERENCES };
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return { ...DEFAULT_USER_PREFERENCES };
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return { ...DEFAULT_USER_PREFERENCES, ...parsed };
    } catch {
      return { ...DEFAULT_USER_PREFERENCES };
    }
  }

  public savePreferences(prefs: UserPreferences): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }

  public getPersistedTimerState(): PersistedTimerState | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(TIMER_STATE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PersistedTimerState;
    } catch {
      return null;
    }
  }

  public savePersistedTimerState(state: PersistedTimerState | null): void {
    if (typeof window === 'undefined') return;
    try {
      if (!state) {
        window.localStorage.removeItem(TIMER_STATE_KEY);
      } else {
        window.localStorage.setItem(TIMER_STATE_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export const storageRepository: IStorageRepository = new WebIndexedDBRepository();
