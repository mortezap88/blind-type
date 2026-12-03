import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyKeystrokeToTelemetry,
  calculateDrillMetrics,
  computeKeyConfidence,
  computeTransitionConfidence,
  evaluateCurriculumState,
  fromStorageKey,
  makeTransitionId,
  mergeKeyRecords,
  mergeTransitionRecords,
  rankVerificationTransitions,
  rankWeakKeys,
  rankWeakTransitions,
  recordSpecialKeyPress,
  requiresShift,
  toStorageKey,
} from './typingMetrics';
import type { KeyRecord, KeystrokeEvent, TransitionRecord } from '../types/typing';

test('storage key encoding safely round-trips punctuation, brackets, Enter, and space', () => {
  for (const ch of [' ', '.', ',', ';', "'", '-', '=', '`', '[', ']', '\\', '\n', '0', '9', 'a', 'y', 'p']) {
    const encoded = toStorageKey(ch);
    assert.match(encoded, /^[a-zA-Z0-9_]+$/);
    assert.equal(fromStorageKey(encoded), ch === '\n' ? 'ENTER' : ch);
  }
});

test('applyKeystrokeToTelemetry updates separate key and transition records with confusion map', () => {
  let keys: Record<string, KeyRecord> = {};
  let transitions: Record<string, TransitionRecord> = {};

  // Correct 'p' after ' '
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'p',
      actual: 'p',
      prevExpected: ' ',
      correct: true,
      latencyMs: 120,
      timestamp: 1000,
    },
  ));

  // Miss 'y' after 'p' by hitting 'u'
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'y',
      actual: 'u',
      prevExpected: 'p',
      correct: false,
      latencyMs: 310,
      timestamp: 1310,
    },
  ));

  // Correct 'y' after 'p'
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'y',
      actual: 'y',
      prevExpected: 'p',
      correct: true,
      latencyMs: 420,
      timestamp: 1730,
    },
  ));

  assert.equal(keys.p.hits, 1);
  assert.equal(keys.p.misses, 0);
  assert.equal(keys.y.hits, 1);
  assert.equal(keys.y.misses, 1);
  assert.equal(keys.y.confusedWith.u, 1);

  const pyId = makeTransitionId('p', 'y');
  assert.equal(transitions[pyId].hits, 1);
  assert.equal(transitions[pyId].misses, 1);
  assert.equal(transitions[pyId].biomechanics, 'same-hand');
});

test('SHIFT accuracy is tracked automatically on shifted uppercase and symbol presses', () => {
  assert.equal(requiresShift('A'), true);
  assert.equal(requiresShift('?'), true);
  assert.equal(requiresShift('a'), false);

  let keys: Record<string, KeyRecord> = {};
  let transitions: Record<string, TransitionRecord> = {};

  // Forgot Shift when typing uppercase 'P'
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'P',
      actual: 'p',
      prevExpected: null,
      correct: false,
      latencyMs: 240,
      timestamp: 1000,
    },
  ));

  // Correctly held Shift for uppercase 'P'
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'P',
      actual: 'P',
      prevExpected: null,
      correct: true,
      latencyMs: 210,
      timestamp: 1210,
    },
  ));

  assert.equal(keys.SHIFT.misses, 1);
  assert.equal(keys.SHIFT.hits, 1);
  assert.equal(keys.SHIFT_L.misses, 1);
});

test('recordSpecialKeyPress stores Backspace, Delete, Alt, Ctrl, Numpad, Arrows, and Function keys independently while lettersOnly skips them', () => {
  let keys: Record<string, KeyRecord> = {};
  keys = recordSpecialKeyPress(keys, 'BACKSPACE', false, 180, 1000);
  keys = recordSpecialKeyPress(keys, 'DELETE', true, 160, 1100);
  keys = recordSpecialKeyPress(keys, 'ALT_L', true, 140, 1200);
  keys = recordSpecialKeyPress(keys, 'CTRL_R', true, 130, 1300);
  keys = recordSpecialKeyPress(keys, 'NP_5', true, 125, 1350);
  keys = recordSpecialKeyPress(keys, 'ARROW_UP', true, 115, 1375);
  keys = recordSpecialKeyPress(keys, 'F4', true, 150, 1390);

  let transitions: Record<string, TransitionRecord> = {};
  ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
    keys,
    transitions,
    {
      expected: 'q',
      actual: 'w',
      prevExpected: null,
      correct: false,
      latencyMs: 260,
      timestamp: 1400,
    },
  ));

  assert.equal(keys.BACKSPACE.misses, 1);
  assert.equal(keys.DELETE.hits, 1);
  assert.equal(keys.ALT_L.hits, 1);
  assert.equal(keys.CTRL_R.hits, 1);
  assert.equal(keys.NP_5.hits, 1);
  assert.equal(keys.ARROW_UP.hits, 1);
  assert.equal(keys.F4.hits, 1);

  const lettersOnlyRanked = rankWeakKeys(keys, 5, true);
  assert.deepEqual(
    lettersOnlyRanked.map((r) => r.key),
    ['q'],
  );
  assert.ok(transitions !== undefined);
});

test('rankWeakKeys and rankWeakTransitions prioritize high-error and slow targets', () => {
  let keys: Record<string, KeyRecord> = {};
  let transitions: Record<string, TransitionRecord> = {};

  const events: KeystrokeEvent[] = [
    { expected: 'a', actual: 'a', prevExpected: null, correct: true, latencyMs: 110, timestamp: 100 },
    { expected: 's', actual: 's', prevExpected: 'a', correct: true, latencyMs: 115, timestamp: 215 },
    { expected: 'p', actual: 'p', prevExpected: 's', correct: true, latencyMs: 130, timestamp: 345 },
    { expected: 'y', actual: 'u', prevExpected: 'p', correct: false, latencyMs: 450, timestamp: 795 },
    { expected: 'y', actual: 't', prevExpected: 'p', correct: false, latencyMs: 480, timestamp: 1275 },
    { expected: 'y', actual: 'y', prevExpected: 'p', correct: true, latencyMs: 520, timestamp: 1795 },
  ];

  for (const ev of events) {
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      ev,
    ));
  }

  const weakKeys = rankWeakKeys(keys, 3);
  assert.equal(weakKeys[0].key, 'y');
  assert.ok(weakKeys[0].weaknessScore > weakKeys[1].weaknessScore);

  const weakTr = rankWeakTransitions(transitions, 3);
  assert.equal(weakTr[0].record.from, 'p');
  assert.equal(weakTr[0].record.to, 'y');
});

test('calculateDrillMetrics computes WPM, accuracy, and stumbled targets', () => {
  const events: KeystrokeEvent[] = [
    { expected: 'p', actual: 'p', prevExpected: null, correct: true, latencyMs: 100, timestamp: 100 },
    { expected: 'y', actual: 'u', prevExpected: 'p', correct: false, latencyMs: 300, timestamp: 400 },
    { expected: 'y', actual: 'y', prevExpected: 'p', correct: true, latencyMs: 200, timestamp: 600 },
    { expected: 'l', actual: 'l', prevExpected: 'y', correct: true, latencyMs: 120, timestamp: 720 },
    { expected: 'o', actual: 'o', prevExpected: 'l', correct: true, latencyMs: 110, timestamp: 830 },
    { expected: 'n', actual: 'n', prevExpected: 'o', correct: true, latencyMs: 110, timestamp: 940 },
  ];

  const metrics = calculateDrillMetrics(events, 6000, 5);
  assert.equal(metrics.errorCount, 1);
  assert.equal(metrics.accuracy, 83.3);
  assert.ok(metrics.wpm > 0);
  assert.deepEqual(metrics.stumbledKeys, ['y']);
  assert.deepEqual(metrics.stumbledTransitions, ['p→y']);
});

test('mergeKeyRecords and mergeTransitionRecords combine counts accurately', () => {
  const mergedKeys = mergeKeyRecords(
    {
      y: {
        key: 'y',
        hits: 5,
        misses: 2,
        totalLatencyMs: 1000,
        latencySamples: 5,
        confusedWith: { u: 2 },
        lastPracticedAt: 1000,
      },
    },
    {
      y: {
        key: 'y',
        hits: 3,
        misses: 1,
        totalLatencyMs: 600,
        latencySamples: 3,
        confusedWith: { u: 1, t: 1 },
        lastPracticedAt: 2000,
      },
    },
  );

  assert.equal(mergedKeys.y.hits, 8);
  assert.equal(mergedKeys.y.misses, 3);
  assert.equal(mergedKeys.y.confusedWith.u, 3);
  assert.equal(mergedKeys.y.confusedWith.t, 1);

  const tid = makeTransitionId('p', 'y');
  const mergedTr = mergeTransitionRecords(
    {
      [tid]: {
        id: tid,
        from: 'p',
        to: 'y',
        hits: 2,
        misses: 1,
        totalLatencyMs: 500,
        latencySamples: 2,
        biomechanics: 'same-hand',
        lastPracticedAt: 1000,
      },
    },
    {
      [tid]: {
        id: tid,
        from: 'p',
        to: 'y',
        hits: 4,
        misses: 2,
        totalLatencyMs: 900,
        latencySamples: 4,
        biomechanics: 'same-hand',
        lastPracticedAt: 3000,
      },
    },
  );

  assert.equal(mergedTr[tid].hits, 6);
  assert.equal(mergedTr[tid].misses, 3);
  assert.equal(mergedTr[tid].lastPracticedAt, 3000);
});

test('100% accuracy on small sample stays low-confidence and queues for spaced re-verification', () => {
  const now = 1_000_000;
  const tid = makeTransitionId('p', 'y');
  const fewClean: TransitionRecord = {
    id: tid,
    from: 'p',
    to: 'y',
    hits: 2,
    misses: 0,
    totalLatencyMs: 320,
    latencySamples: 2,
    biomechanics: 'same-hand',
    lastPracticedAt: now,
  };

  const conf = computeTransitionConfidence(fewClean, now);
  assert.ok(conf.confidence < 45, `Expected low confidence for 2/2, got ${conf.confidence}`);
  assert.equal(conf.status, 'unverified');
  assert.equal(conf.isDueForVerification, true);

  const ranked = rankVerificationTransitions({ [tid]: fewClean }, 6, now);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].record.from, 'p');
  assert.equal(ranked[0].record.to, 'y');

  const keyConf = computeKeyConfidence(
    {
      key: 'y',
      hits: 1,
      misses: 0,
      totalLatencyMs: 150,
      latencySamples: 1,
      confusedWith: {},
      lastPracticedAt: now,
    },
    now,
  );
  assert.equal(keyConf.status, 'unverified');
  assert.ok(keyConf.confidence < 45);
});

test('high-volume transition reaches verified status and becomes spot-check due after spaced interval', () => {
  const base = 1_000_000;
  const tid = makeTransitionId('p', 'y');
  const solid: TransitionRecord = {
    id: tid,
    from: 'p',
    to: 'y',
    hits: 22,
    misses: 0,
    totalLatencyMs: 3080,
    latencySamples: 22,
    biomechanics: 'same-hand',
    lastPracticedAt: base,
  };

  const freshConf = computeTransitionConfidence(solid, base + 5_000);
  assert.ok(freshConf.confidence >= 75, `Expected >=75% confidence, got ${freshConf.confidence}`);
  assert.equal(freshConf.status, 'verified');
  assert.equal(freshConf.isDueForVerification, false);

  const staleNow = base + 35 * 60_000;
  const staleConf = computeTransitionConfidence(solid, staleNow);
  assert.equal(staleConf.isDueForVerification, true);
  assert.ok(staleConf.confidence <= freshConf.confidence);

  const reverify = rankVerificationTransitions({ [tid]: solid }, 6, staleNow);
  assert.equal(reverify.length, 1);
  assert.equal(reverify[0].isDueForVerification, true);
});

test('evaluateCurriculumState stays in remediation with errors or low breadth, and transitions to perfection with slowestTransitions once mastery holds', () => {
  const now = 5_000_000;
  let keys: Record<string, KeyRecord> = {};
  let transitions: Record<string, TransitionRecord> = {};

  const missedWord = 'pylon';
  for (let i = 0; i < missedWord.length; i++) {
    const expected = missedWord[i];
    const prevExpected = i > 0 ? missedWord[i - 1] : null;
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      {
        expected,
        actual: expected === 'y' ? 'u' : expected,
        prevExpected,
        correct: expected !== 'y',
        latencyMs: 220,
        timestamp: now + i * 200,
      },
    ));
  }

  const remediation = evaluateCurriculumState(keys, transitions, 1, now + 2000);
  assert.equal(remediation.phase, 'remediation');
  assert.ok(remediation.remainingWeakKeyCount >= 1);

  // Build clean high-accuracy 16-key profile with 4 sessions and one noticeably slow transition (q -> z at 520ms)
  keys = {};
  transitions = {};
  const letters = 'abcdefghijklmnop'.split('');
  let ts = now;
  for (const ch of letters) {
    for (let rep = 0; rep < 15; rep++) {
      ts += 130;
      ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
        keys,
        transitions,
        {
          expected: ch,
          actual: ch,
          prevExpected: null,
          correct: true,
          latencyMs: 130,
          timestamp: ts,
        },
      ));
    }
  }
  for (let rep = 0; rep < 12; rep++) {
    ts += 140;
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      {
        expected: 'a',
        actual: 'a',
        prevExpected: 'b',
        correct: true,
        latencyMs: 135,
        timestamp: ts,
      },
    ));
    ts += 520;
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      {
        expected: 'd',
        actual: 'd',
        prevExpected: 'c',
        correct: true,
        latencyMs: 520,
        timestamp: ts,
      },
    ));
  }

  const perfection = evaluateCurriculumState(keys, transitions, 4, ts + 5000);
  assert.equal(perfection.phase, 'perfection');
  assert.ok(perfection.overallAccuracy >= 94);
  assert.equal(perfection.slowestTransitions[0].record.from, 'c');
  assert.equal(perfection.slowestTransitions[0].record.to, 'd');
});

test('applyKeystrokeToTelemetry captures first-key acquisition latency measured from Start button', () => {
  const { keyRecords } = applyKeystrokeToTelemetry(
    {},
    {},
    {
      expected: 'z',
      actual: 'z',
      prevExpected: null,
      correct: true,
      latencyMs: 640,
      timestamp: 2000,
    },
  );
  assert.equal(keyRecords.z.hits, 1);
  assert.equal(keyRecords.z.latencySamples, 1);
  assert.equal(keyRecords.z.totalLatencyMs, 640);
});

