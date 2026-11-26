import React, { useEffect, useRef } from 'react';
import type { BrewStep, TimerStatus } from '../../types';
import { getStepPourDurationSec } from '../../engine/pourAnimation';
import type {
  SmoothFrameSubscriber,
  SmoothPourFrame,
} from '../../hooks/useSmoothPourProgress';

interface LiveWaterVolumeDisplayProps {
  currentStep: BrewStep;
  previousCumulativeMl: number;
  totalWaterMl: number;
  status: TimerStatus;
  isPreparingStep: boolean;
  liveWaterMl: number;
  subscribeFrame: (listener: SmoothFrameSubscriber) => () => void;
}

/**
 * Progressive-scaling live water volume readout & 60fps requestAnimationFrame
 * liquid level indicator relative to the current pour step target.
 *
 * All numeric readouts (live ml, +added / +target ml, % progress, flow rate) and
 * the GPU-accelerated liquid bar are driven from the exact same 60fps frame so
 * every recipe's timing and targets remain strictly synchronized.
 */
export const LiveWaterVolumeDisplay: React.FC<LiveWaterVolumeDisplayProps> = ({
  currentStep,
  previousCumulativeMl,
  totalWaterMl,
  status,
  isPreparingStep,
  liveWaterMl,
  subscribeFrame,
}) => {
  const eyebrowRef = useRef<HTMLParagraphElement | null>(null);
  const readoutRef = useRef<HTMLParagraphElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const meniscusRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const deltaTextRef = useRef<HTMLSpanElement | null>(null);
  const rateTextRef = useRef<HTMLSpanElement | null>(null);

  const displayedCumulativeTarget = currentStep?.cumulativeTargetGrams ?? totalWaterMl;
  const isPourStep = !isPreparingStep && currentStep.waterToAddGrams > 0;
  const stepPourSec = getStepPourDurationSec(currentStep);

  useEffect(() => {
    return subscribeFrame((frame: SmoothPourFrame) => {
      const clampedProgress = Math.min(1, Math.max(0, frame.stepPourProgress));
      const visualProgress = isPreparingStep
        ? 0
        : isPourStep
        ? status === 'idle'
          ? 0
          : clampedProgress
        : frame.overallWaterProgress;

      // Single-source-of-truth live ml so big readout and delta label never drift
      const syncedMl = isPreparingStep
        ? 0
        : status === 'idle'
        ? previousCumulativeMl
        : Math.min(
            displayedCumulativeTarget,
            Math.max(previousCumulativeMl, Math.round(frame.exactLiveWaterMl))
          );

      const syncedAddedMl = isPourStep
        ? Math.min(
            currentStep.waterToAddGrams,
            Math.max(0, syncedMl - previousCumulativeMl)
          )
        : 0;

      // 1. Live eyebrow reflecting exact active pour vs rest/pause/bloom window
      if (eyebrowRef.current) {
        if (isPreparingStep) {
          eyebrowRef.current.textContent = 'PREPARATION';
        } else if (isPourStep) {
          if (status === 'idle') {
            eyebrowRef.current.textContent =
              previousCumulativeMl === 0
                ? `FIRST POUR (+${currentStep.waterToAddGrams} ml)`
                : `NEXT POUR (+${currentStep.waterToAddGrams} ml)`;
          } else if (frame.isActivelyPouring && syncedMl < displayedCumulativeTarget) {
            eyebrowRef.current.textContent = `POURING (+${currentStep.waterToAddGrams} ml)`;
          } else if (status === 'paused') {
            eyebrowRef.current.textContent = `PAUSED (+${currentStep.waterToAddGrams} ml)`;
          } else {
            eyebrowRef.current.textContent =
              currentStep.type === 'bloom'
                ? 'BLOOMING · NO POUR'
                : 'PAUSE · NO POUR';
          }
        } else {
          eyebrowRef.current.textContent =
            currentStep.type === 'drawdown'
              ? 'DRAWDOWN · NO POUR'
              : currentStep.type === 'swirl'
              ? 'SWIRL & REST · NO POUR'
              : currentStep.type === 'stir'
              ? 'STIR · NO POUR'
              : 'WAIT · NO POUR';
        }
      }

      // 2. Progressive scaling effect on the live water volume display
      if (readoutRef.current) {
        const scale = isPreparingStep || status === 'idle' ? 1 : frame.volumeScaleFactor;
        readoutRef.current.textContent = `${syncedMl} ml`;
        readoutRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        readoutRef.current.dataset.scaleFactor = scale.toFixed(3);
      }

      // 3. Real-time 60fps GPU-composited water level fill bar
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${visualProgress.toFixed(4)})`;
      }

      // 4. Leading glowing meniscus bead positioned at exact pour front
      if (meniscusRef.current) {
        const showMeniscus =
          !isPreparingStep &&
          frame.isActivelyPouring &&
          visualProgress > 0.015 &&
          visualProgress < 0.995;
        meniscusRef.current.style.opacity = showMeniscus ? '1' : '0';
        meniscusRef.current.style.left = `${(visualProgress * 100).toFixed(2)}%`;
      }

      // 5. Accessible progressbar attributes & inspectable data state
      if (trackRef.current) {
        const pct = Math.round(visualProgress * 100);
        trackRef.current.setAttribute('aria-valuenow', String(pct));
        trackRef.current.dataset.pourProgress = visualProgress.toFixed(3);
        trackRef.current.dataset.scaleFactor = (
          isPreparingStep || status === 'idle' ? 1 : frame.volumeScaleFactor
        ).toFixed(3);
      }

      // 6. Accurate step pour delta label & flow rate
      if (deltaTextRef.current) {
        if (isPreparingStep) {
          deltaTextRef.current.textContent = 'Rinse filter & level bed';
        } else if (isPourStep) {
          const pct = Math.round(visualProgress * 100);
          if (status === 'idle') {
            deltaTextRef.current.textContent =
              stepPourSec > 0
                ? `Ready · +${currentStep.waterToAddGrams} ml over ${stepPourSec}s`
                : `Ready · +${currentStep.waterToAddGrams} ml pour`;
          } else if (clampedProgress >= 0.995 || syncedAddedMl >= currentStep.waterToAddGrams) {
            deltaTextRef.current.textContent =
              currentStep.type === 'bloom'
                ? 'Target reached · Let bloom'
                : currentStep.durationSec > stepPourSec + 2
                ? 'Target reached · Pause & drain'
                : 'Target reached';
          } else {
            deltaTextRef.current.textContent = `+${syncedAddedMl} / +${currentStep.waterToAddGrams} ml · ${pct}%`;
          }
        } else {
          const totalPct = Math.round(frame.overallWaterProgress * 100);
          deltaTextRef.current.textContent = `Holding at ${syncedMl} ml (${totalPct}% of brew)`;
        }
      }

      if (rateTextRef.current) {
        if (
          frame.isActivelyPouring &&
          frame.pourRateMlPerSec > 0 &&
          syncedMl < displayedCumulativeTarget
        ) {
          rateTextRef.current.textContent = `${frame.pourRateMlPerSec.toFixed(1)} ml/s`;
          rateTextRef.current.style.opacity = '1';
        } else {
          rateTextRef.current.textContent = '';
          rateTextRef.current.style.opacity = '0';
        }
      }
    });
  }, [
    subscribeFrame,
    isPreparingStep,
    isPourStep,
    previousCumulativeMl,
    displayedCumulativeTarget,
    currentStep.waterToAddGrams,
    currentStep.durationSec,
    currentStep.type,
    stepPourSec,
    status,
  ]);

  const initialEyebrow = isPreparingStep
    ? 'PREPARATION'
    : isPourStep
    ? status === 'idle'
      ? `FIRST POUR (+${currentStep.waterToAddGrams} ml)`
      : `POURING (+${currentStep.waterToAddGrams} ml)`
    : 'WAIT · NO POUR';

  const rangeStartLabel = isPreparingStep
    ? '0 ml'
    : isPourStep
    ? `${previousCumulativeMl} ml`
    : '0 ml';

  const rangeEndLabel = isPreparingStep
    ? `${totalWaterMl} ml`
    : isPourStep
    ? `${displayedCumulativeTarget} ml`
    : `${totalWaterMl} ml`;

  return (
    <div className="pb-3 border-b border-[#30231D]/10 dark:border-[#F5EFE6]/10 space-y-2.5">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <p
              ref={eyebrowRef}
              className="text-[11px] font-semibold tracking-wide text-[#8B7C70] whitespace-nowrap"
            >
              {initialEyebrow}
            </p>
            <span
              ref={rateTextRef}
              aria-hidden="true"
              className="font-mono text-[10px] font-medium tabular-nums text-[#C97852]/85 transition-opacity duration-200 opacity-0 whitespace-nowrap"
            />
          </div>
          <p
            ref={readoutRef}
            data-testid="live-water-ml"
            data-scale-factor="1.000"
            style={{
              transformOrigin: 'left bottom',
              willChange: 'transform',
            }}
            className="inline-block font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#C97852] leading-tight mt-0.5 whitespace-nowrap"
          >
            {isPreparingStep ? '0 ml' : `${liveWaterMl} ml`}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[11px] font-semibold tracking-wide text-[#8B7C70] whitespace-nowrap">
            {isPreparingStep ? 'TIMER STATUS' : 'TARGET TOTAL'}
          </p>
          <p
            data-testid="cumulative-scale-target"
            className={`font-mono font-bold tabular-nums text-[#30231D] dark:text-[#FFFBF5] leading-tight mt-0.5 whitespace-nowrap ${
              isPreparingStep
                ? 'text-sm sm:text-base pt-1 text-[#8B7C70]'
                : 'text-2xl sm:text-3xl'
            }`}
          >
            {isPreparingStep ? 'Starts on pour' : `${displayedCumulativeTarget} ml`}
          </p>
        </div>
      </div>

      {/* Real-time rAF Visual Water Level Indicator relative to step pour target */}
      <div className="space-y-1">
        <div
          ref={trackRef}
          role="progressbar"
          aria-label="Live water volume progress toward pour target"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          data-testid="water-level-indicator"
          data-pour-progress="0.000"
          data-scale-factor="1.000"
          className="relative h-2.5 w-full rounded-full bg-[#30231D]/10 dark:bg-[#F5EFE6]/10 overflow-hidden"
        >
          {/* Subtle 25 / 50 / 75% scale ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#FFFBF5]/45 dark:bg-[#191411]/45 z-10"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#FFFBF5]/55 dark:bg-[#191411]/55 z-10"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#FFFBF5]/45 dark:bg-[#191411]/45 z-10"
          />

          {/* 60fps GPU-accelerated fluid fill */}
          <div
            ref={fillRef}
            data-testid="water-level-fill"
            style={{
              transform: 'scaleX(0)',
              transformOrigin: 'left center',
              willChange: 'transform',
            }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#B86843] via-[#C97852] to-[#E9B96A]"
          />

          {/* Glowing liquid meniscus at active pour front */}
          <div
            ref={meniscusRef}
            aria-hidden="true"
            style={{ left: '0%', opacity: 0 }}
            className="pointer-events-none absolute top-0 bottom-0 -ml-1.5 w-3 rounded-full bg-[#FFFBF5]/85 blur-[2px] animate-meniscus z-20"
          />
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[#8B7C70]">
          <span>{rangeStartLabel}</span>
          <span
            ref={deltaTextRef}
            className="truncate text-[#30231D]/75 dark:text-[#F5EFE6]/75 font-medium"
          >
            {isPreparingStep
              ? 'Rinse filter & level bed'
              : `Ready · +${currentStep.waterToAddGrams} ml pour`}
          </span>
          <span>{rangeEndLabel}</span>
        </div>
      </div>
    </div>
  );
};
