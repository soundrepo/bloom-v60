import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookmarkPlus,
  Calculator,
  Play,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  calculateRatioFromDoseAndWater,
  calculateWaterFromDoseAndRatio,
  formatTemperature,
  getRecommendedTempForRoast,
  scaleRecipe,
} from '../engine/calculations';
import { GrindParticleIllustration } from '../components/illustrations/CoffeeIllustrations';
import type {
  BeanSpecies,
  CoffeeBeanProfile,
  CoffeeOrigin,
  FlavourPreference,
  GrinderBrand,
  GrindSize,
  ProcessingMethod,
  RoastLevel,
} from '../types';

const SPECIES_OPTIONS: BeanSpecies[] = ['Arabica', 'Robusta', 'Blend', 'Other'];
const ORIGIN_OPTIONS: CoffeeOrigin[] = [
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
const PROCESS_OPTIONS: ProcessingMethod[] = [
  'Washed',
  'Natural',
  'Honey',
  'Anaerobic',
  'Experimental',
];
const ROAST_OPTIONS: RoastLevel[] = [
  'Light',
  'Light-medium',
  'Medium',
  'Medium-dark',
  'Dark',
];
const GRIND_OPTIONS: Array<{ value: GrindSize; cue: string }> = [
  { value: 'Extra fine', cue: 'Powdered sugar' },
  { value: 'Fine', cue: 'Fine espresso' },
  { value: 'Medium-fine', cue: 'Table salt (V60)' },
  { value: 'Medium', cue: 'Caster sugar' },
  { value: 'Medium-coarse', cue: 'Raw demerara' },
  { value: 'Coarse', cue: 'Flaky sea salt' },
];
const GRINDER_BRANDS: GrinderBrand[] = [
  'Timemore',
  'Comandante',
  '1Zpresso',
  'Fellow',
  'Baratza',
  'Other',
];
const DOSE_PRESETS = [10, 12, 15, 18, 20, 25, 30];
const FLAVOUR_OPTIONS: FlavourPreference[] = [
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

export const BrewSetupPage: React.FC = () => {
  const {
    beans,
    recipes,
    preferences,
    coffeeConfig,
    setCoffeeConfig,
    saveBean,
    deleteBean,
    markLastUsedRecipe,
  } = useBloom();
  const navigate = useNavigate();

  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    preferences.lastUsedRecipeId || recipes[0]?.id || 'hoffmann-better-1-cup'
  );
  const [scaleToConfiguredDose, setScaleToConfiguredDose] = useState(true);
  const [beanSavedMessage, setBeanSavedMessage] = useState<string | null>(null);
  const [beanError, setBeanError] = useState<string | null>(null);

  const activeRecipe =
    recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0];

  const currentRatio = calculateRatioFromDoseAndWater(
    coffeeConfig.coffeeDoseGrams,
    coffeeConfig.preferredWaterGrams
  );

  const previewRecipe =
    activeRecipe && scaleToConfiguredDose
      ? scaleRecipe(
          activeRecipe,
          coffeeConfig.coffeeDoseGrams,
          Math.min(20, Math.max(12, currentRatio))
        )
      : activeRecipe;

  const updateBeanField = <
    K extends keyof typeof coffeeConfig.beanSnapshot
  >(
    key: K,
    value: (typeof coffeeConfig.beanSnapshot)[K]
  ) => {
    setCoffeeConfig((prev) => ({
      ...prev,
      selectedBeanId: null,
      beanSnapshot: {
        ...prev.beanSnapshot,
        [key]: value,
      },
    }));
  };

  const handleLoadBean = (bean: CoffeeBeanProfile) => {
    setCoffeeConfig((prev) => ({
      ...prev,
      selectedBeanId: bean.id,
      waterTempC: getRecommendedTempForRoast(bean.roast),
      beanSnapshot: {
        brand: bean.brand,
        name: bean.name,
        species: bean.species,
        origin: bean.origin,
        customOrigin: bean.customOrigin ?? '',
        processing: bean.processing,
        roast: bean.roast,
        variety: bean.variety ?? '',
        roastDate: bean.roastDate ?? '',
        tastingNotes: bean.tastingNotes,
      },
    }));
  };

  const handleSaveBeanProfile = async () => {
    if (!coffeeConfig.beanSnapshot.name.trim()) {
      setBeanError('Enter a coffee name before saving this bean profile.');
      return;
    }
    setBeanError(null);
    const newBean: CoffeeBeanProfile = {
      id: `bean-${Date.now()}`,
      ...coffeeConfig.beanSnapshot,
      createdAt: new Date().toISOString(),
    };
    await saveBean(newBean);
    setCoffeeConfig((prev) => ({ ...prev, selectedBeanId: newBean.id }));
    setBeanSavedMessage(`Saved "${newBean.name}" to your coffee shelf.`);
    setTimeout(() => setBeanSavedMessage(null), 3000);
  };

  const toggleFlavour = (flavour: FlavourPreference) => {
    setCoffeeConfig((prev) => {
      const exists = prev.desiredFlavours.includes(flavour);
      const next = exists
        ? prev.desiredFlavours.filter((f) => f !== flavour)
        : [...prev.desiredFlavours, flavour];
      return { ...prev, desiredFlavours: next };
    });
  };

  const handleDoseChange = (newDose: number) => {
    const safeDose = Math.max(5, Math.min(80, newDose));
    const ratioToKeep = Math.min(20, Math.max(12, currentRatio || 16));
    setCoffeeConfig((prev) => ({
      ...prev,
      coffeeDoseGrams: safeDose,
      preferredWaterGrams: calculateWaterFromDoseAndRatio(safeDose, ratioToKeep),
    }));
  };

  const handleLaunchBrew = () => {
    if (!activeRecipe) return;
    markLastUsedRecipe(activeRecipe.id);
    if (scaleToConfiguredDose) {
      const targetRatio = Math.min(20, Math.max(12, currentRatio));
      navigate(
        `/brew/live/${activeRecipe.id}?dose=${coffeeConfig.coffeeDoseGrams}&ratio=${targetRatio}&temp=${coffeeConfig.waterTempC}`
      );
    } else {
      navigate(`/brew/live/${activeRecipe.id}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            Configure Your Brew
          </h1>
          <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Dial in your beans, visual grind size, dose, water temperature, and desired cup profile.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/coach"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C97852]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E9B96A]" />
            Brew Coach
          </Link>
          <Link
            to="/calculator"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C97852]"
          >
            <Calculator className="w-3.5 h-3.5 text-[#C97852]" />
            Calculator
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Config Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Saved Coffee Profiles & Bean Details */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                1. Coffee Beans
              </h2>
              <button
                type="button"
                onClick={handleSaveBeanProfile}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-xs font-semibold text-[#30231D] dark:text-[#FFFBF5] hover:bg-[#EAE1D3] dark:hover:bg-[#3A2F28] inline-flex items-center gap-1.5"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-[#C97852]" />
                Save Bean Profile
              </button>
            </div>

            {beanError && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {beanError}
              </p>
            )}
            {beanSavedMessage && (
              <p role="status" className="text-xs font-medium text-[#899783]">
                {beanSavedMessage}
              </p>
            )}

            {/* Saved Coffee Shelf */}
            {beans.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#8B7C70]">Saved coffee profiles</p>
                <div className="flex items-center gap-2.5 overflow-x-auto snap-x pb-1.5 -mx-1 px-1">
                  {beans.map((bean) => {
                    const selected = coffeeConfig.selectedBeanId === bean.id;
                    return (
                      <div
                        key={bean.id}
                        className={`snap-start shrink-0 flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                          selected
                            ? 'border-[#C97852] bg-[#C97852]/10 text-[#30231D] dark:text-[#FFFBF5]'
                            : 'border-[#30231D]/12 dark:border-[#F5EFE6]/12 bg-[#F5F0E7]/60 dark:bg-[#2E2520]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadBean(bean)}
                          className="text-left min-h-[28px]"
                        >
                          <span className="font-semibold block">{bean.name}</span>
                          <span className="text-[11px] text-[#8B7C70]">
                            {bean.origin} · {bean.roast}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBean(bean.id)}
                          aria-label={`Delete bean profile ${bean.name}`}
                          className="ml-1 p-1 text-[#8B7C70] hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bean Form Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="bean-brand"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Roaster / Brand
                </label>
                <input
                  id="bean-brand"
                  type="text"
                  value={coffeeConfig.beanSnapshot.brand}
                  onChange={(e) => updateBeanField('brand', e.target.value)}
                  placeholder="e.g. Solstice Roasters"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] border border-transparent focus:border-[#C97852] text-sm focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bean-name"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Coffee Name
                </label>
                <input
                  id="bean-name"
                  type="text"
                  value={coffeeConfig.beanSnapshot.name}
                  onChange={(e) => updateBeanField('name', e.target.value)}
                  placeholder="e.g. Worka Sakaro Washed"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] border border-transparent focus:border-[#C97852] text-sm focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bean-species"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Species
                </label>
                <select
                  id="bean-species"
                  value={coffeeConfig.beanSnapshot.species}
                  onChange={(e) =>
                    updateBeanField('species', e.target.value as BeanSpecies)
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                >
                  {SPECIES_OPTIONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="bean-origin"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Origin
                </label>
                <select
                  id="bean-origin"
                  value={coffeeConfig.beanSnapshot.origin}
                  onChange={(e) =>
                    updateBeanField('origin', e.target.value as CoffeeOrigin)
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                >
                  {ORIGIN_OPTIONS.map((orig) => (
                    <option key={orig} value={orig}>
                      {orig}
                    </option>
                  ))}
                </select>
              </div>

              {coffeeConfig.beanSnapshot.origin === 'Custom' && (
                <div className="sm:col-span-2">
                  <label
                    htmlFor="bean-custom-origin"
                    className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                  >
                    Custom Origin
                  </label>
                  <input
                    id="bean-custom-origin"
                    type="text"
                    value={coffeeConfig.beanSnapshot.customOrigin ?? ''}
                    onChange={(e) => updateBeanField('customOrigin', e.target.value)}
                    placeholder="Enter country or region (e.g. Rwanda Nyamasheke)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="bean-processing"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Processing
                </label>
                <select
                  id="bean-processing"
                  value={coffeeConfig.beanSnapshot.processing}
                  onChange={(e) =>
                    updateBeanField(
                      'processing',
                      e.target.value as ProcessingMethod
                    )
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                >
                  {PROCESS_OPTIONS.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="bean-roast"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Roast Level
                </label>
                <select
                  id="bean-roast"
                  value={coffeeConfig.beanSnapshot.roast}
                  onChange={(e) => {
                    const roast = e.target.value as RoastLevel;
                    updateBeanField('roast', roast);
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                >
                  {ROAST_OPTIONS.map((roast) => (
                    <option key={roast} value={roast}>
                      {roast}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="bean-variety"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Variety (optional)
                </label>
                <input
                  id="bean-variety"
                  type="text"
                  value={coffeeConfig.beanSnapshot.variety ?? ''}
                  onChange={(e) => updateBeanField('variety', e.target.value)}
                  placeholder="e.g. Gesha, SL28, Pink Bourbon"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bean-roast-date"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Roast Date (optional)
                </label>
                <input
                  id="bean-roast-date"
                  type="date"
                  value={coffeeConfig.beanSnapshot.roastDate ?? ''}
                  onChange={(e) => updateBeanField('roastDate', e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="bean-notes"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Tasting Notes on Bag
                </label>
                <input
                  id="bean-notes"
                  type="text"
                  value={coffeeConfig.beanSnapshot.tastingNotes}
                  onChange={(e) => updateBeanField('tastingNotes', e.target.value)}
                  placeholder="e.g. Jasmine, white peach, caramel"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Visual Grind-Size Selector & Grinder Profile */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                2. Grind Size & Grinder
              </h2>
              <p className="text-xs text-[#8B7C70] dark:text-[#A39386] mt-0.5">
                Record your exact grinder dial or click setting directly—calibration varies between models so we never auto-convert clicks.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {GRIND_OPTIONS.map((item) => {
                const active = coffeeConfig.grindSize === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setCoffeeConfig((prev) => ({
                        ...prev,
                        grindSize: item.value,
                      }))
                    }
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-colors min-h-[68px] ${
                      active
                        ? 'border-[#C97852] bg-[#C97852]/10'
                        : 'border-[#30231D]/10 dark:border-[#F5EFE6]/10 bg-[#F5F0E7]/40 dark:bg-[#2E2520]/40 hover:border-[#C97852]/50'
                    }`}
                  >
                    <GrindParticleIllustration grind={item.value} active={active} />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold block text-[#30231D] dark:text-[#FFFBF5]">
                        {item.value}
                      </span>
                      <span className="text-[11px] text-[#8B7C70] block truncate">
                        {item.cue}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="grinder-brand"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Grinder Brand
                </label>
                <select
                  id="grinder-brand"
                  value={coffeeConfig.grinderBrand}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      grinderBrand: e.target.value as GrinderBrand,
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                >
                  {GRINDER_BRANDS.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="grinder-setting"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Your Setting (clicks / dial number)
                </label>
                <input
                  id="grinder-setting"
                  type="text"
                  value={coffeeConfig.grinderSetting}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      grinderSetting: e.target.value,
                    }))
                  }
                  placeholder="e.g. 24 clicks, Setting 4.2, 14"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 3. Coffee Quantity & Water Settings */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
              3. Dose & Water Settings
            </h2>

            {/* Dose Presets */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="custom-dose-input"
                  className="text-xs font-medium text-[#8B7C70]"
                >
                  Coffee quantity
                </label>
                <span className="text-xs font-mono tabular-nums text-[#C97852] font-semibold">
                  Ratio 1:{currentRatio}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {DOSE_PRESETS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={coffeeConfig.coffeeDoseGrams === g}
                    onClick={() => handleDoseChange(g)}
                    className={`min-h-[42px] px-3.5 rounded-xl font-mono text-sm font-semibold tabular-nums transition-colors ${
                      coffeeConfig.coffeeDoseGrams === g
                        ? 'bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5]'
                        : 'bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#F5EFE6] hover:bg-[#EAE1D3]'
                    }`}
                  >
                    {g}g
                  </button>
                ))}
                <input
                  id="custom-dose-input"
                  type="number"
                  min={5}
                  max={80}
                  step={0.5}
                  value={coffeeConfig.coffeeDoseGrams}
                  onChange={(e) => handleDoseChange(Number(e.target.value) || 15)}
                  aria-label="Custom coffee dose in grams"
                  className="w-24 min-h-[42px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>
            </div>

            {/* Water Temperature & Quantity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="water-temp-range"
                    className="text-xs font-medium text-[#8B7C70]"
                  >
                    Water Temperature (75–100°C)
                  </label>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#C97852]">
                    {formatTemperature(
                      coffeeConfig.waterTempC,
                      preferences.temperatureUnit
                    )}
                  </span>
                </div>
                <input
                  id="water-temp-range"
                  type="range"
                  min={75}
                  max={100}
                  value={coffeeConfig.waterTempC}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      waterTempC: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#C97852]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      waterTempC: getRecommendedTempForRoast(
                        prev.beanSnapshot.roast
                      ),
                    }))
                  }
                  className="text-xs font-medium text-[#C97852] hover:underline"
                >
                  Apply {coffeeConfig.beanSnapshot.roast.toLowerCase()} roast starting point (
                  {formatTemperature(
                    getRecommendedTempForRoast(coffeeConfig.beanSnapshot.roast),
                    preferences.temperatureUnit
                  )}
                  )
                </button>
              </div>

              <div>
                <label
                  htmlFor="preferred-water-input"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Preferred Water Quantity (g)
                </label>
                <input
                  id="preferred-water-input"
                  type="number"
                  min={60}
                  max={1500}
                  step={5}
                  value={coffeeConfig.preferredWaterGrams}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      preferredWaterGrams: Math.max(
                        60,
                        Number(e.target.value) || 250
                      ),
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div>
                <label
                  htmlFor="water-type-input"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Water Type
                </label>
                <input
                  id="water-type-input"
                  type="text"
                  value={coffeeConfig.waterType}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      waterType: e.target.value,
                    }))
                  }
                  placeholder="e.g. Filtered soft water, Third Wave Water"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="water-notes-input"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Water Profile Notes
                </label>
                <input
                  id="water-notes-input"
                  type="text"
                  value={coffeeConfig.waterNotes}
                  onChange={(e) =>
                    setCoffeeConfig((prev) => ({
                      ...prev,
                      waterNotes: e.target.value,
                    }))
                  }
                  placeholder="e.g. 65 ppm TDS, low alkalinity"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 4. Desired Flavour Profile */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                4. Desired Flavour Profile
              </h2>
              <p className="text-xs text-[#8B7C70] mt-0.5">
                Used to tailor Home recommendations and Brew Coach advice.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {FLAVOUR_OPTIONS.map((flavour) => {
                const active = coffeeConfig.desiredFlavours.includes(flavour);
                return (
                  <button
                    key={flavour}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFlavour(flavour)}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#C97852] text-[#FFFBF5]'
                        : 'bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#F5EFE6] hover:bg-[#EAE1D3]'
                    }`}
                  >
                    {flavour}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right / Sticky Launch Summary Column */}
        <aside className="lg:col-span-4 lg:sticky lg:top-8 space-y-4">
          <div className="rounded-3xl bg-[#30231D] dark:bg-[#241D19] text-[#FFFBF5] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-5">
            <div>
              <p className="text-xs font-medium text-[#E9B96A]">
                Ready to pour
              </p>
              <h2 className="font-display text-2xl font-semibold mt-1">
                Select Method & Launch
              </h2>
            </div>

            <div>
              <label
                htmlFor="brew-recipe-select"
                className="block text-xs text-[#D9CBBF] mb-1.5"
              >
                Brewing Method
              </label>
              <select
                id="brew-recipe-select"
                value={selectedRecipeId}
                onChange={(e) => setSelectedRecipeId(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-[#FFFBF5] focus:outline-none focus:border-[#E9B96A]"
              >
                {recipes.map((r) => (
                  <option key={r.id} value={r.id} className="text-[#30231D]">
                    {r.name} — {r.creator}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-3 text-xs text-[#E5D7C8] cursor-pointer">
              <input
                type="checkbox"
                checked={scaleToConfiguredDose}
                onChange={(e) => setScaleToConfiguredDose(e.target.checked)}
                className="w-4 h-4 accent-[#C97852] rounded"
              />
              <span>
                Scale recipe pours to my configured dose ({coffeeConfig.coffeeDoseGrams}g)
              </span>
            </label>

            {previewRecipe && (
              <div className="rounded-2xl bg-white/8 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#D9CBBF]">Coffee</span>
                  <span className="font-medium truncate max-w-[180px]">
                    {coffeeConfig.beanSnapshot.name || 'Single Origin'}
                  </span>
                </div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-[#D9CBBF]">Dose / Water</span>
                  <span className="font-semibold text-[#E9B96A]">
                    {previewRecipe.coffeeDoseGrams}g / {previewRecipe.totalWaterGrams}g
                  </span>
                </div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-[#D9CBBF]">Ratio / Temp</span>
                  <span>
                    1:{previewRecipe.ratio} ·{' '}
                    {formatTemperature(
                      scaleToConfiguredDose
                        ? coffeeConfig.waterTempC
                        : previewRecipe.waterTempC,
                      preferences.temperatureUnit
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#D9CBBF]">Grind</span>
                  <span>
                    {coffeeConfig.grindSize}
                    {coffeeConfig.grinderSetting
                      ? ` (${coffeeConfig.grinderSetting})`
                      : ''}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleLaunchBrew}
              className="w-full min-h-[50px] rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-md"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Live Brewing
            </button>

            <Link
              to="/builder"
              className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-[#FFFBF5] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Create Custom Recipe Instead
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
};
