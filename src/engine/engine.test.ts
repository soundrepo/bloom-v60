import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDoseFromWaterAndRatio,
  calculateRatioFromDoseAndWater,
  calculateWaterFromDoseAndRatio,
  computeJournalAnalytics,
  exportJournalToCsv,
  formatTimeMMSS,
  getConservativeAdjustmentAdvice,
  recalculateStepCumulativeTargets,
  scaleRecipe,
  validateRecipeDraft,
} from './calculations';
import { BrewTimerEngine } from './timerEngine';
import { computeStepPourMetrics, dampValue, easePourFlow } from './pourAnimation';
import { generateBrewCoachRecommendation } from './brewCoach';
import { SEED_RECIPES } from '../data/seedRecipes';
import type { BrewSessionLog, BrewStep } from '../types';

test('ratio calculator computes accurate water, dose, and ratio', () => {
  assert.equal(calculateWaterFromDoseAndRatio(20, 16), 320);
  assert.equal(calculateWaterFromDoseAndRatio(15, 16), 240);
  assert.equal(calculateDoseFromWaterAndRatio(320, 16), 20);
  assert.equal(calculateRatioFromDoseAndWater(20, 320), 16);
  assert.equal(calculateRatioFromDoseAndWater(15, 250), 16.7);
});

test('cumulative pour targets accumulate monotonically and never reset', () => {
  const rawSteps: BrewStep[] = [
    {
      id: 's1',
      order: 1,
      type: 'bloom',
      title: 'Bloom',
      instruction: 'Pour 50g',
      startTimeSec: 0,
      durationSec: 45,
      waterToAddGrams: 50,
      cumulativeTargetGrams: 0,
    },
    {
      id: 's2',
      order: 2,
      type: 'pour',
      title: 'Pour 2',
      instruction: 'Pour 50g',
      startTimeSec: 45,
      durationSec: 25,
      waterToAddGrams: 50,
      cumulativeTargetGrams: 0,
    },
    {
      id: 's3',
      order: 3,
      type: 'swirl',
      title: 'Swirl',
      instruction: 'Gentle swirl',
      startTimeSec: 70,
      durationSec: 10,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 0,
    },
    {
      id: 's4',
      order: 4,
      type: 'pour',
      title: 'Pour 3',
      instruction: 'Pour 150g',
      startTimeSec: 80,
      durationSec: 40,
      waterToAddGrams: 150,
      cumulativeTargetGrams: 0,
    },
  ];

  const recalculated = recalculateStepCumulativeTargets(rawSteps);
  assert.deepEqual(
    recalculated.map((s) => s.cumulativeTargetGrams),
    [50, 100, 100, 250]
  );
  assert.deepEqual(
    recalculated.map((s) => s.startTimeSec),
    [0, 45, 70, 80]
  );
});

test('recipe scaling adjusts pour steps without rounding drift', () => {
  const kasuya = SEED_RECIPES.find((r) => r.id === 'kasuya-4-6')!;
  const scaled = scaleRecipe(kasuya, 18, 16); // 18 * 16 = 288g
  assert.equal(scaled.coffeeDoseGrams, 18);
  assert.equal(scaled.ratio, 16);
  assert.equal(scaled.totalWaterGrams, 288);

  const sumPours = scaled.steps.reduce((acc, s) => acc + s.waterToAddGrams, 0);
  assert.equal(sumPours, 288);
  assert.equal(
    scaled.steps[scaled.steps.length - 1].cumulativeTargetGrams,
    288
  );
});

test('recipe validation catches empty fields, water mismatch, and invalid ranges', () => {
  const bad = validateRecipeDraft({
    name: '',
    coffeeDoseGrams: 20,
    totalWaterGrams: 320,
    waterTempC: 105,
    steps: [
      {
        id: '1',
        order: 1,
        type: 'bloom',
        title: 'Bloom',
        instruction: 'Bloom',
        startTimeSec: 0,
        durationSec: 45,
        waterToAddGrams: 60,
        cumulativeTargetGrams: 60,
      },
    ],
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 3);

  const good = validateRecipeDraft({
    name: 'Morning Ritual',
    coffeeDoseGrams: 20,
    totalWaterGrams: 320,
    waterTempC: 94,
    steps: [
      {
        id: '1',
        order: 1,
        type: 'bloom',
        title: 'Bloom',
        instruction: 'Pour 60g',
        startTimeSec: 0,
        durationSec: 45,
        waterToAddGrams: 60,
        cumulativeTargetGrams: 60,
      },
      {
        id: '2',
        order: 2,
        type: 'pour',
        title: 'Main pour',
        instruction: 'Pour 260g',
        startTimeSec: 45,
        durationSec: 75,
        waterToAddGrams: 260,
        cumulativeTargetGrams: 320,
      },
    ],
  });
  assert.equal(good.valid, true);
  assert.equal(good.totalWaterGrams, 320);
});

test('BrewTimerEngine tracks elapsed time via real timestamps across pause, resume, and backgrounding', () => {
  let fakeClock = 1_000_000;
  const hoffmann = SEED_RECIPES.find((r) => r.id === 'hoffmann-better-1-cup')!;

  const engine = new BrewTimerEngine({
    recipeId: hoffmann.id,
    steps: hoffmann.steps,
    guidedMode: 'auto',
    now: () => fakeClock,
  });

  engine.start();
  // Simulate 12 seconds elapsed while tab was backgrounded (past 10s bloom pour)
  fakeClock += 12_000;
  const afterBg = engine.sync();
  assert.equal(afterBg.elapsedMs, 12_000);
  assert.equal(afterBg.currentStepIndex, 1); // Auto-advanced to swirl step
  assert.equal(afterBg.confirmedPourGrams, 50);

  // Pause for 30 seconds — elapsed must NOT increase while paused
  engine.pause();
  fakeClock += 30_000;
  assert.equal(engine.getSnapshot().elapsedMs, 12_000);

  // Resume and advance 35 seconds (total 47s -> enters 2nd pour at index 2)
  engine.resume();
  fakeClock += 35_000;
  const afterResume = engine.sync();
  assert.equal(afterResume.elapsedMs, 47_000);
  assert.equal(afterResume.currentStepIndex, 2);

  // Serialize and restore into a brand new engine instance after 10s background gap
  const saved = engine.serialize();
  fakeClock += 10_000;
  const restoredEngine = new BrewTimerEngine({
    recipeId: hoffmann.id,
    steps: hoffmann.steps,
    guidedMode: 'auto',
    now: () => fakeClock,
  });
  const restoredSnap = restoredEngine.restore(saved);
  assert.equal(restoredSnap.elapsedMs, 57_000);
  assert.equal(restoredSnap.status, 'running');
});

test('BrewTimerEngine timeline mode awaits manual confirmation instead of auto-skipping', () => {
  let fakeClock = 5_000;
  const hoffmann = SEED_RECIPES.find((r) => r.id === 'hoffmann-better-1-cup')!;

  const engine = new BrewTimerEngine({
    recipeId: hoffmann.id,
    steps: hoffmann.steps,
    guidedMode: 'timeline',
    now: () => fakeClock,
  });

  engine.start();
  fakeClock += 15_000; // Past 10s step 0 duration
  const snap = engine.sync();
  assert.equal(snap.currentStepIndex, 0);
  assert.equal(snap.awaitingManualConfirmation, true);

  const nextSnap = engine.markCurrentPourComplete();
  assert.equal(nextSnap.currentStepIndex, 1);
  assert.equal(nextSnap.confirmedPourGrams, 50);
});

test('BrewTimerEngine does not run clock during prepare step and increases liveWaterMl smoothly on pour', () => {
  let fakeClock = 10_000;
  const hario = SEED_RECIPES.find((r) => r.id === 'hario-classic-v60')!;

  const engine = new BrewTimerEngine({
    recipeId: hario.id,
    steps: hario.steps, // Step 0 is 'prepare' (Rinse paper & add grounds), Step 1 is 40g bloom over 30s
    guidedMode: 'timeline',
    now: () => fakeClock,
  });

  // Initially on prepare step: timer must stay 00:00 and liveWaterMl = 0 even as wall clock moves
  const initialSnap = engine.getSnapshot();
  assert.equal(initialSnap.isPreparingStep, true);
  assert.equal(initialSnap.elapsedMs, 0);
  assert.equal(initialSnap.liveWaterMl, 0);

  fakeClock += 20_000;
  const stillPrepSnap = engine.sync();
  assert.equal(stillPrepSnap.elapsedMs, 0);
  assert.equal(stillPrepSnap.liveWaterMl, 0);

  // Advancing out of prepare (or pressing Start) enters Step 1 (Spiral bloom, 40ml) and starts timer at 00:00
  const startedPour = engine.start();
  assert.equal(startedPour.isPreparingStep, false);
  assert.equal(startedPour.currentStepIndex, 1);
  assert.equal(startedPour.status, 'running');
  assert.equal(startedPour.elapsedMs, 0);
  assert.equal(startedPour.liveWaterMl, 0);

  // 5 seconds into the 30s bloom pour: water ml should have risen smoothly between 0 and 40
  fakeClock += 5_000;
  const midPour = engine.sync();
  assert.equal(midPour.elapsedMs, 5_000);
  assert.ok(midPour.liveWaterMl > 0 && midPour.liveWaterMl < 40, `Expected 0 < ${midPour.liveWaterMl} < 40`);

  // 15 seconds into bloom: water reaches 40ml target while timer keeps running (waiting / no pour)
  fakeClock += 10_000;
  const endBloomPour = engine.sync();
  assert.equal(endBloomPour.elapsedMs, 15_000);
  assert.equal(endBloomPour.liveWaterMl, 40);
});

test('pourAnimation computes smooth progressive scaling, step pour progress, and frame-rate-independent damping', () => {
  const hario = SEED_RECIPES.find((r) => r.id === 'hario-classic-v60')!;
  const prepStep = hario.steps[0]; // prepare
  const bloomStep = hario.steps[1]; // 40g over 30s
  const drawdownStep = hario.steps[4]; // 0g drawdown

  // Prepare step always stays at 0 progress and neutral scale 1.0
  const prepMetrics = computeStepPourMetrics({
    step: prepStep,
    previousCumulativeMl: 0,
    totalWaterMl: 250,
    stepElapsedMs: 10_000,
    status: 'running',
    confirmedPourGrams: 0,
  });
  assert.equal(prepMetrics.exactLiveWaterMl, 0);
  assert.equal(prepMetrics.stepPourProgress, 0);
  assert.equal(prepMetrics.volumeScaleFactor, 1);

  // Active pour progresses monotonically with continuous float ml & progressive scale > 1
  const early = computeStepPourMetrics({
    step: bloomStep,
    previousCumulativeMl: 0,
    totalWaterMl: 250,
    stepElapsedMs: 2_500,
    status: 'running',
    confirmedPourGrams: 0,
  });
  const mid = computeStepPourMetrics({
    step: bloomStep,
    previousCumulativeMl: 0,
    totalWaterMl: 250,
    stepElapsedMs: 6_000,
    status: 'running',
    confirmedPourGrams: 0,
  });
  const settled = computeStepPourMetrics({
    step: bloomStep,
    previousCumulativeMl: 0,
    totalWaterMl: 250,
    stepElapsedMs: 18_000,
    status: 'running',
    confirmedPourGrams: 0,
  });

  assert.ok(early.exactLiveWaterMl > 0 && early.exactLiveWaterMl < mid.exactLiveWaterMl);
  assert.ok(mid.stepPourProgress > early.stepPourProgress && mid.stepPourProgress < 1);
  assert.ok(mid.volumeScaleFactor > early.volumeScaleFactor);
  assert.ok(mid.volumeScaleFactor > 1 && mid.volumeScaleFactor <= 1.12);
  assert.equal(mid.isActivelyPouring, true);
  assert.ok(mid.pourRateMlPerSec > 0);

  // Once pour window finishes, volume hits 40ml and scale gently settles while timer rests
  assert.equal(settled.displayWaterMl, 40);
  assert.equal(settled.stepPourProgress, 1);
  assert.equal(settled.isActivelyPouring, false);
  assert.equal(settled.volumeScaleFactor, 1.03);

  // Drawdown (no pour) holds total water steady at 250ml with neutral scale 1.0
  const drain = computeStepPourMetrics({
    step: drawdownStep,
    previousCumulativeMl: 250,
    totalWaterMl: 250,
    stepElapsedMs: 15_000,
    status: 'running',
    confirmedPourGrams: 250,
  });
  assert.equal(drain.displayWaterMl, 250);
  assert.equal(drain.volumeScaleFactor, 1);
  assert.equal(drain.isActivelyPouring, false);

  // Easing & exponential damping monotonicity
  assert.equal(easePourFlow(0), 0);
  assert.equal(easePourFlow(1), 1);
  assert.ok(easePourFlow(0.5) === 0.5);
  const damped = dampValue(0, 1, 12, 0.016);
  assert.ok(damped > 0 && damped < 1);
});

test('per-recipe pour timing is accurate across Hoffmann 1 Cup, Kasuya 4:6, Hedrick, and Rao', () => {
  // Hoffmann Better 1 Cup: Step 3 pours +50g over 15s then pauses 10s (total 25s)
  const hoffmann = SEED_RECIPES.find((r) => r.id === 'hoffmann-better-1-cup')!;
  const jhPour2 = hoffmann.steps[2];
  const jhAt15s = computeStepPourMetrics({
    step: jhPour2,
    previousCumulativeMl: 50,
    totalWaterMl: hoffmann.totalWaterGrams,
    stepElapsedMs: 15_000,
    status: 'running',
    confirmedPourGrams: 50,
  });
  const jhAt7s = computeStepPourMetrics({
    step: jhPour2,
    previousCumulativeMl: 50,
    totalWaterMl: hoffmann.totalWaterGrams,
    stepElapsedMs: 7_500,
    status: 'running',
    confirmedPourGrams: 50,
  });
  assert.equal(jhAt7s.isActivelyPouring, true);
  assert.equal(jhAt7s.displayWaterMl, 75);
  assert.equal(jhAt15s.displayWaterMl, 100);
  assert.equal(jhAt15s.isActivelyPouring, false); // Enters 10s pause right at 15s!

  // Kasuya 4:6: All 5 pours have consistent 12s pour duration (5.0 ml/s), including Step 5 (30s total)
  const kasuya = SEED_RECIPES.find((r) => r.id === 'kasuya-4-6')!;
  const tkFinal = kasuya.steps[4];
  const tkAt6s = computeStepPourMetrics({
    step: tkFinal,
    previousCumulativeMl: 240,
    totalWaterMl: kasuya.totalWaterGrams,
    stepElapsedMs: 6_000,
    status: 'running',
    confirmedPourGrams: 240,
  });
  const tkAt12s = computeStepPourMetrics({
    step: tkFinal,
    previousCumulativeMl: 240,
    totalWaterMl: kasuya.totalWaterGrams,
    stepElapsedMs: 12_000,
    status: 'running',
    confirmedPourGrams: 240,
  });
  assert.equal(tkAt6s.pourRateMlPerSec, 5);
  assert.equal(tkAt6s.displayWaterMl, 270);
  assert.equal(tkAt12s.displayWaterMl, 300);
  assert.equal(tkAt12s.isActivelyPouring, false);

  // Scott Rao: Step 2 is a full continuous 60s pour (+294g -> 360g)
  const rao = SEED_RECIPES.find((r) => r.id === 'rao-classic-v60')!;
  const raoPour = rao.steps[1];
  const raoAt55s = computeStepPourMetrics({
    step: raoPour,
    previousCumulativeMl: 66,
    totalWaterMl: rao.totalWaterGrams,
    stepElapsedMs: 55_000,
    status: 'running',
    confirmedPourGrams: 66,
  });
  assert.equal(raoAt55s.isActivelyPouring, true); // Still pouring smoothly at 55s of 60s!
  assert.ok(raoAt55s.displayWaterMl > 320 && raoAt55s.displayWaterMl < 360);

  // Lance Hedrick: Step 1 rapid 45g bloom finishes in 8s, then rests for remaining 52s
  const hedrick = SEED_RECIPES.find((r) => r.id === 'hedrick-easy-effective')!;
  const lhAt8s = computeStepPourMetrics({
    step: hedrick.steps[0],
    previousCumulativeMl: 0,
    totalWaterMl: hedrick.totalWaterGrams,
    stepElapsedMs: 8_000,
    status: 'running',
    confirmedPourGrams: 0,
  });
  assert.equal(lhAt8s.displayWaterMl, 45);
  assert.equal(lhAt8s.isActivelyPouring, false);
});

test('journal analytics calculates streak, averages, and CSV export cleanly', () => {
  const ref = new Date('2026-11-26T10:00:00Z');
  const logs: BrewSessionLog[] = [
    {
      id: '1',
      brewedAt: '2026-11-26T08:00:00Z',
      recipeId: 'kasuya-4-6',
      recipeName: '4:6 Method',
      recipeCreator: 'Tetsu Kasuya',
      coffeeProfileName: 'Worka',
      coffeeBrand: 'Solstice',
      origin: 'Ethiopia',
      processing: 'Washed',
      roast: 'Light',
      doseGrams: 20,
      waterGrams: 300,
      ratio: 15,
      waterTempC: 93,
      grindSize: 'Medium-coarse',
      grinderBrand: 'Comandante',
      grinderSetting: '29',
      totalBrewTimeSec: 210,
      actualDrawdownSec: 30,
      rating: 5,
      tasteFeedback: ['Balanced'],
      flavourNotes: 'Peach, jasmine',
      personalNotes: 'Great cup',
      nextTimeAdjustment: 'Keep same',
    },
    {
      id: '2',
      brewedAt: '2026-11-25T08:00:00Z',
      recipeId: 'kasuya-4-6',
      recipeName: '4:6 Method',
      recipeCreator: 'Tetsu Kasuya',
      coffeeProfileName: 'Worka',
      coffeeBrand: 'Solstice',
      origin: 'Ethiopia',
      processing: 'Washed',
      roast: 'Light',
      doseGrams: 20,
      waterGrams: 300,
      ratio: 15,
      waterTempC: 93,
      grindSize: 'Medium-coarse',
      grinderBrand: 'Comandante',
      grinderSetting: '29',
      totalBrewTimeSec: 205,
      actualDrawdownSec: 28,
      rating: 4,
      tasteFeedback: ['Sweet'],
      flavourNotes: 'Honey',
      personalNotes: '',
      nextTimeAdjustment: '',
    },
  ];

  const stats = computeJournalAnalytics(logs, ref);
  assert.equal(stats.totalBrews, 2);
  assert.equal(stats.averageRating, 4.5);
  assert.equal(stats.currentStreakDays, 2);
  assert.equal(stats.favouriteRecipeName, '4:6 Method');

  const csv = exportJournalToCsv(logs);
  assert.ok(csv.includes('4:6 Method'));
  assert.ok(csv.includes('"Peach, jasmine"'));
});

test('Brew Coach generates tailored offline recommendations & conservative advice', () => {
  const rec = generateBrewCoachRecommendation({
    origin: 'Ethiopia',
    processing: 'Washed',
    roast: 'Light',
    currentGrind: 'Medium-fine',
    coffeeDoseGrams: 15,
    desiredFlavours: ['Clean', 'Floral'],
    recentLogs: [],
    availableRecipes: SEED_RECIPES,
  });

  assert.ok(rec.waterTempC >= 95);
  assert.equal(rec.waterGrams, calculateWaterFromDoseAndRatio(15, rec.ratio));
  assert.ok(rec.rationale.length > 0);

  const advice = getConservativeAdjustmentAdvice(['Too sour']);
  assert.ok(advice.primaryChange.toLowerCase().includes('one variable'));
  assert.equal(formatTimeMMSS(185), '03:05');
});
