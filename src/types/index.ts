export type BeanSpecies = 'Arabica' | 'Robusta' | 'Blend' | 'Other';

export type CoffeeOrigin =
  | 'Ethiopia'
  | 'Colombia'
  | 'Brazil'
  | 'Kenya'
  | 'Guatemala'
  | 'Panama'
  | 'Costa Rica'
  | 'Indonesia'
  | 'Nepal'
  | 'Custom';

export type ProcessingMethod =
  | 'Washed'
  | 'Natural'
  | 'Honey'
  | 'Anaerobic'
  | 'Experimental';

export type RoastLevel =
  | 'Light'
  | 'Light-medium'
  | 'Medium'
  | 'Medium-dark'
  | 'Dark';

export type GrindSize =
  | 'Extra fine'
  | 'Fine'
  | 'Medium-fine'
  | 'Medium'
  | 'Medium-coarse'
  | 'Coarse';

export type GrinderBrand =
  | 'Timemore'
  | 'Comandante'
  | '1Zpresso'
  | 'Fellow'
  | 'Baratza'
  | 'Other';

export type FlavourPreference =
  | 'Bright'
  | 'Sweet'
  | 'Balanced'
  | 'Fruity'
  | 'Floral'
  | 'Clean'
  | 'Strong'
  | 'Full-bodied'
  | 'Smooth';

export type TasteFeedbackTag =
  | 'Too sour'
  | 'Too bitter'
  | 'Too weak'
  | 'Too strong'
  | 'Sweet'
  | 'Balanced'
  | 'Fruity'
  | 'Clean';

export type RecipeDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type RecipeCategory =
  | 'Champion'
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Single-pour'
  | 'Multi-pour'
  | 'Pulse pouring'
  | 'Bloom-focused'
  | 'Experimental';

export type StepType =
  | 'prepare'
  | 'rinse'
  | 'setup'
  | 'bloom'
  | 'pour'
  | 'wait'
  | 'swirl'
  | 'stir'
  | 'observe'
  | 'drawdown'
  | 'finish';

export type GuidedMode = 'timeline' | 'auto';

export type RecipeProvenance = 'source-verified' | 'starting-guide' | 'user-created';

export type TemperatureUnit = 'C' | 'F';
export type ThemeMode = 'light' | 'dark';
export type V60Size = '01' | '02' | '03';

export interface BrewStep {
  id: string;
  order: number;
  type: StepType;
  title: string;
  instruction: string;
  /** Elapsed time in seconds when this step starts */
  startTimeSec: number;
  /** Target duration in seconds for this step */
  durationSec: number;
  /** Optional active pouring window in seconds within durationSec before pausing/draining */
  pourDurationSec?: number;
  /** Water added during this step in grams (0 for non-pour steps) */
  waterToAddGrams: number;
  /** Cumulative total target on the scale at the end of this step */
  cumulativeTargetGrams: number;
  /** True when the step is observation-based (e.g. drawdown) and should allow manual confirmation */
  requiresManualConfirm?: boolean;
  /** Optional technique hint (e.g. "Gentle circular pour from center") */
  techniqueNote?: string;
}

export interface Recipe {
  id: string;
  name: string;
  creator: string;
  versionLabel?: string;
  description: string;
  provenance: RecipeProvenance;
  sourceLabel?: string;
  sourceUrl?: string;
  coffeeDoseGrams: number;
  totalWaterGrams: number;
  ratio: number; // e.g. 16 means 1:16
  waterTempC: number;
  grindSize: GrindSize;
  grindNotes: string;
  difficulty: RecipeDifficulty;
  estimatedBrewTimeSec: number;
  categories: RecipeCategory[];
  flavourProfile: FlavourPreference[];
  illustrationStyle: 'classic' | 'pulse' | 'single' | 'fourSix' | 'bloom' | 'rao';
  steps: BrewStep[];
  notes?: string;
  isFavorite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CoffeeBeanProfile {
  id: string;
  brand: string;
  name: string;
  species: BeanSpecies;
  origin: CoffeeOrigin;
  customOrigin?: string;
  processing: ProcessingMethod;
  roast: RoastLevel;
  variety?: string;
  roastDate?: string;
  tastingNotes: string;
  createdAt: string;
}

export interface CoffeeSetupConfig {
  selectedBeanId: string | null;
  beanSnapshot: Omit<CoffeeBeanProfile, 'id' | 'createdAt'>;
  grindSize: GrindSize;
  grinderBrand: GrinderBrand;
  grinderSetting: string;
  coffeeDoseGrams: number;
  waterTempC: number;
  waterType: string;
  waterNotes: string;
  preferredWaterGrams: number;
  desiredFlavours: FlavourPreference[];
}

export interface BrewSessionLog {
  id: string;
  brewedAt: string;
  recipeId: string;
  recipeName: string;
  recipeCreator: string;
  coffeeProfileName: string;
  coffeeBrand: string;
  origin: string;
  processing: ProcessingMethod;
  roast: RoastLevel;
  doseGrams: number;
  waterGrams: number;
  ratio: number;
  waterTempC: number;
  grindSize: GrindSize;
  grinderBrand: GrinderBrand;
  grinderSetting: string;
  totalBrewTimeSec: number;
  actualDrawdownSec: number;
  rating: number; // 1 to 5
  tasteFeedback: TasteFeedbackTag[];
  flavourNotes: string;
  personalNotes: string;
  nextTimeAdjustment: string;
}

export interface UserPreferences {
  name: string;
  preferredRoast: RoastLevel;
  defaultDoseGrams: number;
  defaultRatio: number;
  defaultTempC: number;
  defaultGrinder: GrinderBrand;
  defaultGrinderSetting: string;
  v60Size: V60Size;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  theme: ThemeMode;
  temperatureUnit: TemperatureUnit;
  reducedMotion: boolean;
  preferredGuidedMode: GuidedMode;
  lastUsedRecipeId: string | null;
}

export interface TimerStepProgress {
  stepIndex: number;
  stepElapsedMs: number;
  stepRemainingMs: number;
  stepProgressRatio: number; // 0..1
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type BrewTimerPhase = 'rinse' | 'setup' | 'pour' | 'wait' | 'idle';

export interface TimerSnapshot {
  status: TimerStatus;
  elapsedMs: number;
  currentStepIndex: number;
  stepElapsedMs: number;
  stepRemainingMs: number;
  stepProgressRatio: number;
  isPreparingStep: boolean;
  isTimedStep: boolean;
  isCountdownActive: boolean;
  timerPhase: BrewTimerPhase;
  liveWaterMl: number;
  previousStepCumulativeGrams: number;
  awaitingManualConfirmation: boolean;
  confirmedPourGrams: number;
  guidedMode: GuidedMode;
  startedAtEpochMs: number | null;
}

export interface PersistedTimerState {
  recipeId: string;
  status: TimerStatus;
  accumulatedElapsedMs: number;
  lastResumedEpochMs: number | null;
  currentStepIndex: number;
  stepStartedAtElapsedMs: number;
  confirmedPourGrams: number;
  guidedMode: GuidedMode;
  savedAtEpochMs: number;
}

export interface CoachRecommendation {
  recommendedRecipeId: string;
  recommendedRecipeName: string;
  recommendedCreator: string;
  grindStartingPoint: GrindSize;
  grindGuidance: string;
  waterTempC: number;
  ratio: number;
  waterGrams: number;
  pouringApproach: string;
  rationale: string[];
  adjustments: string[];
}
