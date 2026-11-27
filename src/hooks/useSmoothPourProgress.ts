import { useCallback, useEffect, useRef } from 'react';
import type { BrewStep, TimerSnapshot } from '../types';
import {
  computeStepPourMetrics,
  dampValue,
  stepRequiresTimer,
  type StepPourMetrics,
} from '../engine/pourAnimation';
import type { BrewTimerEngine } from '../engine/timerEngine';

export interface SmoothPourFrame extends StepPourMetrics {
  /** Smoothed 0..1 progress across the full step duration (used for drawdown & segmented bar). */
  stepProgressRatio: number;
  /** Current step index this frame corresponds to. */
  stepIndex: number;
}

export type SmoothFrameSubscriber = (frame: SmoothPourFrame) => void;

interface UseSmoothPourProgressOptions {
  recipeKey: string;
  engineRef: React.MutableRefObject<BrewTimerEngine | null>;
  steps: BrewStep[];
  totalWaterGrams: number;
  snapshot: TimerSnapshot;
  reducedMotion?: boolean;
}

/**
 * Dedicated 60fps requestAnimationFrame driver for live V60 pouring visuals.
 *
 * Samples exact millisecond timestamps directly from the independent BrewTimerEngine
 * on every animation frame, computes continuous floating-point pour metrics for
 * whichever recipe (or scaled dose/ratio) is active, applies frame-rate-independent
 * exponential damping, and notifies subscribed DOM/SVG layers directly.
 */
export function useSmoothPourProgress({
  recipeKey,
  engineRef,
  steps,
  totalWaterGrams,
  snapshot,
  reducedMotion = false,
}: UseSmoothPourProgressOptions) {
  const subscribersRef = useRef<Set<SmoothFrameSubscriber>>(new Set());

  const computeTargetFrame = useCallback(
    (snap: TimerSnapshot): SmoothPourFrame => {
      const clampedStepIndex = Math.min(
        Math.max(0, snap.currentStepIndex),
        Math.max(0, steps.length - 1)
      );
      const step = steps[clampedStepIndex] ?? steps[0];
      const previousCumulativeMl =
        clampedStepIndex > 0
          ? steps[clampedStepIndex - 1]?.cumulativeTargetGrams ?? 0
          : 0;

      const metrics = computeStepPourMetrics({
        step,
        previousCumulativeMl,
        totalWaterMl: totalWaterGrams,
        stepElapsedMs: snap.stepElapsedMs,
        status: snap.status,
        confirmedPourGrams: snap.confirmedPourGrams,
      });

      const isTimedStep = !snap.isPreparingStep && stepRequiresTimer(step);
      const stepProgressRatio =
        !isTimedStep || snap.status === 'idle'
          ? 0
          : step && step.durationSec > 0
          ? Math.min(1, Math.max(0, snap.stepElapsedMs / (step.durationSec * 1000)))
          : snap.status === 'completed'
          ? 1
          : 0;

      return {
        ...metrics,
        volumeScaleFactor: reducedMotion ? 1 : metrics.volumeScaleFactor,
        stepProgressRatio,
        stepIndex: clampedStepIndex,
      };
    },
    [steps, totalWaterGrams, reducedMotion]
  );

  const initialFrame = computeTargetFrame(snapshot);
  const currentFrameRef = useRef<SmoothPourFrame>(initialFrame);
  const lastStepIndexRef = useRef<number>(snapshot.currentStepIndex);
  const lastRecipeKeyRef = useRef<string>(recipeKey);

  const emitFrame = useCallback((frame: SmoothPourFrame) => {
    currentFrameRef.current = frame;
    subscribersRef.current.forEach((fn) => fn(frame));
  }, []);

  const subscribeFrame = useCallback((listener: SmoothFrameSubscriber) => {
    subscribersRef.current.add(listener);
    listener(currentFrameRef.current);
    return () => {
      subscribersRef.current.delete(listener);
    };
  }, []);

  // Keep refs fresh for the rAF loop without unnecessary teardown
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const computeTargetRef = useRef(computeTargetFrame);
  computeTargetRef.current = computeTargetFrame;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const stepFrame = (nowTs: number) => {
      const dtSec = Math.max(0.001, (nowTs - lastTs) / 1000);
      lastTs = nowTs;

      const engine = engineRef.current;
      const liveSnap = engine ? engine.getSnapshot() : snapshotRef.current;
      const target = computeTargetRef.current(liveSnap);
      const prev = currentFrameRef.current;

      // Hard-reset frame state whenever recipe, dose/ratio scale, or idle reset occurs
      const recipeChanged = lastRecipeKeyRef.current !== recipeKey;
      const stepChanged = lastStepIndexRef.current !== target.stepIndex;
      const resetToIdle = liveSnap.status === 'idle' && liveSnap.elapsedMs === 0;

      if (recipeChanged) {
        lastRecipeKeyRef.current = recipeKey;
      }
      if (stepChanged) {
        lastStepIndexRef.current = target.stepIndex;
      }

      const snapImmediately = recipeChanged || resetToIdle;
      const lambda = reducedMotionRef.current ? 40 : 14;

      const nextStepPourProgress =
        snapImmediately || stepChanged
          ? target.stepPourProgress
          : dampValue(prev.stepPourProgress, target.stepPourProgress, lambda, dtSec);
      const nextOverallProgress = snapImmediately
        ? target.overallWaterProgress
        : dampValue(
            prev.overallWaterProgress,
            target.overallWaterProgress,
            lambda,
            dtSec
          );
      const nextScaleFactor =
        snapImmediately || reducedMotionRef.current
          ? target.volumeScaleFactor
          : dampValue(prev.volumeScaleFactor, target.volumeScaleFactor, 12, dtSec);
      const nextStepProgressRatio =
        snapImmediately || stepChanged
          ? target.stepProgressRatio
          : dampValue(prev.stepProgressRatio, target.stepProgressRatio, lambda, dtSec);
      const nextExactWaterMl =
        snapImmediately || stepChanged
          ? target.exactLiveWaterMl
          : dampValue(prev.exactLiveWaterMl, target.exactLiveWaterMl, 16, dtSec);

      const frame: SmoothPourFrame = {
        exactLiveWaterMl: nextExactWaterMl,
        displayWaterMl: Math.round(nextExactWaterMl),
        stepPourProgress: nextStepPourProgress,
        overallWaterProgress: nextOverallProgress,
        volumeScaleFactor: nextScaleFactor,
        isActivelyPouring: target.isActivelyPouring,
        pourRateMlPerSec: target.pourRateMlPerSec,
        stepAddedMl: target.stepAddedMl,
        activePourDurationSec: target.activePourDurationSec,
        stepProgressRatio: nextStepProgressRatio,
        stepIndex: target.stepIndex,
      };

      emitFrame(frame);

      const stillSettling =
        !snapImmediately &&
        (Math.abs(frame.stepPourProgress - target.stepPourProgress) > 0.001 ||
          Math.abs(frame.overallWaterProgress - target.overallWaterProgress) > 0.001 ||
          Math.abs(frame.volumeScaleFactor - target.volumeScaleFactor) > 0.001 ||
          Math.abs(frame.stepProgressRatio - target.stepProgressRatio) > 0.001 ||
          Math.abs(frame.exactLiveWaterMl - target.exactLiveWaterMl) > 0.05);

      if (
        (liveSnap.status === 'running' &&
          liveSnap.isTimedStep &&
          !liveSnap.isPreparingStep) ||
        stillSettling
      ) {
        rafId = requestAnimationFrame(stepFrame);
      }
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [
    recipeKey,
    engineRef,
    emitFrame,
    snapshot.status,
    snapshot.currentStepIndex,
    snapshot.isPreparingStep,
    snapshot.confirmedPourGrams,
  ]);

  return {
    subscribeFrame,
    getLatestFrame: () => currentFrameRef.current,
  };
}
