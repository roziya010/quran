import {
  AppSettings,
  AyahMemoryState,
  JuzSummary,
  QuranDataset,
  RecitationSessionReport,
} from '../types';

const DB_NAME = 'hifz_al_bayan_db';
const DB_VERSION = 1;

const STORE_QURAN = 'quran_store';
const STORE_SESSIONS = 'recitation_sessions';
const STORE_MEMORY = 'ayah_memory';
const STORE_SETTINGS = 'app_settings';

const INTERUPTED_KEY = 'hifz_interrupted_recitation_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  dailyGoalAyahs: 10,
  vibrationEnabled: true,
  mushafFontSize: 28,
  defaultHideMode: 'blind',
  speechLang: 'ar-SA',
  darkMode: false,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QURAN)) {
        db.createObjectStore(STORE_QURAN);
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEMORY)) {
        db.createObjectStore(STORE_MEMORY, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(storeName: string, value: T, key?: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    if (key !== undefined) {
      store.put(value, key);
    } else {
      store.put(value);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCompleteQuran(): Promise<{
  dataset: QuranDataset;
  loadedFromCache: boolean;
}> {
  try {
    const cached = await idbGet<QuranDataset>(STORE_QURAN, 'complete_uthmani_v1');
    if (cached && cached.surahs?.length === 114 && cached.totalAyahs === 6236) {
      return { dataset: cached, loadedFromCache: true };
    }
  } catch {
    // Proceed to fetch from bundled /data/quran-complete.json
  }

  const res = await fetch('/data/quran-complete.json');
  if (!res.ok) {
    throw new Error(`Failed to load verified Quran database (HTTP ${res.status}).`);
  }
  const dataset = (await res.json()) as QuranDataset;
  if (!dataset?.surahs || dataset.surahs.length !== 114) {
    throw new Error('Quran database verification failed: expected 114 Surahs.');
  }

  try {
    await idbPut(STORE_QURAN, dataset, 'complete_uthmani_v1');
  } catch (err) {
    console.warn('Could not persist Quran JSON to IndexedDB:', err);
  }

  return { dataset, loadedFromCache: false };
}

export function buildJuzSummaries(dataset: QuranDataset): JuzSummary[] {
  const juzBuckets = new Map<
    number,
    {
      startSurah: number;
      startSurahName: string;
      startAyah: number;
      endSurah: number;
      endSurahName: string;
      endAyah: number;
      ayahCount: number;
    }
  >();

  for (const surah of dataset.surahs) {
    for (const ayah of surah.ayahs) {
      const existing = juzBuckets.get(ayah.j);
      if (!existing) {
        juzBuckets.set(ayah.j, {
          startSurah: surah.number,
          startSurahName: surah.englishName,
          startAyah: ayah.i,
          endSurah: surah.number,
          endSurahName: surah.englishName,
          endAyah: ayah.i,
          ayahCount: 1,
        });
      } else {
        existing.endSurah = surah.number;
        existing.endSurahName = surah.englishName;
        existing.endAyah = ayah.i;
        existing.ayahCount += 1;
      }
    }
  }

  return Array.from({ length: 30 }, (_, idx) => {
    const j = idx + 1;
    const b = juzBuckets.get(j);
    return {
      juzNumber: j,
      startSurah: b?.startSurah || 1,
      startSurahName: b?.startSurahName || '',
      startAyah: b?.startAyah || 1,
      endSurah: b?.endSurah || 1,
      endSurahName: b?.endSurahName || '',
      endAyah: b?.endAyah || 1,
      ayahCount: b?.ayahCount || 0,
    };
  });
}

export async function listRecitationSessions(): Promise<RecitationSessionReport[]> {
  try {
    const all = await idbGetAll<RecitationSessionReport>(STORE_SESSIONS);
    return all.sort((a, b) => b.timestamp - a.timestamp);
  } catch {
    return [];
  }
}

export async function saveRecitationSession(report: RecitationSessionReport): Promise<void> {
  await idbPut(STORE_SESSIONS, report);
}

export async function getAllAyahMemory(): Promise<Record<string, AyahMemoryState>> {
  try {
    const list = await idbGetAll<AyahMemoryState>(STORE_MEMORY);
    const map: Record<string, AyahMemoryState> = {};
    for (const item of list) {
      map[item.key] = item;
    }
    return map;
  } catch {
    return {};
  }
}

export async function upsertAyahMemoryBatch(states: AyahMemoryState[]): Promise<void> {
  if (!states.length) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORY, 'readwrite');
    const store = tx.objectStore(STORE_MEMORY);
    for (const st of states) {
      store.put(st);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateMemoryFromSession(
  dataset: QuranDataset,
  report: RecitationSessionReport,
  currentMemory: Record<string, AyahMemoryState>
): Promise<Record<string, AyahMemoryState>> {
  const surah = dataset.surahs.find((s) => s.number === report.surahNumber);
  if (!surah) return currentMemory;

  const updates: AyahMemoryState[] = [];
  const nextMap = { ...currentMemory };

  for (const ayahNum of report.ayahsCompletedCorrectly) {
    const ayahObj = surah.ayahs.find((a) => a.i === ayahNum);
    const key = `${report.surahNumber}:${ayahNum}`;
    const prev = nextMap[key];
    const nextState: AyahMemoryState = {
      key,
      surahNumber: report.surahNumber,
      ayahNumber: ayahNum,
      juz: ayahObj?.j || report.juzNumber,
      status: 'memorized',
      lastAccuracy: Math.max(prev?.lastAccuracy || 0, report.accuracyPercent),
      attempts: (prev?.attempts || 0) + 1,
      lastPracticedAt: report.timestamp,
    };
    updates.push(nextState);
    nextMap[key] = nextState;
  }

  for (const ayahNum of report.ayahsNeedingRevision) {
    const ayahObj = surah.ayahs.find((a) => a.i === ayahNum);
    const key = `${report.surahNumber}:${ayahNum}`;
    const prev = nextMap[key];
    const nextState: AyahMemoryState = {
      key,
      surahNumber: report.surahNumber,
      ayahNumber: ayahNum,
      juz: ayahObj?.j || report.juzNumber,
      status: 'needs_revision',
      lastAccuracy: report.accuracyPercent,
      attempts: (prev?.attempts || 0) + 1,
      lastPracticedAt: report.timestamp,
    };
    updates.push(nextState);
    nextMap[key] = nextState;
  }

  await upsertAyahMemoryBatch(updates);
  return nextMap;
}

export async function getSettings(): Promise<AppSettings> {
  try {
    const saved = await idbGet<AppSettings>(STORE_SETTINGS, 'user_settings_v2');
    return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await idbPut(STORE_SETTINGS, settings, 'user_settings_v2');
}

export async function clearAllProgress(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS, STORE_MEMORY], 'readwrite');
    tx.objectStore(STORE_SESSIONS).clear();
    tx.objectStore(STORE_MEMORY).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  localStorage.removeItem(INTERUPTED_KEY);
}

export interface InterruptedCheckpoint {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  finalTranscript: string;
  savedAt: number;
}

export function saveInterruptedCheckpoint(cp: InterruptedCheckpoint | null): void {
  try {
    if (!cp) {
      localStorage.removeItem(INTERUPTED_KEY);
    } else {
      localStorage.setItem(INTERUPTED_KEY, JSON.stringify(cp));
    }
  } catch {
    // ignore storage limits
  }
}

export function loadInterruptedCheckpoint(): InterruptedCheckpoint | null {
  try {
    const raw = localStorage.getItem(INTERUPTED_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as InterruptedCheckpoint;
  } catch {
    return null;
  }
}
