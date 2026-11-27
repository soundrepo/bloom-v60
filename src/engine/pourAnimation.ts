import type { BrewStep, BrewTimerPhase, StepType, TimerStatus } from '../types';

const RINSE_TYPES = new Set<StepType>(['rinse']);
const SETUP_TYPES = new Set<StepType>(['prepare', 'setup']);
const POUR_TYPES = new Set<StepType>(['pour', 'bloom']);
const WAIT_TYPES = new Set<StepType>(['wait', 'swirl', 'stir', 'observe', 'drawdown']);

const RINSE_TITLE_PATTERN =
  /\b(rinse|pre-?wet|wet\s+(?:the\s+)?(?:paper|filter))\b/i;
const SETUP_TITLE_PATTERN =
  /\b(setup|set\s*up|add\s+grounds?|dose\s+coffee|tare\s+(?:the\s+)?scale|prepare|prep)\b/i;

/**
 * Classifies any recipe step into an explicit brewing timer phase:
 * - `'rinse'` / `'setup'`: pre-brew or manual preparation steps (timer & countdown strictly blocked).
 * - `'pour'` / `'wait'`: active brewing phases that require the timer & countdown.
 * - `'idle'`: terminal or un-timed steps (e.g. `'finish'` or 0g/0s).
 */
export function getBrewTimerPhase(step: BrewStep | undefined): BrewTimerPhase {
  if (!step) return 'idle';

  if (RINSE_TYPES.has(step.type)) {
    return 'rinse';
  }
  if (SETUP_TYPES.has(step.type)) {
    return RINSE_TITLE_PATTERN.test(step.title) ? 'rinse' : 'setup';
  }

  // Guard custom recipes that label a 0g step as rinse or setup regardless of dropdown type
  if (step.waterToAddGrams <= 0) {
    if (RINSE_TITLE_PATTERN.test(step.title)) {
      return 'rinse';
    }
    if (SETUP_TITLE_PATTERN.test(step.title)) {
      return 'setup';
    }
  }

  if (POUR_TYPES.has(step.type) && (step.waterToAddGrams > 0 || step.durationSec > 0)) {
    return 'pour';
  }
  if (WAIT_TYPES.has(step.type) && step.durationSec > 0) {
    return 'wait';
  }
  return 'idle';
}

/**
 * Returns true when a step represents a rinse or setup phase where
 * neither the brew timer nor the automated countdown should activate.
 */
export function isSetupOrRinseStep(step: BrewStep | undefined): boolean {
  const phase = getBrewTimerPhase(step);
  return phase === 'rinse' || phase === 'setup';
}

/**
 * Returns true ONLY when the step phase is `'pour'` or `'wait'`.
 * Rinse, setup, and non-timed phases always return false.
 */
export function stepRequiresTimer(step: BrewStep | undefined): boolean {
  const phase = getBrewTimerPhase(step);
  return phase === 'pour' || phase === 'wait';
}

export interface StepPourMetrics {
  /** Continuous floating-point water volume in ml (never integer-stepped). */
  exactLiveWaterMl: number;
  /** Rounded water volume in ml for scale-aligned numeric display. */
  displayWaterMl: number;
  /** Continuous 0..1 progress within the current pour step relative to its pour target. */
  stepPourProgress: number;
  /** Continuous 0..1 overall brew water progress relative to total recipe water. */
  overallWaterProgress: number;
  /** Progressive visual scaling factor (1.00 .. 1.12) for the live water volume display. */
  volumeScaleFactor: number;
  /** True while water is actively being poured toward the current step target. */
  isActivelyPouring: boolean;
  /** Live estimated flow rate in ml/s during active pouring (0 when resting/idle). */
  pourRateMlPerSec: number;
  /** Water added so far within the current step (continuous float ml). */
  stepAddedMl: number;
  /** Active pouring duration in seconds for the current step. */
  activePourDurationSec: number;
}

export interface StepPourMetricsInput {
  step: BrewStep | undefined;
  previousCumulativeMl: number;
  totalWaterMl: number;
  stepElapsedMs: number;
  status: TimerStatus;
  confirmedPourGrams: number;
}

/**
 * Resolves the accurate active pouring duration (in seconds) for any V60 step,
 * supporting:
 * 1. Explicit `step.pourDurationSec` defined on the recipe step.
 * 2. Explicit timing phrases in instruction text (e.g. "over 15 seconds", "within 10 seconds")
 *    so previously seeded IndexedDB recipes and custom recipes stay accurate.
 * 3. Realistic V60 pour-rate fallback (~5 ml/s for blooms and pulse pours with drain windows,
 *    or full `durationSec` for continuous steady pours).
 */
export function getStepPourDurationSec(step: BrewStep): number {
  if (isSetupOrRinseStep(step) || step.waterToAddGrams <= 0 || step.durationSec <= 0) {
    return 0;
  }

  if (
    typeof step.pourDurationSec === 'number' &&
    Number.isFinite(step.pourDurationSec) &&
    step.pourDurationSec > 0
  ) {
    return Math.min(step.durationSec, step.pourDurationSec);
  }

  // Fallback parser for explicit instruction timings (e.g. "over 15 seconds", "within 10 seconds")
  const match = step.instruction.match(
    /(?:over|within|for)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/i
  );
  if (match) {
    const parsedSec = Number(match[1]);
    if (Number.isFinite(parsedSec) && parsedSec > 0 && parsedSec <= step.durationSec) {
      // Avoid matching "bloom for 60 seconds" when water is small (bloom rest window, not pour window)
      const impliedRate = step.waterToAddGrams / parsedSec;
      if (impliedRate >= 1.8) {
        return parsedSec;
      }
    }
  }

  // Bloom steps longer than ~15s pour at ~5 ml/s then degas for the remaining window
  if (step.type === 'bloom' && step.durationSec > 15) {
    return Math.min(step.durationSec, Math.max(6, Math.round(step.waterToAddGrams / 5)));
  }

  // Pulse-and-drain pours (e.g. Kasuya 4:6: 60g in 30–45s => avg < 2.2 ml/s across full step)
  const fullStepRate = step.waterToAddGrams / step.durationSec;
  if (step.durationSec >= 25 && fullStepRate < 2.2) {
    return Math.min(step.durationSec, Math.max(8, Math.round(step.waterToAddGrams / 5)));
  }

  // Continuous steady pours run across the full step duration
  return step.durationSec;
}

/**
 * Fraction of a step's total duration dedicated to active pouring before rest/drain.
 * Keeps engine snapshots and 60fps animation curves strictly synchronized.
 */
export function getStepPourFraction(step: BrewStep): number {
  if (step.durationSec <= 0 || step.waterToAddGrams <= 0) return 0;
  return Math.min(1, Math.max(0.05, getStepPourDurationSec(step) / step.durationSec));
}

/**
 * Organic gooseneck pour curve: soft ease-in as kettle tilts, steady laminar mid-pour,
 * gentle ease-out as flow feathers to target weight.
 */
export function easePourFlow(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const smoothstep = clamped * clamped * (3 - 2 * clamped);
  return clamped * 0.7 + smoothstep * 0.3;
}

/**
 * Computes continuous floating-point pour metrics for both the timer engine
 * and the 60fps requestAnimationFrame visualization loop.
 */
export function computeStepPourMetrics(input: StepPourMetricsInput): StepPourMetrics {
  const {
    step,
    previousCumulativeMl,
    totalWaterMl,
    stepElapsedMs,
    status,
    confirmedPourGrams,
  } = input;

  const safeTotal = Math.max(1, totalWaterMl);

  if (!step || isSetupOrRinseStep(step)) {
    return {
      exactLiveWaterMl: 0,
      displayWaterMl: 0,
      stepPourProgress: 0,
      overallWaterProgress: 0,
      volumeScaleFactor: 1,
      isActivelyPouring: false,
      pourRateMlPerSec: 0,
      stepAddedMl: 0,
      activePourDurationSec: 0,
    };
  }

  if (status === 'completed') {
    const finalMl = Math.max(step.cumulativeTargetGrams, confirmedPourGrams);
    return {
      exactLiveWaterMl: finalMl,
      displayWaterMl: Math.round(finalMl),
      stepPourProgress: 1,
      overallWaterProgress: Math.min(1, finalMl / safeTotal),
      volumeScaleFactor: 1,
      isActivelyPouring: false,
      pourRateMlPerSec: 0,
      stepAddedMl: step.waterToAddGrams,
      activePourDurationSec: 0,
    };
  }

  if (status === 'idle') {
    return {
      exactLiveWaterMl: previousCumulativeMl,
      displayWaterMl: Math.round(previousCumulativeMl),
      stepPourProgress: 0,
      overallWaterProgress: Math.min(1, previousCumulativeMl / safeTotal),
      volumeScaleFactor: 1,
      isActivelyPouring: false,
      pourRateMlPerSec: 0,
      stepAddedMl: 0,
      activePourDurationSec: getStepPourDurationSec(step),
    };
  }

  // Non-pour steps (swirl, stir, wait, drawdown): hold water steady while clock runs
  if (step.waterToAddGrams <= 0) {
    const steadyMl = Math.max(confirmedPourGrams, step.cumulativeTargetGrams);
    return {
      exactLiveWaterMl: steadyMl,
      displayWaterMl: Math.round(steadyMl),
      stepPourProgress: 1,
      overallWaterProgress: Math.min(1, steadyMl / safeTotal),
      volumeScaleFactor: 1,
      isActivelyPouring: false,
      pourRateMlPerSec: 0,
      stepAddedMl: 0,
      activePourDurationSec: 0,
    };
  }

  const activePourDurationSec = getStepPourDurationSec(step);
  const activePourDurationMs = activePourDurationSec * 1000;
  const linearPourProgress =
    activePourDurationMs > 0
      ? Math.min(1, Math.max(0, stepElapsedMs / activePourDurationMs))
      : 1;
  const easedPourProgress = easePourFlow(linearPourProgress);

  const exactLiveWaterMl = Math.min(
    step.cumulativeTargetGrams,
    Math.max(
      previousCumulativeMl,
      previousCumulativeMl + step.waterToAddGrams * easedPourProgress
    )
  );
  const stepAddedMl = Math.max(0, exactLiveWaterMl - previousCumulativeMl);
  const isActivelyPouring = status === 'running' && linearPourProgress < 1;

  // Progressive visual scaling for the water volume readout:
  // Smoothly scales up from 1.00 to 1.12 as water builds toward the pour target,
  // then gently settles to 1.03 once the pour target is reached during rest.
  const volumeScaleFactor =
    status === 'paused'
      ? 1 + 0.08 * easedPourProgress
      : linearPourProgress < 1
      ? 1 + 0.12 * easedPourProgress
      : 1.03;

  const pourRateMlPerSec =
    isActivelyPouring && activePourDurationSec > 0
      ? Number((step.waterToAddGrams / activePourDurationSec).toFixed(1))
      : 0;

  return {
    exactLiveWaterMl,
    displayWaterMl: Math.round(exactLiveWaterMl),
    stepPourProgress: easedPourProgress,
    overallWaterProgress: Math.min(1, exactLiveWaterMl / safeTotal),
    volumeScaleFactor,
    isActivelyPouring,
    pourRateMlPerSec,
    stepAddedMl,
    activePourDurationSec,
  };
}

/**
 * Frame-rate-independent exponential damping for buttery 60Hz/120Hz rAF interpolation.
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dtSec: number
): number {
  if (!Number.isFinite(dtSec) || dtSec <= 0) return current;
  const clampedDt = Math.min(dtSec, 0.1);
  const factor = 1 - Math.exp(-lambda * clampedDt);
  const next = current + (target - current) * factor;
  return Math.abs(target - next) < 0.0005 ? target : next;
}
