import type {
  DrillSessionRecord,
  DrillSettings,
  KeyRecord,
  TransitionRecord,
} from '../types/typing';

const STORAGE_KEY_V1 = 'keyweave_guest_workspace_v1';
const STORAGE_KEY = 'keyweave_guest_workspace_v2';

export interface LocalWorkspaceData {
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  sessions: DrillSessionRecord[];
  settings: DrillSettings;
}

export const DEFAULT_SETTINGS: DrillSettings = {
  generatorMode: 'adaptive',
  drillLength: 'long',
  errorMode: 'stop',
  soundEnabled: false,
  theme: 'adaptive',
  includePunctuation: true,
  includeNumbersSymbols: true,
};

export function loadLocalWorkspace(): LocalWorkspaceData {
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<LocalWorkspaceData>;
      return {
        keyRecords: parsed.keyRecords ?? {},
        transitionRecords: parsed.transitionRecords ?? {},
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
          theme: 'adaptive',
          includePunctuation: true,
          includeNumbersSymbols: true,
        },
      };
    }

    // Migrate typed records from v1 while applying the new default settings
    const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as Partial<LocalWorkspaceData>;
      const migrated: LocalWorkspaceData = {
        keyRecords: parsedV1.keyRecords ?? {},
        transitionRecords: parsedV1.transitionRecords ?? {},
        sessions: Array.isArray(parsedV1.sessions) ? parsedV1.sessions : [],
        settings: { ...DEFAULT_SETTINGS },
      };
      saveLocalWorkspace(migrated);
      return migrated;
    }

    return {
      keyRecords: {},
      transitionRecords: {},
      sessions: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  } catch {
    return {
      keyRecords: {},
      transitionRecords: {},
      sessions: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

export function saveLocalWorkspace(data: LocalWorkspaceData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function clearLocalGuestData(keepSettings: DrillSettings): LocalWorkspaceData {
  const fresh: LocalWorkspaceData = {
    keyRecords: {},
    transitionRecords: {},
    sessions: [],
    settings: { ...keepSettings, theme: 'adaptive' },
  };
  saveLocalWorkspace(fresh);
  return fresh;
}
