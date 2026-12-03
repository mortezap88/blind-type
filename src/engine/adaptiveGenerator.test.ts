import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_BATCH_SIZE,
  buildPseudowordWithPattern,
  generateAdaptiveDrill,
  generateCurriculumBatch,
  pickExceptionalTargetKeys,
  sanitizeDrillText,
} from './adaptiveGenerator';
import {
  formatPromptPreview,
  injectExceptionalKeyIntoText,
  parseDrillSteps,
} from './drillTokens';
import { LAPTOP_KEYBOARD_ROWS } from './keyboardLayout';
import {
  applyKeystrokeToTelemetry,
  makeTransitionId,
  recordSpecialKeyPress,
} from './typingMetrics';
import type { KeyRecord, TransitionRecord } from '../types/typing';

test('generateAdaptiveDrill injects weak transitions such as p->y into sentence-like text', () => {
  let keyRecords: Record<string, KeyRecord> = {};
  let transitionRecords: Record<string, TransitionRecord> = {};

  for (let i = 0; i < 6; i++) {
    ({ keyRecords, transitionRecords } = applyKeystrokeToTelemetry(
      keyRecords,
      transitionRecords,
      {
        expected: 'y',
        actual: 'u',
        prevExpected: 'p',
        correct: false,
        latencyMs: 380,
        timestamp: 1000 + i * 200,
      },
    ));
  }

  // Passive weak modifier keys must NOT displace normal letters in default adaptive drills
  keyRecords = recordSpecialKeyPress(keyRecords, 'BACKSPACE', false, 200, 2000);
  keyRecords = recordSpecialKeyPress(keyRecords, 'BACKSPACE', false, 200, 2200);

  const drill = generateAdaptiveDrill({
    keyRecords,
    transitionRecords,
    mode: 'adaptive',
    length: 'medium',
    includePunctuation: false,
    seed: 42,
  });

  assert.ok(drill.text.length >= 40);
  assert.ok(drill.text.includes('py'), `Expected drill "${drill.text}" to include "py"`);
  assert.ok(drill.targetTransitions.some((t) => t.includes('p → y')));
  assert.equal(/[0-9\[\]\\=`]/.test(drill.text), false);

  const words = drill.text.split(' ');
  for (let i = 1; i < words.length; i++) {
    assert.notEqual(words[i], words[i - 1], `Unexpected consecutive duplicate "${words[i]}"`);
  }
});

test('generateAdaptiveDrill supports forced Shift, Enter, and Numbers & Symbols without dropping sentence prose', () => {
  const shiftDrill = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords: {},
    mode: 'adaptive',
    length: 'short',
    includePunctuation: true,
    forcedTargetKeys: ['SHIFT'],
    seed: 12,
  });
  assert.ok(/[A-Z].*[A-Z]/.test(shiftDrill.text), 'Expected multiple capitalized words for Shift drill');

  const enterDrill = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords: {},
    mode: 'adaptive',
    length: 'medium',
    includePunctuation: false,
    forcedTargetKeys: ['ENTER'],
    seed: 17,
  });
  assert.ok(enterDrill.text.includes('\n'), 'Expected multi-line drill for Enter calibration');

  const numbersDrill = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords: {},
    mode: 'adaptive',
    length: 'long',
    includePunctuation: true,
    includeNumbersSymbols: true,
    seed: 33,
  });
  assert.ok(/[0-9\-=\[\]]/.test(numbersDrill.text), 'Expected woven digits/symbols when enabled');
  assert.ok(/[a-zA-Z]{3,}/.test(numbersDrill.text), 'Normal prose words must remain present');
});

test('generateAdaptiveDrill supports forced exotic transitions via pseudoword synthesis', () => {
  const drill = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords: {},
    mode: 'transitions',
    length: 'short',
    includePunctuation: true,
    forcedTargetKeys: ['q', 'z'],
    forcedTargetTransitions: [{ from: 'q', to: 'z' }],
    seed: 99,
  });

  assert.ok(drill.text.includes('qz'), `Expected synthetic drill "${drill.text}" to include "qz"`);
  assert.ok(drill.text.endsWith('.'));
});

test('sanitizeDrillText preserves valid newlines and normalizes smart punctuation', () => {
  const cleaned = sanitizeDrillText('“Hello—world”…   test\nnext\t123!');
  assert.equal(cleaned, '"Hello-world"... test\nnext 123!');
});

test('buildPseudowordWithPattern embeds target bigram cleanly', () => {
  let s = 7;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const word = buildPseudowordWithPattern('py', rng);
  assert.ok(word.includes('py'));
  assert.match(word, /^[a-z]+$/);
});

test('generateAdaptiveDrill re-tests previously-correct low-confidence transitions via verifyTransitions', () => {
  const tid = makeTransitionId('p', 'y');
  const transitionRecords: Record<string, TransitionRecord> = {
    [tid]: {
      id: tid,
      from: 'p',
      to: 'y',
      hits: 2,
      misses: 0,
      totalLatencyMs: 300,
      latencySamples: 2,
      biomechanics: 'same-hand',
      lastPracticedAt: Date.now() - 120_000,
    },
  };

  const drill = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords,
    mode: 'adaptive',
    length: 'medium',
    includePunctuation: false,
    includeExceptionalKeys: false,
    seed: 21,
  });

  assert.ok(drill.text.includes('py'), `Expected re-verification drill "${drill.text}" to include "py"`);
  assert.ok(drill.targetTransitions.some((t) => t.includes('p → y')));
});

test('parseDrillSteps and injectExceptionalKeyIntoText support Tab and Caps Lock checkpoints inside sentences', () => {
  const baseSentence = 'a crispy yak quietly hops past the pylon';
  const withTab = injectExceptionalKeyIntoText(baseSentence, 'TAB', 1);
  assert.ok(withTab.includes('⟨TAB⟩'));
  assert.ok(formatPromptPreview(withTab).includes('[Tab]'));

  const tabSteps = parseDrillSteps(withTab);
  assert.ok(tabSteps.some((s) => s.expectedKey === 'TAB' && s.isSpecialToken));

  const withCaps = injectExceptionalKeyIntoText(baseSentence, 'CAPS', 1);
  const capsSteps = parseDrillSteps(withCaps);
  const capsMarkers = capsSteps.filter((s) => s.expectedKey === 'CAPS');
  assert.equal(capsMarkers.length, 2, 'Caps Lock should wrap one uppercase word cleanly so Caps toggles back off');

  const untested = pickExceptionalTargetKeys({}, undefined, 1);
  assert.equal(untested[0], 'TAB');

  const adaptiveWithTab = generateAdaptiveDrill({
    keyRecords: {},
    transitionRecords: {},
    mode: 'adaptive',
    length: 'medium',
    includePunctuation: true,
    seed: 5,
  });
  assert.ok(adaptiveWithTab.text.includes('⟨TAB⟩'));
});

test('LAPTOP_KEYBOARD_ROWS omits numpad keys while preserving Arrow Right on bottom row', () => {
  const allKeys = LAPTOP_KEYBOARD_ROWS.flatMap((row) =>
    row.mainKeys.flatMap((k) => (k.stackedWith ? [k.key, k.stackedWith.key] : [k.key])),
  );
  assert.equal(allKeys.includes('NUM_LOCK'), false);
  assert.equal(allKeys.includes('NP_0'), false);
  assert.equal(allKeys.includes('NP_ENTER'), false);
  assert.equal(allKeys.includes('ARROW_RIGHT'), true);
  assert.equal(allKeys.includes('ARROW_LEFT'), true);
  assert.equal(allKeys.includes('ARROW_UP'), true);
  assert.equal(allKeys.includes('ARROW_DOWN'), true);
});

test('generateCurriculumBatch creates 10 unique drills for remediation and shifts to slowest-pair speed polish in perfection', () => {
  let keys: Record<string, KeyRecord> = {};
  let transitions: Record<string, TransitionRecord> = {};

  for (let i = 0; i < 4; i++) {
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      {
        expected: 'y',
        actual: 'u',
        prevExpected: 'p',
        correct: false,
        latencyMs: 390,
        timestamp: 1000 + i * 200,
      },
    ));
  }

  const remediationBatch = generateCurriculumBatch({
    keyRecords: keys,
    transitionRecords: transitions,
    sessionsCount: 1,
    mode: 'adaptive',
    length: 'short',
    includePunctuation: true,
    seed: 77,
  });

  assert.equal(remediationBatch.phase, 'remediation');
  assert.equal(remediationBatch.prompts.length, CURRICULUM_BATCH_SIZE);
  assert.equal(new Set(remediationBatch.prompts.map((p) => p.id)).size, 10);
  assert.equal(new Set(remediationBatch.prompts.map((p) => p.text)).size, 10);
  assert.ok(remediationBatch.prompts[0].text.toLowerCase().includes('py'));
  assert.ok(
    remediationBatch.prompts.some((p) => p.text.includes('⟨TAB⟩')),
    'Expected inline exceptional checkpoint inside the 10-drill remediation batch',
  );
  assert.ok(
    remediationBatch.prompts.some((p) => /[0-9\-=\[\]]/.test(p.text)),
    'Expected numbers/symbols automatically woven into test items in the 10-drill batch',
  );
  assert.ok(
    remediationBatch.prompts.some((p) => /[A-Z]/.test(p.text) && /[.,;]/.test(p.text)),
    'Expected punctuation and capitalization automatically included in the 10-drill batch',
  );

  // Now simulate clean broad mastery where x -> j is slowest at 560ms
  keys = {};
  transitions = {};
  let ts = 10_000;
  for (const ch of 'abcdefghijklmnopqr'.split('')) {
    for (let rep = 0; rep < 12; rep++) {
      ts += 120;
      ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
        keys,
        transitions,
        {
          expected: ch,
          actual: ch,
          prevExpected: null,
          correct: true,
          latencyMs: 120,
          timestamp: ts,
        },
      ));
    }
  }
  for (let rep = 0; rep < 10; rep++) {
    ts += 560;
    ({ keyRecords: keys, transitionRecords: transitions } = applyKeystrokeToTelemetry(
      keys,
      transitions,
      {
        expected: 'j',
        actual: 'j',
        prevExpected: 'x',
        correct: true,
        latencyMs: 560,
        timestamp: ts,
      },
    ));
  }

  const perfectionBatch = generateCurriculumBatch({
    keyRecords: keys,
    transitionRecords: transitions,
    sessionsCount: 5,
    mode: 'adaptive',
    length: 'medium',
    includePunctuation: false,
    seed: 101,
  });

  assert.equal(perfectionBatch.phase, 'perfection');
  assert.equal(perfectionBatch.prompts.length, 10);
  assert.ok(
    perfectionBatch.prompts[0].text.includes('xj'),
    `Expected perfection drill 1 ("${perfectionBatch.prompts[0].text}") to target slowest pair xj`,
  );
});

