import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeaderBar, type ActiveTab } from './components/HeaderBar';
import { HistoryView } from './components/HistoryView';
import { KeyRecordsView } from './components/KeyRecordsView';
import { SettingsView } from './components/SettingsView';
import { TransitionsView } from './components/TransitionsView';
import { TypingStage, type CompletedDrillSummary } from './components/TypingStage';
import { injectExceptionalKeyIntoText } from './engine/drillTokens';
import {
  CURRICULUM_BATCH_SIZE,
  generateCurriculumBatch,
  pickExceptionalTargetKeys,
} from './engine/adaptiveGenerator';
import {
  CONTROL_KEYS,
  applyKeystrokeToTelemetry,
  calculateDrillMetrics,
  evaluateCurriculumState,
  formatKeyDisplay,
  fromStorageKey,
  getKeyAccuracy,
  getKeyAvgLatency,
  pruneTransitionRecords,
  rankWeakKeys,
  rankWeakTransitions,
  recordSpecialKeyPress,
} from './engine/typingMetrics';
import { auth, googleProvider } from './firebase/firebaseClient';
import {
  loadAndSyncUserWorkspace,
  persistDrillCompletionToCloud,
  persistSettingsToCloud,
  resetTelemetryInCloud,
} from './firebase/typingRepository';
import {
  clearLocalGuestData,
  loadLocalWorkspace,
  saveLocalWorkspace,
} from './utils/localStorageStore';
import type {
  CurriculumPhase,
  CurriculumPlan,
  DrillPrompt,
  DrillSessionRecord,
  DrillSettings,
  KeyRecord,
  KeystrokeEvent,
  TransitionRecord,
  TypingAnalysisResult,
  UserProfileData,
} from './types/typing';

function AppContent() {
  const initialLocal = useRef(loadLocalWorkspace());

  const [activeTab, setActiveTab] = useState<ActiveTab>('practice');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);

  const [settings, setSettings] = useState<DrillSettings>(initialLocal.current.settings);
  const [keyRecords, setKeyRecords] = useState<Record<string, KeyRecord>>(
    initialLocal.current.keyRecords,
  );
  const [transitionRecords, setTransitionRecords] = useState<
    Record<string, TransitionRecord>
  >(initialLocal.current.transitionRecords);
  const [sessions, setSessions] = useState<DrillSessionRecord[]>(
    initialLocal.current.sessions,
  );

  const [forcedTargetKeys, setForcedTargetKeys] = useState<string[] | undefined>(
    undefined,
  );
  const [forcedTargetTransitions, setForcedTargetTransitions] = useState<
    Array<{ from: string; to: string }> | undefined
  >(undefined);

  const [curriculum, setCurriculum] = useState<CurriculumPlan>(() =>
    generateCurriculumBatch({
      keyRecords: initialLocal.current.keyRecords,
      transitionRecords: initialLocal.current.transitionRecords,
      sessionsCount: initialLocal.current.sessions.length,
      mode: initialLocal.current.settings.generatorMode,
      length: initialLocal.current.settings.drillLength,
      includePunctuation: initialLocal.current.settings.includePunctuation,
      includeNumbersSymbols: initialLocal.current.settings.includeNumbersSymbols,
    }),
  );
  const [customPrompt, setCustomPrompt] = useState<DrillPrompt | null>(null);

  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<TypingAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const keyRecordsRef = useRef(keyRecords);
  keyRecordsRef.current = keyRecords;
  const transitionRecordsRef = useRef(transitionRecords);
  transitionRecordsRef.current = transitionRecords;
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const userRef = useRef(user);
  userRef.current = user;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const curriculumRef = useRef(curriculum);
  curriculumRef.current = curriculum;
  const customPromptRef = useRef(customPrompt);
  customPromptRef.current = customPrompt;
  const planRequestIdRef = useRef(0);

  const activePrompt =
    customPrompt ?? curriculum.prompts[curriculum.currentIndex] ?? curriculum.prompts[0];

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyAdaptiveTheme = () => {
      document.documentElement.classList.toggle('dark', media.matches);
    };
    applyAdaptiveTheme();
    media.addEventListener('change', applyAdaptiveTheme);
    return () => media.removeEventListener('change', applyAdaptiveTheme);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }

      try {
        const synced = await loadAndSyncUserWorkspace(nextUser, {
          keyRecords: keyRecordsRef.current,
          transitionRecords: transitionRecordsRef.current,
          sessions: sessionsRef.current,
          settings: settingsRef.current,
        });
        setProfile(synced.profile);
        setKeyRecords(synced.keyRecords);
        setTransitionRecords(synced.transitionRecords);
        setSessions(synced.sessions);
        setSettings(synced.profile.settings);

        saveLocalWorkspace({
          keyRecords: synced.keyRecords,
          transitionRecords: synced.transitionRecords,
          sessions: synced.sessions,
          settings: synced.profile.settings,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync account data.';
        setAuthError(msg);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const requestCurriculumPlan = useCallback(
    async (override?: {
      nextSettings?: DrillSettings;
      keys?: string[];
      transitions?: Array<{ from: string; to: string }>;
    }): Promise<CurriculumPlan> => {
      const cfg = override?.nextSettings ?? settingsRef.current;
      const targetK = override && 'keys' in override ? override.keys : forcedTargetKeys;
      const targetTr =
        override && 'transitions' in override
          ? override.transitions
          : forcedTargetTransitions;

      const assessment = evaluateCurriculumState(
        keyRecordsRef.current,
        transitionRecordsRef.current,
        sessionsRef.current.length,
      );

      const localFallback = generateCurriculumBatch({
        keyRecords: keyRecordsRef.current,
        transitionRecords: transitionRecordsRef.current,
        sessionsCount: sessionsRef.current.length,
        mode: cfg.generatorMode,
        length: cfg.drillLength,
        includePunctuation: cfg.includePunctuation,
        includeNumbersSymbols: cfg.includeNumbersSymbols,
        forcedTargetKeys: targetK,
        forcedTargetTransitions: targetTr,
      });

      if (cfg.generatorMode === 'balanced') {
        return localFallback;
      }

      try {
        const exceptionalKeys = targetTr
          ? []
          : pickExceptionalTargetKeys(keyRecordsRef.current, targetK, 2);

        const resp = await fetch('/api/plan-curriculum', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phase: assessment.phase,
            overallAccuracy: assessment.overallAccuracy,
            avgLatencyMs: assessment.avgLatencyMs,
            weakKeys: assessment.weakKeys.slice(0, 8).map((item) => ({
              key: formatKeyDisplay(item.key),
              accuracy: item.accuracy,
              confidence: item.confidence,
              avgLatencyMs: item.avgLatencyMs,
            })),
            weakTransitions: assessment.weakTransitions.slice(0, 8).map((item) => ({
              transition: `${item.record.from}->${item.record.to}`,
              accuracy: item.accuracy,
              confidence: item.confidence,
              avgLatencyMs: item.avgLatencyMs,
            })),
            slowestTransitions: assessment.slowestTransitions.slice(0, 6).map((item) => ({
              transition: `${item.record.from}->${item.record.to}`,
              accuracy: item.accuracy,
              avgLatencyMs: item.avgLatencyMs,
            })),
            verifyTransitions: assessment.verifyTransitions.slice(0, 6).map((item) => ({
              transition: `${item.record.from}->${item.record.to}`,
              accuracy: item.accuracy,
              confidence: item.confidence,
            })),
            exceptionalKeys,
            forcedTargetKeys: targetK ?? [],
            forcedTargetTransitions: (targetTr ?? []).map((t) => `${t.from}${t.to}`),
            recentSessions: sessionsRef.current.slice(0, 6).map((s) => ({
              wpm: s.wpm,
              accuracy: s.accuracy,
              errors: s.errorCount,
            })),
            mode: cfg.generatorMode,
            length: cfg.drillLength,
            includePunctuation: cfg.includePunctuation,
            includeNumbersSymbols: cfg.includeNumbersSymbols,
          }),
        });

        const data = (await resp.json()) as {
          model?: string;
          phase?: CurriculumPhase;
          headline?: string;
          focusSummary?: string;
          drills?: Array<{ text: string; focus: string }>;
          error?: string;
        };

        if (!resp.ok || !Array.isArray(data.drills) || data.drills.length === 0) {
          throw new Error(data.error || 'Curriculum planning unavailable.');
        }

        const stamp = Date.now();
        const mappedPrompts: DrillPrompt[] = data.drills
          .slice(0, CURRICULUM_BATCH_SIZE)
          .map((item, idx) => {
            let text = item.text;
            if (
              exceptionalKeys.length > 0 &&
              idx === 7 &&
              !text.includes(`⟨${exceptionalKeys[0]}⟩`) &&
              !(exceptionalKeys[0] === 'ENTER' && text.includes('\n'))
            ) {
              text = injectExceptionalKeyIntoText(
                text,
                exceptionalKeys[0],
                targetK?.includes(exceptionalKeys[0]) ? 2 : 1,
              );
            }
            return {
              id: `ai-plan-${stamp}-${idx}`,
              text,
              mode: targetK || targetTr ? 'targeted' : cfg.generatorMode,
              targetKeys: localFallback.prompts[idx]?.targetKeys ?? [],
              targetTransitions: localFallback.prompts[idx]?.targetTransitions ?? [],
              rationale: item.focus,
            };
          });

        // Guarantee strictly 10 drills per curriculum block
        while (mappedPrompts.length < CURRICULUM_BATCH_SIZE) {
          const padIdx = mappedPrompts.length;
          mappedPrompts.push(localFallback.prompts[padIdx] ?? localFallback.prompts[0]);
        }

        setAiError(null);
        return {
          id: `plan-ai-${stamp}`,
          phase: data.phase === 'perfection' ? 'perfection' : assessment.phase,
          headline: data.headline ?? localFallback.headline,
          focusSummary: data.focusSummary ?? localFallback.focusSummary,
          prompts: mappedPrompts,
          currentIndex: 0,
          completedInBatch: 0,
          createdAtMs: stamp,
          source: 'gemini',
          model: data.model,
        };
      } catch (err) {
        if (cfg.generatorMode === 'ai-weird') {
          const message =
            err instanceof Error ? err.message : 'AI curriculum service unavailable.';
          setAiError(`${message} Showing local 10-drill adaptive curriculum instead.`);
        } else {
          setAiError(null);
        }
        return localFallback;
      }
    },
    [forcedTargetKeys, forcedTargetTransitions],
  );

  const replanFullCurriculum = useCallback(
    async (override?: {
      nextSettings?: DrillSettings;
      keys?: string[];
      transitions?: Array<{ from: string; to: string }>;
    }) => {
      const reqId = ++planRequestIdRef.current;
      const cfg = override?.nextSettings ?? settingsRef.current;
      setCustomPrompt(null);
      setAiError(null);

      if (cfg.generatorMode === 'balanced') {
        const instantPlan = await requestCurriculumPlan(override);
        if (reqId !== planRequestIdRef.current) return;
        setCurriculum(instantPlan);
        return;
      }

      setIsGeneratingAi(true);
      try {
        const nextPlan = await requestCurriculumPlan(override);
        if (reqId !== planRequestIdRef.current) return;
        setCurriculum(nextPlan);
      } finally {
        if (reqId === planRequestIdRef.current) {
          setIsGeneratingAi(false);
        }
      }
    },
    [requestCurriculumPlan],
  );

  const handleAdvanceOrStartNextBatch = useCallback(() => {
    if (customPromptRef.current) {
      setCustomPrompt(null);
      return;
    }

    const curr = curriculumRef.current;
    if (curr.currentIndex + 1 < curr.prompts.length) {
      setCurriculum({
        ...curr,
        currentIndex: curr.currentIndex + 1,
      });
      return;
    }

    // Reached end of 10 drills — trigger full re-evaluation
    replanFullCurriculum();
  }, [replanFullCurriculum]);

  const handleSelectCurriculumIndex = (index: number) => {
    setCustomPrompt(null);
    setCurriculum((prev) => ({
      ...prev,
      currentIndex: Math.max(0, Math.min(prev.prompts.length - 1, index)),
    }));
    setActiveTab('practice');
  };

  const handleRunAnalysis = async () => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const weakKeys = rankWeakKeys(keyRecordsRef.current, 10, false).map((item) => ({
        key: formatKeyDisplay(item.key),
        accuracy: item.accuracy,
        confidence: item.confidence,
        avgLatencyMs: item.avgLatencyMs,
        hits: item.record.hits,
        misses: item.record.misses,
        confusedWith: Object.entries(item.record.confusedWith ?? {})
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k, count]) => `${formatKeyDisplay(fromStorageKey(k))}:${count}`),
      }));

      const weakTransitions = rankWeakTransitions(
        transitionRecordsRef.current,
        10,
        false,
      ).map((item) => ({
        transition: `${item.record.from}->${item.record.to}`,
        biomechanics: item.record.biomechanics,
        accuracy: item.accuracy,
        confidence: item.confidence,
        status: item.status,
        avgLatencyMs: item.avgLatencyMs,
        hits: item.record.hits,
        misses: item.record.misses,
      }));

      const controlKeys = Object.values(keyRecordsRef.current)
        .filter((rec) => CONTROL_KEYS.has(rec.key))
        .map((rec) => ({
          key: formatKeyDisplay(rec.key),
          accuracy: Math.round(getKeyAccuracy(rec) * 10) / 10,
          avgLatencyMs: getKeyAvgLatency(rec),
          hits: rec.hits,
          misses: rec.misses,
        }));

      const recentSessions = sessionsRef.current.slice(0, 6).map((s) => ({
        wpm: s.wpm,
        accuracy: s.accuracy,
        errors: s.errorCount,
        mode: s.mode,
      }));

      const resp = await fetch('/api/analyze-typing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weakKeys,
          weakTransitions,
          controlKeys,
          recentSessions,
        }),
      });
      const data = (await resp.json()) as TypingAnalysisResult & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Analysis failed.');
      }
      setAnalysis(data);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to run competency analysis.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled.';
      setAuthError(msg);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    const freshLocal = clearLocalGuestData(settingsRef.current);
    setProfile(null);
    setKeyRecords(freshLocal.keyRecords);
    setTransitionRecords(freshLocal.transitionRecords);
    setSessions(freshLocal.sessions);
  };

  const handleUpdateSettings = (partial: Partial<DrillSettings>) => {
    const nextSettings: DrillSettings = {
      ...settingsRef.current,
      ...partial,
      theme: 'adaptive',
      includePunctuation: true,
      includeNumbersSymbols: true,
    };
    setSettings(nextSettings);
    saveLocalWorkspace({
      keyRecords: keyRecordsRef.current,
      transitionRecords: transitionRecordsRef.current,
      sessions: sessionsRef.current,
      settings: nextSettings,
    });

    if (userRef.current && profileRef.current) {
      setProfile({ ...profileRef.current, settings: nextSettings });
      persistSettingsToCloud(userRef.current.uid, nextSettings).catch(() => {});
    }

    if (
      partial.generatorMode !== undefined ||
      partial.drillLength !== undefined
    ) {
      replanFullCurriculum({ nextSettings });
    }
  };

  const handleKeystroke = useCallback((event: KeystrokeEvent) => {
    const updated = applyKeystrokeToTelemetry(
      keyRecordsRef.current,
      transitionRecordsRef.current,
      event,
    );
    keyRecordsRef.current = updated.keyRecords;
    transitionRecordsRef.current = updated.transitionRecords;
    setKeyRecords(updated.keyRecords);
    setTransitionRecords(updated.transitionRecords);
  }, []);

  const handleControlKey = useCallback(
    (controlKey: string, correct: boolean, latencyMs: number) => {
      const nextKeys = recordSpecialKeyPress(
        keyRecordsRef.current,
        controlKey,
        correct,
        latencyMs,
        Date.now(),
      );
      keyRecordsRef.current = nextKeys;
      setKeyRecords(nextKeys);
    },
    [],
  );

  const handleCompleteDrill = useCallback(
    (
      events: KeystrokeEvent[],
      durationMs: number,
      stepCount?: number,
    ): CompletedDrillSummary => {
      const currPrompt =
        customPromptRef.current ??
        curriculumRef.current.prompts[curriculumRef.current.currentIndex] ??
        curriculumRef.current.prompts[0];

      const targetSteps = stepCount ?? currPrompt.text.length;
      const metrics = calculateDrillMetrics(
        events,
        durationMs,
        targetSteps,
      );

      const sessionRecord: DrillSessionRecord = {
        id: `sess_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        text: currPrompt.text,
        wpm: metrics.wpm,
        rawWpm: metrics.rawWpm,
        accuracy: metrics.accuracy,
        durationMs: Math.round(durationMs),
        charCount: targetSteps,
        errorCount: metrics.errorCount,
        mode: currPrompt.mode,
        targetKeys: currPrompt.targetKeys,
        targetTransitions: currPrompt.targetTransitions,
        createdAtMs: Date.now(),
      };

      const nextSessions = [sessionRecord, ...sessionsRef.current].slice(0, 80);
      const prunedTransitions = pruneTransitionRecords(transitionRecordsRef.current);

      sessionsRef.current = nextSessions;
      transitionRecordsRef.current = prunedTransitions;
      setSessions(nextSessions);
      setTransitionRecords(prunedTransitions);

      saveLocalWorkspace({
        keyRecords: keyRecordsRef.current,
        transitionRecords: prunedTransitions,
        sessions: nextSessions,
        settings: settingsRef.current,
      });

      if (userRef.current && profileRef.current) {
        const nextProfile: UserProfileData = {
          ...profileRef.current,
          totalCharsTyped: profileRef.current.totalCharsTyped + currPrompt.text.length,
          totalErrors: profileRef.current.totalErrors + metrics.errorCount,
          totalSessions: profileRef.current.totalSessions + 1,
          bestWpm: Math.max(profileRef.current.bestWpm, metrics.wpm),
        };
        profileRef.current = nextProfile;
        setProfile(nextProfile);

        persistDrillCompletionToCloud(
          userRef.current.uid,
          nextProfile,
          keyRecordsRef.current,
          prunedTransitions,
          sessionRecord,
        ).catch((err) => {
          setAuthError(
            err instanceof Error ? err.message : 'Failed to sync drill to cloud.',
          );
        });
      }

      // Immediately return to the Start Drill gate for the next drill (or re-plan a fresh 10-drill pack after Drill 10)
      if (customPromptRef.current) {
        setCustomPrompt(null);
      } else {
        const currPlan = curriculumRef.current;
        const finishedIndex = currPlan.currentIndex;

        if (finishedIndex < currPlan.prompts.length - 1) {
          setCurriculum((prev) => ({
            ...prev,
            currentIndex: finishedIndex + 1,
            completedInBatch: Math.max(prev.completedInBatch, finishedIndex + 1),
          }));
        } else {
          replanFullCurriculum();
        }
      }

      return {
        wpm: metrics.wpm,
        rawWpm: metrics.rawWpm,
        accuracy: metrics.accuracy,
        durationMs,
        errorCount: metrics.errorCount,
        stumbledKeys: metrics.stumbledKeys,
        stumbledTransitions: metrics.stumbledTransitions,
      };
    },
    [replanFullCurriculum],
  );

  const handleDrillSpecificKey = (key: string) => {
    const target = CONTROL_KEYS.has(key) ? key : key.toLowerCase();
    setForcedTargetKeys([target]);
    setForcedTargetTransitions(undefined);
    setActiveTab('practice');
    replanFullCurriculum({ keys: [target], transitions: undefined });
  };

  const handleDrillSpecificTransition = (fromChar: string, toChar: string) => {
    const pair = [{ from: fromChar.toLowerCase(), to: toChar.toLowerCase() }];
    setForcedTargetKeys([fromChar.toLowerCase(), toChar.toLowerCase()]);
    setForcedTargetTransitions(pair);
    setActiveTab('practice');
    replanFullCurriculum({
      keys: [fromChar.toLowerCase(), toChar.toLowerCase()],
      transitions: pair,
    });
  };

  const handleClearTargetOverride = () => {
    setForcedTargetKeys(undefined);
    setForcedTargetTransitions(undefined);
    replanFullCurriculum({ keys: undefined, transitions: undefined });
  };

  const handlePracticeCustomText = (text: string, rationale: string) => {
    setCustomPrompt({
      id: `custom-${Date.now()}`,
      text,
      mode: 'targeted',
      targetKeys: [],
      targetTransitions: [],
      rationale,
    });
    setActiveTab('practice');
  };

  const handleResetAllData = async () => {
    const cleared = clearLocalGuestData(settingsRef.current);
    setKeyRecords(cleared.keyRecords);
    setTransitionRecords(cleared.transitionRecords);
    setSessions(cleared.sessions);
    setAnalysis(null);
    keyRecordsRef.current = cleared.keyRecords;
    transitionRecordsRef.current = cleared.transitionRecords;
    sessionsRef.current = cleared.sessions;

    if (userRef.current && profileRef.current) {
      await resetTelemetryInCloud(userRef.current.uid);
      setProfile({
        ...profileRef.current,
        totalCharsTyped: 0,
        totalErrors: 0,
        totalSessions: 0,
        bestWpm: 0,
      });
    }
    setForcedTargetKeys(undefined);
    setForcedTargetTransitions(undefined);
    replanFullCurriculum({ keys: undefined, transitions: undefined });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8f6] dark:bg-[#111214] text-[#141518] dark:text-[#f1f2f4] transition-colors">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {authError ? (
        <div
          role="alert"
          className="max-w-6xl mx-auto mt-4 px-4 py-2.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 text-xs flex items-center justify-between gap-4 w-[calc(100%-3rem)]"
        >
          <span className="break-words">{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <main className="flex-1">
        {activeTab === 'practice' && (
          <TypingStage
            prompt={activePrompt}
            settings={settings}
            isGeneratingAi={isGeneratingAi}
            aiError={aiError}
            hasActiveTargetOverride={Boolean(
              forcedTargetKeys || forcedTargetTransitions,
            )}
            isCustomDrill={Boolean(customPrompt)}
            batchIndex={curriculum.currentIndex}
            batchTotal={curriculum.prompts.length}
            onClearTargetOverride={handleClearTargetOverride}
            onSwitchToAdaptive={() =>
              handleUpdateSettings({ generatorMode: 'adaptive' })
            }
            onAdvanceDrill={handleAdvanceOrStartNextBatch}
            onKeystroke={handleKeystroke}
            onControlKey={handleControlKey}
            onCompleteDrill={handleCompleteDrill}
          />
        )}

        {activeTab === 'keys' && (
          <KeyRecordsView
            keyRecords={keyRecords}
            transitionRecords={transitionRecords}
            curriculum={curriculum}
            isPlanningCurriculum={isGeneratingAi}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            analysisError={analysisError}
            onRunAnalysis={handleRunAnalysis}
            onPracticeText={handlePracticeCustomText}
            onDrillKey={handleDrillSpecificKey}
            onDrillTransition={handleDrillSpecificTransition}
            onSelectCurriculumIndex={handleSelectCurriculumIndex}
            onReplanCurriculum={() => replanFullCurriculum()}
          />
        )}

        {activeTab === 'transitions' && (
          <TransitionsView
            transitionRecords={transitionRecords}
            onDrillTransition={handleDrillSpecificTransition}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            sessions={sessions}
            keyRecords={keyRecords}
            transitionRecords={transitionRecords}
            isSignedIn={Boolean(user)}
            onReplayText={(text) =>
              handlePracticeCustomText(
                text,
                'Replaying a previous drill from your history.',
              )
            }
            onResetAllData={handleResetAllData}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
