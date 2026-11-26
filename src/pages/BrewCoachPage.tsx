import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Sparkles } from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import { generateBrewCoachRecommendation } from '../engine/brewCoach';
import { formatTemperature } from '../engine/calculations';
import type {
  CoffeeOrigin,
  FlavourPreference,
  ProcessingMethod,
  RoastLevel,
} from '../types';

const ORIGINS: CoffeeOrigin[] = [
  'Ethiopia',
  'Colombia',
  'Brazil',
  'Kenya',
  'Guatemala',
  'Panama',
  'Costa Rica',
  'Indonesia',
  'Nepal',
  'Custom',
];
const PROCESSES: ProcessingMethod[] = [
  'Washed',
  'Natural',
  'Honey',
  'Anaerobic',
  'Experimental',
];
const ROASTS: RoastLevel[] = [
  'Light',
  'Light-medium',
  'Medium',
  'Medium-dark',
  'Dark',
];
const FLAVOURS: FlavourPreference[] = [
  'Bright',
  'Sweet',
  'Balanced',
  'Fruity',
  'Floral',
  'Clean',
  'Strong',
  'Full-bodied',
  'Smooth',
];

export const BrewCoachPage: React.FC = () => {
  const {
    recipes,
    journalLogs,
    preferences,
    coffeeConfig,
    setCoffeeConfig,
    markLastUsedRecipe,
  } = useBloom();
  const navigate = useNavigate();

  const recommendation = useMemo(
    () =>
      generateBrewCoachRecommendation({
        origin: coffeeConfig.beanSnapshot.origin,
        processing: coffeeConfig.beanSnapshot.processing,
        roast: coffeeConfig.beanSnapshot.roast,
        currentGrind: coffeeConfig.grindSize,
        coffeeDoseGrams: coffeeConfig.coffeeDoseGrams,
        desiredFlavours: coffeeConfig.desiredFlavours,
        recentLogs: journalLogs,
        availableRecipes: recipes,
      }),
    [coffeeConfig, journalLogs, recipes]
  );

  const toggleFlavour = (f: FlavourPreference) => {
    setCoffeeConfig((prev) => {
      const exists = prev.desiredFlavours.includes(f);
      return {
        ...prev,
        desiredFlavours: exists
          ? prev.desiredFlavours.filter((item) => item !== f)
          : [...prev.desiredFlavours, f],
      };
    });
  };

  const handleApplyAndBrew = () => {
    setCoffeeConfig((prev) => ({
      ...prev,
      grindSize: recommendation.grindStartingPoint,
      waterTempC: recommendation.waterTempC,
      preferredWaterGrams: recommendation.waterGrams,
    }));
    markLastUsedRecipe(recommendation.recommendedRecipeId);
    navigate(
      `/brew/live/${recommendation.recommendedRecipeId}?dose=${coffeeConfig.coffeeDoseGrams}&ratio=${recommendation.ratio}&temp=${recommendation.waterTempC}`
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
          Brew Coach
        </h1>
        <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
          Offline, specialty-barista rule engine matching your beans, roast, dose, desired flavours, and recent journal feedback.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coach Inputs */}
        <section className="lg:col-span-5 rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold">
            Your Coffee & Goal
          </h2>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="coach-origin" className="block text-xs text-[#8B7C70] mb-1">
                Origin
              </label>
              <select
                id="coach-origin"
                value={coffeeConfig.beanSnapshot.origin}
                onChange={(e) =>
                  setCoffeeConfig((prev) => ({
                    ...prev,
                    beanSnapshot: {
                      ...prev.beanSnapshot,
                      origin: e.target.value as CoffeeOrigin,
                    },
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              >
                {ORIGINS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="coach-process" className="block text-xs text-[#8B7C70] mb-1">
                Processing
              </label>
              <select
                id="coach-process"
                value={coffeeConfig.beanSnapshot.processing}
                onChange={(e) =>
                  setCoffeeConfig((prev) => ({
                    ...prev,
                    beanSnapshot: {
                      ...prev.beanSnapshot,
                      processing: e.target.value as ProcessingMethod,
                    },
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              >
                {PROCESSES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="coach-roast" className="block text-xs text-[#8B7C70] mb-1">
                Roast
              </label>
              <select
                id="coach-roast"
                value={coffeeConfig.beanSnapshot.roast}
                onChange={(e) =>
                  setCoffeeConfig((prev) => ({
                    ...prev,
                    beanSnapshot: {
                      ...prev.beanSnapshot,
                      roast: e.target.value as RoastLevel,
                    },
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              >
                {ROASTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="coach-dose" className="block text-xs text-[#8B7C70] mb-1">
                Dose (g)
              </label>
              <input
                id="coach-dose"
                type="number"
                min={10}
                max={40}
                value={coffeeConfig.coffeeDoseGrams}
                onChange={(e) =>
                  setCoffeeConfig((prev) => ({
                    ...prev,
                    coffeeDoseGrams: Math.max(10, Number(e.target.value) || 15),
                  }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-[#8B7C70]">Desired cup flavours</p>
            <div className="flex flex-wrap gap-2">
              {FLAVOURS.map((f) => {
                const active = coffeeConfig.desiredFlavours.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFlavour(f)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#C97852] text-[#FFFBF5]'
                        : 'bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#F5EFE6]'
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Coach Recommendation Output */}
        <section className="lg:col-span-7 rounded-3xl bg-[#30231D] dark:bg-[#241D19] text-[#FFFBF5] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 sm:p-7 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#E9B96A] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Recommended Starting Blueprint
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1">
                {recommendation.recommendedRecipeName}
              </h2>
              <p className="text-sm text-[#D9CBBF]">
                by {recommendation.recommendedCreator}
              </p>
            </div>
          </div>

          {/* Key Recommended Targets */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-white/8 p-4 text-xs">
            <div>
              <span className="text-[#D9CBBF] block">Grind Starting Point</span>
              <span className="font-semibold text-sm text-[#FFFBF5]">
                {recommendation.grindStartingPoint}
              </span>
            </div>
            <div>
              <span className="text-[#D9CBBF] block">Temperature</span>
              <span className="font-mono font-semibold text-sm text-[#E9B96A] tabular-nums">
                {formatTemperature(
                  recommendation.waterTempC,
                  preferences.temperatureUnit
                )}
              </span>
            </div>
            <div>
              <span className="text-[#D9CBBF] block">Ratio</span>
              <span className="font-mono font-semibold text-sm tabular-nums">
                1:{recommendation.ratio}
              </span>
            </div>
            <div>
              <span className="text-[#D9CBBF] block">Target Water</span>
              <span className="font-mono font-semibold text-sm tabular-nums">
                {coffeeConfig.coffeeDoseGrams}g → {recommendation.waterGrams}g
              </span>
            </div>
          </div>

          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-[#E9B96A] mb-1">
                Pouring Approach
              </h3>
              <p className="text-[#F5EFE6]/90 leading-relaxed">
                {recommendation.pouringApproach}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#E9B96A] mb-1">
                Grind Guidance
              </h3>
              <p className="text-[#F5EFE6]/90 leading-relaxed">
                {recommendation.grindGuidance}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#E9B96A] mb-1.5">
                Why This Fits Your Coffee
              </h3>
              <ul className="space-y-1.5 text-xs text-[#D9CBBF] list-disc list-inside">
                {recommendation.rationale.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#899783] mb-1.5">
                Suggested Dial-In Notes
              </h3>
              <ul className="space-y-1.5 text-xs text-[#D9CBBF] list-disc list-inside">
                {recommendation.adjustments.map((adj, i) => (
                  <li key={i}>{adj}</li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyAndBrew}
            className="w-full min-h-[50px] rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold flex items-center justify-center gap-2 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            Apply Blueprint & Start Brewing
          </button>
        </section>
      </div>
    </div>
  );
};
