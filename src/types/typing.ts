export type HandSide = 'left' | 'right' | 'thumb';

export type FingerId =
  | 'left-pinky'
  | 'left-ring'
  | 'left-middle'
  | 'left-index'
  | 'right-index'
  | 'right-middle'
  | 'right-ring'
  | 'right-pinky'
  | 'thumb';

export type TransitionBiomechanics =
  | 'cross-hand'
  | 'same-finger'
  | 'same-hand'
  | 'space-reset'
  | 'other';

export interface KeyRecord {
  key: string;
  hits: number;
  misses: number;
  totalLatencyMs: number;
  latencySamples: number;
  confusedWith: Record<string, number>;
  lastPracticedAt: number;
}

export interface TransitionRecord {
  id: string;
  from: string;
  to: string;
  hits: number;
  misses: number;
  totalLatencyMs: number;
  latencySamples: number;
  biomechanics: TransitionBiomechanics;
  lastPracticedAt: number;
}

export type GeneratorMode = 'adaptive' | 'ai-weird' | 'transitions' | 'balanced';
export type DrillLength = 'short' | 'medium' | 'long';
export type ErrorMode = 'stop' | 'flow';
export type ThemeMode = 'adaptive';

export interface DrillSettings {
  generatorMode: GeneratorMode;
  drillLength: DrillLength;
  errorMode: ErrorMode;
  soundEnabled: boolean;
  theme: ThemeMode;
  includePunctuation: boolean;
  includeNumbersSymbols: boolean;
}

export interface TypingAnalysisTarget {
  label: string;
  reason: string;
  targetKeys: string[];
  targetTransitions: string[];
}

export interface TypingAnalysisResult {
  model: string;
  headline: string;
  biomechanicalInsights: string[];
  priorityTargets: TypingAnalysisTarget[];
  recommendedDrill: string;
  recommendedRationale: string;
}

export interface DrillPrompt {
  id: string;
  text: string;
  mode: GeneratorMode | 'targeted';
  targetKeys: string[];
  targetTransitions: string[];
  rationale: string;
}

export interface KeystrokeEvent {
  expected: string;
  actual: string;
  prevExpected: string | null;
  correct: boolean;
  latencyMs: number;
  timestamp: number;
}

export interface DrillSessionRecord {
  id: string;
  text: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  durationMs: number;
  charCount: number;
  errorCount: number;
  mode: string;
  targetKeys: string[];
  targetTransitions: string[];
  createdAtMs: number;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  photoURL: string;
  totalCharsTyped: number;
  totalErrors: number;
  totalSessions: number;
  bestWpm: number;
  settings: DrillSettings;
}

export type MasteryStatus = 'untested' | 'weak' | 'unverified' | 'verifying' | 'verified';

export interface ConfidenceProfile {
  confidence: number;
  status: MasteryStatus;
  label: string;
  isDueForVerification: boolean;
}

export interface RankedWeakKey {
  key: string;
  record: KeyRecord;
  accuracy: number;
  avgLatencyMs: number;
  weaknessScore: number;
  confidence: number;
  status: MasteryStatus;
}

export interface RankedWeakTransition {
  id: string;
  record: TransitionRecord;
  accuracy: number;
  avgLatencyMs: number;
  weaknessScore: number;
  confidence: number;
  status: MasteryStatus;
  isDueForVerification: boolean;
}

export type CurriculumPhase = 'remediation' | 'perfection';

export interface CurriculumAssessment {
  phase: CurriculumPhase;
  overallAccuracy: number;
  avgLatencyMs: number;
  trackedKeyCount: number;
  verifiedKeyCount: number;
  remainingWeakKeyCount: number;
  remainingWeakTransitionCount: number;
  weakKeys: RankedWeakKey[];
  weakTransitions: RankedWeakTransition[];
  slowestTransitions: RankedWeakTransition[];
  verifyTransitions: RankedWeakTransition[];
}

export interface CurriculumPlan {
  id: string;
  phase: CurriculumPhase;
  headline: string;
  focusSummary: string;
  prompts: DrillPrompt[];
  currentIndex: number;
  completedInBatch: number;
  createdAtMs: number;
  source: 'gemini' | 'local';
  model?: string;
}

