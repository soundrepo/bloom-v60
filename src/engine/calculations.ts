import type {
  BrewSessionLog,
  BrewStep,
  Recipe,
  RoastLevel,
  TasteFeedbackTag,
  TemperatureUnit,
} from '../types';

export interface RatioCalculationResult {
  coffeeDoseGrams: number;
  waterGrams: number;
  ratio: number;
}

export interface StepValidationResult {
  valid: boolean;
  errors: string[];
  totalWaterGrams: number;
  totalDurationSec: number;
}

export interface JournalAnalytics {
  totalBrews: number;
  averageRating: number;
  consistencyScore: number; // 0..100 based on drawdown/brew time stability & ratings
  favouriteRecipeName: string | null;
  favouriteRecipeCount: number;
  currentStreakDays: number;
  longestStreakDays: number;
  recentBeans: string[];
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Given coffee dose and ratio (e.g. 20g and 16 -> 320g water).
 */
export function calculateWaterFromDoseAndRatio(
  coffeeDoseGrams: number,
  ratio: number
): number {
  const safeDose = Math.max(0, coffeeDoseGrams);
  const safeRatio = clampNumber(ratio, 10, 22);
  return Math.round(safeDose * safeRatio);
}

/**
 * Given total water and ratio (e.g. 320g and 16 -> 20g coffee).
 */
export function calculateDoseFromWaterAndRatio(
  waterGrams: number,
  ratio: number
): number {
  const safeWater = Math.max(0, waterGrams);
  const safeRatio = clampNumber(ratio, 10, 22);
  return roundToOneDecimal(safeWater / safeRatio);
}

/**
 * Given coffee dose and water (e.g. 20g and 320g -> 16).
 */
export function calculateRatioFromDoseAndWater(
  coffeeDoseGrams: number,
  waterGrams: number
): number {
  if (coffeeDoseGrams <= 0) return 16;
  return roundToOneDecimal(waterGrams / coffeeDoseGrams);
}

/**
 * Recomputes cumulative water targets and sequential start timestamps for a list of brew steps.
 * Guarantees cumulative water NEVER resets between pours.
 */
export function recalculateStepCumulativeTargets(steps: BrewStep[]): BrewStep[] {
  let runningWater = 0;
  let runningTime = 0;

  return steps.map((step, index) => {
    const cleanWater = Math.max(0, Math.round(step.waterToAddGrams));
    const cleanDuration = Math.max(0, Math.round(step.durationSec));
    runningWater += cleanWater;
    const startTimeSec = index === 0 ? Math.max(0, Math.round(step.startTimeSec)) : runningTime;
    runningTime = startTimeSec + cleanDuration;

    return {
      ...step,
      order: index + 1,
      waterToAddGrams: cleanWater,
      cumulativeTargetGrams: runningWater,
      startTimeSec,
      durationSec: cleanDuration,
    };
  });
}

/**
 * Scales a recipe proportionally to a new coffee dose and optional new ratio,
 * adjusting every pour step's waterToAddGrams and cumulativeTargetGrams so the
 * final cumulative target matches the exact target total water (no rounding drift).
 */
export function scaleRecipe(
  recipe: Recipe,
  newCoffeeDoseGrams: number,
  newRatio?: number
): Recipe {
  const targetDose = Math.max(5, roundToOneDecimal(newCoffeeDoseGrams));
  const targetRatio = newRatio
    ? clampNumber(newRatio, 12, 20)
    : recipe.ratio;
  const targetTotalWater = calculateWaterFromDoseAndRatio(targetDose, targetRatio);

  const originalPourTotal = recipe.steps.reduce(
    (sum, s) => sum + Math.max(0, s.waterToAddGrams),
    0
  );

  if (originalPourTotal <= 0) {
    return {
      ...recipe,
      coffeeDoseGrams: targetDose,
      ratio: targetRatio,
      totalWaterGrams: targetTotalWater,
    };
  }

  const scaleFactor = targetTotalWater / originalPourTotal;

  // First pass: round each pour step proportionally
  const pourIndices: number[] = [];
  const scaledRaw = recipe.steps.map((step, idx) => {
    if (step.waterToAddGrams > 0) {
      pourIndices.push(idx);
      return {
        ...step,
        waterToAddGrams: Math.max(1, Math.round(step.waterToAddGrams * scaleFactor)),
      };
    }
    return { ...step, waterToAddGrams: 0 };
  });

  // Correct rounding difference on the final pouring step so total matches targetTotalWater exactly
  if (pourIndices.length > 0) {
    const roundedSum = scaledRaw.reduce((sum, s) => sum + s.waterToAddGrams, 0);
    const diff = targetTotalWater - roundedSum;
    const lastPourIdx = pourIndices[pourIndices.length - 1];
    scaledRaw[lastPourIdx] = {
      ...scaledRaw[lastPourIdx],
      waterToAddGrams: Math.max(1, scaledRaw[lastPourIdx].waterToAddGrams + diff),
    };
  }

  // Recompute cumulative water while preserving original timestamps
  let runningWater = 0;
  const scaledSteps = scaledRaw.map((step, idx) => {
    runningWater += step.waterToAddGrams;
    return {
      ...step,
      order: idx + 1,
      cumulativeTargetGrams: runningWater,
    };
  });

  return {
    ...recipe,
    coffeeDoseGrams: targetDose,
    ratio: targetRatio,
    totalWaterGrams: targetTotalWater,
    steps: scaledSteps,
  };
}

/**
 * Validates custom recipe parameters and timeline steps.
 */
export function validateRecipeDraft(draft: {
  name: string;
  coffeeDoseGrams: number;
  totalWaterGrams: number;
  waterTempC: number;
  steps: BrewStep[];
}): StepValidationResult {
  const errors: string[] = [];

  if (!draft.name.trim()) {
    errors.push('Recipe name is required.');
  }
  if (draft.coffeeDoseGrams < 5 || draft.coffeeDoseGrams > 100) {
    errors.push('Coffee dose must be between 5g and 100g.');
  }
  if (draft.totalWaterGrams < 60 || draft.totalWaterGrams > 2000) {
    errors.push('Total water must be between 60g and 2000g.');
  }
  if (draft.waterTempC < 75 || draft.waterTempC > 100) {
    errors.push('Water temperature must be between 75°C and 100°C.');
  }
  if (draft.steps.length === 0) {
    errors.push('Add at least one brewing step to the timeline.');
  }

  let runningWater = 0;
  let totalDurationSec = 0;
  let previousStart = -1;

  for (let i = 0; i < draft.steps.length; i++) {
    const step = draft.steps[i];
    if (!step.title.trim()) {
      errors.push(`Step ${i + 1} needs a title.`);
    }
    if (step.waterToAddGrams < 0) {
      errors.push(`Step ${i + 1} cannot have negative water.`);
    }
    if (step.durationSec < 0) {
      errors.push(`Step ${i + 1} cannot have negative duration.`);
    }
    if (step.startTimeSec < previousStart) {
      errors.push(`Step ${i + 1} starts before the previous step.`);
    }
    previousStart = step.startTimeSec;
    runningWater += Math.max(0, step.waterToAddGrams);
    totalDurationSec = Math.max(totalDurationSec, step.startTimeSec + step.durationSec);
  }

  if (draft.steps.length > 0 && runningWater === 0) {
    errors.push('At least one step must add water.');
  }

  if (runningWater > 0 && Math.abs(runningWater - draft.totalWaterGrams) > 2) {
    errors.push(
      `Step water sum (${runningWater}g) should match total water target (${draft.totalWaterGrams}g).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    totalWaterGrams: runningWater,
    totalDurationSec,
  };
}

/**
 * Formats seconds as MM:SS for crisp tabular timer display.
 */
export function formatTimeMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Converts temperature between Celsius and Fahrenheit.
 */
export function formatTemperature(tempC: number, unit: TemperatureUnit): string {
  if (unit === 'F') {
    const f = Math.round((tempC * 9) / 5 + 32);
    return `${f}°F`;
  }
  return `${Math.round(tempC)}°C`;
}

/**
 * Recommends an adjustable starting water temperature based on roast level.
 */
export function getRecommendedTempForRoast(roast: RoastLevel): number {
  switch (roast) {
    case 'Light':
      return 96;
    case 'Light-medium':
      return 94;
    case 'Medium':
      return 92;
    case 'Medium-dark':
      return 89;
    case 'Dark':
      return 86;
    default:
      return 93;
  }
}

/**
 * Conservative, one-variable-at-a-time post-brew adjustment suggestions.
 */
export function getConservativeAdjustmentAdvice(
  feedback: TasteFeedbackTag[]
): { headline: string; primaryChange: string; secondaryHint: string } {
  if (feedback.includes('Too sour') && feedback.includes('Too weak')) {
    return {
      headline: 'Likely under-extracted and light in strength',
      primaryChange:
        'Change one variable first: grind slightly finer next brew (1–2 clicks or half a dial notch) to slow drawdown and boost sweetness.',
      secondaryHint:
        'Keep dose, ratio, and water temperature identical so you can clearly taste the grind change.',
    };
  }
  if (feedback.includes('Too sour')) {
    return {
      headline: 'Likely under-extracted',
      primaryChange:
        'Change one variable first: grind slightly finer to increase extraction, OR raise water temperature by +2°C if already near your fine limit.',
      secondaryHint:
        'Target a slightly longer drawdown (10–15s) and look for acidity to round into sweetness.',
    };
  }
  if (feedback.includes('Too bitter') && feedback.includes('Too strong')) {
    return {
      headline: 'Likely over-extracted and concentrated',
      primaryChange:
        'Change one variable first: grind slightly coarser next time to speed up drawdown and soften astringency.',
      secondaryHint:
        'If bitterness clears but strength still feels heavy, then lengthen the ratio (e.g. 1:15 to 1:16) on the following brew.',
    };
  }
  if (feedback.includes('Too bitter')) {
    return {
      headline: 'Likely over-extracted or agitated too heavily',
      primaryChange:
        'Change one variable first: grind slightly coarser (or lower water temperature by 2–3°C for darker roasts).',
      secondaryHint:
        'Pour gently from a lower height and skip aggressive stirring to avoid stalling the paper filter.',
    };
  }
  if (feedback.includes('Too weak')) {
    return {
      headline: 'Cup feels thin or diluted',
      primaryChange:
        'Change one variable first: tighten your ratio by 1 point (for example from 1:16 to 1:15) by adding +1g coffee or using slightly less water.',
      secondaryHint: 'Keep your grind setting unchanged if acidity and bitterness felt balanced.',
    };
  }
  if (feedback.includes('Too strong')) {
    return {
      headline: 'Cup feels intense or syrupy',
      primaryChange:
        'Change one variable first: open up your ratio by 1 point (for example from 1:15 to 1:16) while keeping grind size identical.',
      secondaryHint:
        'You can also add 15–20g hot bypass water to the brewed cup to preview a lighter strength right now.',
    };
  }
  if (
    feedback.includes('Balanced') ||
    feedback.includes('Sweet') ||
    feedback.includes('Clean') ||
    feedback.includes('Fruity')
  ) {
    return {
      headline: 'Dialed in — great balance',
      primaryChange:
        'Lock in this grind setting, ratio, and water temperature as your baseline for this bag of beans.',
      secondaryHint:
        'As the coffee ages past 3–4 weeks off roast, a tiny step finer can help keep sweetness lively.',
    };
  }

  return {
    headline: 'Ready to refine your next cup',
    primaryChange:
      'Pick one taste cue above (e.g. Too sour, Too bitter, Balanced) to get a focused one-variable adjustment.',
    secondaryHint: 'Changing only grind, ratio, or temperature per brew makes dialing in effortless.',
  };
}

/**
 * Computes journal analytics including current and longest day streaks.
 */
export function computeJournalAnalytics(
  logs: BrewSessionLog[],
  referenceDate: Date = new Date()
): JournalAnalytics {
  if (logs.length === 0) {
    return {
      totalBrews: 0,
      averageRating: 0,
      consistencyScore: 0,
      favouriteRecipeName: null,
      favouriteRecipeCount: 0,
      currentStreakDays: 0,
      longestStreakDays: 0,
      recentBeans: [],
    };
  }

  const totalBrews = logs.length;
  const ratingSum = logs.reduce((acc, log) => acc + log.rating, 0);
  const averageRating = roundToOneDecimal(ratingSum / totalBrews);

  // Favourite recipe by frequency
  const recipeCounts = new Map<string, number>();
  for (const log of logs) {
    recipeCounts.set(log.recipeName, (recipeCounts.get(log.recipeName) ?? 0) + 1);
  }
  let favouriteRecipeName: string | null = null;
  let favouriteRecipeCount = 0;
  for (const [name, count] of recipeCounts.entries()) {
    if (count > favouriteRecipeCount) {
      favouriteRecipeName = name;
      favouriteRecipeCount = count;
    }
  }

  // Consistency score: combines rating quality and brew-time stability
  const times = logs.map((l) => l.totalBrewTimeSec).filter((t) => t > 0);
  let timeConsistency = 85;
  if (times.length >= 2) {
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const variance =
      times.reduce((sum, t) => sum + (t - mean) ** 2, 0) / times.length;
    const stdDev = Math.sqrt(variance);
    const cv = mean > 0 ? stdDev / mean : 0;
    timeConsistency = clampNumber(Math.round(100 - cv * 140), 40, 100);
  }
  const ratingFactor = clampNumber((averageRating / 5) * 100, 0, 100);
  const consistencyScore = Math.round(timeConsistency * 0.55 + ratingFactor * 0.45);

  // Unique local calendar days YYYY-MM-DD
  const toDayKey = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const uniqueDayStrings = Array.from(
    new Set(logs.map((l) => toDayKey(new Date(l.brewedAt))))
  ).sort();

  const dayNumbers = uniqueDayStrings.map((key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  });

  // Longest streak
  let longestStreakDays = 1;
  let run = 1;
  for (let i = 1; i < dayNumbers.length; i++) {
    if (dayNumbers[i] === dayNumbers[i - 1] + 1) {
      run += 1;
      if (run > longestStreakDays) longestStreakDays = run;
    } else {
      run = 1;
    }
  }

  // Current streak (counts up to today or yesterday)
  const todayUtcDay = Math.floor(
    Date.UTC(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate()
    ) / 86_400_000
  );
  const daySet = new Set(dayNumbers);
  let cursor = daySet.has(todayUtcDay)
    ? todayUtcDay
    : daySet.has(todayUtcDay - 1)
    ? todayUtcDay - 1
    : -1;

  let currentStreakDays = 0;
  while (cursor !== -1 && daySet.has(cursor)) {
    currentStreakDays += 1;
    cursor -= 1;
  }

  // Recent distinct beans
  const recentBeans: string[] = [];
  const sortedLogs = [...logs].sort(
    (a, b) => new Date(b.brewedAt).getTime() - new Date(a.brewedAt).getTime()
  );
  for (const log of sortedLogs) {
    const label = [log.coffeeBrand, log.coffeeProfileName]
      .filter(Boolean)
      .join(' — ');
    if (label && !recentBeans.includes(label)) {
      recentBeans.push(label);
    }
    if (recentBeans.length >= 4) break;
  }

  return {
    totalBrews,
    averageRating,
    consistencyScore,
    favouriteRecipeName,
    favouriteRecipeCount,
    currentStreakDays,
    longestStreakDays,
    recentBeans,
  };
}

/**
 * Generates RFC 4180 CSV content for brewing journal export.
 */
export function exportJournalToCsv(logs: BrewSessionLog[]): string {
  const headers = [
    'Date',
    'Recipe',
    'Creator',
    'Coffee Brand',
    'Coffee Name',
    'Origin',
    'Processing',
    'Roast',
    'Dose (g)',
    'Water (g)',
    'Ratio',
    'Temp (C)',
    'Grind',
    'Grinder',
    'Grinder Setting',
    'Total Time (s)',
    'Drawdown (s)',
    'Rating',
    'Taste Feedback',
    'Flavour Notes',
    'Personal Notes',
    'Next Time Adjustment',
  ];

  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = logs.map((l) => [
    l.brewedAt,
    l.recipeName,
    l.recipeCreator,
    l.coffeeBrand,
    l.coffeeProfileName,
    l.origin,
    l.processing,
    l.roast,
    l.doseGrams,
    l.waterGrams,
    `1:${l.ratio}`,
    l.waterTempC,
    l.grindSize,
    l.grinderBrand,
    l.grinderSetting,
    l.totalBrewTimeSec,
    l.actualDrawdownSec,
    l.rating,
    l.tasteFeedback.join('; '),
    l.flavourNotes,
    l.personalNotes,
    l.nextTimeAdjustment,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
}
