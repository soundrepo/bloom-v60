import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Scale,
  SkipForward,
  Star,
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
  const [guidedMode, setGuidedMode] = useState<GuidedMode>(
    preferences.preferredGuidedMode
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported] = useState(() => platformAdapter.isWakeLockSupported());
  const [showScaleInput, setShowScaleInput] = useState(false);
  const [manualScaleValue, setManualScaleValue] = useState('');
  const [restoredNotice, setRestoredNotice] = useState(false);

  // Refs to avoid tearing down engine on audio toggle changes
  const soundRef = useRef(soundEnabled);
  const voiceRef = useRef(voiceEnabled);
  const vibRef = useRef(preferences.vibrationEnabled);
  soundRef.current = soundEnabled;
  voiceRef.current = voiceEnabled;
  vibRef.current = preferences.vibrationEnabled;

  const engineRef = useRef<BrewTimerEngine | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  const [snapshot, setSnapshot] = useState<TimerSnapshot>({
    status: 'idle',
    elapsedMs: 0,
    currentStepIndex: 0,
    stepElapsedMs: 0,
    stepRemainingMs: (activeRecipe?.steps[0]?.durationSec ?? 0) * 1000,
    stepProgressRatio: 0,
    isPreparingStep: activeRecipe?.steps[0]?.type === 'prepare',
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
        platformAdapter.vibrate([45, 30, 45], vibRef.current);
        const waterCue =
          step.waterToAddGrams > 0
            ? `Pour ${step.waterToAddGrams} grams, to ${step.cumulativeTargetGrams} grams total.`
            : step.title;
        platformAdapter.speak(`${step.title}. ${waterCue}`, voiceRef.current);
      },
      onCountdownTick: () => {
        platformAdapter.playTone('countdown', soundRef.current);
      },
      onComplete: () => {
        platformAdapter.playTone('complete', soundRef.current);
        platformAdapter.vibrate([80, 40, 120], vibRef.current);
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

  // Manage Screen Wake Lock while running
  useEffect(() => {
    let cancelled = false;
    const acquire = async () => {
      if (snapshot.status === 'running') {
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
  }, [snapshot.status]);

  // Reliable timestamp polling loop + visibilitychange resync (handles backgrounding/screen lock)
  useEffect(() => {
    let rafId = 0;
    let lastPaint = 0;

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
      if (engineRef.current?.getSnapshot().status === 'running') {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (snapshot.status === 'running') {
      rafId = requestAnimationFrame(tick);
    }

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && engineRef.current) {
        const synced = engineRef.current.sync();
        setSnapshot(synced);
        if (synced.status === 'running') {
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
  }, [snapshot.status]);

  // Dedicated 60fps requestAnimationFrame driver for progressive water volume scaling & liquid visuals
  const { subscribeFrame } = useSmoothPourProgress({
    recipeKey: recipeSignature,
    engineRef,
    steps: activeRecipe?.steps ?? [],
    totalWaterGrams: activeRecipe?.totalWaterGrams ?? 250,
    snapshot,
    reducedMotion: preferences.reducedMotion,
  });

  // 60fps rAF update for the active segmented step progress bar (accurate 0% on idle/prepare)
  const activeSegmentRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    return subscribeFrame((frame) => {
      if (!activeSegmentRef.current) return;
      const ratio =
        snapshot.isPreparingStep || snapshot.status === 'idle'
          ? 0
          : Math.max(0, Math.min(1, frame.stepProgressRatio));
      activeSegmentRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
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
    if (snapshot.status === 'idle') {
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
  };

  const advice = getConservativeAdjustmentAdvice(tasteFeedback);

  // Actual drawdown duration approximation (time spent on final step or 25% of brew if skipped early)
  const actualTotalSec = Math.max(1, Math.round(snapshot.elapsedMs / 1000));
  const lastStepStart =
    activeRecipe.steps[activeRecipe.steps.length - 1]?.startTimeSec ?? 0;
  const actualDrawdownSec = Math.max(
    1,
    actualTotalSec > lastStepStart
      ? actualTotalSec - lastStepStart
      : Math.round(actualTotalSec * 0.3)
  );

  const handleSaveToJournal = async () => {
    const originLabel =
      coffeeConfig.beanSnapshot.origin === 'Custom'
        ? coffeeConfig.beanSnapshot.customOrigin || 'Custom Origin'
        : coffeeConfig.beanSnapshot.origin;

    const entry: BrewSessionLog = {
      id: `brew-${Date.now()}`,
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
      totalBrewTimeSec: actualTotalSec,
      actualDrawdownSec,
      rating,
      tasteFeedback,
      flavourNotes: flavourNotes.trim(),
      personalNotes: personalNotes.trim(),
      nextTimeAdjustment:
        nextTimeAdjustment.trim() || advice.primaryChange,
    };

    await saveJournalLog(entry);
    setSavedToJournal(true);
  };

  // ===========================================================================
  // BREWING COMPLETE & RATING SCREEN
  // ===========================================================================
  if (snapshot.status === 'completed') {
    return (
      <div className="min-h-dvh bg-[#F5F0E7] dark:bg-[#191411] px-4 py-6 sm:py-10">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 sm:p-8 text-center space-y-3">
            <BrewCompleteIllustration className="w-36 h-36 mx-auto" />
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
              Beautifully brewed!
            </h1>
            <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C]">
              {activeRecipe.name} · {coffeeConfig.beanSnapshot.name || 'Your V60 Cup'}
            </p>

            {/* Complete Summary Grid */}
            <div className="mt-5 pt-5 border-t border-[#30231D]/10 dark:border-[#F5EFE6]/10 grid grid-cols-2 sm:grid-cols-5 gap-3.5 text-left text-xs">
              <div>
                <span className="text-[#8B7C70] block">Coffee / Water</span>
                <span className="font-mono font-semibold tabular-nums text-sm whitespace-nowrap">
                  {activeRecipe.coffeeDoseGrams}g / {activeRecipe.totalWaterGrams}g
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Ratio · Temp</span>
                <span className="font-mono font-semibold tabular-nums text-sm whitespace-nowrap">
                  1:{activeRecipe.ratio} ·{' '}
                  {formatTemperature(
                    activeRecipe.waterTempC,
                    preferences.temperatureUnit
                  )}
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Total Time</span>
                <span className="font-mono font-semibold tabular-nums text-sm text-[#C97852]">
                  {formatTimeMMSS(actualTotalSec)}
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Drawdown</span>
                <span className="font-mono font-semibold tabular-nums text-sm">
                  {formatTimeMMSS(actualDrawdownSec)}
                </span>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <span className="text-[#8B7C70] block">Grind</span>
                <span className="font-semibold text-sm whitespace-nowrap">
                  {coffeeConfig.grindSize}
                </span>
              </div>
            </div>
          </div>

          {/* Taste Feedback & Rating Form */}
          <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                How did it taste?
              </h2>
              <p className="text-xs text-[#8B7C70] mt-0.5">
                Rate your cup and pick any taste cues for a focused next-brew tip.
              </p>
            </div>

            {/* Star Rating */}
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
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
                  onChange={(e) => setFlavourNotes(e.target.value)}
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
                  onChange={(e) => setPersonalNotes(e.target.value)}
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
                  onChange={(e) => setNextTimeAdjustment(e.target.value)}
                  placeholder={advice.primaryChange}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm focus:outline-none focus:ring-2 focus:ring-[#C97852]"
                />
              </div>
            </div>

            {savedToJournal && (
              <div
                role="status"
                className="rounded-xl bg-[#899783]/20 text-[#30231D] dark:text-[#FFFBF5] px-4 py-3 text-sm font-medium flex items-center justify-between gap-3"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#899783]" />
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

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                disabled={savedToJournal}
                onClick={handleSaveToJournal}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] disabled:opacity-60 text-[#FFFBF5] text-sm font-semibold transition"
              >
                {savedToJournal ? 'Saved to Journal' : 'Save to Journal'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[48px] px-4 rounded-2xl bg-[#30231D] dark:bg-[#2E2520] text-[#FFFBF5] text-sm font-semibold whitespace-nowrap"
              >
                Brew Again
              </button>
              <button
                type="button"
                onClick={() => navigate('/discover')}
                className="min-h-[48px] px-4 rounded-2xl border border-[#30231D]/15 dark:border-[#F5EFE6]/15 text-sm font-semibold whitespace-nowrap"
              >
                Try Another Recipe
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // IMMERSIVE FULL-SCREEN LIVE BREWING VIEW (One-handed, no-scroll mobile layout)
  // ===========================================================================
  const mainActionLabel = snapshot.isPreparingStep
    ? 'Ready — Start Pour'
    : snapshot.status === 'idle'
    ? 'Start Brew'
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
          <div
            data-testid="live-total-timer"
            className="px-3 py-1.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#30231D] dark:text-[#FFFBF5]"
          >
            {formatTimeMMSS(snapshot.elapsedMs / 1000)}
          </div>

          {snapshot.status !== 'idle' && (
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
            const weight = s.type === 'prepare' ? 8 : Math.max(10, s.durationSec);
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
            {currentStep.durationSec > 0 && (
              <span className="font-mono tabular-nums text-[#8B7C70] shrink-0">
                {snapshot.awaitingManualConfirmation
                  ? 'Ready to advance'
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
