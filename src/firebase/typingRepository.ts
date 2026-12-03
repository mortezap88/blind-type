import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, db, handleFirestoreError } from './firebaseClient';
import {
  mergeKeyRecords,
  mergeSessionLists,
  mergeTransitionRecords,
  pruneTransitionRecords,
} from '../engine/typingMetrics';
import type {
  DrillSessionRecord,
  DrillSettings,
  KeyRecord,
  TransitionRecord,
  UserProfileData,
} from '../types/typing';

export interface CloudWorkspaceState {
  profile: UserProfileData;
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  sessions: DrillSessionRecord[];
}

function sanitizeDisplayName(name: string | null): string {
  return (name ?? 'Typist').slice(0, 120);
}

function sanitizePhotoUrl(url: string | null): string {
  return (url ?? '').slice(0, 500);
}

function sanitizeSettings(settings: Partial<DrillSettings>): DrillSettings {
  return {
    generatorMode: settings.generatorMode ?? 'adaptive',
    drillLength: settings.drillLength ?? 'long',
    errorMode: settings.errorMode ?? 'stop',
    soundEnabled: Boolean(settings.soundEnabled),
    theme: 'adaptive',
    includePunctuation: true,
    includeNumbersSymbols: true,
  };
}

export async function loadAndSyncUserWorkspace(
  user: User,
  localData: {
    keyRecords: Record<string, KeyRecord>;
    transitionRecords: Record<string, TransitionRecord>;
    sessions: DrillSessionRecord[];
    settings: DrillSettings;
  },
): Promise<CloudWorkspaceState> {
  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const keysDocPath = `users/${uid}/telemetry/keys`;
  const transitionsDocPath = `users/${uid}/telemetry/transitions`;
  const sessionsCollectionPath = `users/${uid}/sessions`;

  const userRef = doc(db, 'users', uid);
  const keysRef = doc(db, 'users', uid, 'telemetry', 'keys');
  const transitionsRef = doc(db, 'users', uid, 'telemetry', 'transitions');
  const sessionsCol = collection(db, 'users', uid, 'sessions');

  let existingProfileSnap;
  try {
    existingProfileSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  let existingKeysSnap;
  try {
    existingKeysSnap = await getDoc(keysRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, keysDocPath);
  }

  let existingTrSnap;
  try {
    existingTrSnap = await getDoc(transitionsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, transitionsDocPath);
  }

  let existingSessionsSnap;
  try {
    const q = query(
      sessionsCol,
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    existingSessionsSnap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sessionsCollectionPath);
  }

  const cloudKeys: Record<string, KeyRecord> = existingKeysSnap.exists()
    ? ((existingKeysSnap.data().records as Record<string, KeyRecord>) ?? {})
    : {};
  const cloudTransitions: Record<string, TransitionRecord> = existingTrSnap.exists()
    ? ((existingTrSnap.data().records as Record<string, TransitionRecord>) ?? {})
    : {};

  const cloudSessions: DrillSessionRecord[] = existingSessionsSnap.docs.map((d) => {
    const data = d.data();
    const createdAtMs =
      data.createdAt && typeof data.createdAt.toMillis === 'function'
        ? data.createdAt.toMillis()
        : Date.now();
    return {
      id: d.id,
      text: String(data.text ?? ''),
      wpm: Number(data.wpm ?? 0),
      rawWpm: Number(data.rawWpm ?? 0),
      accuracy: Number(data.accuracy ?? 100),
      durationMs: Number(data.durationMs ?? 0),
      charCount: Number(data.charCount ?? 0),
      errorCount: Number(data.errorCount ?? 0),
      mode: String(data.mode ?? 'adaptive'),
      targetKeys: Array.isArray(data.targetKeys) ? data.targetKeys.map(String) : [],
      targetTransitions: Array.isArray(data.targetTransitions)
        ? data.targetTransitions.map(String)
        : [],
      createdAtMs,
    };
  });

  const hasLocalProgress =
    Object.keys(localData.keyRecords).length > 0 || localData.sessions.length > 0;

  const mergedKeys = mergeKeyRecords(cloudKeys, localData.keyRecords);
  const mergedTransitions = pruneTransitionRecords(
    mergeTransitionRecords(cloudTransitions, localData.transitionRecords),
  );
  const mergedSessions = mergeSessionLists(cloudSessions, localData.sessions, 60);

  const localTotalChars = localData.sessions.reduce((acc, s) => acc + s.charCount, 0);
  const localTotalErrors = localData.sessions.reduce((acc, s) => acc + s.errorCount, 0);
  const localBestWpm = localData.sessions.reduce((acc, s) => Math.max(acc, s.wpm), 0);

  let profile: UserProfileData;

  if (!existingProfileSnap.exists()) {
    profile = {
      uid,
      displayName: sanitizeDisplayName(user.displayName),
      photoURL: sanitizePhotoUrl(user.photoURL),
      totalCharsTyped: localTotalChars,
      totalErrors: localTotalErrors,
      totalSessions: localData.sessions.length,
      bestWpm: localBestWpm,
      settings: sanitizeSettings(localData.settings),
      };
    try {
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userDocPath);
    }
  } else {
    const raw = existingProfileSnap.data();
    const existingSettings = raw.settings
      ? sanitizeSettings(raw.settings as DrillSettings)
      : sanitizeSettings(localData.settings);

    profile = {
      uid,
      displayName: sanitizeDisplayName(user.displayName ?? raw.displayName),
      photoURL: sanitizePhotoUrl(user.photoURL ?? raw.photoURL),
      totalCharsTyped: Number(raw.totalCharsTyped ?? 0) + (hasLocalProgress ? localTotalChars : 0),
      totalErrors: Number(raw.totalErrors ?? 0) + (hasLocalProgress ? localTotalErrors : 0),
      totalSessions: Number(raw.totalSessions ?? 0) + (hasLocalProgress ? localData.sessions.length : 0),
      bestWpm: Math.max(Number(raw.bestWpm ?? 0), localBestWpm),
      settings: existingSettings,
    };

    try {
      if (hasLocalProgress) {
        await updateDoc(userRef, {
          displayName: profile.displayName,
          photoURL: profile.photoURL,
          totalCharsTyped: profile.totalCharsTyped,
          totalErrors: profile.totalErrors,
          totalSessions: profile.totalSessions,
          bestWpm: profile.bestWpm,
          settings: profile.settings,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: profile.displayName,
          photoURL: profile.photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userDocPath);
    }
  }

  // Ensure telemetry docs exist / are synced after parent profile doc exists
  if (!existingKeysSnap.exists()) {
    try {
      await setDoc(keysRef, {
        uid,
        records: mergedKeys,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, keysDocPath);
    }
  } else if (hasLocalProgress) {
    try {
      await updateDoc(keysRef, {
        records: mergedKeys,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, keysDocPath);
    }
  }

  if (!existingTrSnap.exists()) {
    try {
      await setDoc(transitionsRef, {
        uid,
        records: mergedTransitions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, transitionsDocPath);
    }
  } else if (hasLocalProgress) {
    try {
      await updateDoc(transitionsRef, {
        records: mergedTransitions,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, transitionsDocPath);
    }
  }

  // Persist any local guest sessions that weren't in cloud yet
  const cloudSessionIds = new Set(cloudSessions.map((s) => s.id));
  const unsyncedSessions = localData.sessions.filter((s) => !cloudSessionIds.has(s.id)).slice(0, 20);
  if (unsyncedSessions.length > 0) {
    const batch = writeBatch(db);
    for (const s of unsyncedSessions) {
      const safeId = s.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      batch.set(doc(db, 'users', uid, 'sessions', safeId), {
        uid,
        text: s.text.slice(0, 1000),
        wpm: Number(s.wpm),
        rawWpm: Number(s.rawWpm),
        accuracy: Number(s.accuracy),
        durationMs: Math.max(0, Math.round(s.durationMs)),
        charCount: Math.max(1, Math.min(1000, Math.round(s.charCount))),
        errorCount: Math.max(0, Math.round(s.errorCount)),
        mode: s.mode.slice(0, 40),
        targetKeys: s.targetKeys.slice(0, 20).map((k) => String(k).slice(0, 16)),
        targetTransitions: s.targetTransitions.slice(0, 20).map((t) => String(t).slice(0, 16)),
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, sessionsCollectionPath);
    }
  }

  return {
    profile,
    keyRecords: mergedKeys,
    transitionRecords: mergedTransitions,
    sessions: mergedSessions,
  };
}

export async function persistDrillCompletionToCloud(
  uid: string,
  profile: UserProfileData,
  keyRecords: Record<string, KeyRecord>,
  transitionRecords: Record<string, TransitionRecord>,
  session: DrillSessionRecord,
): Promise<void> {
  const safeSessionId = session.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const prunedTransitions = pruneTransitionRecords(transitionRecords);

  const batch = writeBatch(db);

  batch.update(doc(db, 'users', uid), {
    totalCharsTyped: profile.totalCharsTyped,
    totalErrors: profile.totalErrors,
    totalSessions: profile.totalSessions,
    bestWpm: profile.bestWpm,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid, 'telemetry', 'keys'), {
    records: keyRecords,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid, 'telemetry', 'transitions'), {
    records: prunedTransitions,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', uid, 'sessions', safeSessionId), {
    uid,
    text: session.text.slice(0, 1000),
    wpm: Number(session.wpm),
    rawWpm: Number(session.rawWpm),
    accuracy: Number(session.accuracy),
    durationMs: Math.max(0, Math.round(session.durationMs)),
    charCount: Math.max(1, Math.min(1000, Math.round(session.charCount))),
    errorCount: Math.max(0, Math.round(session.errorCount)),
    mode: session.mode.slice(0, 40),
    targetKeys: session.targetKeys.slice(0, 20).map((k) => String(k).slice(0, 16)),
    targetTransitions: session.targetTransitions.slice(0, 20).map((t) => String(t).slice(0, 16)),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function persistSettingsToCloud(
  uid: string,
  settings: DrillSettings,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      settings: sanitizeSettings(settings),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetTelemetryInCloud(uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    totalCharsTyped: 0,
    totalErrors: 0,
    totalSessions: 0,
    bestWpm: 0,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'telemetry', 'keys'), {
    records: {},
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'telemetry', 'transitions'), {
    records: {},
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
