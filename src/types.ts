export interface QuranAyah {
  /** Global ayah number (1..6236) */
  n: number;
  /** Ayah number inside surah */
  i: number;
  /** Juz number (1..30) */
  j: number;
  /** Mushaf page number (1..604) */
  p: number;
  /** Verified Uthmani script with diacritics */
  t: string;
  /** Verified Simple Clean Arabic text */
  c: string;
}

export interface QuranSurah {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  revelationType: 'Meccan' | 'Medinan' | string;
  ayahs: QuranAyah[];
}

export interface QuranDataset {
  edition: string;
  source: string;
  totalSurahs: number;
  totalAyahs: number;
  totalJuz: number;
  surahs: QuranSurah[];
}

export interface JuzSummary {
  juzNumber: number;
  startSurah: number;
  startSurahName: string;
  startAyah: number;
  endSurah: number;
  endSurahName: string;
  endAyah: number;
  ayahCount: number;
}

export interface ExpectedWordToken {
  wordIndex: number;
  surahNumber: number;
  ayahNumber: number;
  juz: number;
  uthmani: string;
  clean: string;
  norm: string;
  acceptedNorms: string[];
}

export type WordMatchStatus = 'pending' | 'correct' | 'incorrect' | 'missing' | 'tentative_correct';

export type MistakeClassification =
  | 'confirmed_text_mismatch'
  | 'missing_word'
  | 'extra_word'
  | 'uncertain_pronunciation';

export interface RecitedWordResult {
  wordIndex: number;
  surahNumber: number;
  ayahNumber: number;
  expectedUthmani: string;
  expectedClean: string;
  recognizedWord: string | null;
  status: WordMatchStatus;
  classification: MistakeClassification | null;
  similarityScore: number;
}

export interface DetectedMistake {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  wordIndex: number;
  expectedWord: string;
  expectedClean: string;
  recognizedWord: string;
  classification: MistakeClassification;
  explanation: string;
}

export type RecitationHideMode = 'visible' | 'partial' | 'blind';

export interface RecitationSessionReport {
  id: string;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD local
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  startAyah: number;
  endAyah: number;
  juzNumber: number;
  hideMode: RecitationHideMode;
  totalWords: number;
  attemptedWords: number;
  correctWords: number;
  incorrectWords: number;
  missingWords: number;
  extraWords: number;
  accuracyPercent: number;
  confirmedMistakesCount: number;
  uncertainCount: number;
  ayahsCompletedCorrectly: number[];
  ayahsNeedingRevision: number[];
  mistakes: DetectedMistake[];
  extraRecognizedWords: string[];
  transcript: string;
  durationSeconds: number;
  interrupted: boolean;
}

export type AyahMemoryStatus = 'unseen' | 'learning' | 'memorized' | 'needs_revision';

export interface AyahMemoryState {
  key: string; // "${surahNumber}:${ayahNumber}"
  surahNumber: number;
  ayahNumber: number;
  juz: number;
  status: AyahMemoryStatus;
  lastAccuracy: number;
  attempts: number;
  lastPracticedAt: number;
}

export interface AppSettings {
  dailyGoalAyahs: number;
  vibrationEnabled: boolean;
  mushafFontSize: number; // px
  defaultHideMode: RecitationHideMode;
  speechLang: 'ar-SA' | 'ar-EG' | 'ar';
  darkMode: boolean;
}

export type ActiveTab = 'reader' | 'recite' | 'progress' | 'guide';
