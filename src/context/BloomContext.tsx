import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  SEED_BEANS,
  SEED_RECIPES,
} from '../data/seedRecipes';
import {
  calculateWaterFromDoseAndRatio,
  computeJournalAnalytics,
  type JournalAnalytics,
} from '../engine/calculations';
import { platformAdapter } from '../platform/platformAdapter';
import { storageRepository } from '../storage/repository';
import type {
  BrewSessionLog,
  CoffeeBeanProfile,
  CoffeeSetupConfig,
  Recipe,
  UserPreferences,
} from '../types';

interface BloomContextValue {
  isLoading: boolean;
  recipes: Recipe[];
  beans: CoffeeBeanProfile[];
  journalLogs: BrewSessionLog[];
  analytics: JournalAnalytics;
  preferences: UserPreferences;
  coffeeConfig: CoffeeSetupConfig;
  setCoffeeConfig: React.Dispatch<React.SetStateAction<CoffeeSetupConfig>>;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleTheme: () => void;
  saveRecipe: (recipe: Recipe) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  duplicateRecipe: (recipe: Recipe) => Promise<Recipe>;
  toggleFavoriteRecipe: (id: string) => Promise<void>;
  saveBean: (bean: CoffeeBeanProfile) => Promise<void>;
  deleteBean: (id: string) => Promise<void>;
  saveJournalLog: (log: BrewSessionLog) => Promise<void>;
  deleteJournalLog: (id: string) => Promise<void>;
  markLastUsedRecipe: (recipeId: string) => void;
}

const BloomContext = createContext<BloomContextValue | null>(null);

function buildInitialCoffeeConfig(
  prefs: UserPreferences,
  beans: CoffeeBeanProfile[]
): CoffeeSetupConfig {
  const firstBean = beans[0] ?? SEED_BEANS[0];
  return {
    selectedBeanId: firstBean?.id ?? null,
    beanSnapshot: {
      brand: firstBean?.brand ?? '',
      name: firstBean?.name ?? 'Single Origin Pour-Over',
      species: firstBean?.species ?? 'Arabica',
      origin: firstBean?.origin ?? 'Ethiopia',
      customOrigin: firstBean?.customOrigin ?? '',
      processing: firstBean?.processing ?? 'Washed',
      roast: firstBean?.roast ?? prefs.preferredRoast,
      variety: firstBean?.variety ?? '',
      roastDate: firstBean?.roastDate ?? '',
      tastingNotes: firstBean?.tastingNotes ?? '',
    },
    grindSize: 'Medium-fine',
    grinderBrand: prefs.defaultGrinder,
    grinderSetting: prefs.defaultGrinderSetting,
    coffeeDoseGrams: prefs.defaultDoseGrams,
    waterTempC: prefs.defaultTempC,
    waterType: 'Filtered soft water',
    waterNotes: 'Balanced mineral profile (~50–80 ppm TDS)',
    preferredWaterGrams: calculateWaterFromDoseAndRatio(
      prefs.defaultDoseGrams,
      prefs.defaultRatio
    ),
    desiredFlavours: ['Sweet', 'Clean'],
  };
}

export const BloomProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    storageRepository.getPreferences()
  );
  const [recipes, setRecipes] = useState<Recipe[]>(SEED_RECIPES);
  const [beans, setBeans] = useState<CoffeeBeanProfile[]>(SEED_BEANS);
  const [journalLogs, setJournalLogs] = useState<BrewSessionLog[]>([]);
  const [coffeeConfig, setCoffeeConfig] = useState<CoffeeSetupConfig>(() =>
    buildInitialCoffeeConfig(storageRepository.getPreferences(), SEED_BEANS)
  );

  // Apply theme & reduced-motion classes on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (preferences.reducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
    platformAdapter.syncThemeColorMeta(preferences.theme);
  }, [preferences.theme, preferences.reducedMotion]);

  // Hydrate IndexedDB on mount
  useEffect(() => {
    let active = true;
    (async () => {
      await storageRepository.initializeIfNeeded();
      const [loadedRecipes, loadedBeans, loadedLogs] = await Promise.all([
        storageRepository.getRecipes(),
        storageRepository.getBeans(),
        storageRepository.getJournalLogs(),
      ]);
      if (!active) return;
      setRecipes(loadedRecipes);
      setBeans(loadedBeans);
      setJournalLogs(loadedLogs);
      if (loadedBeans.length > 0) {
        setCoffeeConfig((prev) => {
          if (prev.selectedBeanId && loadedBeans.some((b) => b.id === prev.selectedBeanId)) {
            return prev;
          }
          const first = loadedBeans[0];
          return {
            ...prev,
            selectedBeanId: first.id,
            beanSnapshot: {
              brand: first.brand,
              name: first.name,
              species: first.species,
              origin: first.origin,
              customOrigin: first.customOrigin ?? '',
              processing: first.processing,
              roast: first.roast,
              variety: first.variety ?? '',
              roastDate: first.roastDate ?? '',
              tastingNotes: first.tastingNotes,
            },
          };
        });
      }
      setIsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next: UserPreferences = { ...DEFAULT_USER_PREFERENCES, ...prev, ...patch };
      storageRepository.savePreferences(next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    updatePreferences({
      theme: preferences.theme === 'dark' ? 'light' : 'dark',
    });
  }, [preferences.theme, updatePreferences]);

  const markLastUsedRecipe = useCallback(
    (recipeId: string) => {
      updatePreferences({ lastUsedRecipeId: recipeId });
    },
    [updatePreferences]
  );

  const saveRecipe = useCallback(async (recipe: Recipe) => {
    await storageRepository.saveRecipe(recipe);
    const updated = await storageRepository.getRecipes();
    setRecipes(updated);
  }, []);

  const deleteRecipe = useCallback(async (id: string) => {
    await storageRepository.deleteRecipe(id);
    const updated = await storageRepository.getRecipes();
    setRecipes(updated);
  }, []);

  const duplicateRecipe = useCallback(async (recipe: Recipe): Promise<Recipe> => {
    const nowIso = new Date().toISOString();
    const copy: Recipe = {
      ...recipe,
      id: `custom-${Date.now()}`,
      name: `${recipe.name} (Copy)`,
      creator: preferences.name || 'You',
      versionLabel: 'Custom Copy',
      provenance: 'user-created',
      sourceLabel: `Adapted from ${recipe.creator}`,
      isFavorite: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      steps: recipe.steps.map((s, idx) => ({
        ...s,
        id: `step-${Date.now()}-${idx}`,
      })),
    };
    await storageRepository.saveRecipe(copy);
    const updated = await storageRepository.getRecipes();
    setRecipes(updated);
    return copy;
  }, [preferences.name]);

  const toggleFavoriteRecipe = useCallback(async (id: string) => {
    await storageRepository.toggleFavoriteRecipe(id);
    const updated = await storageRepository.getRecipes();
    setRecipes(updated);
  }, []);

  const saveBean = useCallback(async (bean: CoffeeBeanProfile) => {
    await storageRepository.saveBean(bean);
    const updated = await storageRepository.getBeans();
    setBeans(updated);
  }, []);

  const deleteBean = useCallback(async (id: string) => {
    await storageRepository.deleteBean(id);
    const updated = await storageRepository.getBeans();
    setBeans(updated);
  }, []);

  const saveJournalLog = useCallback(async (log: BrewSessionLog) => {
    await storageRepository.saveJournalLog(log);
    const updated = await storageRepository.getJournalLogs();
    setJournalLogs(updated);
  }, []);

  const deleteJournalLog = useCallback(async (id: string) => {
    await storageRepository.deleteJournalLog(id);
    const updated = await storageRepository.getJournalLogs();
    setJournalLogs(updated);
  }, []);

  const analytics = useMemo(
    () => computeJournalAnalytics(journalLogs),
    [journalLogs]
  );

  const value = useMemo<BloomContextValue>(
    () => ({
      isLoading,
      recipes,
      beans,
      journalLogs,
      analytics,
      preferences,
      coffeeConfig,
      setCoffeeConfig,
      updatePreferences,
      toggleTheme,
      saveRecipe,
      deleteRecipe,
      duplicateRecipe,
      toggleFavoriteRecipe,
      saveBean,
      deleteBean,
      saveJournalLog,
      deleteJournalLog,
      markLastUsedRecipe,
    }),
    [
      isLoading,
      recipes,
      beans,
      journalLogs,
      analytics,
      preferences,
      coffeeConfig,
      updatePreferences,
      toggleTheme,
      saveRecipe,
      deleteRecipe,
      duplicateRecipe,
      toggleFavoriteRecipe,
      saveBean,
      deleteBean,
      saveJournalLog,
      deleteJournalLog,
      markLastUsedRecipe,
    ]
  );

  return <BloomContext.Provider value={value}>{children}</BloomContext.Provider>;
};

export function useBloom(): BloomContextValue {
  const ctx = useContext(BloomContext);
  if (!ctx) {
    throw new Error('useBloom must be used within BloomProvider');
  }
  return ctx;
}
