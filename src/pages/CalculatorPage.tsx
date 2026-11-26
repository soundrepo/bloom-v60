import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  calculateDoseFromWaterAndRatio,
  calculateWaterFromDoseAndRatio,
  formatTimeMMSS,
  scaleRecipe,
} from '../engine/calculations';

const RATIO_PRESETS = [12, 14, 15, 16, 16.5, 17, 18, 20];

export const CalculatorPage: React.FC = () => {
  const { recipes, coffeeConfig, setCoffeeConfig, markLastUsedRecipe } =
    useBloom();
  const navigate = useNavigate();

  const [dose, setDose] = useState<number>(coffeeConfig.coffeeDoseGrams || 20);
  const [ratio, setRatio] = useState<number>(16);
  const [water, setWater] = useState<number>(() =>
    calculateWaterFromDoseAndRatio(coffeeConfig.coffeeDoseGrams || 20, 16)
  );
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    recipes[0]?.id ?? 'hoffmann-better-1-cup'
  );

  const handleDoseChange = (nextDose: number) => {
    const clean = Math.max(5, Math.min(100, nextDose));
    setDose(clean);
    setWater(calculateWaterFromDoseAndRatio(clean, ratio));
  };

  const handleRatioChange = (nextRatio: number) => {
    const clean = Math.max(12, Math.min(20, nextRatio));
    setRatio(clean);
    setWater(calculateWaterFromDoseAndRatio(dose, clean));
  };

  const handleWaterChange = (nextWater: number) => {
    const clean = Math.max(60, Math.min(2000, nextWater));
    setWater(clean);
    setDose(calculateDoseFromWaterAndRatio(clean, ratio));
  };

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0],
    [recipes, selectedRecipeId]
  );

  const scaledRecipe = useMemo(
    () => (selectedRecipe ? scaleRecipe(selectedRecipe, dose, ratio) : null),
    [selectedRecipe, dose, ratio]
  );

  const strengthProfile =
    ratio <= 14.5
      ? { label: 'Rich & concentrated', hint: 'Syrupy body, bold aromatics (great for iced or milk).' }
      : ratio <= 16.5
      ? { label: 'Balanced specialty sweet spot', hint: 'Harmonious sweetness, clarity, and structure.' }
      : { label: 'Bright & tea-like', hint: 'Delicate floral clarity with crisp, clean finish.' };

  // Visual height ratio inside animated carafe vessel (water fraction vs coffee bed height)
  const coffeeBedHeightPct = Math.round(((22 - ratio) / 10) * 34 + 14);
  const waterColumnHeightPct = Math.min(82, Math.max(38, Math.round((water / 500) * 72)));

  const handleBrewScaled = () => {
    if (!scaledRecipe) return;
    setCoffeeConfig((prev) => ({
      ...prev,
      coffeeDoseGrams: dose,
      preferredWaterGrams: water,
    }));
    markLastUsedRecipe(scaledRecipe.id);
    navigate(`/brew/live/${scaledRecipe.id}?dose=${dose}&ratio=${ratio}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
          Brewing Ratio Calculator
        </h1>
        <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
          Dial in ratios from 1:12 to 1:20 and instantly preview scaled pour schedules.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Calculator Controls + Visual Vessel */}
        <section className="lg:col-span-7 rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-6">
          {/* Equation Banner */}
          <div className="rounded-2xl bg-[#30231D] dark:bg-[#2E2520] text-[#FFFBF5] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="font-mono tabular-nums text-center sm:text-left">
              <p className="text-xs text-[#D9CBBF] font-sans">Active formula</p>
              <p
                data-testid="calculator-equation"
                className="text-xl sm:text-2xl font-semibold mt-1"
              >
                {dose}g × {ratio} ={' '}
                <span className="text-[#E9B96A]">{water}g</span>
              </p>
            </div>
            <div className="text-center sm:text-right">
              <p className="text-xs font-semibold text-[#E9B96A]">
                {strengthProfile.label}
              </p>
              <p className="text-xs text-[#D9CBBF] mt-0.5 max-w-[220px]">
                {strengthProfile.hint}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
            {/* Inputs */}
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="calc-dose"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Coffee Dose (g)
                </label>
                <input
                  id="calc-dose"
                  type="number"
                  min={5}
                  max={100}
                  step={0.5}
                  value={dose}
                  onChange={(e) => handleDoseChange(Number(e.target.value) || 5)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-lg font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div>
                <label
                  htmlFor="calc-water"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Total Water (g)
                </label>
                <input
                  id="calc-water"
                  type="number"
                  min={60}
                  max={2000}
                  step={5}
                  value={water}
                  onChange={(e) => handleWaterChange(Number(e.target.value) || 60)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-lg font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="calc-ratio-slider" className="font-medium text-[#8B7C70]">
                    Brewing Ratio (1:12 – 1:20)
                  </label>
                  <span className="font-mono font-semibold text-[#C97852] tabular-nums">
                    1:{ratio}
                  </span>
                </div>
                <input
                  id="calc-ratio-slider"
                  type="range"
                  min={12}
                  max={20}
                  step={0.5}
                  value={ratio}
                  onChange={(e) => handleRatioChange(Number(e.target.value))}
                  className="w-full accent-[#C97852]"
                />
              </div>
            </div>

            {/* Animated Water Ratio Visualization */}
            <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F5F0E7] dark:bg-[#2E2520] p-5">
              <div className="relative w-32 h-44 rounded-b-3xl rounded-t-lg border-2 border-[#30231D]/30 dark:border-[#F5EFE6]/30 overflow-hidden bg-[#FFFBF5]/60 dark:bg-[#191411]/50 flex flex-col justify-end">
                {/* Animated water column */}
                <div
                  className="w-full bg-gradient-to-t from-[#C97852]/85 to-[#E9B96A]/65 transition-all duration-300 flex items-start justify-center pt-2"
                  style={{ height: `${waterColumnHeightPct}%` }}
                >
                  <span className="font-mono text-[11px] font-semibold text-[#FFFBF5] drop-shadow-sm tabular-nums">
                    {water}g
                  </span>
                </div>
                {/* Ground coffee ratio base */}
                <div
                  className="w-full bg-[#30231D] transition-all duration-300 flex items-center justify-center"
                  style={{ height: `${coffeeBedHeightPct}%` }}
                >
                  <span className="font-mono text-[11px] font-semibold text-[#E9B96A] tabular-nums">
                    {dose}g
                  </span>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#8B7C70] text-center font-mono tabular-nums">
                ~{Math.max(1, Math.round(water / 240))} cup
                {water >= 380 ? 's' : ''} · 1:{ratio}
              </p>
            </div>
          </div>

          {/* Quick Ratio Presets */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#8B7C70]">Quick ratio presets</p>
            <div className="flex flex-wrap gap-2">
              {RATIO_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleRatioChange(preset)}
                  aria-pressed={ratio === preset}
                  className={`min-h-[40px] px-3.5 rounded-xl font-mono text-xs font-semibold tabular-nums transition-colors ${
                    ratio === preset
                      ? 'bg-[#C97852] text-[#FFFBF5]'
                      : 'bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#F5EFE6] hover:bg-[#EAE1D3]'
                  }`}
                >
                  1:{preset}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Scaled Recipe Live Preview */}
        <aside className="lg:col-span-5 rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold">
              Scaled Recipe Preview
            </h2>
            <p className="text-xs text-[#8B7C70] mt-0.5">
              Every pour step scales proportionally with zero rounding drift.
            </p>
          </div>

          <div>
            <label
              htmlFor="calc-recipe-select"
              className="block text-xs font-medium text-[#8B7C70] mb-1.5"
            >
              Preview with method
            </label>
            <select
              id="calc-recipe-select"
              value={selectedRecipeId}
              onChange={(e) => setSelectedRecipeId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
            >
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.creator})
                </option>
              ))}
            </select>
          </div>

          {scaledRecipe && (
            <>
              <ol className="divide-y divide-[#30231D]/8 dark:divide-[#F5EFE6]/8 text-xs">
                {scaledRecipe.steps.map((step) => (
                  <li
                    key={step.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[#8B7C70] mr-2 tabular-nums">
                        {formatTimeMMSS(step.startTimeSec)}
                      </span>
                      <span className="font-medium text-[#30231D] dark:text-[#FFFBF5]">
                        {step.title}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-right shrink-0">
                      {step.waterToAddGrams > 0 && (
                        <span className="text-[#C97852] font-semibold mr-2">
                          +{step.waterToAddGrams}g
                        </span>
                      )}
                      <span className="text-[#8B7C70]">
                        → {step.cumulativeTargetGrams}g
                      </span>
                    </div>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                onClick={handleBrewScaled}
                className="w-full min-h-[48px] rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold flex items-center justify-center gap-2 transition"
              >
                <Play className="w-4 h-4 fill-current" />
                Brew Scaled {scaledRecipe.name} ({water}g)
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
