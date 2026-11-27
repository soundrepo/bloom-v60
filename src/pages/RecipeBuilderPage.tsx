import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  calculateRatioFromDoseAndWater,
  calculateWaterFromDoseAndRatio,
  formatTimeMMSS,
  recalculateStepCumulativeTargets,
  validateRecipeDraft,
} from '../engine/calculations';
import type {
  BrewStep,
  GrindSize,
  Recipe,
  RecipeDifficulty,
  StepType,
} from '../types';

const STEP_TYPES: Array<{ value: StepType; label: string }> = [
  { value: 'prepare', label: 'Prepare' },
  { value: 'rinse', label: 'Rinse' },
  { value: 'setup', label: 'Setup' },
  { value: 'bloom', label: 'Bloom' },
  { value: 'pour', label: 'Pour' },
  { value: 'wait', label: 'Wait' },
  { value: 'swirl', label: 'Swirl' },
  { value: 'stir', label: 'Stir' },
  { value: 'observe', label: 'Observe' },
  { value: 'drawdown', label: 'Drawdown' },
  { value: 'finish', label: 'Finish' },
];

const GRIND_SIZES: GrindSize[] = [
  'Extra fine',
  'Fine',
  'Medium-fine',
  'Medium',
  'Medium-coarse',
  'Coarse',
];

function createDefaultSteps(): BrewStep[] {
  return recalculateStepCumulativeTargets([
    {
      id: `step-${Date.now()}-1`,
      order: 1,
      type: 'bloom',
      title: 'Bloom pour',
      instruction: 'Pour evenly to saturate all coffee grounds and let bloom.',
      startTimeSec: 0,
      durationSec: 45,
      waterToAddGrams: 50,
      cumulativeTargetGrams: 50,
    },
    {
      id: `step-${Date.now()}-2`,
      order: 2,
      type: 'pour',
      title: 'First spiral pour',
      instruction: 'Pour steadily in gentle circles from the center outward.',
      startTimeSec: 45,
      durationSec: 35,
      waterToAddGrams: 100,
      cumulativeTargetGrams: 150,
    },
    {
      id: `step-${Date.now()}-3`,
      order: 3,
      type: 'pour',
      title: 'Second pour',
      instruction: 'Top up smoothly to your final total weight.',
      startTimeSec: 80,
      durationSec: 35,
      waterToAddGrams: 100,
      cumulativeTargetGrams: 250,
    },
    {
      id: `step-${Date.now()}-4`,
      order: 4,
      type: 'swirl',
      title: 'Gentle swirl',
      instruction: 'Give one gentle swirl to flatten the bed.',
      startTimeSec: 115,
      durationSec: 10,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 250,
    },
    {
      id: `step-${Date.now()}-5`,
      order: 5,
      type: 'drawdown',
      title: 'Drawdown',
      instruction: 'Allow clean drawdown through a level coffee bed.',
      startTimeSec: 125,
      durationSec: 45,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 250,
      requiresManualConfirm: true,
    },
  ]);
}

export const RecipeBuilderPage: React.FC = () => {
  const { recipeId } = useParams<{ recipeId?: string }>();
  const navigate = useNavigate();
  const { recipes, preferences, saveRecipe, markLastUsedRecipe } = useBloom();

  const existing = useMemo(
    () => (recipeId ? recipes.find((r) => r.id === recipeId) : undefined),
    [recipes, recipeId]
  );

  // If editing a source-verified recipe, we save as a new custom recipe so original stays pristine
  const isEditingOwnCustom = existing?.provenance === 'user-created';

  const [name, setName] = useState(
    existing
      ? isEditingOwnCustom
        ? existing.name
        : `${existing.name} (Custom)`
      : ''
  );
  const [coffeeDoseGrams, setCoffeeDoseGrams] = useState(
    existing?.coffeeDoseGrams ?? 15
  );
  const [totalWaterGrams, setTotalWaterGrams] = useState(
    existing?.totalWaterGrams ?? 250
  );
  const [grindSize, setGrindSize] = useState<GrindSize>(
    existing?.grindSize ?? 'Medium-fine'
  );
  const [waterTempC, setWaterTempC] = useState(existing?.waterTempC ?? 94);
  const [difficulty, setDifficulty] = useState<RecipeDifficulty>(
    existing?.difficulty ?? 'Intermediate'
  );
  const [notes, setNotes] = useState(existing?.notes ?? existing?.description ?? '');
  const [steps, setSteps] = useState<BrewStep[]>(() =>
    existing
      ? recalculateStepCumulativeTargets(
          existing.steps.map((s, idx) => ({
            ...s,
            id: `step-edit-${idx}-${Date.now()}`,
          }))
        )
      : createDefaultSteps()
  );
  const [showErrors, setShowErrors] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const ratio = calculateRatioFromDoseAndWater(coffeeDoseGrams, totalWaterGrams);

  const validation = useMemo(
    () =>
      validateRecipeDraft({
        name,
        coffeeDoseGrams,
        totalWaterGrams,
        waterTempC,
        steps,
      }),
    [name, coffeeDoseGrams, totalWaterGrams, waterTempC, steps]
  );

  const updateSteps = (updater: (prev: BrewStep[]) => BrewStep[]) => {
    setSteps((prev) => recalculateStepCumulativeTargets(updater(prev)));
  };

  const handleStepFieldChange = <K extends keyof BrewStep>(
    stepId: string,
    field: K,
    value: BrewStep[K]
  ) => {
    updateSteps((prev) =>
      prev.map((step) =>
        step.id === stepId ? { ...step, [field]: value } : step
      )
    );
  };

  const handleAddStep = () => {
    const newStep: BrewStep = {
      id: `step-${Date.now()}`,
      order: steps.length + 1,
      type: 'pour',
      title: 'Additional pour',
      instruction: 'Pour smoothly in concentric circles.',
      startTimeSec: 0,
      durationSec: 30,
      waterToAddGrams: 50,
      cumulativeTargetGrams: 0,
    };
    updateSteps((prev) => [...prev, newStep]);
  };

  const handleDeleteStep = (stepId: string) => {
    updateSteps((prev) => prev.filter((s) => s.id !== stepId));
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    updateSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const syncTotalWaterToSteps = () => {
    const sum = steps.reduce((acc, s) => acc + Math.max(0, s.waterToAddGrams), 0);
    if (sum >= 60) {
      setTotalWaterGrams(sum);
    }
  };

  const buildRecipeObject = (): Recipe => {
    const nowIso = new Date().toISOString();
    const cleanedSteps = recalculateStepCumulativeTargets(steps);
    const pourCount = cleanedSteps.filter((s) => s.waterToAddGrams > 0).length;

    return {
      id: isEditingOwnCustom && existing ? existing.id : `custom-${Date.now()}`,
      name: name.trim(),
      creator: preferences.name || 'You',
      versionLabel: 'Custom Recipe',
      description:
        notes.trim() ||
        `Custom ${pourCount}-pour V60 recipe (${coffeeDoseGrams}g coffee to ${totalWaterGrams}g water).`,
      provenance: 'user-created',
      sourceLabel: existing
        ? `Customized from ${existing.creator} — ${existing.name}`
        : 'Created in BLOOM Recipe Builder',
      coffeeDoseGrams,
      totalWaterGrams,
      ratio,
      waterTempC,
      grindSize,
      grindNotes: `Custom ${grindSize.toLowerCase()} setting.`,
      difficulty,
      estimatedBrewTimeSec: Math.max(60, validation.totalDurationSec),
      categories: [
        difficulty,
        pourCount <= 2 ? 'Single-pour' : 'Multi-pour',
        'Experimental',
      ],
      flavourProfile: ['Balanced', 'Sweet'],
      illustrationStyle: pourCount >= 4 ? 'pulse' : 'classic',
      steps: cleanedSteps,
      notes: notes.trim(),
      isFavorite: existing?.isFavorite ?? false,
      createdAt: isEditingOwnCustom && existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSave = async (launchAfterSave = false) => {
    if (!validation.valid) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    const recipeObj = buildRecipeObject();
    await saveRecipe(recipeObj);
    if (launchAfterSave) {
      markLastUsedRecipe(recipeObj.id);
      navigate(`/brew/live/${recipeObj.id}`);
    } else {
      setSavedNotice(`Saved "${recipeObj.name}" to your recipes.`);
      setTimeout(() => setSavedNotice(null), 3500);
    }
  };

  const stepWaterSum = steps.reduce((acc, s) => acc + s.waterToAddGrams, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            Custom Recipe Builder
          </h1>
          <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Design your own V60 pour schedule with automatic cumulative scale targets and live validation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="min-h-[44px] px-4 rounded-xl bg-[#30231D] dark:bg-[#2E2520] text-[#FFFBF5] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            Save Recipe
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Save & Brew
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[#899783]/15 border border-[#899783]/30 px-4 py-3 text-sm font-medium flex items-center justify-between gap-3"
        >
          <span>{savedNotice}</span>
          <button
            type="button"
            onClick={() => navigate('/discover')}
            className="text-xs font-semibold text-[#C97852] underline"
          >
            View in Discover
          </button>
        </div>
      )}

      {showErrors && validation.errors.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 space-y-1 text-sm text-red-700 dark:text-red-300"
        >
          <p className="font-semibold">Please fix these issues before saving:</p>
          <ul className="list-disc list-inside text-xs space-y-0.5">
            {validation.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Core Recipe Metadata + Timeline Editor */}
        <div className="lg:col-span-8 space-y-6">
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold">
              Recipe Parameters
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="builder-name"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Recipe Name
                </label>
                <input
                  id="builder-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sweet Morning 3-Pour V60"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div>
                <label
                  htmlFor="builder-dose"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Coffee Dose (g)
                </label>
                <input
                  id="builder-dose"
                  type="number"
                  min={5}
                  max={100}
                  step={0.5}
                  value={coffeeDoseGrams}
                  onChange={(e) => {
                    const nextDose = Number(e.target.value) || 0;
                    setCoffeeDoseGrams(nextDose);
                    if (nextDose >= 5) {
                      setTotalWaterGrams(
                        calculateWaterFromDoseAndRatio(nextDose, ratio || 16)
                      );
                    }
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="builder-water"
                    className="text-xs font-medium text-[#8B7C70]"
                  >
                    Total Water (g)
                  </label>
                  <span className="text-xs font-mono text-[#C97852] tabular-nums">
                    1:{ratio}
                  </span>
                </div>
                <input
                  id="builder-water"
                  type="number"
                  min={60}
                  max={2000}
                  step={5}
                  value={totalWaterGrams}
                  onChange={(e) => setTotalWaterGrams(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="builder-grind"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Grind Size
                </label>
                <select
                  id="builder-grind"
                  value={grindSize}
                  onChange={(e) => setGrindSize(e.target.value as GrindSize)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                >
                  {GRIND_SIZES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="builder-temp"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Water Temperature (°C)
                </label>
                <input
                  id="builder-temp"
                  type="number"
                  min={75}
                  max={100}
                  value={waterTempC}
                  onChange={(e) => setWaterTempC(Number(e.target.value) || 93)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-sm tabular-nums focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="builder-difficulty"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Difficulty
                </label>
                <select
                  id="builder-difficulty"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as RecipeDifficulty)
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="builder-notes"
                  className="block text-xs font-medium text-[#8B7C70] mb-1.5"
                >
                  Notes / Agitation Guidance
                </label>
                <input
                  id="builder-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Gentle spiral pour, soft swirl at finish"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Visual Timeline Editor */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold">
                  Visual Pour Timeline
                </h2>
                <p className="text-xs text-[#8B7C70] mt-0.5">
                  Step water sum:{' '}
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      Math.abs(stepWaterSum - totalWaterGrams) <= 2
                        ? 'text-[#899783]'
                        : 'text-[#C97852]'
                    }`}
                  >
                    {stepWaterSum}g
                  </span>{' '}
                  / target {totalWaterGrams}g
                  {Math.abs(stepWaterSum - totalWaterGrams) > 2 && (
                    <button
                      type="button"
                      onClick={syncTotalWaterToSteps}
                      className="ml-2 underline text-[#C97852] font-semibold"
                    >
                      Match total water to {stepWaterSum}g
                    </button>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddStep}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] hover:bg-[#EAE1D3] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-[#C97852]" />
                Add Step
              </button>
            </div>

            <div className="space-y-3">
              {steps.map((step, index) => (
                <div
                  key={step.id}
                  className="rounded-2xl bg-[#F5F0E7]/75 dark:bg-[#2E2520]/80 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-[#C97852]">
                        #{index + 1} · {formatTimeMMSS(step.startTimeSec)}
                      </span>
                      <span className="text-[#8B7C70]">→</span>
                      <span className="font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                        Cumulative {step.cumulativeTargetGrams}g
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveStep(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move step ${index + 1} up`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStep(index, 1)}
                        disabled={index === steps.length - 1}
                        aria-label={`Move step ${index + 1} down`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStep(step.id)}
                        disabled={steps.length <= 1}
                        aria-label={`Delete step ${index + 1}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-35"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] text-[#8B7C70] mb-1">
                        Step Type
                      </label>
                      <select
                        value={step.type}
                        onChange={(e) =>
                          handleStepFieldChange(
                            step.id,
                            'type',
                            e.target.value as StepType
                          )
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] text-xs font-medium"
                      >
                        {STEP_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-5">
                      <label className="block text-[11px] text-[#8B7C70] mb-1">
                        Step Title
                      </label>
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) =>
                          handleStepFieldChange(step.id, 'title', e.target.value)
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-[#8B7C70] mb-1">
                        Add Water (g)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={step.waterToAddGrams}
                        onChange={(e) =>
                          handleStepFieldChange(
                            step.id,
                            'waterToAddGrams',
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] font-mono text-xs tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-[#8B7C70] mb-1">
                        Duration (s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={step.durationSec}
                        onChange={(e) =>
                          handleStepFieldChange(
                            step.id,
                            'durationSec',
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] font-mono text-xs tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-12">
                      <label className="block text-[11px] text-[#8B7C70] mb-1">
                        Instruction
                      </label>
                      <input
                        type="text"
                        value={step.instruction}
                        onChange={(e) =>
                          handleStepFieldChange(
                            step.id,
                            'instruction',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Live Cumulative Water & Timeline Preview */}
        <aside className="lg:col-span-4 lg:sticky lg:top-8 space-y-4">
          <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 space-y-4">
            <h2 className="font-display text-xl font-semibold">
              Live Scale Preview
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <span className="font-sans text-[#8B7C70] block">Dose / Water</span>
                <span className="text-base font-semibold">
                  {coffeeDoseGrams}g / {totalWaterGrams}g
                </span>
              </div>
              <div>
                <span className="font-sans text-[#8B7C70] block">Ratio / Time</span>
                <span className="text-base font-semibold">
                  1:{ratio} · {formatTimeMMSS(validation.totalDurationSec)}
                </span>
              </div>
            </div>

            {/* Visual Water Milestones */}
            <ol className="space-y-2.5 pt-2 border-t border-[#30231D]/10 dark:border-[#F5EFE6]/10">
              {steps.map((s) => {
                const pct =
                  stepWaterSum > 0
                    ? Math.round((s.cumulativeTargetGrams / stepWaterSum) * 100)
                    : 0;
                return (
                  <li key={s.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate pr-2">
                        {formatTimeMMSS(s.startTimeSec)} · {s.title}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#C97852] font-semibold">
                        {s.waterToAddGrams > 0 ? `+${s.waterToAddGrams}g → ` : ''}
                        {s.cumulativeTargetGrams}g
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#F5F0E7] dark:bg-[#2E2520] overflow-hidden">
                      <div
                        className="h-full bg-[#C97852] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
};
