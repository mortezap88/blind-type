import { useMemo, useState } from 'react';
import {
  ALPHA_KEYS,
  formatBiomechanicsLabel,
} from '../engine/keyboardLayout';
import {
  computeTransitionConfidence,
  computeTransitionWeaknessScore,
  formatTransitionDisplay,
  makeTransitionId,
} from '../engine/typingMetrics';
import type {
  MasteryStatus,
  TransitionBiomechanics,
  TransitionRecord,
} from '../types/typing';

function getStatusTextColor(status: MasteryStatus): string {
  if (status === 'weak') return 'text-red-600 dark:text-red-400';
  if (status === 'unverified') return 'text-sky-700 dark:text-sky-400';
  if (status === 'verifying') return 'text-amber-600 dark:text-amber-400';
  if (status === 'verified') return 'text-emerald-700 dark:text-emerald-400';
  return 'text-neutral-500 dark:text-neutral-400';
}

interface TransitionsViewProps {
  transitionRecords: Record<string, TransitionRecord>;
  onDrillTransition: (fromChar: string, toChar: string) => void;
}

type BiomechFilter = 'all' | TransitionBiomechanics;

export function TransitionsView({
  transitionRecords,
  onDrillTransition,
}: TransitionsViewProps) {
  const [filter, setFilter] = useState<BiomechFilter>('all');
  const [search, setSearch] = useState('');
  const [hoveredCell, setHoveredCell] = useState<TransitionRecord | null>(null);

  const rankedTransitions = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s+/g, '');
    return Object.values(transitionRecords)
      .filter((rec) => rec.hits + rec.misses > 0)
      .filter((rec) => (filter === 'all' ? true : rec.biomechanics === filter))
      .filter((rec) => {
        if (!q) return true;
        const pair = `${rec.from}${rec.to}`.toLowerCase();
        const arrow = `${rec.from}->${rec.to}`.toLowerCase();
        return pair.includes(q) || arrow.includes(q);
      })
      .map((rec) => {
        const total = rec.hits + rec.misses;
        const accuracy = total > 0 ? Math.round((rec.hits / total) * 1000) / 10 : 100;
        const avgLatency =
          rec.latencySamples > 0
            ? Math.round(rec.totalLatencyMs / rec.latencySamples)
            : 0;
        const conf = computeTransitionConfidence(rec);
        return {
          rec,
          accuracy,
          avgLatency,
          confidence: conf.confidence,
          status: conf.status,
          statusLabel: conf.label,
          weakness: computeTransitionWeaknessScore(rec),
        };
      })
      .sort((a, b) => b.weakness - a.weakness || a.accuracy - b.accuracy);
  }, [transitionRecords, filter, search]);

  const hoveredStats = useMemo(() => {
    if (!hoveredCell) return null;
    const total = Math.max(1, hoveredCell.hits + hoveredCell.misses);
    const acc = Math.round((hoveredCell.hits / total) * 1000) / 10;
    const lat =
      hoveredCell.latencySamples > 0
        ? Math.round(hoveredCell.totalLatencyMs / hoveredCell.latencySamples)
        : 0;
    const conf = computeTransitionConfidence(hoveredCell);
    return { acc, lat, conf };
  }, [hoveredCell]);

  return (
    <section className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Transition & Hand Calibration Matrix
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Tracks sequential two-key pairs (such as p → y) so adaptive drills isolate awkward hand shifts and finger jumps.
          </p>
        </div>
        <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-typing">
          {rankedTransitions.length} transitions matched
        </div>
      </div>

      {/* 26x26 Alphabetical Transition Matrix + Top Bottlenecks */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                26×26 Bigram Accuracy Grid (From → To)
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Hover a square to inspect or click to drill that exact two-key pair.
              </p>
            </div>
            <div className="text-xs font-mono-typing text-neutral-700 dark:text-neutral-300 min-h-[1.25rem]">
              {hoveredCell && hoveredStats ? (
                <span>
                  {formatTransitionDisplay(hoveredCell.from, hoveredCell.to)} ·{' '}
                  {hoveredStats.acc}% · {hoveredStats.lat}ms ·{' '}
                  <span className={getStatusTextColor(hoveredStats.conf.status)}>
                    {hoveredStats.conf.confidence}% conf ({hoveredStats.conf.label})
                  </span>
                </span>
              ) : (
                <span className="text-neutral-400 dark:text-neutral-500">
                  Hover cell for stats
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="inline-block min-w-[580px]">
              <div className="flex items-center gap-0.5 pl-6 mb-1">
                {ALPHA_KEYS.map((col) => (
                  <div
                    key={col}
                    className="w-[19px] text-center text-[10px] font-mono-typing text-neutral-500 dark:text-neutral-400"
                  >
                    {col}
                  </div>
                ))}
              </div>

              {ALPHA_KEYS.map((rowChar) => (
                <div key={rowChar} className="flex items-center gap-0.5 mb-0.5">
                  <div className="w-6 text-[10px] font-mono-typing text-neutral-500 dark:text-neutral-400 text-right pr-1.5">
                    {rowChar}
                  </div>
                  {ALPHA_KEYS.map((colChar) => {
                    const id = makeTransitionId(rowChar, colChar);
                    const rec = transitionRecords[id];
                    const total = rec ? rec.hits + rec.misses : 0;
                    const conf = rec && total > 0 ? computeTransitionConfidence(rec) : null;

                    let bg = 'bg-neutral-100 dark:bg-neutral-800/70';
                    if (conf) {
                      if (conf.status === 'weak') {
                        bg = 'bg-red-500 dark:bg-red-500/80';
                      } else if (conf.status === 'unverified') {
                        bg = 'bg-sky-400 dark:bg-sky-500/75';
                      } else if (conf.status === 'verifying') {
                        bg = 'bg-amber-400 dark:bg-amber-500/80';
                      } else {
                        bg = 'bg-emerald-500/80 dark:bg-emerald-500/70';
                      }
                    }

                    return (
                      <button
                        key={colChar}
                        type="button"
                        onMouseEnter={() => setHoveredCell(rec ?? null)}
                        onFocus={() => setHoveredCell(rec ?? null)}
                        onClick={() => onDrillTransition(rowChar, colChar)}
                        aria-label={`Drill transition ${rowChar} to ${colChar}`}
                        className={`w-[19px] h-[19px] rounded-[3px] ${bg} hover:ring-2 hover:ring-blue-600 transition-transform cursor-pointer`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-red-500 dark:bg-red-500/80" aria-hidden="true" />
              Needs work
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-amber-400 dark:bg-amber-500/80" aria-hidden="true" />
              Verifying
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-sky-400 dark:bg-sky-500/75" aria-hidden="true" />
              Low confidence (re-testing)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500/80 dark:bg-emerald-500/70" aria-hidden="true" />
              Verified
            </span>
          </div>
        </div>

        {/* Right Panel: Top Calibration Bottlenecks */}
        <div className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-5">
          <div className="pb-3 border-b border-neutral-100 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Top Calibration Bottlenecks
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Transitions ranked highest for adaptive sentence injection.
            </p>
          </div>

          {rankedTransitions.length === 0 ? (
            <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
              Complete a typing drill to detect your slowest or most error-prone transitions.
            </div>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/80 mt-2">
              {rankedTransitions.slice(0, 7).map((item) => (
                <li
                  key={item.rec.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-mono-typing font-semibold text-sm text-neutral-950 dark:text-white">
                      {formatTransitionDisplay(item.rec.from, item.rec.to)}
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {formatBiomechanicsLabel(item.rec.biomechanics)} · {item.rec.hits + item.rec.misses} samples ·{' '}
                      <span className={getStatusTextColor(item.status)}>
                        {item.confidence}% conf ({item.statusLabel})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono-typing">
                      <div className={`font-semibold ${getStatusTextColor(item.status)}`}>
                        {item.accuracy}%
                      </div>
                      <div className="text-neutral-500 dark:text-neutral-400">
                        {item.avgLatency}ms
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDrillTransition(item.rec.from, item.rec.to)}
                      className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-blue-700 dark:text-blue-400 hover:bg-neutral-50 dark:hover:bg-neutral-800 font-medium cursor-pointer"
                    >
                      Drill
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Transition Leaderboard Table */}
      <div className="mt-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="transition-search" className="sr-only">
              Filter transitions
            </label>
            <input
              id="transition-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pair (e.g. py)..."
              className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-2 focus:outline-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'cross-hand', label: 'Cross-hand' },
                { id: 'same-finger', label: 'Same-finger' },
                { id: 'same-hand', label: 'Same-hand' },
                { id: 'space-reset', label: 'Space boundary' },
              ] as Array<{ id: BiomechFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  filter === opt.id
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {rankedTransitions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
            No transition records match this filter yet. Complete a drill in Practice to begin profiling key-to-key calibration.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-5 font-medium">Transition</th>
                  <th className="py-3 px-4 font-medium">Biomechanics</th>
                  <th className="py-3 px-4 font-medium text-right">Hits</th>
                  <th className="py-3 px-4 font-medium text-right">Misses</th>
                  <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-4 font-medium text-right">Confidence</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Latency</th>
                  <th className="py-3 px-4 font-medium text-right">Priority</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {rankedTransitions.slice(0, 60).map((row) => (
                  <tr
                    key={row.rec.id}
                    className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-5 font-mono-typing font-semibold text-sm text-neutral-950 dark:text-white">
                      {formatTransitionDisplay(row.rec.from, row.rec.to)}
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                      {formatBiomechanicsLabel(row.rec.biomechanics)}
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
                    <td className={`py-2.5 px-4 text-right font-mono-typing ${getStatusTextColor(row.status)}`}>
                      {row.confidence}% · {row.statusLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-typing">
                      {row.avgLatency}ms
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-typing font-medium">
                      {row.weakness}
                    </td>
                    <td className="py-2.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onDrillTransition(row.rec.from, row.rec.to)}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                      >
                        Drill Pair
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
