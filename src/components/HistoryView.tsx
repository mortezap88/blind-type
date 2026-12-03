import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { formatPromptPreview } from '../engine/drillTokens';
import type { DrillSessionRecord, KeyRecord, TransitionRecord } from '../types/typing';

interface HistoryViewProps {
  sessions: DrillSessionRecord[];
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  isSignedIn: boolean;
  onReplayText: (text: string) => void;
  onResetAllData: () => Promise<void>;
}

export function HistoryView({
  sessions,
  keyRecords,
  transitionRecords,
  isSignedIn,
  onReplayText,
  onResetAllData,
}: HistoryViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const totalChars = sessions.reduce((acc, s) => acc + s.charCount, 0);
  const totalErrors = sessions.reduce((acc, s) => acc + s.errorCount, 0);
  const bestWpm = sessions.reduce((acc, s) => Math.max(acc, s.wpm), 0);
  const avgAccuracy =
    sessions.length > 0
      ? Math.round(
          (sessions.reduce((acc, s) => acc + s.accuracy, 0) / sessions.length) * 10,
        ) / 10
      : 100;

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sessions,
      keyRecords,
      transitionRecords,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `keyweave-telemetry-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await onResetAllData();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Session History & Data Export
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {isSignedIn
              ? 'Synced to your Google account in Firestore.'
              : 'Stored locally in this browser. Sign in with Google to sync across devices.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 cursor-pointer"
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Records</span>
            </button>
          )}
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Completed drills</div>
          <div className="text-2xl font-semibold font-mono-typing text-neutral-950 dark:text-white mt-1">
            {sessions.length}
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Best speed</div>
          <div className="text-2xl font-semibold font-mono-typing text-neutral-950 dark:text-white mt-1">
            {bestWpm} WPM
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Average accuracy</div>
          <div className="text-2xl font-semibold font-mono-typing text-neutral-950 dark:text-white mt-1">
            {avgAccuracy}%
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Chars · Errors</div>
          <div className="text-2xl font-semibold font-mono-typing text-neutral-950 dark:text-white mt-1">
            {totalChars} · {totalErrors}
          </div>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="mt-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] overflow-hidden">
        {sessions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
            No completed drills yet. Finish a sentence in Practice to see your session log here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-5 font-medium">When</th>
                  <th className="py-3 px-4 font-medium">Mode</th>
                  <th className="py-3 px-4 font-medium text-right">WPM</th>
                  <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-4 font-medium text-right">Errors</th>
                  <th className="py-3 px-4 font-medium">Prompt</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {sessions.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 text-neutral-500 dark:text-neutral-400 whitespace-nowrap font-mono-typing">
                      {new Date(s.createdAtMs).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 capitalize text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                      {s.mode}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-typing font-semibold text-neutral-950 dark:text-white">
                      {s.wpm}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-typing">
                      {s.accuracy}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono-typing">
                      {s.errorCount}
                    </td>
                    <td className="py-3 px-4 font-mono-typing text-neutral-600 dark:text-neutral-400 max-w-md truncate">
                      {formatPromptPreview(s.text)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onReplayText(s.text)}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                      >
                        Replay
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
