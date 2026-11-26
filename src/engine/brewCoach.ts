import type {
  BrewSessionLog,
  CoachRecommendation,
  CoffeeOrigin,
  FlavourPreference,
  GrindSize,
  ProcessingMethod,
  Recipe,
  RoastLevel,
} from '../types';
import {
  calculateWaterFromDoseAndRatio,
  getRecommendedTempForRoast,
} from './calculations';

export interface BrewCoachInput {
  origin: CoffeeOrigin;
  processing: ProcessingMethod;
  roast: RoastLevel;
  currentGrind: GrindSize;
  coffeeDoseGrams: number;
  desiredFlavours: FlavourPreference[];
  recentLogs: BrewSessionLog[];
  availableRecipes: Recipe[];
}

/**
 * Offline, rule-based specialty coffee Brew Coach.
 * Combines bean characteristics, flavour goals, dose, and recent brew feedback
 * into actionable, conservative pour-over guidance.
 */
export function generateBrewCoachRecommendation(
  input: BrewCoachInput
): CoachRecommendation {
  const {
    origin,
    processing,
    roast,
    coffeeDoseGrams,
    desiredFlavours,
    recentLogs,
    availableRecipes,
  } = input;

  const rationale: string[] = [];
  const adjustments: string[] = [];

  // 1. Water temperature baseline from roast + processing refinement
  let waterTempC = getRecommendedTempForRoast(roast);
  if (processing === 'Anaerobic' || processing === 'Experimental') {
    waterTempC = Math.max(88, waterTempC - 2);
    rationale.push(
      `${processing} coffees extract quickly; dropping water by 2°C keeps aromatics vibrant without harshness.`
    );
  } else if (roast === 'Light' && (origin === 'Ethiopia' || origin === 'Kenya' || origin === 'Panama')) {
    waterTempC = Math.min(98, waterTempC + 1);
    rationale.push(
      `High-elevation ${origin} light roasts are dense and benefit from hotter water (${waterTempC}°C) to unlock floral sweetness.`
    );
  } else {
    rationale.push(
      `${roast} roast sets a balanced thermal starting point at ${waterTempC}°C.`
    );
  }

  // 2. Ratio selection from desired flavour profile
  let ratio = 16;
  if (desiredFlavours.includes('Strong') || desiredFlavours.includes('Full-bodied')) {
    ratio = 15;
    rationale.push('A tighter 1:15 ratio concentrates body and syrupy texture.');
  } else if (desiredFlavours.includes('Clean') || desiredFlavours.includes('Floral')) {
    ratio = 16.5;
    rationale.push('A slightly longer 1:16.5 ratio opens tea-like clarity and delicate aromatics.');
  } else if (desiredFlavours.includes('Sweet') && desiredFlavours.includes('Bright')) {
    ratio = 16;
    rationale.push('1:16 balances juicy acidity with lingering caramel sweetness.');
  }

  // 3. Grind starting point & pouring approach
  let grindStartingPoint: GrindSize = 'Medium-fine';
  let grindGuidance =
    'Start at medium-fine (texture similar to table salt) and adjust one small step finer or coarser after tasting.';
  let pouringApproach = 'Multi-pour pulse structure with gentle center-to-spiral pours.';
  let preferredRecipeId = 'hoffmann-better-1-cup';

  if (desiredFlavours.includes('Sweet') && (desiredFlavours.includes('Full-bodied') || desiredFlavours.includes('Fruity'))) {
    preferredRecipeId = 'kasuya-4-6';
    grindStartingPoint = 'Medium-coarse';
    grindGuidance =
      'The 4:6 Method relies on a coarser grind (raw sugar texture) so each pulse drains cleanly between pours.';
    pouringApproach =
      'Five structured pulses (40% balance phase + 60% strength phase) allowing full drawdown between pours.';
  } else if (coffeeDoseGrams >= 24) {
    preferredRecipeId = 'hoffmann-ultimate-v60';
    grindStartingPoint = 'Medium-fine';
    grindGuidance =
      'For larger doses (24g+), aim for medium-fine to medium so the deeper coffee bed drains smoothly around 3:15–3:30.';
    pouringApproach =
      'Two main continuous pours after a 45s swirled bloom to maintain high slurry temperature.';
  } else if (desiredFlavours.includes('Clean') || desiredFlavours.includes('Bright') || processing === 'Natural') {
    preferredRecipeId = 'hedrick-easy-effective';
    grindStartingPoint = 'Medium';
    grindGuidance =
      'A medium grind with a long bloom and minimal agitation prevents fines from clogging natural-process or Ethiopian coffees.';
    pouringApproach =
      'Extended 1–2 minute bloom followed by a single steady pour and light swirl to level the bed.';
  } else if (desiredFlavours.includes('Balanced') && roast === 'Medium') {
    preferredRecipeId = 'rao-classic-v60';
    grindStartingPoint = 'Medium-fine';
    grindGuidance =
      'Medium-fine grind targeting an even flat coffee bed with a single main pour and gentle Rao spin.';
    pouringApproach =
      '3x bloom with gentle excavation/swirl, followed by one continuous pour to target weight and a finishing spin.';
  } else if (coffeeDoseGrams <= 16) {
    preferredRecipeId = 'hoffmann-better-1-cup';
    grindStartingPoint = 'Medium-fine';
    grindGuidance =
      'Small single-cup doses extract best at medium-fine with five gentle pulses to keep thermal stability high.';
    pouringApproach =
      'Five equal-cadence pours (bloom + four pulses) with a light swirl at the finish.';
  }

  // Fallback to best matching available recipe
  const matchedRecipe =
    availableRecipes.find((r) => r.id === preferredRecipeId) ??
    availableRecipes[0];

  // 4. Incorporate recent brew feedback if available
  const latestLog = recentLogs[0];
  if (latestLog) {
    if (latestLog.tasteFeedback.includes('Too sour')) {
      adjustments.push(
        `Your last logged brew (${latestLog.recipeName}) tasted sour — try grinding 1 step finer or extending bloom by +10s.`
      );
    } else if (latestLog.tasteFeedback.includes('Too bitter')) {
      adjustments.push(
        `Your last logged brew (${latestLog.recipeName}) leaned bitter — step grind slightly coarser or drop temperature by 2°C.`
      );
    } else if (latestLog.tasteFeedback.includes('Too weak')) {
      adjustments.push(
        `Your last brew felt weak — tightening to 1:${Math.max(14, ratio - 1)} will immediately add body.`
      );
    } else if (latestLog.rating >= 4) {
      adjustments.push(
        `Your last brew rated ${latestLog.rating}/5 (${latestLog.recipeName}) — keep a similar gentle pour height for repeatable clarity.`
      );
    }
  }

  if (origin === 'Ethiopia' || origin === 'Kenya') {
    adjustments.push(
      'Dense East African beans produce extra fines; keep swirls gentle so the filter does not stall.'
    );
  }
  if (roast === 'Dark' || roast === 'Medium-dark') {
    adjustments.push(
      'Porous darker roasts release CO2 fast — a 35–45s bloom at lower temperature prevents roasty bitterness.'
    );
  }
  if (adjustments.length === 0) {
    adjustments.push(
      'Adjust only one variable per brew (grind first, then temperature, then ratio) so every change teaches you something clear.'
    );
  }

  const waterGrams = calculateWaterFromDoseAndRatio(coffeeDoseGrams, ratio);

  return {
    recommendedRecipeId: matchedRecipe?.id ?? preferredRecipeId,
    recommendedRecipeName: matchedRecipe?.name ?? 'Better 1 Cup V60',
    recommendedCreator: matchedRecipe?.creator ?? 'James Hoffmann',
    grindStartingPoint,
    grindGuidance,
    waterTempC,
    ratio,
    waterGrams,
    pouringApproach,
    rationale,
    adjustments,
  };
}
