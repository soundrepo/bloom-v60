import type {
  BrewStep,
  GuidedMode,
  PersistedTimerState,
  TimerSnapshot,
} from '../types';
import {
  computeStepPourMetrics,
  getBrewTimerPhase,
  isSetupOrRinseStep,
  stepRequiresTimer,
} from './pourAnimation';

export interface TimerEngineOptions {
  recipeId: string;
  steps: BrewStep[];
  guidedMode?: GuidedMode;
  now?: () => number;
  onStepChange?: (stepIndex: number, step: BrewStep) => void;
  onCountdownTick?: (secondsLeft: number) => void;
  onWaitStepZero?: (stepIndex: number, step: BrewStep) => void;
  onComplete?: (finalElapsedMs: number) => void;
}

/**
 * Timestamp-based, UI-independent V60 brewing timer engine.
 *
 * Key domain rules:
 * 1. Elapsed time is always computed from real timestamps (never interval ticks).
 * 2. Rinse, setup, and preparation phases (`prepare`, `rinse`, `setup`, or 0g
 *    rinse/setup steps) NEVER initiate the brew timer or step countdown; the
 *    timer starts at 00:00 only when entering an active timed step (`pour`,
 *    `bloom`, `wait`, `swirl`, `stir`, `observe`, or `drawdown`).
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
  private zeroNotifiedStepIndex: number | null = null;

  private readonly onStepChange?: (stepIndex: number, step: BrewStep) => void;
  private readonly onCountdownTick?: (secondsLeft: number) => void;
  private readonly onWaitStepZero?: (stepIndex: number, step: BrewStep) => void;
  private readonly onComplete?: (finalElapsedMs: number) => void;

  constructor(options: TimerEngineOptions) {
    this.recipeId = options.recipeId;
    this.steps = options.steps;
    this.guidedMode = options.guidedMode ?? 'timeline';
    this.now = options.now ?? (() => Date.now());
    this.onStepChange = options.onStepChange;
    this.onCountdownTick = options.onCountdownTick;
    this.onWaitStepZero = options.onWaitStepZero;
    this.onComplete = options.onComplete;
  }

  private isNonTimedStep(index: number): boolean {
    return !stepRequiresTimer(this.steps[index]);
  }

  private hasTimedStepBefore(index: number): boolean {
    for (let i = 0; i < index; i += 1) {
      if (stepRequiresTimer(this.steps[i])) {
        return true;
      }
    }
    return false;
  }

  public canActivateTimer(): boolean {
    return stepRequiresTimer(this.steps[this.currentStepIndex]);
  }

  public getElapsedMs(): number {
    if (this.isNonTimedStep(this.currentStepIndex)) {
      return this.accumulatedElapsedMs;
    }
    if (this.status === 'running' && this.lastResumedEpochMs !== null) {
      const delta = Math.max(0, this.now() - this.lastResumedEpochMs);
      return this.accumulatedElapsedMs + delta;
    }
    return this.accumulatedElapsedMs;
  }

  /**
   * Explicitly prevents activation during `'rinse'` or `'setup'` steps so the
   * user's manual progression is respected and automated countdown remains paused.
   * Only initiates the timer when the current step is an active `'pour'` or `'wait'` phase.
   */
  public start(): TimerSnapshot {
    if (this.status === 'completed') {
      this.reset();
    }

    if (this.isNonTimedStep(this.currentStepIndex)) {
      // Explicitly block timer initiation during rinse/setup/non-timed phases
      this.lastResumedEpochMs = null;
      this.status = this.accumulatedElapsedMs > 0 ? 'paused' : 'idle';
      return this.getSnapshot();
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
      if (this.isNonTimedStep(this.currentStepIndex)) {
        // Keep timer paused during rinse/setup phases until user manually advances
        this.lastResumedEpochMs = null;
        return this.getSnapshot();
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
    this.zeroNotifiedStepIndex = null;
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
    if (this.isNonTimedStep(this.currentStepIndex)) {
      return this.nextStep();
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

    // Leaving a rinse/setup/prepare phase: advance one step at a time.
    // Keep the timer idle while still in rinse/setup; only initiate the clock
    // once entering a pour/bloom/wait step that requires timing.
    if (this.isNonTimedStep(this.currentStepIndex)) {
      if (this.currentStepIndex >= this.steps.length - 1) {
        return this.accumulatedElapsedMs > 0 ? this.finish() : this.getSnapshot();
      }
      this.currentStepIndex += 1;
      this.lastCountdownSpoken = null;
      this.zeroNotifiedStepIndex = null;

      if (this.isNonTimedStep(this.currentStepIndex)) {
        this.lastResumedEpochMs = null;
        if (this.accumulatedElapsedMs === 0) {
          this.status = 'idle';
        }
        if (this.steps[this.currentStepIndex]) {
          this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
        }
        return this.getSnapshot();
      }

      this.stepStartedAtElapsedMs = this.accumulatedElapsedMs;
      this.status = 'running';
      this.lastResumedEpochMs = this.now();
      this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
      return this.getSnapshot();
    }

    const currentElapsed = this.getElapsedMs();

    if (currentStep && currentStep.cumulativeTargetGrams > this.confirmedPourGrams) {
      this.confirmedPourGrams = currentStep.cumulativeTargetGrams;
    }

    if (this.currentStepIndex >= this.steps.length - 1) {
      return this.finish();
    }

    this.currentStepIndex += 1;
    this.lastCountdownSpoken = null;
    this.zeroNotifiedStepIndex = null;

    if (this.isNonTimedStep(this.currentStepIndex)) {
      this.accumulatedElapsedMs = currentElapsed;
      this.lastResumedEpochMs = null;
      this.stepStartedAtElapsedMs = currentElapsed;
      if (this.status === 'running') {
        this.status = 'paused';
      }
      if (this.steps[this.currentStepIndex]) {
        this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
      }
      return this.getSnapshot();
    }

    this.stepStartedAtElapsedMs = currentElapsed;
    this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
    return this.getSnapshot();
  }

  public previousStep(): TimerSnapshot {
    if (this.currentStepIndex <= 0) {
      return this.getSnapshot();
    }
    const currentElapsed = this.getElapsedMs();
    this.currentStepIndex -= 1;
    this.lastCountdownSpoken = null;
    this.zeroNotifiedStepIndex = null;

    if (this.isNonTimedStep(this.currentStepIndex)) {
      if (!this.hasTimedStepBefore(this.currentStepIndex)) {
        // Returning to pre-brew rinse/setup resets cleanly before brewing starts
        this.status = 'idle';
        this.accumulatedElapsedMs = 0;
        this.lastResumedEpochMs = null;
        this.stepStartedAtElapsedMs = 0;
        this.confirmedPourGrams = 0;
      } else {
        this.accumulatedElapsedMs = currentElapsed;
        this.lastResumedEpochMs = null;
        this.stepStartedAtElapsedMs = currentElapsed;
        this.status = 'paused';
      }
      if (this.steps[this.currentStepIndex]) {
        this.onStepChange?.(this.currentStepIndex, this.steps[this.currentStepIndex]);
      }
      return this.getSnapshot();
    }

    this.stepStartedAtElapsedMs = currentElapsed;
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
   * Never advances time or fires countdown alerts during rinse or setup phases.
   */
  public sync(): TimerSnapshot {
    if (
      this.status !== 'running' ||
      this.steps.length === 0 ||
      this.isNonTimedStep(this.currentStepIndex)
    ) {
      return this.getSnapshot();
    }

    const elapsedMs = this.getElapsedMs();
    let step = this.steps[this.currentStepIndex];

    if (this.guidedMode === 'auto') {
      while (step && !step.requiresManualConfirm && stepRequiresTimer(step)) {
        const stepDurationMs = step.durationSec * 1000;
        const stepEndMs = this.stepStartedAtElapsedMs + stepDurationMs;
        if (stepDurationMs > 0 && elapsedMs >= stepEndMs) {
          if (
            getBrewTimerPhase(step) === 'wait' &&
            this.zeroNotifiedStepIndex !== this.currentStepIndex
          ) {
            this.zeroNotifiedStepIndex = this.currentStepIndex;
            this.onWaitStepZero?.(this.currentStepIndex, step);
          }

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
          this.zeroNotifiedStepIndex = null;
          step = this.steps[this.currentStepIndex];

          if (!stepRequiresTimer(step)) {
            this.accumulatedElapsedMs = stepEndMs;
            this.lastResumedEpochMs = null;
            this.status = 'paused';
            if (step) {
              this.onStepChange?.(this.currentStepIndex, step);
            }
            break;
          }

          this.onStepChange?.(this.currentStepIndex, step);
        } else {
          break;
        }
      }
    }

    if (
      this.status === 'running' &&
      step &&
      stepRequiresTimer(step) &&
      step.durationSec > 0
    ) {
      const remainingMs = Math.max(
        0,
        this.stepStartedAtElapsedMs + step.durationSec * 1000 - elapsedMs
      );
      if (
        remainingMs === 0 &&
        getBrewTimerPhase(step) === 'wait' &&
        this.zeroNotifiedStepIndex !== this.currentStepIndex
      ) {
        this.zeroNotifiedStepIndex = this.currentStepIndex;
        this.onWaitStepZero?.(this.currentStepIndex, step);
      } else {
        const secLeft = Math.ceil(remainingMs / 1000);
        if (secLeft >= 1 && secLeft <= 3 && secLeft !== this.lastCountdownSpoken) {
          this.lastCountdownSpoken = secLeft;
          this.onCountdownTick?.(secLeft);
        }
      }
    }

    return this.getSnapshot();
  }

  public getSnapshot(): TimerSnapshot {
    const step = this.steps[this.currentStepIndex];
    const timerPhase = getBrewTimerPhase(step);
    const isTimedStep = timerPhase === 'pour' || timerPhase === 'wait';
    const isPreparingStep = !isTimedStep;
    const isPreBrewSetup =
      isSetupOrRinseStep(step) && !this.hasTimedStepBefore(this.currentStepIndex);
    const previousStepCumulativeGrams =
      this.currentStepIndex > 0
        ? this.steps[this.currentStepIndex - 1]?.cumulativeTargetGrams ?? 0
        : 0;

    const elapsedMs = isPreBrewSetup ? 0 : this.getElapsedMs();
    const stepDurationMs = isTimedStep && step ? step.durationSec * 1000 : 0;
    const stepElapsedMs = isPreparingStep
      ? 0
      : Math.max(0, elapsedMs - this.stepStartedAtElapsedMs);
    const stepRemainingMs =
      isTimedStep && stepDurationMs > 0
        ? Math.max(0, stepDurationMs - stepElapsedMs)
        : 0;
    const stepProgressRatio =
      isPreparingStep || this.status === 'idle'
        ? 0
        : stepDurationMs > 0
        ? Math.min(1, stepElapsedMs / stepDurationMs)
        : 1;
    const isCountdownActive =
      isTimedStep &&
      this.status === 'running' &&
      stepDurationMs > 0 &&
      stepRemainingMs > 0;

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
      isTimedStep &&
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
      isTimedStep,
      isCountdownActive,
      timerPhase,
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

    // Never restore an active running timer onto a rinse or setup phase
    if (this.isNonTimedStep(this.currentStepIndex) && this.status === 'running') {
      this.lastResumedEpochMs = null;
      this.status = this.accumulatedElapsedMs > 0 ? 'paused' : 'idle';
    }

    return this.sync();
  }
}
