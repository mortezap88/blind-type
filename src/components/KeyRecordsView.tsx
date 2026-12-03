import { useMemo, useState } from 'react';
import { RefreshCw, Target } from 'lucide-react';
import { formatPromptPreview } from '../engine/drillTokens';
import {
  KEY_META_MAP,
  LAPTOP_KEYBOARD_ROWS,
  formatFingerLabel,
  type KeyboardVisualKey,
} from '../engine/keyboardLayout';
import {
  CONTROL_KEYS,
  computeKeyConfidence,
  computeKeyWeaknessScore,
  computeTransitionConfidence,
  computeTransitionWeaknessScore,
  formatKeyDisplay,
  formatTransitionDisplay,
  fromStorageKey,
  getKeyAccuracy,
  getKeyAvgLatency,
  toStorageKey,
} from '../engine/typingMetrics';
import type {
  CurriculumPlan,
  KeyRecord,
  MasteryStatus,
  TransitionRecord,
  TypingAnalysisResult,
} from '../types/typing';

interface KeyRecordsViewProps {
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  curriculum: CurriculumPlan;
  isPlanningCurriculum: boolean;
  analysis: TypingAnalysisResult | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  onRunAnalysis: () => void;
  onPracticeText: (text: string, rationale: string) => void;
  onDrillKey: (key: string) => void;
  onDrillTransition: (fromChar: string, toChar: string) => void;
  onSelectCurriculumIndex: (index: number) => void;
  onReplanCurriculum: () => void;
}

type SortField = 'weakness' | 'accuracy' | 'latency' | 'volume';

const PASSIVE_CONTROL_KEYS = new Set([
  'FN',
  'FN_LOCK',
  'WIN',
  'PRT_SC',
  'NUM_LOCK',
]);

const HARDWARE_ONLY_KEYS = new Set(['FN', 'FN_LOCK']);

function getWidthFlexClass(units: number): string {
  if (units >= 4.2) return 'flex-[4.5]';
  if (units >= 2.7) return 'flex-[2.75]';
  if (units >= 2.2) return 'flex-[2.25]';
  if (units >= 1.95) return 'flex-[2]';
  if (units >= 1.7) return 'flex-[1.75]';
  if (units >= 1.45) return 'flex-[1.5]';
  if (units >= 1.2) return 'flex-[1.25]';
  return 'flex-1';
}

function getKeyTileTone(acc: number | null, status?: MasteryStatus): string {
  if (acc === null || status === 'untested') {
    return 'border-neutral-200 dark:border-neutral-700/90 bg-neutral-50 dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400';
  }
  if (status === 'weak' || (!status && acc < 85)) {
    return 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
  }
  if (status === 'unverified') {
    return 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/35 text-sky-900 dark:text-sky-200';
  }
  if (status === 'verifying' || (!status && acc < 95)) {
    return 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200';
  }
  return 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
}

function getKeyStatusTextColor(status: MasteryStatus): string {
  if (status === 'weak') return 'text-red-600 dark:text-red-400';
  if (status === 'unverified') return 'text-sky-700 dark:text-sky-400';
  if (status === 'verifying') return 'text-amber-600 dark:text-amber-400';
  if (status === 'verified') return 'text-emerald-700 dark:text-emerald-400';
  return 'text-neutral-500 dark:text-neutral-400';
}

export function KeyRecordsView({
  keyRecords,
  transitionRecords,
  curriculum,
  isPlanningCurriculum,
  analysis,
  isAnalyzing,
  analysisError,
  onRunAnalysis,
  onPracticeText,
  onDrillKey,
  onDrillTransition,
  onSelectCurriculumIndex,
  onReplanCurriculum,
}: KeyRecordsViewProps) {
  const [selectedStorageKey, setSelectedStorageKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('weakness');

  const recordedList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(keyRecords)
      .filter(([, rec]) => rec.hits + rec.misses > 0)
      .filter(([, rec]) => {
        if (!q) return true;
        return (
          rec.key.toLowerCase().includes(q) ||
          formatKeyDisplay(rec.key).toLowerCase().includes(q)
        );
      })
      .map(([storageKey, rec]) => {
        const conf = computeKeyConfidence(rec);
        return {
          storageKey,
          rec,
          accuracy: Math.round(getKeyAccuracy(rec) * 10) / 10,
          avgLatency: getKeyAvgLatency(rec),
          confidence: conf.confidence,
          status: conf.status,
          statusLabel: conf.label,
          weakness: computeKeyWeaknessScore(rec),
          total: rec.hits + rec.misses,
        };
      })
      .sort((a, b) => {
        if (sortBy === 'weakness') return b.weakness - a.weakness;
        if (sortBy === 'accuracy') return a.accuracy - b.accuracy;
        if (sortBy === 'latency') return b.avgLatency - a.avgLatency;
        return b.total - a.total;
      });
  }, [keyRecords, search, sortBy]);

  const activeStorageKey =
    selectedStorageKey && keyRecords[selectedStorageKey]
      ? selectedStorageKey
      : selectedStorageKey ?? recordedList[0]?.storageKey ?? 'y';
  const selectedChar = fromStorageKey(activeStorageKey);
  const selectedRecord = keyRecords[activeStorageKey];
  const selectedConfidence = selectedRecord ? computeKeyConfidence(selectedRecord) : null;
  const isPassiveControl = PASSIVE_CONTROL_KEYS.has(selectedChar);

  const { incomingTransitions, outgoingTransitions } = useMemo(() => {
    const all = Object.values(transitionRecords).filter(
      (t) => t.hits + t.misses > 0 && t.from !== ' ' && t.to !== ' ',
    );
    const inc = all
      .filter((t) => t.to === selectedChar)
      .map((t) => ({
        tr: t,
        score: computeTransitionWeaknessScore(t),
        acc: Math.round((t.hits / (t.hits + t.misses)) * 1000) / 10,
        lat: t.latencySamples > 0 ? Math.round(t.totalLatencyMs / t.latencySamples) : 0,
        conf: computeTransitionConfidence(t).confidence,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    const out = all
      .filter((t) => t.from === selectedChar)
      .map((t) => ({
        tr: t,
        score: computeTransitionWeaknessScore(t),
        acc: Math.round((t.hits / (t.hits + t.misses)) * 1000) / 10,
        lat: t.latencySamples > 0 ? Math.round(t.totalLatencyMs / t.latencySamples) : 0,
        conf: computeTransitionConfidence(t).confidence,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return { incomingTransitions: inc, outgoingTransitions: out };
  }, [transitionRecords, selectedChar]);

  const confusedEntries = useMemo(() => {
    if (!selectedRecord) return [];
    return Object.entries(selectedRecord.confusedWith ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([sk, count]) => ({ char: fromStorageKey(sk), count }));
  }, [selectedRecord]);

  const keyMeta = KEY_META_MAP[selectedChar];
  const isHardwareOnly = HARDWARE_ONLY_KEYS.has(selectedChar);

  const zoneStats = useMemo(() => {
    const summarize = (predicate: (k: string) => boolean) => {
      let hits = 0;
      let misses = 0;
      let keysUsed = 0;
      for (const rec of Object.values(keyRecords)) {
        const total = rec.hits + rec.misses;
        if (total > 0 && predicate(rec.key)) {
          hits += rec.hits;
          misses += rec.misses;
          keysUsed++;
        }
      }
      const total = hits + misses;
      return {
        keysUsed,
        total,
        accuracy: total > 0 ? Math.round((hits / total) * 1000) / 10 : null,
      };
    };

    return [
      {
        label: 'Left Hand',
        detail: 'Q–T, A–G, Z–B, 1–5',
        ...summarize((k) => {
          const meta = KEY_META_MAP[k];
          return Boolean(meta && meta.hand === 'left' && !CONTROL_KEYS.has(k));
        }),
      },
      {
        label: 'Right Hand',
        detail: 'Y–P, H–\', N–/, 6–=',
        ...summarize((k) => {
          const meta = KEY_META_MAP[k];
          return Boolean(
            meta &&
              meta.hand === 'right' &&
              !CONTROL_KEYS.has(k) &&
              !k.startsWith('NP_'),
          );
        }),
      },
      {
        label: 'Modifiers & Control',
        detail: 'Left/Right Shift, Space, Backspace, Enter, Ctrl',
        ...summarize(
          (k) =>
            k === ' ' ||
            (CONTROL_KEYS.has(k) &&
              !k.startsWith('NP_') &&
              !k.startsWith('ARROW_') &&
              !/^F\d+$/.test(k)),
        ),
      },
      {
        label: 'Arrows & Function Row',
        detail: 'Arrows ◄ ▲ ▼ ►, F1–F12, PrtSc, Del',
        ...summarize(
          (k) =>
            k.startsWith('ARROW_') ||
            /^F\d+$/.test(k) ||
            k === 'PRT_SC' ||
            k === 'DELETE',
        ),
      },
    ];
  }, [keyRecords]);

  const renderLaptopKey = (item: KeyboardVisualKey, compactRow: boolean) => {
    if (item.stackedWith) {
      const topRec = keyRecords[toStorageKey(item.key)];
      const topTotal = topRec ? topRec.hits + topRec.misses : 0;
      const topAcc = topRec && topTotal > 0 ? Math.round(getKeyAccuracy(topRec)) : null;
      const topConf = topRec && topTotal > 0 ? computeKeyConfidence(topRec) : null;

      const botRec = keyRecords[toStorageKey(item.stackedWith.key)];
      const botTotal = botRec ? botRec.hits + botRec.misses : 0;
      const botAcc = botRec && botTotal > 0 ? Math.round(getKeyAccuracy(botRec)) : null;
      const botConf = botRec && botTotal > 0 ? computeKeyConfidence(botRec) : null;

      const topSelected = toStorageKey(item.key) === activeStorageKey;
      const botSelected = toStorageKey(item.stackedWith.key) === activeStorageKey;

      return (
        <div
          key={item.id}
          className={`${getWidthFlexClass(item.widthUnits)} h-12 min-w-0 flex flex-col gap-1`}
        >
          <button
            type="button"
            onClick={() => setSelectedStorageKey(toStorageKey(item.key))}
            aria-label={`Inspect key ${item.label}`}
            className={`flex-1 min-h-0 rounded-sm border flex items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${getKeyTileTone(
              topAcc,
              topConf?.status,
            )} ${topSelected ? 'ring-2 ring-blue-700 dark:ring-blue-400' : 'hover:opacity-90'}`}
          >
            <span className="text-[10px] font-semibold font-mono-typing leading-none">
              {item.label}
            </span>
            {topAcc !== null ? (
              <span className="text-[8px] font-mono-typing opacity-80">{topAcc}%</span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setSelectedStorageKey(toStorageKey(item.stackedWith!.key))}
            aria-label={`Inspect key ${item.stackedWith.label}`}
            className={`flex-1 min-h-0 rounded-sm border flex items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${getKeyTileTone(
              botAcc,
              botConf?.status,
            )} ${botSelected ? 'ring-2 ring-blue-700 dark:ring-blue-400' : 'hover:opacity-90'}`}
          >
            <span className="text-[10px] font-semibold font-mono-typing leading-none">
              {item.stackedWith.label}
            </span>
            {botAcc !== null ? (
              <span className="text-[8px] font-mono-typing opacity-80">{botAcc}%</span>
            ) : null}
          </button>
        </div>
      );
    }

    const sk = toStorageKey(item.key);
    const rec = keyRecords[sk];
    const total = rec ? rec.hits + rec.misses : 0;
    const acc = rec && total > 0 ? Math.round(getKeyAccuracy(rec)) : null;
    const conf = rec && total > 0 ? computeKeyConfidence(rec) : null;
    const isSelected = sk === activeStorageKey;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setSelectedStorageKey(sk)}
        aria-label={`Inspect key ${item.label}`}
        className={`${getWidthFlexClass(item.widthUnits)} ${
          compactRow ? 'h-8' : 'h-12'
        } min-w-0 rounded-md border flex flex-col items-center justify-between py-1 px-1 transition-colors cursor-pointer ${getKeyTileTone(
          acc,
          conf?.status,
        )} ${
          isSelected
            ? 'ring-2 ring-blue-700 dark:ring-blue-400 ring-offset-1 dark:ring-offset-[#17191c]'
            : 'hover:opacity-90'
        }`}
      >
        <div className="w-full flex items-center justify-center gap-1 leading-none">
          {item.topLegend ? (
            <span className="text-[8px] font-mono-typing opacity-60 leading-none">
              {item.topLegend}
            </span>
          ) : null}
          <span
            className={`${
              compactRow ? 'text-[10px]' : 'text-[11px]'
            } font-semibold font-mono-typing leading-none truncate max-w-full`}
          >
            {item.label}
          </span>
        </div>

        <div className="flex items-center justify-center gap-1 leading-none">
          {item.subLegend && acc === null ? (
            <span className="text-[8px] font-mono-typing opacity-60 leading-none">
              {item.subLegend}
            </span>
          ) : (
            <span className="text-[9px] font-mono-typing opacity-80 leading-none">
              {acc !== null ? `${acc}%` : total > 0 ? `${total}×` : '—'}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Full-Keyboard Competency Records
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Every key across letters, numbers, symbols, Shift, Tab, Caps Lock, Backspace, Enter, and Arrows keeps an independent record.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-typing">
            {recordedList.length} keys recorded
          </span>
          <button
            type="button"
            disabled={isAnalyzing || recordedList.length === 0}
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Weaknesses'}</span>
          </button>
        </div>
      </div>

      {/* Active 10-Drill Curriculum Plan */}
      <div
        data-testid="curriculum-plan-card"
        className="mt-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2 py-0.5 rounded font-medium ${
                  curriculum.phase === 'perfection'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                }`}
              >
                {curriculum.phase === 'perfection'
                  ? 'Phase: Good → Perfect'
                  : 'Phase: Fixing Remaining Issues'}
              </span>
              <span className="font-mono-typing text-neutral-500 dark:text-neutral-400">
                {Math.max(0, curriculum.prompts.length - 1 - curriculum.currentIndex)} more available of this pack ·{' '}
                {curriculum.completedInBatch} done
                {curriculum.model ? ` · ${curriculum.model}` : ''}
              </span>
            </div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white mt-2">
              {curriculum.headline}
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              {curriculum.focusSummary}
            </p>
          </div>

          <button
            type="button"
            disabled={isPlanningCurriculum}
            onClick={onReplanCurriculum}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPlanningCurriculum ? 'animate-spin' : ''}`} />
            <span>{isPlanningCurriculum ? 'Thinking...' : 'Re-plan 10 Drills'}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {curriculum.prompts.map((item, idx) => {
            const isCurrent = idx === curriculum.currentIndex;
            const isDone = idx < curriculum.completedInBatch && !isCurrent;
            return (
              <div
                key={item.id}
                className={`rounded-lg border px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs transition-colors ${
                  isCurrent
                    ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/25'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-mono-typing text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>·</span>
                    <span>
                      {isCurrent ? 'Current' : isDone ? 'Completed' : 'Queued'}
                    </span>
                  </div>
                  <div className="font-mono-typing text-neutral-900 dark:text-neutral-100 truncate mt-1">
                    {formatPromptPreview(item.text)}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {item.rationale}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCurriculumIndex(idx)}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium whitespace-nowrap shrink-0 cursor-pointer pt-0.5"
                >
                  {isCurrent ? 'Open' : 'Jump'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gemini Flash-Lite (High) Analysis Card */}
      {analysisError ? (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-5 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          {analysisError}
        </div>
      ) : null}

      {analysis ? (
        <div
          data-testid="ai-analysis-panel"
          className="mt-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Competency Analysis · {analysis.model}
              </div>
              <h2 className="text-lg font-semibold text-neutral-950 dark:text-white mt-0.5">
                {analysis.headline}
              </h2>
            </div>

            {analysis.recommendedDrill ? (
              <button
                type="button"
                onClick={() =>
                  onPracticeText(analysis.recommendedDrill, analysis.recommendedRationale)
                }
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-200 whitespace-nowrap cursor-pointer"
              >
                Practice Recommended Drill
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
            <div className="lg:col-span-6">
              <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                Biomechanical Observations
              </h3>
              <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300 list-disc pl-4">
                {analysis.biomechanicalInsights.map((insight, idx) => (
                  <li key={idx}>{insight}</li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6">
              <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                Priority Calibration Targets
              </h3>
              <div className="space-y-2.5">
                {analysis.priorityTargets.map((target, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 pb-2.5 border-b border-neutral-100 dark:border-neutral-800/80 last:border-0 last:pb-0 text-xs"
                  >
                    <div>
                      <div className="font-medium text-neutral-900 dark:text-neutral-100">
                        {target.label}
                      </div>
                      <div className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {target.reason}
                      </div>
                    </div>
                    {target.targetTransitions.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const pair = target.targetTransitions[0].replace(/[^a-zA-Z0-9]/g, '');
                          if (pair.length >= 2) {
                            onDrillTransition(pair[0], pair[1]);
                          } else if (target.targetKeys[0]) {
                            onDrillKey(target.targetKeys[0]);
                          }
                        }}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
                      >
                        Drill
                      </button>
                    ) : target.targetKeys.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => onDrillKey(target.targetKeys[0])}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
                      >
                        Drill
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {analysis.recommendedDrill ? (
            <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400">
              <span>Recommended drill: </span>
              <span className="font-mono-typing text-neutral-900 dark:text-neutral-100">
                &ldquo;{analysis.recommendedDrill}&rdquo;
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Full Physical Acer Laptop Keyboard Competency Map (15u Main + 3u Numpad = 18u) */}
      <div className="mt-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Physical Laptop Keyboard Map
          </h2>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            6-row ANSI + Function keys + Arrow cluster
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="space-y-1.5 min-w-[720px]">
            {LAPTOP_KEYBOARD_ROWS.map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-stretch gap-1 min-w-0">
                {row.mainKeys.map((item) =>
                  renderLaptopKey(item, Boolean(row.isFunctionRow)),
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40" aria-hidden="true" />
            High risk (&lt;85%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30" aria-hidden="true" />
            Verifying
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/35" aria-hidden="true" />
            Low confidence (needs re-testing)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30" aria-hidden="true" />
            Verified (75%+ conf)
          </span>
        </div>
      </div>

      {/* Selected Key Detail Inspector + Keyboard Zone Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-start">
        <div
          data-testid="selected-key-inspector"
          className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5"
        >
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Key Record{keyMeta ? ` · ${formatFingerLabel(keyMeta.finger)}` : ''}
              </div>
              <h2 className="text-2xl font-bold font-mono-typing text-neutral-950 dark:text-white mt-0.5">
                {formatKeyDisplay(selectedChar)}
              </h2>
            </div>

            {!isPassiveControl ? (
              <button
                type="button"
                onClick={() => onDrillKey(selectedChar)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5" />
                <span>Drill This Key</span>
              </button>
            ) : (
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {isHardwareOnly ? 'Hardware key' : 'Tracked automatically'}
              </span>
            )}
          </div>

          {selectedRecord && selectedRecord.hits + selectedRecord.misses > 0 ? (
            <div className="space-y-5 pt-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">Accuracy</div>
                  <div className="text-lg font-semibold font-mono-typing text-neutral-950 dark:text-white">
                    {Math.round(getKeyAccuracy(selectedRecord) * 10) / 10}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">Confidence</div>
                  <div className="text-lg font-semibold font-mono-typing text-neutral-950 dark:text-white">
                    {selectedConfidence?.confidence ?? 0}%
                  </div>
                  {selectedConfidence ? (
                    <div className={`text-[11px] ${getKeyStatusTextColor(selectedConfidence.status)}`}>
                      {selectedConfidence.label}
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">Hits / Misses</div>
                  <div className="text-lg font-semibold font-mono-typing text-neutral-950 dark:text-white">
                    {selectedRecord.hits} / {selectedRecord.misses}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">Avg Latency</div>
                  <div className="text-lg font-semibold font-mono-typing text-neutral-950 dark:text-white">
                    {getKeyAvgLatency(selectedRecord)}ms
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                  Confused substitutes pressed instead
                </h3>
                {confusedEntries.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-typing text-neutral-700 dark:text-neutral-300">
                    {confusedEntries.map((item) => (
                      <span key={item.char}>
                        {formatKeyDisplay(item.char)} ({item.count}×)
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No mistaken substitutes recorded for this key yet.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <div>
                  <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                    Hardest incoming (? → {formatKeyDisplay(selectedChar)})
                  </h3>
                  {incomingTransitions.length > 0 ? (
                    <ul className="space-y-1.5 text-xs font-mono-typing">
                      {incomingTransitions.map((item) => (
                        <li
                          key={item.tr.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => onDrillTransition(item.tr.from, item.tr.to)}
                            className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {formatTransitionDisplay(item.tr.from, item.tr.to)}
                          </button>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {item.acc}% · {item.conf}% conf · {item.lat}ms
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">No data yet</p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                    Hardest outgoing ({formatKeyDisplay(selectedChar)} → ?)
                  </h3>
                  {outgoingTransitions.length > 0 ? (
                    <ul className="space-y-1.5 text-xs font-mono-typing">
                      {outgoingTransitions.map((item) => (
                        <li
                          key={item.tr.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => onDrillTransition(item.tr.from, item.tr.to)}
                            className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {formatTransitionDisplay(item.tr.from, item.tr.to)}
                          </button>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {item.acc}% · {item.conf}% conf · {item.lat}ms
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">No data yet</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
              {isHardwareOnly
                ? `${formatKeyDisplay(selectedChar)} is intercepted by laptop hardware before browser events fire, so it appears on your layout map without live hit counters.`
                : isPassiveControl
                  ? `Press ${formatKeyDisplay(selectedChar)} naturally during typing drills (e.g., navigation, shortcuts, or corrections) to populate its record while keeping normal sentences as the priority.`
                  : `No keystrokes recorded for ${formatKeyDisplay(selectedChar)} yet. Type a few drills or click "Drill This Key" to calibrate it inside a normal sentence.`}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Keyboard Zone Coverage
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
            Aggregated accuracy across your laptop regions
          </p>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {zoneStats.map((zone) => (
              <div key={zone.label} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    {zone.label}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {zone.detail}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold font-mono-typing text-neutral-950 dark:text-white">
                    {zone.accuracy !== null ? `${zone.accuracy}%` : '—'}
                  </div>
                  <div className="text-[11px] font-mono-typing text-neutral-500 dark:text-neutral-400">
                    {zone.total} hits · {zone.keysUsed} keys
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full Sortable Key Records Table */}
      <div className="mt-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="key-search" className="sr-only">
              Filter key records
            </label>
            <input
              id="key-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter keys..."
              className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-2 focus:outline-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-xs">
            {(
              [
                { id: 'weakness', label: 'Weakest' },
                { id: 'accuracy', label: 'Lowest Acc' },
                { id: 'latency', label: 'Slowest' },
                { id: 'volume', label: 'Most Typed' },
              ] as Array<{ id: SortField; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSortBy(s.id)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  sortBy === s.id
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {recordedList.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Complete a typing drill in Practice to populate individual key records.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-5 font-medium">Key</th>
                  <th className="py-3 px-4 font-medium text-right">Hits</th>
                  <th className="py-3 px-4 font-medium text-right">Misses</th>
                  <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-4 font-medium text-right">Confidence</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Latency</th>
                  <th className="py-3 px-4 font-medium">Top Confusion</th>
                  <th className="py-3 px-4 font-medium text-right">Priority</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {recordedList.map((row) => {
                  const topConf = Object.entries(row.rec.confusedWith ?? {}).sort(
                    (a, b) => b[1] - a[1],
                  )[0];
                  const isPassive = PASSIVE_CONTROL_KEYS.has(row.rec.key);
                  return (
                    <tr
                      key={row.storageKey}
                      onClick={() => setSelectedStorageKey(row.storageKey)}
                      className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-5 font-mono-typing font-semibold text-sm text-neutral-950 dark:text-white">
                        {formatKeyDisplay(row.rec.key)}
                        {CONTROL_KEYS.has(row.rec.key) ? (
                          <span className="ml-2 text-[10px] font-normal text-neutral-500 dark:text-neutral-400">
                            modifier
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-typing">
                        {row.rec.hits}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-typing">
                        {row.rec.misses}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-typing font-medium ${
                          row.accuracy < 85
                            ? 'text-red-600 dark:text-red-400'
                            : row.accuracy < 95
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {row.accuracy}%
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-typing ${getKeyStatusTextColor(
                          row.status,
                        )}`}
                      >
                        {row.confidence}% · {row.statusLabel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-typing">
                        {row.avgLatency}ms
                      </td>
                      <td className="py-2.5 px-4 font-mono-typing text-neutral-600 dark:text-neutral-400">
                        {topConf
                          ? `${formatKeyDisplay(fromStorageKey(topConf[0]))} (${topConf[1]}×)`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-typing font-medium">
                        {row.weakness}
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        {!isPassive ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDrillKey(row.rec.key);
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                          >
                            Drill
                          </button>
                        ) : (
                          <span className="text-neutral-400 dark:text-neutral-500">Tracked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
