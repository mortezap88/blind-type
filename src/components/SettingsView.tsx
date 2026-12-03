import { RotateCcw } from 'lucide-react';
import { DEFAULT_SETTINGS } from '../utils/localStorageStore';
import type {
  DrillLength,
  DrillSettings,
  ErrorMode,
  GeneratorMode,
} from '../types/typing';

interface SettingsViewProps {
  settings: DrillSettings;
  onUpdateSettings: (partial: Partial<DrillSettings>) => void;
}

const GENERATOR_OPTIONS: Array<{
  id: GeneratorMode;
  label: string;
  description: string;
}> = [
  {
    id: 'adaptive',
    label: 'Adaptive',
    description:
      'Builds 10-sentence blocks weighted toward weak keys and re-evaluates after every 10th drill.',
  },
  {
    id: 'transitions',
    label: 'Transitions',
    description:
      'Plans 10-drill sequences packing troublesome two-key pairs (like p → y), adding synthetic words if needed.',
  },
  {
    id: 'ai-weird',
    label: 'AI Surreal',
    description:
      'Uses Gemini 3.5 Flash-Lite (high thinking) to plan 10 surreal sentence drills and re-evaluate every 10th session.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description:
      'Neutral 10-sentence calibration blocks across all rows without weakness weighting.',
  },
];

const LENGTH_OPTIONS: Array<{ id: DrillLength; label: string; detail: string }> = [
  { id: 'short', label: 'Short', detail: '~10 words' },
  { id: 'medium', label: 'Medium', detail: '~16 words' },
  { id: 'long', label: 'Long', detail: '~24 words' },
];

const ERROR_MODE_OPTIONS: Array<{
  id: ErrorMode;
  label: string;
  description: string;
}> = [
  {
    id: 'stop',
    label: 'Stop on Mistake',
    description:
      'Holds the cursor until you press the exact expected key so hand calibration sticks.',
  },
  {
    id: 'flow',
    label: 'Flow',
    description:
      'Highlights errors inline and advances immediately; Backspace lets you correct.',
  },
];

export function SettingsView({ settings, onUpdateSettings }: SettingsViewProps) {
  return (
    <section className="max-w-4xl mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Practice Settings
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Configure how drills are generated, how mistakes are handled, and what characters appear.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ ...DEFAULT_SETTINGS })}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to Defaults</span>
        </button>
      </div>

      <div className="mt-6 space-y-6">
        {/* Drill Generator Mode */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-6">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Sentence Generation Mode
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
            Drills are planned in 10-sentence blocks; after finishing Drill 10, telemetry is re-evaluated to fix remaining issues or push from good to perfect.
          </p>

          <div
            role="radiogroup"
            aria-label="Sentence generation mode"
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {GENERATOR_OPTIONS.map((opt) => {
              const active = settings.generatorMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdateSettings({ generatorMode: opt.id })}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-700 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="text-sm font-medium text-neutral-950 dark:text-white">
                    {opt.label}
                  </div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                    {opt.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drill Length & Mistake Handling */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-6">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Sentence Length
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
              Default is Long (~24 words) for sustained transition calibration.
            </p>

            <div
              role="radiogroup"
              aria-label="Sentence length"
              className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg"
            >
              {LENGTH_OPTIONS.map((len) => {
                const active = settings.drillLength === len.id;
                return (
                  <button
                    key={len.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdateSettings({ drillLength: len.id })}
                    className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    <div>{len.label}</div>
                    <div className="text-[10px] opacity-75 mt-0.5">{len.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] p-6">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Mistake Handling
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
              Controls whether mistakes pause progression until corrected.
            </p>

            <div role="radiogroup" aria-label="Mistake handling" className="space-y-2">
              {ERROR_MODE_OPTIONS.map((em) => {
                const active = settings.errorMode === em.id;
                return (
                  <button
                    key={em.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdateSettings({ errorMode: em.id })}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-700 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {em.label}
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                      {em.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Audio & Adaptive Theme */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17191c] divide-y divide-neutral-100 dark:divide-neutral-800">
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-neutral-950 dark:text-white">
                Keyclick Audio Feedback
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Plays subtle synthesized mechanical clicks on valid presses and a soft thud on mistakes.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEnabled}
              aria-label="Toggle keyclick audio"
              onClick={() =>
                onUpdateSettings({ soundEnabled: !settings.soundEnabled })
              }
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.soundEnabled
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {settings.soundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-neutral-950 dark:text-white">
                Color Theme
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Always adaptive — automatically follows your device&apos;s light or dark appearance.
              </div>
            </div>
            <span className="text-xs font-mono-typing text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0">
              Adaptive (System)
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
