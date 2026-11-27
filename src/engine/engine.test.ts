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
import {
  computeStepPourMetrics,
  dampValue,
  easePourFlow,
  getBrewTimerPhase,
  isSetupOrRinseStep,
  stepRequiresTimer,
} from './pourAnimation';
import { generateBrewCoachRecommendation } from './brewCoach';
import {
  buildCollectionSummaries,
  getCollectionById,
  getCollectionsForRecipe,
  getRecipesForCollection,
  isRecipeCollectionId,
  RECIPE_COLLECTIONS,
} from './collections';
import { SEED_RECIPES } from '../data/seedRecipes';
import type { BrewSessionLog, BrewStep, Recipe } from '../types';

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

test('all seeded recipes including Barista & Brewers Cup champion recipes pass validation and water-sum integrity', () => {
  assert.ok(SEED_RECIPES.length >= 12, `Expected >= 12 seed recipes, got ${SEED_RECIPES.length}`);
  const championRecipes = SEED_RECIPES.filter((r) => r.categories.includes('Champion'));
  assert.ok(championRecipes.length >= 8, `Expected >= 8 champion recipes, got ${championRecipes.length}`);

  for (const recipe of SEED_RECIPES) {
    const validation = validateRecipeDraft({
      name: recipe.name,
      coffeeDoseGrams: recipe.coffeeDoseGrams,
      totalWaterGrams: recipe.totalWaterGrams,
      waterTempC: recipe.waterTempC,
      steps: recipe.steps,
    });
    assert.equal(
      validation.valid,
      true,
      `Recipe "${recipe.name}" failed validation: ${validation.errors.join('; ')}`
    );

    let running = 0;
    for (const step of recipe.steps) {
      running += step.waterToAddGrams;
      assert.equal(
        step.cumulativeTargetGrams,
        running,
        `Recipe "${recipe.name}" step "${step.title}" cumulative mismatch`
      );
    }
    assert.equal(running, recipe.totalWaterGrams, `Recipe "${recipe.name}" total water mismatch`);
  }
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

  // Initially on prepare/rinse step: timer must stay 00:00 and liveWaterMl = 0 even as wall clock moves
  const initialSnap = engine.getSnapshot();
  assert.equal(initialSnap.isPreparingStep, true);
  assert.equal(initialSnap.timerPhase, 'rinse');
  assert.equal(initialSnap.elapsedMs, 0);
  assert.equal(initialSnap.liveWaterMl, 0);

  // Calling start() directly during rinse/prepare must explicitly refuse activation and keep step 0
  const blockedStart = engine.start();
  assert.equal(blockedStart.currentStepIndex, 0);
  assert.equal(blockedStart.status, 'idle');
  assert.equal(blockedStart.isCountdownActive, false);
  assert.equal(blockedStart.elapsedMs, 0);

  fakeClock += 20_000;
  const stillPrepSnap = engine.sync();
  assert.equal(stillPrepSnap.elapsedMs, 0);
  assert.equal(stillPrepSnap.liveWaterMl, 0);

  // Manually advancing out of rinse/prepare enters Step 1 (Spiral bloom, 40ml, phase 'pour') and starts timer at 00:00
  const startedPour = engine.nextStep();
  assert.equal(startedPour.isPreparingStep, false);
  assert.equal(startedPour.timerPhase, 'pour');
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

test('BrewTimerEngine explicitly blocks activation during rinse/setup phases and only initiates on pour/wait steps via manual progression', () => {
  let fakeClock = 50_000;
  const countdownTicks: number[] = [];

  const stepsWithRinseAndSetup: BrewStep[] = [
    {
      id: 'rinse-1',
      order: 1,
      type: 'rinse',
      title: 'Rinse filter paper',
      instruction: 'Pre-wet paper filter and warm carafe.',
      startTimeSec: 0,
      durationSec: 15, // Non-zero duration must still NEVER activate countdown
      waterToAddGrams: 0,
      cumulativeTargetGrams: 0,
    },
    {
      id: 'setup-2',
      order: 2,
      type: 'setup',
      title: 'Add coffee grounds & tare',
      instruction: 'Dose 15g coffee, level the bed, and tare scale.',
      startTimeSec: 0,
      durationSec: 10, // Non-zero duration must still NEVER activate countdown
      waterToAddGrams: 0,
      cumulativeTargetGrams: 0,
    },
    {
      id: 'pour-3',
      order: 3,
      type: 'pour',
      title: 'Bloom pour',
      instruction: 'Pour 45g evenly to saturate coffee bed.',
      startTimeSec: 0,
      durationSec: 10,
      pourDurationSec: 10,
      waterToAddGrams: 45,
      cumulativeTargetGrams: 45,
    },
    {
      id: 'wait-4',
      order: 4,
      type: 'wait',
      title: 'Bloom wait',
      instruction: 'Wait while coffee degasses.',
      startTimeSec: 10,
      durationSec: 30,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 45,
    },
  ];

  // Verify explicit phase classifier directly
  assert.equal(getBrewTimerPhase(stepsWithRinseAndSetup[0]), 'rinse');
  assert.equal(isSetupOrRinseStep(stepsWithRinseAndSetup[0]), true);
  assert.equal(stepRequiresTimer(stepsWithRinseAndSetup[0]), false);
  assert.equal(getBrewTimerPhase(stepsWithRinseAndSetup[1]), 'setup');
  assert.equal(isSetupOrRinseStep(stepsWithRinseAndSetup[1]), true);
  assert.equal(stepRequiresTimer(stepsWithRinseAndSetup[1]), false);
  assert.equal(getBrewTimerPhase(stepsWithRinseAndSetup[2]), 'pour');
  assert.equal(stepRequiresTimer(stepsWithRinseAndSetup[2]), true);
  assert.equal(getBrewTimerPhase(stepsWithRinseAndSetup[3]), 'wait');
  assert.equal(stepRequiresTimer(stepsWithRinseAndSetup[3]), true);

  const engine = new BrewTimerEngine({
    recipeId: 'custom-rinse-setup',
    steps: stepsWithRinseAndSetup,
    guidedMode: 'auto',
    now: () => fakeClock,
    onCountdownTick: (sec) => countdownTicks.push(sec),
  });

  // Phase 1 (rinse): idle at 00:00, start() explicitly refused, no countdown active
  assert.equal(engine.canActivateTimer(), false);
  const rinseSnap = engine.start();
  assert.equal(rinseSnap.currentStepIndex, 0);
  assert.equal(rinseSnap.timerPhase, 'rinse');
  assert.equal(rinseSnap.status, 'idle');
  assert.equal(rinseSnap.isPreparingStep, true);
  assert.equal(rinseSnap.isTimedStep, false);
  assert.equal(rinseSnap.isCountdownActive, false);
  assert.equal(rinseSnap.elapsedMs, 0);
  assert.equal(rinseSnap.stepRemainingMs, 0);

  // Advance clock 13 seconds during rinse (would be in 3..1s countdown window if active)
  fakeClock += 13_000;
  const rinseAfterWait = engine.sync();
  assert.equal(rinseAfterWait.elapsedMs, 0);
  assert.equal(rinseAfterWait.stepRemainingMs, 0);
  assert.equal(rinseAfterWait.isCountdownActive, false);
  assert.deepEqual(countdownTicks, []);

  // Manual progression rinse -> setup: timer STILL blocked even if start() is called
  const setupSnap = engine.nextStep();
  assert.equal(setupSnap.currentStepIndex, 1);
  assert.equal(setupSnap.timerPhase, 'setup');
  assert.equal(setupSnap.status, 'idle');
  assert.equal(setupSnap.isPreparingStep, true);
  assert.equal(setupSnap.isCountdownActive, false);
  assert.equal(setupSnap.elapsedMs, 0);
  assert.equal(setupSnap.stepRemainingMs, 0);

  const blockedSetupStart = engine.start();
  assert.equal(blockedSetupStart.currentStepIndex, 1);
  assert.equal(blockedSetupStart.status, 'idle');

  fakeClock += 8_000;
  const setupAfterWait = engine.sync();
  assert.equal(setupAfterWait.elapsedMs, 0);
  assert.equal(setupAfterWait.stepRemainingMs, 0);
  assert.deepEqual(countdownTicks, []);

  // Manual progression setup -> pour: timer initiates cleanly at 00:00 and activates countdown!
  const pourSnap = engine.nextStep();
  assert.equal(pourSnap.currentStepIndex, 2);
  assert.equal(pourSnap.timerPhase, 'pour');
  assert.equal(pourSnap.status, 'running');
  assert.equal(pourSnap.isPreparingStep, false);
  assert.equal(pourSnap.isTimedStep, true);
  assert.equal(pourSnap.isCountdownActive, true);
  assert.equal(pourSnap.elapsedMs, 0);
  assert.equal(pourSnap.stepRemainingMs, 10_000);

  // Advance 8s into 10s pour: 2s left -> triggers countdown tick
  fakeClock += 8_000;
  const pourNearEnd = engine.sync();
  assert.equal(pourNearEnd.elapsedMs, 8_000);
  assert.equal(pourNearEnd.stepRemainingMs, 2_000);
  assert.deepEqual(countdownTicks, [2]);

  // Advance 3s more (total 11s): auto-advances into 'wait' step and keeps timer + countdown active
  fakeClock += 3_000;
  const waitSnap = engine.sync();
  assert.equal(waitSnap.currentStepIndex, 3);
  assert.equal(waitSnap.timerPhase, 'wait');
  assert.equal(waitSnap.status, 'running');
  assert.equal(waitSnap.isTimedStep, true);
  assert.equal(waitSnap.isCountdownActive, true);
  assert.equal(waitSnap.elapsedMs, 11_000);
  assert.equal(waitSnap.stepRemainingMs, 29_000);
  assert.equal(waitSnap.liveWaterMl, 45);
});

test('BrewTimerEngine fires step transition and wait-step-zero callbacks cleanly for haptic pulses', () => {
  let fakeClock = 100_000;
  const stepChanges: string[] = [];
  const waitZeroEvents: string[] = [];

  const steps: BrewStep[] = [
    {
      id: 'rinse-1',
      order: 1,
      type: 'rinse',
      title: 'Rinse paper',
      instruction: 'Rinse filter.',
      startTimeSec: 0,
      durationSec: 0,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 0,
    },
    {
      id: 'pour-2',
      order: 2,
      type: 'pour',
      title: 'Bloom pour',
      instruction: 'Pour 45g.',
      startTimeSec: 0,
      durationSec: 10,
      pourDurationSec: 10,
      waterToAddGrams: 45,
      cumulativeTargetGrams: 45,
    },
    {
      id: 'wait-3',
      order: 3,
      type: 'wait',
      title: 'Bloom wait',
      instruction: 'Wait 20s.',
      startTimeSec: 10,
      durationSec: 20,
      waterToAddGrams: 0,
      cumulativeTargetGrams: 45,
    },
  ];

  const engine = new BrewTimerEngine({
    recipeId: 'haptic-test',
    steps,
    guidedMode: 'timeline',
    now: () => fakeClock,
    onStepChange: (_idx, step) => stepChanges.push(step.id),
    onWaitStepZero: (_idx, step) => waitZeroEvents.push(step.id),
  });

  // Step 0 (rinse) -> Step 1 (pour) triggers step change callback
  engine.nextStep();
  assert.deepEqual(stepChanges, ['pour-2']);

  // Reaching zero on a 'pour' step must NOT fire onWaitStepZero
  fakeClock += 11_000;
  engine.sync();
  assert.deepEqual(waitZeroEvents, []);

  // Transition to 'wait' step fires step change callback
  engine.nextStep();
  assert.deepEqual(stepChanges, ['pour-2', 'wait-3']);

  // Midway through 20s wait: still no zero callback
  fakeClock += 15_000;
  engine.sync();
  assert.deepEqual(waitZeroEvents, []);

  // Wait step reaches zero (20s elapsed in wait step): fires onWaitStepZero exactly once
  fakeClock += 5_000;
  engine.sync();
  fakeClock += 2_000;
  engine.sync(); // Repeated sync must NOT duplicate haptic pulse
  assert.deepEqual(waitZeroEvents, ['wait-3']);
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

test('curated Collections categorize recipes by profile with full seed coverage and dynamic custom matching', () => {
  assert.equal(RECIPE_COLLECTIONS.length, 4);
  assert.equal(isRecipeCollectionId('fruit-forward'), true);
  assert.equal(isRecipeCollectionId('classic-balanced'), true);
  assert.equal(isRecipeCollectionId('barista-championship'), true);
  assert.equal(isRecipeCollectionId('floral-clarity'), true);
  assert.equal(isRecipeCollectionId('unknown-collection'), false);

  const fruitForward = getRecipesForCollection(SEED_RECIPES, 'fruit-forward');
  assert.equal(fruitForward.length, 5);
  assert.ok(fruitForward.every((r) => r.flavourProfile.includes('Fruity')));

  const classicBalanced = getRecipesForCollection(SEED_RECIPES, 'classic-balanced');
  assert.equal(classicBalanced.length, 4);
  assert.ok(classicBalanced.some((r) => r.id === 'hario-classic-v60'));
  assert.ok(classicBalanced.some((r) => r.id === 'rao-classic-v60'));

  const champions = getRecipesForCollection(SEED_RECIPES, 'barista-championship');
  assert.equal(champions.length, 9);
  assert.ok(champions.every((r) => r.categories.includes('Champion')));

  const floral = getRecipesForCollection(SEED_RECIPES, 'floral-clarity');
  assert.equal(floral.length, 5);
  assert.ok(floral.every((r) => r.flavourProfile.includes('Floral')));

  // Every seeded recipe belongs to at least one curated collection
  for (const recipe of SEED_RECIPES) {
    const matched = getCollectionsForRecipe(recipe);
    assert.ok(
      matched.length >= 1,
      `Recipe "${recipe.name}" is not included in any collection`
    );
  }

  // Summaries report accurate counts, average brew times, and preview creators
  const summaries = buildCollectionSummaries(SEED_RECIPES);
  assert.equal(summaries.length, 4);
  const fruitSummary = summaries.find((s) => s.collection.id === 'fruit-forward')!;
  assert.equal(fruitSummary.recipeCount, 5);
  assert.ok(fruitSummary.avgBrewTimeSec > 100);
  assert.ok(fruitSummary.previewCreators.length >= 2);
  assert.equal(getCollectionById('fruit-forward')?.title, 'Fruit-Forward');

  // User-created custom recipe with Fruity + Balanced profile automatically joins both collections
  const customRecipe: Recipe = {
    ...SEED_RECIPES[0],
    id: 'user-custom-1',
    name: 'My Juicy Ethiopian Pour',
    creator: 'You',
    provenance: 'user-created',
    categories: ['Multi-pour'],
    flavourProfile: ['Fruity', 'Balanced'],
  };
  const customCollections = getCollectionsForRecipe(customRecipe).map((c) => c.id);
  assert.deepEqual(customCollections, ['fruit-forward', 'classic-balanced']);
});

