import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Scale,
  SkipForward,
  Star,
  Timer,
  TimerOff,
  Vibrate,
  Volume2,
  VolumeX,
  MessageSquare,
  X,
} from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  formatTemperature,
  formatTimeMMSS,
  getConservativeAdjustmentAdvice,
  scaleRecipe,
} from '../engine/calculations';
import { BrewTimerEngine } from '../engine/timerEngine';
import { getBrewTimerPhase, stepRequiresTimer } from '../engine/pourAnimation';
import { platformAdapter, type WakeLockHandle } from '../platform/platformAdapter';
import { storageRepository } from '../storage/repository';
import {
  BrewCompleteIllustration,
  LiveBrewAnimation,
} from '../components/illustrations/CoffeeIllustrations';
import { LiveWaterVolumeDisplay } from '../components/brew/LiveWaterVolumeDisplay';
import { useSmoothPourProgress } from '../hooks/useSmoothPourProgress';
import type {
  BrewSessionLog,
  GuidedMode,
  TasteFeedbackTag,
  TimerSnapshot,
} from '../types';

const TIMER_ARC_RADIUS = 28;
const TIMER_ARC_CIRCUMFERENCE = 2 * Math.PI * TIMER_ARC_RADIUS;

const TASTE_FEEDBACK_OPTIONS: TasteFeedbackTag[] = [
  'Too sour',
  'Too bitter',
  'Too weak',
  'Too strong',
  'Sweet',
  'Balanced',
  'Fruity',
  'Clean',
];

export const LiveBrewPage: React.FC = () => {
  const { recipeId } = useParams<{ recipeId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    recipes,
    preferences,
    coffeeConfig,
    saveJournalLog,
    updatePreferences,
    markLastUsedRecipe,
  } = useBloom();

  // Resolve and optionally scale recipe from query params
  const baseRecipe = useMemo(
    () => recipes.find((r) => r.id === recipeId) ?? recipes[0],
    [recipes, recipeId]
  );

  const doseParam = Number(searchParams.get('dose'));
  const ratioParam = Number(searchParams.get('ratio'));
  const tempParam = Number(searchParams.get('temp'));

  const activeRecipe = useMemo(() => {
    if (!baseRecipe) return null;
    const scaled =
      Number.isFinite(doseParam) && doseParam >= 5
        ? scaleRecipe(
            baseRecipe,
            doseParam,
            Number.isFinite(ratioParam) && ratioParam >= 12 ? ratioParam : undefined
          )
        : baseRecipe;

    if (Number.isFinite(tempParam) && tempParam >= 75 && tempParam <= 100) {
      return { ...scaled, waterTempC: Math.round(tempParam) };
    }
    return scaled;
  }, [baseRecipe, doseParam, ratioParam, tempParam]);

  const [soundEnabled, setSoundEnabled] = useState(preferences.soundEnabled);
  const [voiceEnabled, setVoiceEnabled] = useState(preferences.voiceEnabled);
  const [vibrationEnabled, setVibrationEnabled] = useState(
    preferences.vibrationEnabled
  );
  const [guidedMode, setGuidedMode] = useState<GuidedMode>(
    preferences.preferredGuidedMode
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported] = useState(() => platformAdapter.isWakeLockSupported());
  const [showScaleInput, setShowScaleInput] = useState(false);
  const [manualScaleValue, setManualScaleValue] = useState('');
  const [restoredNotice, setRestoredNotice] = useState(false);

  // Refs to avoid tearing down engine on audio/haptic toggle changes
  const soundRef = useRef(soundEnabled);
  const voiceRef = useRef(voiceEnabled);
  const vibRef = useRef(vibrationEnabled);
  soundRef.current = soundEnabled;
  voiceRef.current = voiceEnabled;
  vibRef.current = vibrationEnabled;

  const engineRef = useRef<BrewTimerEngine | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  const initialStep = activeRecipe?.steps[0];
  const initialTimerPhase = getBrewTimerPhase(initialStep);
  const initialRequiresTimer =
    initialTimerPhase === 'pour' || initialTimerPhase === 'wait';

  const [snapshot, setSnapshot] = useState<TimerSnapshot>({
    status: 'idle',
    elapsedMs: 0,
    currentStepIndex: 0,
    stepElapsedMs: 0,
    stepRemainingMs: initialRequiresTimer ? (initialStep?.durationSec ?? 0) * 1000 : 0,
    stepProgressRatio: 0,
    isPreparingStep: !initialRequiresTimer,
    isTimedStep: initialRequiresTimer,
    isCountdownActive: false,
    timerPhase: initialTimerPhase,
    liveWaterMl: 0,
    previousStepCumulativeGrams: 0,
    awaitingManualConfirmation: false,
    confirmedPourGrams: 0,
    guidedMode: preferences.preferredGuidedMode,
    startedAtEpochMs: null,
  });

  // Post-brew rating form state
  const [rating, setRating] = useState<number>(4);
  const [tasteFeedback, setTasteFeedback] = useState<TasteFeedbackTag[]>([]);
  const [flavourNotes, setFlavourNotes] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [nextTimeAdjustment, setNextTimeAdjustment] = useState('');
  const [savedToJournal, setSavedToJournal] = useState(false);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);
  const [journalDirty, setJournalDirty] = useState(false);

  const recipeSignature = activeRecipe
    ? `${activeRecipe.id}:${activeRecipe.coffeeDoseGrams}:${activeRecipe.totalWaterGrams}:${activeRecipe.steps.length}`
    : 'none';

  // Initialize independent timer engine & check for interrupted session restoration
  useEffect(() => {
    if (!activeRecipe) return;
    markLastUsedRecipe(activeRecipe.id);

    const engine = new BrewTimerEngine({
      recipeId: recipeSignature,
      steps: activeRecipe.steps,
      guidedMode: preferences.preferredGuidedMode,
      onStepChange: (_idx, step) => {
        platformAdapter.playTone('step', soundRef.current);
        platformAdapter.triggerHaptic('step', vibRef.current);
        const waterCue =
          step.waterToAddGrams > 0
            ? `Pour ${step.waterToAddGrams} grams, to ${step.cumulativeTargetGrams} grams total.`
            : step.title;
        platformAdapter.speak(`${step.title}. ${waterCue}`, voiceRef.current);
      },
      onCountdownTick: () => {
        platformAdapter.playTone('countdown', soundRef.current);
      },
      onWaitStepZero: (_idx, step) => {
        platformAdapter.playTone('step', soundRef.current);
        platformAdapter.triggerHaptic('wait-zero', vibRef.current);
        platformAdapter.speak(
          `${step.title} complete. Ready for the next step.`,
          voiceRef.current
        );
      },
      onComplete: () => {
        platformAdapter.playTone('complete', soundRef.current);
        platformAdapter.triggerHaptic('complete', vibRef.current);
        platformAdapter.speak(
          'Beautifully brewed! Your V60 is complete.',
          voiceRef.current
        );
        storageRepository.savePersistedTimerState(null);
      },
    });

    // Attempt seamless restoration if an active/paused session for this exact recipe & scale exists within 30 minutes
    const persisted = storageRepository.getPersistedTimerState();
    if (
      persisted &&
      persisted.recipeId === recipeSignature &&
      (persisted.status === 'running' || persisted.status === 'paused') &&
      Date.now() - persisted.savedAtEpochMs < 30 * 60 * 1000
    ) {
      const restored = engine.restore(persisted);
      setGuidedMode(restored.guidedMode);
      setSnapshot(restored);
      setRestoredNotice(true);
      setTimeout(() => setRestoredNotice(false), 4500);
    } else {
      setSnapshot(engine.getSnapshot());
    }

    engineRef.current = engine;

    return () => {
      platformAdapter.stopSpeech();
      if (wakeLockRef.current) {
        wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    };
  }, [recipeSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manage Screen Wake Lock only while actively running a pour or wait phase
  useEffect(() => {
    let cancelled = false;
    const isActivelyTimed =
      snapshot.status === 'running' &&
      snapshot.isTimedStep &&
      !snapshot.isPreparingStep;
    const acquire = async () => {
      if (isActivelyTimed) {
        const handle = await platformAdapter.requestWakeLock();
        if (!cancelled) {
          wakeLockRef.current = handle;
          setWakeLockActive(handle.active);
        } else {
          handle.release();
        }
      } else if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        if (!cancelled) setWakeLockActive(false);
      }
    };
    acquire();
    return () => {
      cancelled = true;
    };
  }, [snapshot.status, snapshot.isTimedStep, snapshot.isPreparingStep]);

  // Reliable timestamp polling loop + visibilitychange resync.
  // Explicitly disabled during rinse/setup phases so automated countdown stays paused
  // until the user manually progresses into an active pour or wait step.
  useEffect(() => {
    let rafId = 0;
    let lastPaint = 0;

    const isActivelyTimed =
      snapshot.status === 'running' &&
      snapshot.isTimedStep &&
      !snapshot.isPreparingStep;

    const tick = (ts: number) => {
      const engine = engineRef.current;
      if (engine && ts - lastPaint >= 120) {
        lastPaint = ts;
        const snap = engine.sync();
        setSnapshot(snap);
        if (snap.status === 'running' || snap.status === 'paused') {
          storageRepository.savePersistedTimerState(engine.serialize());
        }
      }
      const latest = engineRef.current?.getSnapshot();
      if (
        latest &&
        latest.status === 'running' &&
        latest.isTimedStep &&
        !latest.isPreparingStep
      ) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isActivelyTimed) {
      rafId = requestAnimationFrame(tick);
    }

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && engineRef.current) {
        const synced = engineRef.current.sync();
        setSnapshot(synced);
        if (synced.status === 'running' && synced.isTimedStep && !synced.isPreparingStep) {
          const handle = await platformAdapter.requestWakeLock();
          wakeLockRef.current = handle;
          setWakeLockActive(handle.active);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [snapshot.status, snapshot.isTimedStep, snapshot.isPreparingStep]);

  // Dedicated 60fps requestAnimationFrame driver for progressive water volume scaling & liquid visuals
  const { subscribeFrame } = useSmoothPourProgress({
    recipeKey: recipeSignature,
    engineRef,
    steps: activeRecipe?.steps ?? [],
    totalWaterGrams: activeRecipe?.totalWaterGrams ?? 250,
    snapshot,
    reducedMotion: preferences.reducedMotion,
  });

  // 60fps rAF update for the active segmented step progress bar & circular timer arc (accurate 0% on idle/rinse/setup)
  const activeSegmentRef = useRef<HTMLDivElement | null>(null);
  const timerArcRef = useRef<SVGCircleElement | null>(null);
  useEffect(() => {
    return subscribeFrame((frame) => {
      const ratio =
        snapshot.isPreparingStep || snapshot.status === 'idle'
          ? 0
          : Math.max(0, Math.min(1, frame.stepProgressRatio));
      if (activeSegmentRef.current) {
        activeSegmentRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      if (timerArcRef.current) {
        const dashOffset = TIMER_ARC_CIRCUMFERENCE * (1 - ratio);
        timerArcRef.current.style.strokeDashoffset = dashOffset.toFixed(2);
        timerArcRef.current.setAttribute('data-progress', ratio.toFixed(3));
      }
    });
  }, [
    subscribeFrame,
    recipeSignature,
    snapshot.isPreparingStep,
    snapshot.status,
    snapshot.currentStepIndex,
  ]);

  if (!activeRecipe) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="font-display text-2xl">Recipe not found</p>
        <button
          type="button"
          onClick={() => navigate('/discover')}
          className="min-h-[44px] px-5 rounded-xl bg-[#C97852] text-[#FFFBF5] text-sm font-semibold"
        >
          Back to Recipes
        </button>
      </div>
    );
  }

  const currentStep =
    activeRecipe.steps[snapshot.currentStepIndex] ?? activeRecipe.steps[0];
  const nextStep = activeRecipe.steps[snapshot.currentStepIndex + 1] ?? null;

  const totalWater = activeRecipe.totalWaterGrams;
  const displayedCumulativeTarget = currentStep?.cumulativeTargetGrams ?? totalWater;
  const liveWaterMl = snapshot.liveWaterMl;
  const isActivelyPouring =
    snapshot.status === 'running' &&
    !snapshot.isPreparingStep &&
    currentStep.waterToAddGrams > 0 &&
    liveWaterMl < displayedCumulativeTarget;

  const waterProgressRatio =
    totalWater > 0 ? Math.min(1, liveWaterMl / totalWater) : 0;

  const handlePrimaryAction = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (snapshot.isPreparingStep) {
      // Advance step-by-step through rinse/setup phases; the timer only initiates
      // once entering a pour/bloom/wait step that requires timing.
      const next = engine.nextStep();
      setSnapshot(next);
      storageRepository.savePersistedTimerState(
        next.status === 'running' || next.status === 'paused'
          ? engine.serialize()
          : null
      );
    } else if (snapshot.status === 'idle') {
      const next = engine.start();
      setSnapshot(next);
      storageRepository.savePersistedTimerState(engine.serialize());
    } else if (snapshot.status === 'paused') {
      const next = engine.resume();
      setSnapshot(next);
      storageRepository.savePersistedTimerState(engine.serialize());
    } else if (snapshot.status === 'running') {
      // Confirm pour / advance step cleanly in one tap
      const next = engine.markCurrentPourComplete();
      setSnapshot(next);
      storageRepository.savePersistedTimerState(
        next.status === 'completed' ? null : engine.serialize()
      );
    }
  };

  const handlePauseResume = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next =
      snapshot.status === 'running' ? engine.pause() : engine.resume();
    setSnapshot(next);
    storageRepository.savePersistedTimerState(engine.serialize());
  };

  const handleReset = () => {
    const engine = engineRef.current;
    if (!engine) return;
    platformAdapter.stopSpeech();
    const next = engine.reset();
    setSnapshot(next);
    setSavedToJournal(false);
    setSavedEntryId(null);
    setJournalDirty(false);
    setTasteFeedback([]);
    setFlavourNotes('');
    setPersonalNotes('');
    setNextTimeAdjustment('');
    storageRepository.savePersistedTimerState(null);
  };

  const handlePreviousStep = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.previousStep();
    setSnapshot(next);
    storageRepository.savePersistedTimerState(engine.serialize());
  };

  const handleSkipStep = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.nextStep();
    setSnapshot(next);
    storageRepository.savePersistedTimerState(
      next.status === 'completed' ? null : engine.serialize()
    );
  };

  const handleFinishEarly = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.finish();
    setSnapshot(next);
    storageRepository.savePersistedTimerState(null);
  };

  const handleSwitchGuidedMode = (mode: GuidedMode) => {
    setGuidedMode(mode);
    updatePreferences({ preferredGuidedMode: mode });
    if (engineRef.current) {
      setSnapshot(engineRef.current.setGuidedMode(mode));
    }
  };

  const handleManualScaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(manualScaleValue);
    if (!Number.isFinite(val) || val < 0 || !engineRef.current) return;
    setSnapshot(engineRef.current.confirmScaleWeight(val));
    setShowScaleInput(false);
    setManualScaleValue('');
  };

  const toggleFeedbackTag = (tag: TasteFeedbackTag) => {
    setTasteFeedback((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    if (savedToJournal) setJournalDirty(true);
  };

  const advice = getConservativeAdjustmentAdvice(tasteFeedback);

  // Exact elapsed brew time in seconds & drawdown approximation
  const actualTotalSec = Math.max(0, Math.round(snapshot.elapsedMs / 1000));
  const lastStepStart =
    activeRecipe.steps[activeRecipe.steps.length - 1]?.startTimeSec ?? 0;
  const actualDrawdownSec = Math.max(
    1,
    actualTotalSec > lastStepStart
      ? actualTotalSec - lastStepStart
      : Math.round(Math.max(1, actualTotalSec) * 0.3)
  );
  const timeDeltaSec = actualTotalSec - activeRecipe.estimatedBrewTimeSec;
  const timeComparisonLabel =
    Math.abs(timeDeltaSec) <= 5
      ? 'Right on target'
      : timeDeltaSec > 0
      ? `+${timeDeltaSec}s vs target`
      : `${timeDeltaSec}s vs target`;

  const handleSaveToJournal = async () => {
    const originLabel =
      coffeeConfig.beanSnapshot.origin === 'Custom'
        ? coffeeConfig.beanSnapshot.customOrigin || 'Custom Origin'
        : coffeeConfig.beanSnapshot.origin;

    const entryId = savedEntryId ?? `brew-${Date.now()}`;
    const entry: BrewSessionLog = {
      id: entryId,
      brewedAt: new Date().toISOString(),
      recipeId: activeRecipe.id,
      recipeName: activeRecipe.name,
      recipeCreator: activeRecipe.creator,
      coffeeProfileName: coffeeConfig.beanSnapshot.name || 'Single Origin V60',
      coffeeBrand: coffeeConfig.beanSnapshot.brand || 'House Roast',
      origin: originLabel,
      processing: coffeeConfig.beanSnapshot.processing,
      roast: coffeeConfig.beanSnapshot.roast,
      doseGrams: activeRecipe.coffeeDoseGrams,
      waterGrams: activeRecipe.totalWaterGrams,
      ratio: activeRecipe.ratio,
      waterTempC: activeRecipe.waterTempC,
      grindSize: coffeeConfig.grindSize,
      grinderBrand: coffeeConfig.grinderBrand,
      grinderSetting: coffeeConfig.grinderSetting,
      totalBrewTimeSec: Math.max(1, actualTotalSec),
      actualDrawdownSec,
      rating,
      tasteFeedback,
      flavourNotes: flavourNotes.trim(),
      personalNotes: personalNotes.trim(),
      nextTimeAdjustment:
        nextTimeAdjustment.trim() || advice.primaryChange,
    };

    await saveJournalLog(entry);
    setSavedEntryId(entryId);
    setSavedToJournal(true);
    setJournalDirty(false);
  };

  // ===========================================================================
  // BREWING COMPLETE SUMMARY & JOURNAL SAVE VIEW
  // ===========================================================================
  if (snapshot.status === 'completed') {
    const saveButtonLabel = !savedToJournal
      ? 'Save to Journal'
      : journalDirty
      ? 'Update Journal Entry'
      : 'Saved to Journal';

    return (
      <div
        data-testid="brew-summary-view"
        className="min-h-dvh bg-[#F5F0E7] dark:bg-[#191411] text-[#30231D] dark:text-[#F5EFE6] px-4 py-5 sm:py-9 pb-safe"
      >
        <div className="max-w-2xl mx-auto space-y-5">
          {/* HERO BREW SUMMARY CARD (Total Time Elapsed + Immediate Save to Journal above the fold) */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-7 text-center space-y-4">
            <div className="space-y-2">
              <BrewCompleteIllustration className="w-24 h-24 sm:w-28 sm:h-28 mx-auto" />
              <p className="text-[11px] font-semibold tracking-widest uppercase text-[#899783]">
                All {activeRecipe.steps.length} steps complete
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                Beautifully brewed!
              </h1>
              <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C]">
                {activeRecipe.name} · {coffeeConfig.beanSnapshot.name || 'Your V60 Cup'}
              </p>
            </div>

            {/* Featured Total Time Elapsed Panel */}
            <div className="rounded-2xl bg-[#F5F0E7] dark:bg-[#2E2520] px-4 py-4 space-y-1">
              <p className="text-[11px] font-semibold tracking-wide uppercase text-[#8B7C70]">
                Total Time Elapsed
              </p>
              <p
                data-testid="summary-total-time"
                className="font-mono text-4xl sm:text-5xl font-bold tabular-nums text-[#C97852] leading-none"
              >
                {formatTimeMMSS(actualTotalSec)}
              </p>
              <p className="text-xs text-[#8B7C70] dark:text-[#B7A99C] pt-0.5">
                Target {formatTimeMMSS(activeRecipe.estimatedBrewTimeSec)} ·{' '}
                {timeComparisonLabel}
              </p>
            </div>

            {/* Key Brew Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-left text-xs">
              <div className="rounded-xl bg-[#F5F0E7]/65 dark:bg-[#2E2520]/60 px-3 py-2.5">
                <span className="text-[#8B7C70] block">Coffee / Water</span>
                <span className="font-mono font-semibold tabular-nums text-sm whitespace-nowrap">
                  {activeRecipe.coffeeDoseGrams}g / {activeRecipe.totalWaterGrams}ml
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F0E7]/65 dark:bg-[#2E2520]/60 px-3 py-2.5">
                <span className="text-[#8B7C70] block">Ratio · Temp</span>
                <span className="font-mono font-semibold tabular-nums text-sm whitespace-nowrap">
                  1:{activeRecipe.ratio} ·{' '}
                  {formatTemperature(
                    activeRecipe.waterTempC,
                    preferences.temperatureUnit
                  )}
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F0E7]/65 dark:bg-[#2E2520]/60 px-3 py-2.5">
                <span className="text-[#8B7C70] block">Drawdown</span>
                <span className="font-mono font-semibold tabular-nums text-sm">
                  {formatTimeMMSS(actualDrawdownSec)}
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F0E7]/65 dark:bg-[#2E2520]/60 px-3 py-2.5">
                <span className="text-[#8B7C70] block">Grind</span>
                <span className="font-semibold text-sm whitespace-nowrap">
                  {coffeeConfig.grindSize}
                </span>
              </div>
            </div>

            {/* Immediate Save to Journal & Quick Actions */}
            {savedToJournal && !journalDirty && (
              <div
                role="status"
                data-testid="summary-saved-banner"
                className="rounded-2xl bg-[#899783]/18 text-[#30231D] dark:text-[#FFFBF5] px-4 py-3 text-sm font-medium flex items-center justify-between gap-3"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#899783] shrink-0" />
                  Saved to your Brewing Journal!
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/journal')}
                  className="text-xs font-semibold text-[#C97852] underline whitespace-nowrap"
                >
                  View Journal
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                data-testid="summary-save-journal-btn"
                disabled={savedToJournal && !journalDirty}
                onClick={handleSaveToJournal}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] disabled:opacity-65 text-[#FFFBF5] text-sm font-semibold transition inline-flex items-center justify-center gap-2 shadow-sm"
              >
                {savedToJournal && !journalDirty ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <BookOpen className="w-4 h-4 shrink-0" />
                )}
                <span>{saveButtonLabel}</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex-1 sm:flex-none min-h-[48px] px-4 rounded-2xl bg-[#30231D] dark:bg-[#2E2520] text-[#FFFBF5] text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Brew Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/discover')}
                  className="flex-1 sm:flex-none min-h-[48px] px-4 rounded-2xl border border-[#30231D]/15 dark:border-[#F5EFE6]/15 text-sm font-semibold whitespace-nowrap"
                >
                  Recipes
                </button>
              </div>
            </div>
          </section>

          {/* OPTIONAL TASTING NOTES & RATING CARD */}
          <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                Log Tasting Notes
              </h2>
              <p className="text-xs text-[#8B7C70] mt-0.5">
                Optional — rate your cup and pick taste cues for a focused next-brew tip.
              </p>
            </div>

            {/* Star Rating */}
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => {
                    setRating(star);
                    if (savedToJournal) setJournalDirty(true);
                  }}
                  aria-label={`Rate ${star} out of 5 stars`}
                  aria-checked={rating === star}
                  role="radio"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] transition"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= rating
                        ? 'fill-[#E9B96A] text-[#E9B96A]'
                        : 'text-[#8B7C70]/40'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 font-mono text-sm font-semibold tabular-nums">
                {rating}/5
              </span>
            </div>

            {/* Taste Cue Buttons */}
            <div className="flex flex-wrap gap-2">
              {TASTE_FEEDBACK_OPTIONS.map((tag) => {
                const selected = tasteFeedback.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleFeedbackTag(tag)}
                    className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5]'
                        : 'bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#F5EFE6] hover:bg-[#EAE1D3]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            {/* Conservative One-Variable-At-A-Time Coach Box */}
            <div className="rounded-2xl bg-[#F5F0E7] dark:bg-[#2E2520] p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#C97852]">
                {advice.headline}
              </p>
              <p className="text-sm text-[#30231D] dark:text-[#FFFBF5] leading-relaxed">
                {advice.primaryChange}
              </p>
              <p className="text-xs text-[#8B7C70] dark:text-[#B7A99C]">
                {advice.secondaryHint}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="complete-flavour-notes"
                  className="block text-xs font-medium text-[#8B7C70] mb-1"
                >
                  Flavour Notes
                </label>
                <input
                  id="complete-flavour-notes"
                  type="text"
                  value={flavourNotes}
                  onChange={(e) => {
                    setFlavourNotes(e.target.value);
                    if (savedToJournal) setJournalDirty(true);
                  }}
                  placeholder="e.g. Sweet apricot, bergamot, silky finish"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div>
                <label
                  htmlFor="complete-personal-notes"
                  className="block text-xs font-medium text-[#8B7C70] mb-1"
                >
                  Personal Notes
                </label>
                <textarea
                  id="complete-personal-notes"
                  rows={2}
                  value={personalNotes}
                  onChange={(e) => {
                    setPersonalNotes(e.target.value);
                    if (savedToJournal) setJournalDirty(true);
                  }}
                  placeholder="How did the drawdown and coffee bed look?"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>

              <div>
                <label
                  htmlFor="complete-next-change"
                  className="block text-xs font-medium text-[#8B7C70] mb-1"
                >
                  What to change next time
                </label>
                <input
                  id="complete-next-change"
                  type="text"
                  value={nextTimeAdjustment}
                  onChange={(e) => {
                    setNextTimeAdjustment(e.target.value);
                    if (savedToJournal) setJournalDirty(true);
                  }}
                  placeholder={advice.primaryChange}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={savedToJournal && !journalDirty}
                onClick={handleSaveToJournal}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] disabled:opacity-65 text-[#FFFBF5] text-sm font-semibold transition inline-flex items-center justify-center gap-2"
              >
                {savedToJournal && !journalDirty ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <BookOpen className="w-4 h-4 shrink-0" />
                )}
                <span>{saveButtonLabel}</span>
              </button>
              {savedToJournal && (
                <button
                  type="button"
                  onClick={() => navigate('/journal')}
                  className="min-h-[48px] px-4 rounded-2xl border border-[#30231D]/15 dark:border-[#F5EFE6]/15 text-sm font-semibold whitespace-nowrap"
                >
                  Open Journal
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // IMMERSIVE FULL-SCREEN LIVE BREWING VIEW (One-handed, no-scroll mobile layout)
  // ===========================================================================
  const nextStepRequiresTimer = stepRequiresTimer(nextStep ?? undefined);
  const isRinseOrSetupInactive =
    snapshot.timerPhase === 'rinse' ||
    snapshot.timerPhase === 'setup' ||
    snapshot.isPreparingStep;
  const isTimerActive =
    snapshot.status === 'running' &&
    snapshot.isTimedStep &&
    !isRinseOrSetupInactive;
  const isUserPaused = snapshot.status === 'paused' && snapshot.isTimedStep;
  const timerVisualState = isRinseOrSetupInactive
    ? 'inactive'
    : isTimerActive
    ? 'active'
    : isUserPaused
    ? 'paused'
    : 'ready';

  const mainActionLabel = snapshot.isPreparingStep
    ? !nextStep
      ? 'Finish Setup'
      : !nextStepRequiresTimer
      ? 'Next Setup Step'
      : nextStep.waterToAddGrams > 0
      ? 'Ready — Start Pour'
      : 'Ready — Start Timer'
    : snapshot.status === 'idle'
    ? currentStep.waterToAddGrams > 0
      ? 'Start Pour'
      : 'Start Timer'
    : snapshot.status === 'paused'
    ? 'Resume'
    : snapshot.currentStepIndex === activeRecipe.steps.length - 1
    ? 'Complete Brew'
    : currentStep.waterToAddGrams > 0
    ? `Done · ${currentStep.cumulativeTargetGrams} ml`
    : 'Next Step';

  return (
    <div className="h-dvh max-h-dvh overflow-hidden flex flex-col justify-between bg-[#F5F0E7] dark:bg-[#191411] text-[#30231D] dark:text-[#F5EFE6] px-4 pt-3 pb-safe max-w-2xl mx-auto">
      {/* TOP BAR: Recipe name, live timer, Pause, Exit */}
      <header className="flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[#8B7C70] truncate">
            {activeRecipe.creator} · {activeRecipe.coffeeDoseGrams}g /{' '}
            {activeRecipe.totalWaterGrams}g ·{' '}
            {formatTemperature(activeRecipe.waterTempC, preferences.temperatureUnit)}
          </p>
          <h1 className="font-display text-lg sm:text-xl font-semibold truncate">
            {activeRecipe.name}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(() => {
            const initialStepFillRatio =
              isRinseOrSetupInactive || snapshot.status === 'idle'
                ? 0
                : Math.max(0, Math.min(1, snapshot.stepProgressRatio));
            const initialArcOffset =
              TIMER_ARC_CIRCUMFERENCE * (1 - initialStepFillRatio);

            return (
              <div
                data-testid="live-total-timer"
                data-timer-active={isTimerActive ? 'true' : 'false'}
                data-timer-state={timerVisualState}
                data-timer-phase={snapshot.timerPhase}
                data-countdown-active={snapshot.isCountdownActive ? 'true' : 'false'}
                title={
                  isRinseOrSetupInactive
                    ? 'Timer paused during rinse & setup'
                    : isUserPaused
                    ? 'Timer paused'
                    : 'Live brew timer'
                }
                aria-label={
                  isRinseOrSetupInactive
                    ? 'Brew timer intentionally paused during rinse and setup'
                    : `Elapsed brew time ${formatTimeMMSS(snapshot.elapsedMs / 1000)}`
                }
                className={`timer-display relative inline-flex items-center justify-center w-[62px] h-[62px] sm:w-[66px] sm:h-[66px] rounded-full font-mono tabular-nums transition-all duration-200 ${
                  isRinseOrSetupInactive
                    ? 'bg-[#EFE9DD] dark:bg-[#221B17]/85 text-[#8B7C70] dark:text-[#A99B8E]'
                    : isTimerActive
                    ? 'bg-[#FFFBF5] dark:bg-[#241D19] text-[#30231D] dark:text-[#FFFBF5] shadow-xs'
                    : isUserPaused
                    ? 'bg-[#FFFBF5]/85 dark:bg-[#241D19]/85 text-[#8B7C70] dark:text-[#C8B9AA]'
                    : 'bg-[#FFFBF5] dark:bg-[#241D19] text-[#30231D]/80 dark:text-[#F5EFE6]/80'
                }`}
              >
                {/* Circular progress arc filling smoothly as current step duration counts down */}
                <svg
                  viewBox="0 0 64 64"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r={TIMER_ARC_RADIUS}
                    fill="none"
                    stroke={isRinseOrSetupInactive ? '#899783' : 'currentColor'}
                    strokeOpacity={isRinseOrSetupInactive ? 0.65 : 0.14}
                    strokeWidth={isRinseOrSetupInactive ? 2.4 : 3.2}
                    strokeDasharray={isRinseOrSetupInactive ? '4 4' : undefined}
                  />
                  <circle
                    ref={timerArcRef}
                    data-testid="timer-progress-arc"
                    data-progress={initialStepFillRatio.toFixed(3)}
                    cx="32"
                    cy="32"
                    r={TIMER_ARC_RADIUS}
                    fill="none"
                    stroke={isUserPaused ? '#E9B96A' : '#C97852'}
                    strokeWidth="3.4"
                    strokeLinecap="round"
                    strokeDasharray={TIMER_ARC_CIRCUMFERENCE.toFixed(2)}
                    strokeDashoffset={initialArcOffset.toFixed(2)}
                    transform="rotate(-90 32 32)"
                    opacity={isRinseOrSetupInactive ? 0 : 1}
                  />
                </svg>

                <div className="relative z-10 flex flex-col items-center justify-center leading-none gap-0.5">
                  {isRinseOrSetupInactive ? (
                    <TimerOff
                      aria-hidden="true"
                      data-testid="timer-inactive-icon"
                      className="w-3.5 h-3.5 text-[#899783] shrink-0"
                    />
                  ) : isUserPaused ? (
                    <Pause
                      aria-hidden="true"
                      className="w-3 h-3 text-[#C97852] shrink-0"
                    />
                  ) : (
                    <Timer
                      aria-hidden="true"
                      data-testid="timer-active-icon"
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isTimerActive ? 'text-[#C97852]' : 'text-[#8B7C70]'
                      }`}
                    />
                  )}
                  <span className="text-[13px] sm:text-sm font-bold tracking-tight">
                    {formatTimeMMSS(snapshot.elapsedMs / 1000)}
                  </span>
                </div>
              </div>
            );
          })()}

          {snapshot.status !== 'idle' && snapshot.isTimedStep && (
            <button
              type="button"
              onClick={handlePauseResume}
              aria-label={snapshot.status === 'running' ? 'Pause timer' : 'Resume timer'}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 flex items-center justify-center"
            >
              {snapshot.status === 'running' ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/brew')}
            aria-label="Exit live brewing"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 flex items-center justify-center text-[#8B7C70] hover:text-[#30231D] dark:hover:text-[#FFFBF5]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Secondary compact mode & alert strip */}
      <div className="flex items-center justify-between gap-2 pt-2 shrink-0">
        <div
          role="group"
          aria-label="Guided mode"
          className="inline-flex rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] p-0.5 border border-[#30231D]/10 dark:border-[#F5EFE6]/10"
        >
          <button
            type="button"
            onClick={() => handleSwitchGuidedMode('timeline')}
            aria-pressed={guidedMode === 'timeline'}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              guidedMode === 'timeline'
                ? 'bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5]'
                : 'text-[#8B7C70]'
            }`}
          >
            Timeline
          </button>
          <button
            type="button"
            onClick={() => handleSwitchGuidedMode('auto')}
            aria-pressed={guidedMode === 'auto'}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              guidedMode === 'auto'
                ? 'bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5]'
                : 'text-[#8B7C70]'
            }`}
          >
            Auto-guided
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#8B7C70]">
          {restoredNotice ? (
            <span className="text-[#C97852] font-medium">Session restored</span>
          ) : wakeLockActive ? (
            <span>Screen awake</span>
          ) : !wakeLockSupported ? (
            <span>Keep screen on</span>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setVibrationEnabled((v) => {
                const next = !v;
                updatePreferences({ vibrationEnabled: next });
                if (next) {
                  platformAdapter.triggerHaptic('step', true);
                }
                return next;
              });
            }}
            aria-label={
              vibrationEnabled ? 'Disable haptic vibration' : 'Enable haptic vibration'
            }
            aria-pressed={vibrationEnabled}
            className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center ${
              vibrationEnabled
                ? 'text-[#C97852] bg-[#C97852]/10'
                : 'text-[#8B7C70] bg-transparent'
            }`}
          >
            <Vibrate className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
            className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center ${
              soundEnabled
                ? 'text-[#C97852] bg-[#C97852]/10'
                : 'text-[#8B7C70] bg-transparent'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            aria-label={
              voiceEnabled ? 'Disable spoken instructions' : 'Enable spoken instructions'
            }
            className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center ${
              voiceEnabled
                ? 'text-[#C97852] bg-[#C97852]/10'
                : 'text-[#8B7C70] bg-transparent'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER: Large Animated V60 */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center gap-1.5 py-2">
        <LiveBrewAnimation
          stepType={currentStep.type}
          isRunning={snapshot.status === 'running' && !snapshot.isPreparingStep}
          progressRatio={waterProgressRatio}
          stepProgressRatio={snapshot.stepProgressRatio}
          isActivelyPouring={isActivelyPouring}
          liveWaterMl={liveWaterMl}
          subscribeFrame={subscribeFrame}
        />

        {/* Step progress segmented bar (duration-proportional, 60fps scaleX on active step) */}
        <div
          data-testid="step-progress-bar"
          className="w-full max-w-md shrink-0 flex items-center gap-1.5 px-2"
        >
          {activeRecipe.steps.map((s, idx) => {
            const done = idx < snapshot.currentStepIndex;
            const current = idx === snapshot.currentStepIndex;
            const weight = !stepRequiresTimer(s) ? 8 : Math.max(10, s.durationSec);
            return (
              <div
                key={`${recipeSignature}-${s.id}`}
                style={{ flexGrow: weight, flexBasis: 0 }}
                className="h-1.5 rounded-full bg-[#30231D]/12 dark:bg-[#F5EFE6]/12 overflow-hidden"
              >
                <div
                  ref={current ? activeSegmentRef : undefined}
                  className={`h-full w-full rounded-full ${
                    done || current ? 'bg-[#C97852]' : 'bg-transparent'
                  }`}
                  style={{
                    transformOrigin: 'left center',
                    transform: done
                      ? 'scaleX(1)'
                      : current
                      ? `scaleX(${
                          snapshot.isPreparingStep || snapshot.status === 'idle'
                            ? 0
                            : Math.max(0, Math.min(1, snapshot.stepProgressRatio))
                        })`
                      : 'scaleX(0)',
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Cumulative Pour Target Timeline Rail (0ml -> ... -> Total) */}
        <div
          aria-label="Cumulative water schedule"
          className="w-full max-w-md shrink-0 px-2 flex items-center justify-center flex-wrap gap-x-1.5 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#8B7C70]"
        >
          <span>0 ml</span>
          {Array.from(
            new Set(
              activeRecipe.steps
                .filter((s) => s.cumulativeTargetGrams > 0)
                .map((s) => s.cumulativeTargetGrams)
            )
          ).map((milestone) => {
            const reached = liveWaterMl >= milestone && snapshot.status !== 'idle';
            const isCurrent = displayedCumulativeTarget === milestone && !snapshot.isPreparingStep;
            return (
              <React.Fragment key={milestone}>
                <span aria-hidden="true" className="opacity-50">→</span>
                <span
                  className={
                    isCurrent
                      ? 'font-semibold text-[#C97852]'
                      : reached
                      ? 'text-[#30231D] dark:text-[#FFFBF5] font-medium'
                      : 'text-[#8B7C70]'
                  }
                >
                  {milestone} ml
                </span>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* BELOW: Live Water ml + Target Total + Current Instruction + Next Step */}
      <section className="mt-1.5 rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-3.5 sm:p-4 space-y-2.5 shrink-0">
        {/* Live Increasing Water (ml) with 60fps Progressive Scaling & Liquid Level Indicator */}
        <LiveWaterVolumeDisplay
          currentStep={currentStep}
          previousCumulativeMl={snapshot.previousStepCumulativeGrams}
          totalWaterMl={totalWater}
          status={snapshot.status}
          isPreparingStep={snapshot.isPreparingStep}
          liveWaterMl={liveWaterMl}
          subscribeFrame={subscribeFrame}
        />

        {/* Step Title, Step Timer & Instruction */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#C97852]">
              Step {snapshot.currentStepIndex + 1} of {activeRecipe.steps.length} ·{' '}
              {currentStep.title}
            </span>
            {!snapshot.isPreparingStep && currentStep.durationSec > 0 && (
              <span
                data-testid="step-countdown"
                className="font-mono tabular-nums text-[#8B7C70] shrink-0"
              >
                {snapshot.awaitingManualConfirmation
                  ? 'Ready to advance'
                  : snapshot.status === 'idle'
                  ? formatTimeMMSS(currentStep.durationSec)
                  : `${formatTimeMMSS(snapshot.stepRemainingMs / 1000)} left`}
              </span>
            )}
          </div>
          <p className="text-sm text-[#30231D] dark:text-[#F5EFE6] leading-snug line-clamp-2">
            {currentStep.instruction}
          </p>
        </div>

        {/* Next Step & Manual Scale Check */}
        <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[#8B7C70]">
          <span className="truncate">
            {nextStep
              ? `Next: ${nextStep.title}${
                  nextStep.waterToAddGrams > 0
                    ? ` (+${nextStep.waterToAddGrams}g → ${nextStep.cumulativeTargetGrams}g)`
                    : ''
                }`
              : 'Final step — finish when drawdown clears'}
          </span>
          <button
            type="button"
            onClick={() => setShowScaleInput((v) => !v)}
            className="shrink-0 inline-flex items-center gap-1 text-[#C97852] font-semibold hover:underline"
          >
            <Scale className="w-3.5 h-3.5" />
            Scale: {snapshot.confirmedPourGrams}g
          </button>
        </div>

        {showScaleInput && (
          <form onSubmit={handleManualScaleSubmit} className="flex items-center gap-2 pt-1">
            <label htmlFor="manual-scale-entry" className="sr-only">
              Enter current scale weight in grams
            </label>
            <input
              id="manual-scale-entry"
              type="number"
              min={0}
              max={2000}
              value={manualScaleValue}
              onChange={(e) => setManualScaleValue(e.target.value)}
              placeholder={`Scale weight (target ${displayedCumulativeTarget}g)`}
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] font-mono text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[38px] px-3 rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-xs font-semibold"
            >
              Log Weight
            </button>
          </form>
        )}
      </section>

      {/* BOTTOM THUMB-ZONE CONTROLS */}
      <footer className="pt-3 pb-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePreviousStep}
            disabled={snapshot.currentStepIndex === 0}
            aria-label="Previous step"
            className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 disabled:opacity-40 flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="flex-1 min-h-[52px] px-4 rounded-2xl bg-[#C97852] hover:bg-[#B86843] active:scale-[0.99] text-[#FFFBF5] text-sm sm:text-base font-semibold transition flex items-center justify-center gap-2 shadow-md whitespace-nowrap"
          >
            {snapshot.status === 'idle' || snapshot.status === 'paused' || snapshot.isPreparingStep ? (
              <Play className="w-4 h-4 fill-current shrink-0" />
            ) : (
              <ChevronRight className="w-5 h-5 shrink-0" />
            )}
            <span>{mainActionLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleSkipStep}
            aria-label="Skip to next step"
            className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 flex items-center justify-center"
          >
            <SkipForward className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            className="min-h-[52px] min-w-[48px] rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 flex items-center justify-center text-[#8B7C70]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {snapshot.status !== 'idle' && (
          <div className="mt-2 flex justify-center">
            <button
              type="button"
              onClick={handleFinishEarly}
              className="text-xs font-medium text-[#8B7C70] hover:text-[#C97852] py-1"
            >
              Finish brew early & rate cup
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};
