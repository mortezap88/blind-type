import { KEY_META_MAP, classifyTransition } from './keyboardLayout';
import type {
  ConfidenceProfile,
  CurriculumAssessment,
  CurriculumPhase,
  DrillSessionRecord,
  KeyRecord,
  KeystrokeEvent,
  MasteryStatus,
  RankedWeakKey,
  RankedWeakTransition,
  TransitionRecord,
} from '../types/typing';

const MAX_LATENCY_MS = 2500;
const BASELINE_LATENCY_MS = 150;

export const CONTROL_KEYS = new Set([
  'SHIFT',
  'SHIFT_L',
  'SHIFT_R',
  'BACKSPACE',
  'DELETE',
  'TAB',
  'ENTER',
  'CAPS',
  'ALT',
  'ALT_L',
  'ALT_R',
  'CTRL',
  'CTRL_L',
  'CTRL_R',
  'ESC',
  'FN',
  'FN_LOCK',
  'WIN',
  'PRT_SC',
  'NUM_LOCK',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'ARROW_UP',
  'ARROW_DOWN',
  'ARROW_LEFT',
  'ARROW_RIGHT',
  'NP_0',
  'NP_1',
  'NP_2',
  'NP_3',
  'NP_4',
  'NP_5',
  'NP_6',
  'NP_7',
  'NP_8',
  'NP_9',
  'NP_DOT',
  'NP_ENTER',
  'NP_ADD',
  'NP_SUB',
  'NP_MUL',
  'NP_DIV',
  'NP_BACK',
]);

const SPECIAL_KEY_TO_STORAGE: Record<string, string> = {
  ' ': 'SPACE',
  '\n': 'ENTER',
  '\t': 'TAB',
  '.': 'PERIOD',
  ',': 'COMMA',
  ';': 'SEMICOLON',
  ':': 'COLON',
  "'": 'APOS',
  '"': 'QUOTE',
  '-': 'HYPHEN',
  '=': 'EQUALS',
  '`': 'BACKTICK',
  '[': 'LBRACKET',
  ']': 'RBRACKET',
  '\\': 'BACKSLASH',
  '/': 'SLASH',
  '?': 'QUESTION',
  '!': 'EXCLAIM',
  '~': 'TILDE',
  '@': 'AT',
  '#': 'HASH',
  '$': 'DOLLAR',
  '%': 'PERCENT',
  '^': 'CARET',
  '&': 'AMP',
  '*': 'STAR',
  '(': 'LPAREN',
  ')': 'RPAREN',
  '_': 'UNDERSCORE',
  '+': 'PLUS',
  '{': 'LBRACE',
  '}': 'RBRACE',
  '|': 'PIPE',
  '<': 'LT',
  '>': 'GT',
};

const STORAGE_TO_SPECIAL_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(SPECIAL_KEY_TO_STORAGE).map(([k, v]) => [v, k]),
);

const CONTROL_DISPLAY_LABELS: Record<string, string> = {
  SHIFT: 'Shift',
  SHIFT_L: 'Left Shift',
  SHIFT_R: 'Right Shift',
  BACKSPACE: 'Backspace',
  DELETE: 'Del',
  TAB: 'Tab',
  ENTER: 'Enter',
  CAPS: 'Caps Lock',
  ALT: 'Alt',
  ALT_L: 'Left Alt',
  ALT_R: 'Right Alt',
  CTRL: 'Ctrl',
  CTRL_L: 'Left Ctrl',
  CTRL_R: 'Right Ctrl',
  ESC: 'Esc',
  FN: 'Fn',
  FN_LOCK: 'Fn Lock',
  WIN: 'Win',
  PRT_SC: 'Ins / PrtSc',
  NUM_LOCK: 'Num Lock',
  ARROW_UP: 'Arrow Up (▲)',
  ARROW_DOWN: 'Arrow Down (▼)',
  ARROW_LEFT: 'Arrow Left (◄)',
  ARROW_RIGHT: 'Arrow Right (►)',
  NP_0: 'Numpad 0 (Ins)',
  NP_1: 'Numpad 1 (End)',
  NP_2: 'Numpad 2 (↓)',
  NP_3: 'Numpad 3 (PgDn)',
  NP_4: 'Numpad 4 (←)',
  NP_5: 'Numpad 5',
  NP_6: 'Numpad 6 (→)',
  NP_7: 'Numpad 7 (Home)',
  NP_8: 'Numpad 8 (↑)',
  NP_9: 'Numpad 9 (PgUp)',
  NP_DOT: 'Numpad . (Del)',
  NP_ENTER: 'Numpad Enter',
  NP_ADD: 'Numpad +',
  NP_SUB: 'Numpad -',
  NP_MUL: 'Numpad *',
  NP_DIV: 'Numpad /',
  NP_BACK: 'Numpad ←',
};

const SHIFTED_SYMBOLS = new Set('~!@#$%^&*()_+{}|:"<>?'.split(''));

export function requiresShift(char: string): boolean {
  if (char.length !== 1) return false;
  if (char >= 'A' && char <= 'Z') return true;
  return SHIFTED_SYMBOLS.has(char);
}

export function normalizeKey(char: string): string {
  if (CONTROL_KEYS.has(char)) return char;
  if (char === '\n') return 'ENTER';
  if (char === '\t') return 'TAB';
  if (char.length !== 1) return char.slice(0, 1).toLowerCase();
  if (char >= 'A' && char <= 'Z') return char.toLowerCase();
  return char;
}

export function toStorageKey(char: string): string {
  if (CONTROL_KEYS.has(char)) return char;
  if (char === '\n') return 'ENTER';
  if (char === '\t') return 'TAB';
  const norm = normalizeKey(char);
  if (SPECIAL_KEY_TO_STORAGE[norm]) return SPECIAL_KEY_TO_STORAGE[norm];
  if (/^[a-z0-9]$/.test(norm)) return norm;
  return `U${norm.charCodeAt(0)}`;
}

export function fromStorageKey(storageKey: string): string {
  if (CONTROL_KEYS.has(storageKey)) return storageKey;
  if (STORAGE_TO_SPECIAL_KEY[storageKey]) return STORAGE_TO_SPECIAL_KEY[storageKey];
  if (/^[a-z0-9]$/.test(storageKey)) return storageKey;
  if (storageKey.startsWith('U')) {
    const code = Number(storageKey.slice(1));
    if (Number.isFinite(code) && code >= 32) return String.fromCharCode(code);
  }
  return storageKey;
}

export function makeTransitionId(fromChar: string, toChar: string): string {
  return `${toStorageKey(fromChar)}__${toStorageKey(toChar)}`;
}

export function formatKeyDisplay(char: string): string {
  if (CONTROL_DISPLAY_LABELS[char]) return CONTROL_DISPLAY_LABELS[char];
  if (char === '\n') return 'Enter';
  if (char === '\t') return 'Tab';
  const norm = normalizeKey(char);
  if (norm === ' ') return 'Space';
  if (/^[a-z]$/.test(norm)) return norm.toUpperCase();
  return norm;
}

export function formatTransitionDisplay(fromChar: string, toChar: string): string {
  const fmt = (c: string) => {
    if (c === ' ') return '␣';
    if (c === '\n' || c === 'ENTER') return '↵';
    if (c === '\t' || c === 'TAB') return '⇥';
    return c;
  };
  return `${fmt(fromChar)} → ${fmt(toChar)}`;
}

export function createEmptyKeyRecord(key: string, now = Date.now()): KeyRecord {
  return {
    key: normalizeKey(key),
    hits: 0,
    misses: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    confusedWith: {},
    lastPracticedAt: now,
  };
}

export function createEmptyTransitionRecord(
  fromChar: string,
  toChar: string,
  now = Date.now(),
): TransitionRecord {
  const from = normalizeKey(fromChar);
  const to = normalizeKey(toChar);
  return {
    id: makeTransitionId(from, to),
    from,
    to,
    hits: 0,
    misses: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    biomechanics: classifyTransition(from, to),
    lastPracticedAt: now,
  };
}

export function recordSpecialKeyPress(
  keyRecords: Record<string, KeyRecord>,
  controlKey: string,
  correct: boolean,
  latencyMs: number,
  timestamp: number,
): Record<string, KeyRecord> {
  const storageKey = toStorageKey(controlKey);
  const clampedLatency =
    latencyMs > 0 ? Math.min(latencyMs, MAX_LATENCY_MS) : 0;
  const existing =
    keyRecords[storageKey] ?? createEmptyKeyRecord(controlKey, timestamp);

  return {
    ...keyRecords,
    [storageKey]: {
      ...existing,
      hits: existing.hits + (correct ? 1 : 0),
      misses: existing.misses + (correct ? 0 : 1),
      totalLatencyMs:
        existing.totalLatencyMs + (correct && clampedLatency > 0 ? clampedLatency : 0),
      latencySamples:
        existing.latencySamples + (correct && clampedLatency > 0 ? 1 : 0),
      lastPracticedAt: timestamp,
    },
  };
}

export function applyKeystrokeToTelemetry(
  keyRecords: Record<string, KeyRecord>,
  transitionRecords: Record<string, TransitionRecord>,
  event: KeystrokeEvent,
): {
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
} {
  const target = normalizeKey(event.expected);
  const actual = normalizeKey(event.actual);
  const targetStorage = toStorageKey(target);
  const clampedLatency =
    event.latencyMs > 0 ? Math.min(event.latencyMs, MAX_LATENCY_MS) : 0;

  const existingKey = keyRecords[targetStorage] ?? createEmptyKeyRecord(target, event.timestamp);
  const nextConfused = { ...existingKey.confusedWith };
  if (!event.correct && actual) {
    const actualStorage = toStorageKey(actual);
    nextConfused[actualStorage] = (nextConfused[actualStorage] ?? 0) + 1;
  }

  const nextKeyRecord: KeyRecord = {
    ...existingKey,
    hits: existingKey.hits + (event.correct ? 1 : 0),
    misses: existingKey.misses + (event.correct ? 0 : 1),
    totalLatencyMs:
      existingKey.totalLatencyMs + (event.correct && clampedLatency > 0 ? clampedLatency : 0),
    latencySamples:
      existingKey.latencySamples + (event.correct && clampedLatency > 0 ? 1 : 0),
    confusedWith: nextConfused,
    lastPracticedAt: event.timestamp,
  };

  let nextKeys: Record<string, KeyRecord> = {
    ...keyRecords,
    [targetStorage]: nextKeyRecord,
  };

  // Track Shift modifier accuracy automatically when shifted characters appear
  if (requiresShift(event.expected)) {
    const shiftMissed =
      !event.correct && event.actual.toLowerCase() === event.expected.toLowerCase();
    const expectedMeta = KEY_META_MAP[target];
    const oppositeShiftKey = expectedMeta?.hand === 'left' ? 'SHIFT_R' : 'SHIFT_L';

    if (event.correct) {
      nextKeys = recordSpecialKeyPress(
        nextKeys,
        'SHIFT',
        true,
        clampedLatency,
        event.timestamp,
      );
    } else if (shiftMissed) {
      nextKeys = recordSpecialKeyPress(
        nextKeys,
        'SHIFT',
        false,
        clampedLatency,
        event.timestamp,
      );
      nextKeys = recordSpecialKeyPress(
        nextKeys,
        oppositeShiftKey,
        false,
        clampedLatency,
        event.timestamp,
      );
    }
  }

  let nextTransitions = transitionRecords;
  if (event.prevExpected !== null) {
    const prev = normalizeKey(event.prevExpected);
    const tid = makeTransitionId(prev, target);
    const existingTr =
      transitionRecords[tid] ?? createEmptyTransitionRecord(prev, target, event.timestamp);

    const nextTr: TransitionRecord = {
      ...existingTr,
      hits: existingTr.hits + (event.correct ? 1 : 0),
      misses: existingTr.misses + (event.correct ? 0 : 1),
      totalLatencyMs:
        existingTr.totalLatencyMs + (event.correct && clampedLatency > 0 ? clampedLatency : 0),
      latencySamples:
        existingTr.latencySamples + (event.correct && clampedLatency > 0 ? 1 : 0),
      lastPracticedAt: event.timestamp,
    };

    nextTransitions = {
      ...transitionRecords,
      [tid]: nextTr,
    };
  }

  return {
    keyRecords: nextKeys,
    transitionRecords: nextTransitions,
  };
}

export function getKeyAccuracy(record: KeyRecord): number {
  const total = record.hits + record.misses;
  if (total === 0) return 100;
  return (record.hits / total) * 100;
}

export function getKeyAvgLatency(record: KeyRecord): number {
  if (record.latencySamples === 0) return 0;
  return Math.round(record.totalLatencyMs / record.latencySamples);
}

export function computeConfidenceProfile(
  hits: number,
  misses: number,
  avgLatencyMs: number,
  lastPracticedAt: number,
  targetSamples = 16,
  now = Date.now(),
): ConfidenceProfile {
  const total = hits + misses;
  if (total === 0) {
    return {
      confidence: 0,
      status: 'untested',
      label: 'Untested',
      isDueForVerification: false,
    };
  }

  const p = hits / total;
  const accuracy = p * 100;

  // Wilson 90% lower confidence bound + sample volume maturity ramp
  const z = 1.645;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const spread = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  const wilsonLow = Math.max(0, (center - spread) / denom);

  const volumeMaturity = 0.35 + 0.65 * Math.min(1, total / targetSamples);
  const latencyPenalty =
    avgLatencyMs > 260 ? Math.min(18, (avgLatencyMs - 260) / 25) : 0;

  // Spaced verification interval scales with proven reliability
  let verifyIntervalMs = 30 * 60_000;
  if (accuracy < 92 || total <= 3) {
    verifyIntervalMs = 20_000;
  } else if (total <= 8) {
    verifyIntervalMs = 90_000;
  } else if (total < targetSamples) {
    verifyIntervalMs = 5 * 60_000;
  }

  const elapsedMs = lastPracticedAt > 0 ? Math.max(0, now - lastPracticedAt) : 0;
  const stalenessRatio = elapsedMs / verifyIntervalMs;
  const stalenessDecay =
    stalenessRatio > 1 ? Math.min(20, (stalenessRatio - 1) * 6) : 0;

  const rawConfidence = wilsonLow * volumeMaturity * 100 - latencyPenalty - stalenessDecay;
  const confidence = Math.max(0, Math.min(100, Math.round(rawConfidence)));
  const isDueForVerification =
    total < targetSamples || accuracy < 95 || elapsedMs >= verifyIntervalMs;

  let status: MasteryStatus;
  let label: string;
  if (accuracy < 85 || (misses >= 2 && accuracy < 92)) {
    status = 'weak';
    label = 'Needs work';
  } else if (confidence < 45) {
    status = 'unverified';
    label = 'Low confidence';
  } else if (confidence < 75 || accuracy < 95) {
    status = 'verifying';
    label = isDueForVerification ? 'Re-test due' : 'Verifying';
  } else {
    status = 'verified';
    label = stalenessRatio >= 1 ? 'Spot-check due' : 'Verified';
  }

  return { confidence, status, label, isDueForVerification };
}

export function computeKeyConfidence(
  record: KeyRecord,
  now = Date.now(),
): ConfidenceProfile {
  return computeConfidenceProfile(
    record.hits,
    record.misses,
    getKeyAvgLatency(record),
    record.lastPracticedAt,
    20,
    now,
  );
}

export function computeTransitionConfidence(
  record: TransitionRecord,
  now = Date.now(),
): ConfidenceProfile {
  const avgLat =
    record.latencySamples > 0
      ? Math.round(record.totalLatencyMs / record.latencySamples)
      : 0;
  return computeConfidenceProfile(
    record.hits,
    record.misses,
    avgLat,
    record.lastPracticedAt,
    16,
    now,
  );
}

export function computeKeyWeaknessScore(
  record: KeyRecord,
  now = Date.now(),
): number {
  const total = record.hits + record.misses;
  if (total === 0) return 0;
  const smoothedErrorRate = (record.misses + 0.25) / (total + 3);
  const avgLat = getKeyAvgLatency(record);
  const latencyPenalty =
    avgLat > BASELINE_LATENCY_MS
      ? Math.min(0.45, (avgLat - BASELINE_LATENCY_MS) / 700)
      : 0;
  const conf = computeKeyConfidence(record, now);
  const uncertaintyBoost =
    (100 - conf.confidence) * 0.22 + (conf.isDueForVerification ? 6 : 0);
  const rawScore = smoothedErrorRate * 100 + latencyPenalty * 35 + uncertaintyBoost;
  return Math.round(rawScore * 10) / 10;
}

export function computeTransitionWeaknessScore(
  record: TransitionRecord,
  now = Date.now(),
): number {
  const total = record.hits + record.misses;
  if (total === 0) return 0;
  const smoothedErrorRate = (record.misses + 0.25) / (total + 2.5);
  const avgLat =
    record.latencySamples > 0 ? record.totalLatencyMs / record.latencySamples : 0;
  const latencyPenalty =
    avgLat > BASELINE_LATENCY_MS + 25
      ? Math.min(0.5, (avgLat - (BASELINE_LATENCY_MS + 25)) / 650)
      : 0;
  const conf = computeTransitionConfidence(record, now);
  const uncertaintyBoost =
    (100 - conf.confidence) * 0.24 + (conf.isDueForVerification ? 8 : 0);
  const rawScore = smoothedErrorRate * 100 + latencyPenalty * 38 + uncertaintyBoost;
  return Math.round(rawScore * 10) / 10;
}

export function rankWeakKeys(
  keyRecords: Record<string, KeyRecord>,
  limit = 8,
  lettersOnly = false,
  now = Date.now(),
): RankedWeakKey[] {
  return Object.values(keyRecords)
    .filter((rec) => rec.hits + rec.misses > 0)
    .filter((rec) => !lettersOnly || /^[a-z]$/.test(rec.key))
    .map((record) => {
      const conf = computeKeyConfidence(record, now);
      return {
        key: record.key,
        record,
        accuracy: Math.round(getKeyAccuracy(record) * 10) / 10,
        avgLatencyMs: getKeyAvgLatency(record),
        weaknessScore: computeKeyWeaknessScore(record, now),
        confidence: conf.confidence,
        status: conf.status,
      };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore || a.accuracy - b.accuracy)
    .slice(0, limit);
}

export function rankWeakTransitions(
  transitionRecords: Record<string, TransitionRecord>,
  limit = 10,
  includeSpaces = false,
  now = Date.now(),
): RankedWeakTransition[] {
  return Object.values(transitionRecords)
    .filter((rec) => {
      if (rec.hits + rec.misses === 0) return false;
      if (!includeSpaces && (rec.from === ' ' || rec.to === ' ' || CONTROL_KEYS.has(rec.from) || CONTROL_KEYS.has(rec.to))) {
        return false;
      }
      return true;
    })
    .map((record) => {
      const total = record.hits + record.misses;
      const accuracy = total > 0 ? Math.round((record.hits / total) * 1000) / 10 : 100;
      const avgLatencyMs =
        record.latencySamples > 0
          ? Math.round(record.totalLatencyMs / record.latencySamples)
          : 0;
      const conf = computeTransitionConfidence(record, now);
      return {
        id: record.id,
        record,
        accuracy,
        avgLatencyMs,
        weaknessScore: computeTransitionWeaknessScore(record, now),
        confidence: conf.confidence,
        status: conf.status,
        isDueForVerification: conf.isDueForVerification,
      };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore || a.accuracy - b.accuracy)
    .slice(0, limit);
}

/**
 * Selects transitions the user has previously typed correctly (or mostly correctly)
 * that still need spaced re-verification to confirm consistent muscle memory.
 */
export function rankVerificationTransitions(
  transitionRecords: Record<string, TransitionRecord>,
  limit = 6,
  now = Date.now(),
): RankedWeakTransition[] {
  return Object.values(transitionRecords)
    .filter((rec) => {
      const total = rec.hits + rec.misses;
      if (total === 0) return false;
      if (rec.from === ' ' || rec.to === ' ' || CONTROL_KEYS.has(rec.from) || CONTROL_KEYS.has(rec.to)) {
        return false;
      }
      if (!/^[a-z]$/.test(rec.from) || !/^[a-z]$/.test(rec.to)) {
        return false;
      }
      const acc = (rec.hits / total) * 100;
      const conf = computeTransitionConfidence(rec, now);
      return acc >= 88 && (conf.confidence < 75 || conf.isDueForVerification);
    })
    .map((record) => {
      const total = record.hits + record.misses;
      const accuracy = Math.round((record.hits / total) * 1000) / 10;
      const avgLatencyMs =
        record.latencySamples > 0
          ? Math.round(record.totalLatencyMs / record.latencySamples)
          : 0;
      const conf = computeTransitionConfidence(record, now);
      const ageSec = Math.max(0, (now - record.lastPracticedAt) / 1000);
      const ageBoost = Math.min(40, Math.log10(ageSec + 1) * 14);
      const verificationPriority =
        (100 - conf.confidence) + (conf.isDueForVerification ? 15 : 0) + ageBoost;
      return {
        id: record.id,
        record,
        accuracy,
        avgLatencyMs,
        weaknessScore: Math.round(verificationPriority * 10) / 10,
        confidence: conf.confidence,
        status: conf.status,
        isDueForVerification: conf.isDueForVerification,
      };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore || a.confidence - b.confidence)
    .slice(0, limit);
}

/**
 * Evaluates full telemetry to decide whether the next 10-drill curriculum
 * should focus on fixing remaining issues ('remediation') or refining speed,
 * rhythm, and consistency from good to perfect ('perfection').
 */
export function evaluateCurriculumState(
  keyRecords: Record<string, KeyRecord>,
  transitionRecords: Record<string, TransitionRecord>,
  sessionsCount: number,
  now = Date.now(),
): CurriculumAssessment {
  const allRankedKeys = rankWeakKeys(keyRecords, 40, false, now);
  const weakKeys = allRankedKeys.filter((k) => k.accuracy < 94 || k.status === 'weak');
  const allLetterTr = rankWeakTransitions(transitionRecords, 80, false, now);
  const weakTransitions = allLetterTr.filter(
    (t) => t.accuracy < 94 || t.status === 'weak',
  );

  let totalHits = 0;
  let totalMisses = 0;
  let totalLat = 0;
  let totalLatSamples = 0;
  let verifiedKeyCount = 0;

  for (const rec of Object.values(keyRecords)) {
    const total = rec.hits + rec.misses;
    if (total === 0) continue;
    totalHits += rec.hits;
    totalMisses += rec.misses;
    totalLat += rec.totalLatencyMs;
    totalLatSamples += rec.latencySamples;
    if (computeKeyConfidence(rec, now).status === 'verified') {
      verifiedKeyCount++;
    }
  }

  const grandTotal = totalHits + totalMisses;
  const overallAccuracy =
    grandTotal > 0 ? Math.round((totalHits / grandTotal) * 1000) / 10 : 100;
  const avgLatencyMs =
    totalLatSamples > 0 ? Math.round(totalLat / totalLatSamples) : 0;

  const slowestTransitions = [...allLetterTr]
    .filter((t) => t.avgLatencyMs > 0)
    .sort((a, b) => b.avgLatencyMs - a.avgLatencyMs || b.weaknessScore - a.weaknessScore)
    .slice(0, 8);

  const verifyTransitions = rankVerificationTransitions(transitionRecords, 8, now);

  const hasEnoughBreadth = allRankedKeys.length >= 14 && sessionsCount >= 3;
  const hasRealErrors =
    weakKeys.some((k) => k.record.misses > 0 && k.accuracy < 93) ||
    weakTransitions.some((t) => t.record.misses > 0 && t.accuracy < 93);

  const phase: CurriculumPhase =
    hasEnoughBreadth && !hasRealErrors && overallAccuracy >= 94
      ? 'perfection'
      : 'remediation';

  return {
    phase,
    overallAccuracy,
    avgLatencyMs,
    trackedKeyCount: allRankedKeys.length,
    verifiedKeyCount,
    remainingWeakKeyCount: weakKeys.length,
    remainingWeakTransitionCount: weakTransitions.length,
    weakKeys: (weakKeys.length > 0 ? weakKeys : allRankedKeys).slice(0, 10),
    weakTransitions: (weakTransitions.length > 0 ? weakTransitions : allLetterTr).slice(0, 10),
    slowestTransitions,
    verifyTransitions,
  };
}

export function calculateDrillMetrics(
  events: KeystrokeEvent[],
  durationMs: number,
  targetCharCount: number,
): {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errorCount: number;
  stumbledKeys: string[];
  stumbledTransitions: string[];
} {
  const safeDurationMs = Math.max(durationMs, 500);
  const minutes = safeDurationMs / 60000;
  const totalPresses = events.length;
  const errorCount = events.filter((e) => !e.correct).length;
  const correctPresses = totalPresses - errorCount;

  const rawWpm = Math.round((totalPresses / 5 / minutes) * 10) / 10;
  const netChars = Math.max(0, targetCharCount - errorCount * 0.5);
  const wpm = Math.round((netChars / 5 / minutes) * 10) / 10;
  const accuracy =
    totalPresses > 0
      ? Math.round((correctPresses / totalPresses) * 1000) / 10
      : 100;

  const keyMisses: Record<string, number> = {};
  const trMisses: Record<string, number> = {};
  for (const e of events) {
    if (!e.correct) {
      const k = normalizeKey(e.expected);
      keyMisses[k] = (keyMisses[k] ?? 0) + 1;
      if (e.prevExpected !== null) {
        const pair = `${normalizeKey(e.prevExpected)}→${k}`;
        trMisses[pair] = (trMisses[pair] ?? 0) + 1;
      }
    }
  }

  const stumbledKeys = Object.entries(keyMisses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);

  const stumbledTransitions = Object.entries(trMisses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([pair]) => pair);

  return {
    wpm: Number.isFinite(wpm) ? Math.min(wpm, 400) : 0,
    rawWpm: Number.isFinite(rawWpm) ? Math.min(rawWpm, 400) : 0,
    accuracy,
    errorCount,
    stumbledKeys,
    stumbledTransitions,
  };
}

export function mergeKeyRecords(
  base: Record<string, KeyRecord>,
  incoming: Record<string, KeyRecord>,
): Record<string, KeyRecord> {
  const merged: Record<string, KeyRecord> = { ...base };
  for (const [storageKey, rec] of Object.entries(incoming)) {
    const existing = merged[storageKey];
    if (!existing) {
      merged[storageKey] = {
        ...rec,
        confusedWith: { ...rec.confusedWith },
      };
    } else {
      const confusedWith: Record<string, number> = { ...existing.confusedWith };
      for (const [ck, count] of Object.entries(rec.confusedWith ?? {})) {
        confusedWith[ck] = (confusedWith[ck] ?? 0) + count;
      }
      merged[storageKey] = {
        key: existing.key,
        hits: existing.hits + rec.hits,
        misses: existing.misses + rec.misses,
        totalLatencyMs: existing.totalLatencyMs + rec.totalLatencyMs,
        latencySamples: existing.latencySamples + rec.latencySamples,
        confusedWith,
        lastPracticedAt: Math.max(existing.lastPracticedAt, rec.lastPracticedAt),
      };
    }
  }
  return merged;
}

export function mergeTransitionRecords(
  base: Record<string, TransitionRecord>,
  incoming: Record<string, TransitionRecord>,
): Record<string, TransitionRecord> {
  const merged: Record<string, TransitionRecord> = { ...base };
  for (const [id, rec] of Object.entries(incoming)) {
    const existing = merged[id];
    if (!existing) {
      merged[id] = { ...rec };
    } else {
      merged[id] = {
        ...existing,
        hits: existing.hits + rec.hits,
        misses: existing.misses + rec.misses,
        totalLatencyMs: existing.totalLatencyMs + rec.totalLatencyMs,
        latencySamples: existing.latencySamples + rec.latencySamples,
        lastPracticedAt: Math.max(existing.lastPracticedAt, rec.lastPracticedAt),
      };
    }
  }
  return merged;
}

export function pruneTransitionRecords(
  records: Record<string, TransitionRecord>,
  maxEntries = 2000,
): Record<string, TransitionRecord> {
  const entries = Object.entries(records);
  if (entries.length <= maxEntries) return records;
  entries.sort(([, a], [, b]) => {
    const scoreA = computeTransitionWeaknessScore(a) + (a.hits + a.misses) * 0.05;
    const scoreB = computeTransitionWeaknessScore(b) + (b.hits + b.misses) * 0.05;
    return scoreB - scoreA;
  });
  return Object.fromEntries(entries.slice(0, maxEntries));
}

export function mergeSessionLists(
  base: DrillSessionRecord[],
  incoming: DrillSessionRecord[],
  maxSessions = 80,
): DrillSessionRecord[] {
  const byId = new Map<string, DrillSessionRecord>();
  for (const s of [...base, ...incoming]) {
    byId.set(s.id, s);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, maxSessions);
}
