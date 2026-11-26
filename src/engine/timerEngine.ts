import type {
  BrewStep,
  GuidedMode,
  PersistedTimerState,
  TimerSnapshot,
} from '../types';
import { computeStepPourMetrics } from './pourAnimation';

export interface TimerEngineOptions {
  recipeId: string;
  steps: BrewStep[];
  guidedMode?: GuidedMode;
  now?: () => number;
  onStepChange?: (stepIndex: number, step: BrewStep) => void;
  onCountdownTick?: (secondsLeft: number) => void;
  onComplete?: (finalElapsedMs: number) => void;
}

/**
 * Timestamp-based, UI-independent V60 brewing timer engine.
 *
 * Key domain rules:
 * 1. Elapsed time is always computed from real timestamps (never interval ticks).
 * 2. Preparation steps (`type === 'prepare'`, e.g. rinse paper & add grounds)
 *    never start the brew timer; the timer begins at 00:00 only when water is
 *    first poured (or waiting/brewing after pouring begins).
 * 3. During active pouring steps (`waterToAddGrams > 0`), `liveWaterMl` smoothly
 *    increases from the previous cumulative target up to the current step target.
 *    During non-pour waiting/swirl/drawdown steps, the timer keeps running while
 *    `liveWaterMl` holds steady at the poured cumulative volume.
 */
export class BrewTimerEngine {
  private readonly recipeId: string;
  private readonly steps: BrewStep[];
  private readonly now: () => number;

  private status: 'idle' | 'running' | 'paused' | 'completed' = 'idle';
  private accumulatedElapsedMs = 0;
  private lastResumedEpochMs: number | null = null;
  private currentStepIndex = 0;
  private stepStartedAtElapsedMs = 0;
  private confirmedPourGrams = 0;
  private guidedMode: GuidedMode;
  private lastCountdownSpoken: number | null = null;

  private readonly onStepChange?: (stepIndex: number, step: BrewStep) => void;
  private readonly onCountdownTick?: (secondsLeft: number) => void;
  private readonly onComplete?: (finalElapsedMs: number) => void;

  constructor(options: TimerEngineOptions) {
    this.recipeId = options.recipeId;
    this.steps = options.steps;
    this.guidedMode = options.guidedMode ?? 'timeline';
    this.now = options.now ?? (() => Date.now());
    this.onStepChange = options.onStepChange;
    this.onCountdownTick = options.onCountdownTick;
    this.onComplete = options.onComplete;
  }

  private isPrepareStep(index: number): boolean {
    return this.steps[index]?.type === 'prepare';
  }

  private findFirstBrewStepIndex(): number {
    const idx = this.steps.findIndex((s) => s.type !== 'prepare');
    return idx >= 0 ? idx : 0;
  }

  public getElapsedMs(): number {
    if (this.isPrepareStep(this.currentStepIndex) && this.accumulatedElapsedMs === 0) {
      return 0;
    }
    if (this.status === 'running' && this.lastResumedEpochMs !== null) {
      const delta = Math.max(0, this.now() - this.lastResumedEpochMs);
      return this.accumulatedElapsedMs + delta;
    }
    return this.accumulatedElapsedMs;
  }

  /**
   * Starts the brew timer.
   * If currently on a preparation step (`type === 'prepare'`), advances to the
   * first pouring/active step before starting the clock at 00:00 so prep time
   * never contaminates extraction time.
   */
  public start(): TimerSnapshot {
    if (this.status === 'completed') {
      this.reset();
    }

    if (this.isPrepareStep(this.currentStepIndex)) {
      const firstBrewIdx = this.findFirstBrewStepIndex();
      this.currentStepIndex = firstBrewIdx;
      this.accumulatedElapsedMs = 0;
      this.stepStartedAtElapsedMs = 0;
      this.lastCountdownSpoken = null;

      // If every step in a malformed recipe is 'prepare', stay idle without starting clock
      if (this.isPrepareStep(this.currentStepIndex)) {
        return this.getSnapshot();
      }
    }

    if (this.status !== 'running') {
      this.status = 'running';
      this.lastResumedEpochMs = this.now();
      if (this.steps[this.currentStepIndex]) {
        this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
      }
    }
    return this.getSnapshot();
  }

  public pause(): TimerSnapshot {
    if (this.status === 'running') {
      this.accumulatedElapsedMs = this.getElapsedMs();
      this.lastResumedEpochMs = null;
      this.status = 'paused';
    }
    return this.getSnapshot();
  }

  public resume(): TimerSnapshot {
    if (this.status === 'paused') {
      if (this.isPrepareStep(this.currentStepIndex)) {
        return this.start();
      }
      this.status = 'running';
      this.lastResumedEpochMs = this.now();
    }
    return this.getSnapshot();
  }

  public reset(): TimerSnapshot {
    this.status = 'idle';
    this.accumulatedElapsedMs = 0;
    this.lastResumedEpochMs = null;
    this.currentStepIndex = 0;
    this.stepStartedAtElapsedMs = 0;
    this.confirmedPourGrams = 0;
    this.lastCountdownSpoken = null;
    return this.getSnapshot();
  }

  public setGuidedMode(mode: GuidedMode): TimerSnapshot {
    this.guidedMode = mode;
    return this.sync();
  }

  public confirmScaleWeight(grams: number): TimerSnapshot {
    this.confirmedPourGrams = Math.max(0, Math.round(grams));
    return this.getSnapshot();
  }

  public markCurrentPourComplete(): TimerSnapshot {
    if (this.isPrepareStep(this.currentStepIndex)) {
      return this.start();
    }
    const step = this.steps[this.currentStepIndex];
    if (step) {
      this.confirmedPourGrams = Math.max(
        this.confirmedPourGrams,
        step.cumulativeTargetGrams
      );
    }
    return this.nextStep();
  }

  public nextStep(): TimerSnapshot {
    const currentStep = this.steps[this.currentStepIndex];

    // Leaving a prepare step transitions into active brewing: do not start clock if
    // the next step is also a prepare step; otherwise start clock right at 00:00.
    if (currentStep?.type === 'prepare') {
      if (this.currentStepIndex >= this.steps.length - 1) {
        return this.getSnapshot();
      }
      this.currentStepIndex += 1;
      this.lastCountdownSpoken = null;
      if (this.isPrepareStep(this.currentStepIndex)) {
        return this.getSnapshot();
      }
      this.accumulatedElapsedMs = 0;
      this.stepStartedAtElapsedMs = 0;
      this.status = 'running';
      this.lastResumedEpochMs = this.now();
      this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
      return this.getSnapshot();
    }

    if (currentStep && currentStep.cumulativeTargetGrams > this.confirmedPourGrams) {
      this.confirmedPourGrams = currentStep.cumulativeTargetGrams;
    }

    if (this.currentStepIndex >= this.steps.length - 1) {
      return this.finish();
    }

    this.currentStepIndex += 1;
    this.stepStartedAtElapsedMs = this.getElapsedMs();
    this.lastCountdownSpoken = null;
    this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
    return this.getSnapshot();
  }

  public previousStep(): TimerSnapshot {
    if (this.currentStepIndex <= 0) {
      return this.getSnapshot();
    }
    this.currentStepIndex -= 1;
    this.lastCountdownSpoken = null;

    if (this.isPrepareStep(this.currentStepIndex)) {
      // Stepping back to preparation pauses/resets timer before pour
      this.status = 'idle';
      this.accumulatedElapsedMs = 0;
      this.lastResumedEpochMs = null;
      this.stepStartedAtElapsedMs = 0;
      this.confirmedPourGrams = 0;
      return this.getSnapshot();
    }

    this.stepStartedAtElapsedMs = this.getElapsedMs();
    const prevTarget =
      this.currentStepIndex > 0
        ? this.steps[this.currentStepIndex - 1].cumulativeTargetGrams
        : 0;
    this.confirmedPourGrams = prevTarget;
    this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
    return this.getSnapshot();
  }

  public finish(): TimerSnapshot {
    const finalMs = this.getElapsedMs();
    this.accumulatedElapsedMs = finalMs;
    this.lastResumedEpochMs = null;
    this.status = 'completed';
    const lastStep = this.steps[this.steps.length - 1];
    if (lastStep) {
      this.confirmedPourGrams = Math.max(
        this.confirmedPourGrams,
        lastStep.cumulativeTargetGrams
      );
    }
    this.onComplete?.(finalMs);
    return this.getSnapshot();
  }

  /**
   * Synchronizes current step and countdown state against the real elapsed timestamp.
   */
  public sync(): TimerSnapshot {
    if (
      this.status !== 'running' ||
      this.steps.length === 0 ||
      this.isPrepareStep(this.currentStepIndex)
    ) {
      return this.getSnapshot();
    }

    const elapsedMs = this.getElapsedMs();
    let step = this.steps[this.currentStepIndex];

    if (this.guidedMode === 'auto') {
      while (step && !step.requiresManualConfirm && step.type !== 'prepare') {
        const stepDurationMs = step.durationSec * 1000;
        const stepEndMs = this.stepStartedAtElapsedMs + stepDurationMs;
        if (stepDurationMs > 0 && elapsedMs >= stepEndMs) {
          this.confirmedPourGrams = Math.max(
            this.confirmedPourGrams,
            step.cumulativeTargetGrams
          );
          if (this.currentStepIndex >= this.steps.length - 1) {
            return this.finish();
          }
          this.currentStepIndex += 1;
          this.stepStartedAtElapsedMs = stepEndMs;
          this.lastCountdownSpoken = null;
          step = this.steps[this.currentStepIndex];
          this.onStepChange?.(this.currentStepIndex, step);
        } else {
          break;
        }
      }
    }

    if (step && step.durationSec > 0) {
      const remainingMs = Math.max(
        0,
        this.stepStartedAtElapsedMs + step.durationSec * 1000 - elapsedMs
      );
      const secLeft = Math.ceil(remainingMs / 1000);
      if (secLeft >= 1 && secLeft <= 3 && secLeft !== this.lastCountdownSpoken) {
        this.lastCountdownSpoken = secLeft;
        this.onCountdownTick?.(secLeft);
      }
    }

    return this.getSnapshot();
  }

  public getSnapshot(): TimerSnapshot {
    const step = this.steps[this.currentStepIndex];
    const isPreparingStep = this.isPrepareStep(this.currentStepIndex);
    const previousStepCumulativeGrams =
      this.currentStepIndex > 0
        ? this.steps[this.currentStepIndex - 1]?.cumulativeTargetGrams ?? 0
        : 0;

    const elapsedMs = isPreparingStep ? 0 : this.getElapsedMs();
    const stepDurationMs = step ? step.durationSec * 1000 : 0;
    const stepElapsedMs = isPreparingStep
      ? 0
      : Math.max(0, elapsedMs - this.stepStartedAtElapsedMs);
    const stepRemainingMs =
      stepDurationMs > 0 ? Math.max(0, stepDurationMs - stepElapsedMs) : 0;
    const stepProgressRatio =
      isPreparingStep || this.status === 'idle'
        ? 0
        : stepDurationMs > 0
        ? Math.min(1, stepElapsedMs / stepDurationMs)
        : 1;

    const totalWaterMl =
      this.steps[this.steps.length - 1]?.cumulativeTargetGrams ?? 250;
    const pourMetrics = computeStepPourMetrics({
      step,
      previousCumulativeMl: previousStepCumulativeGrams,
      totalWaterMl,
      stepElapsedMs,
      status: this.status,
      confirmedPourGrams: this.confirmedPourGrams,
    });
    const liveWaterMl = pourMetrics.displayWaterMl;

    const awaitingManualConfirmation =
      !isPreparingStep &&
      this.status === 'running' &&
      Boolean(step) &&
      ((this.guidedMode === 'timeline' && stepDurationMs > 0 && stepRemainingMs === 0) ||
        (Boolean(step?.requiresManualConfirm) && stepRemainingMs === 0));

    return {
      status: this.status,
      elapsedMs,
      currentStepIndex: this.currentStepIndex,
      stepElapsedMs,
      stepRemainingMs,
      stepProgressRatio,
      isPreparingStep,
      liveWaterMl,
      previousStepCumulativeGrams,
      awaitingManualConfirmation,
      confirmedPourGrams: this.confirmedPourGrams,
      guidedMode: this.guidedMode,
      startedAtEpochMs: this.lastResumedEpochMs,
    };
  }

  public serialize(): PersistedTimerState {
    return {
      recipeId: this.recipeId,
      status: this.status,
      accumulatedElapsedMs: this.accumulatedElapsedMs,
      lastResumedEpochMs: this.lastResumedEpochMs,
      currentStepIndex: this.currentStepIndex,
      stepStartedAtElapsedMs: this.stepStartedAtElapsedMs,
      confirmedPourGrams: this.confirmedPourGrams,
      guidedMode: this.guidedMode,
      savedAtEpochMs: this.now(),
    };
  }

  public restore(state: PersistedTimerState): TimerSnapshot {
    if (state.recipeId !== this.recipeId) {
      return this.getSnapshot();
    }
    this.status = state.status;
    this.accumulatedElapsedMs = Math.max(0, state.accumulatedElapsedMs);
    this.lastResumedEpochMs = state.lastResumedEpochMs;
    this.currentStepIndex = Math.min(
      Math.max(0, state.currentStepIndex),
      Math.max(0, this.steps.length - 1)
    );
    this.stepStartedAtElapsedMs = Math.max(0, state.stepStartedAtElapsedMs);
    this.confirmedPourGrams = Math.max(0, state.confirmedPourGrams);
    this.guidedMode = state.guidedMode;
    return this.sync();
  }
}
