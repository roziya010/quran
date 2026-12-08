import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Menu,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import { useArabicSpeechRecognizer } from '../hooks/useArabicSpeechRecognizer';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  InterruptedCheckpoint,
  loadInterruptedCheckpoint,
  saveInterruptedCheckpoint,
} from '../services/quranDb';
import {
  AppSettings,
  DetectedMistake,
  QuranDataset,
  RecitationHideMode,
  RecitationSessionReport,
  RecitedWordResult,
} from '../types';
import { tokenizeAyahsToWords } from '../utils/arabicNormalizer';
import {
  buildRecitationReport,
  computeRecitationAlignment,
} from '../utils/recitationMatcher';

interface RecitationStudioViewProps {
  dataset: QuranDataset;
  settings: AppSettings;
  initialRange: { surahNumber: number; startAyah: number; endAyah: number };
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSaveReport: (report: RecitationSessionReport) => Promise<void>;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toArabicIndicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

const AyahRosette: React.FC<{ ayahNumber: number; reached: boolean }> = ({
  ayahNumber,
  reached,
}) => {
  const label = toArabicIndicDigits(ayahNumber);
  return (
    <span
      className="inline-flex items-center justify-center align-middle mx-1 select-none"
      title={`Verse ${ayahNumber}`}
    >
      <svg
        viewBox="0 0 44 44"
        className={`w-[1.28em] h-[1.28em] transition-opacity ${
          reached ? 'opacity-100' : 'opacity-85'
        }`}
      >
        <circle
          cx="22"
          cy="22"
          r="15.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-[#5C4321] dark:text-[#D9B15E]"
        />
        <circle
          cx="22"
          cy="22"
          r="12.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.9"
          className="text-[#5C4321] dark:text-[#D9B15E]"
        />
        {/* 8 ornamental outer petals matching classic Madani Mushaf Ayah seal */}
        <path
          d="M22 2.5 L24 6 L20 6 Z M22 41.5 L24 38 L20 38 Z M2.5 22 L6 20 L6 24 Z M41.5 22 L38 20 L38 24 Z M8.2 8.2 L11.5 9.6 L9.6 11.5 Z M35.8 35.8 L32.5 34.4 L34.4 32.5 Z M35.8 8.2 L34.4 11.5 L32.5 9.6 Z M8.2 35.8 L9.6 32.5 L11.5 34.4 Z"
          fill="currentColor"
          className="text-[#5C4321] dark:text-[#D9B15E]"
        />
        <text
          x="22"
          y="23.5"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={label.length >= 3 ? '10.5' : '12.5'}
          fontWeight="700"
          fill="currentColor"
          className="font-arabic text-[#2A1F12] dark:text-[#F4EFE6]"
        >
          {label}
        </text>
      </svg>
    </span>
  );
};

const OrnateSurahBanner: React.FC<{ arabicTitle: string }> = ({ arabicTitle }) => (
  <div className="relative my-2 border-y-[1.5px] border-[#5C4321]/75 dark:border-[#C6973F]/65 bg-[#E6D0AC]/85 dark:bg-[#0B2820] px-2 py-1.5 flex items-center justify-between overflow-hidden">
    {/* Left filigree motif */}
    <svg
      viewBox="0 0 120 34"
      className="w-16 sm:w-28 h-7 text-[#5C4321]/75 dark:text-[#C6973F]/75 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      <rect x="2" y="3" width="116" height="28" rx="4" strokeOpacity="0.45" />
      <path d="M10 17 Q24 5 38 17 Q24 29 10 17 Z" />
      <circle cx="52" cy="17" r="7" />
      <path d="M64 17 Q78 5 92 17 Q78 29 64 17 Z" />
      <circle cx="105" cy="17" r="4" />
    </svg>

    {/* Center Surah Name Cartouche */}
    <div className="px-5 sm:px-8 py-0.5 rounded-full border-[1.5px] border-[#5C4321]/80 dark:border-[#C6973F]/80 bg-[#F3E5CE] dark:bg-[#0F3127] shadow-inner shrink-0">
      <h2 className="font-arabic text-2xl sm:text-3xl font-bold text-[#1E160D] dark:text-[#F4EFE6] leading-snug">
        {arabicTitle}
      </h2>
    </div>

    {/* Right filigree motif */}
    <svg
      viewBox="0 0 120 34"
      className="w-16 sm:w-28 h-7 text-[#5C4321]/75 dark:text-[#C6973F]/75 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      <rect x="2" y="3" width="116" height="28" rx="4" strokeOpacity="0.45" />
      <circle cx="15" cy="17" r="4" />
      <path d="M28 17 Q42 5 56 17 Q42 29 28 17 Z" />
      <circle cx="68" cy="17" r="7" />
      <path d="M82 17 Q96 5 110 17 Q96 29 82 17 Z" />
    </svg>
  </div>
);

export const RecitationStudioView: React.FC<RecitationStudioViewProps> = ({
  dataset,
  settings,
  initialRange,
  onUpdateSettings,
  onSaveReport,
}) => {
  const isOnline = useOnlineStatus();
  const [surahNumber, setSurahNumber] = useState<number>(initialRange.surahNumber);
  const [startAyah, setStartAyah] = useState<number>(initialRange.startAyah);
  const [endAyah, setEndAyah] = useState<number>(initialRange.endAyah);
  const [hideMode, setHideMode] = useState<RecitationHideMode>(settings.defaultHideMode);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [selectedWord, setSelectedWord] = useState<RecitedWordResult | null>(null);
  const [report, setReport] = useState<RecitationSessionReport | null>(null);
  const [savingReport, setSavingReport] = useState<boolean>(false);
  const [vibrationFlash, setVibrationFlash] = useState<boolean>(false);

  const [showSurahDrawer, setShowSurahDrawer] = useState<boolean>(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState<boolean>(false);
  const [surahQuery, setSurahQuery] = useState<string>('');

  const [interruptedCp, setInterruptedCp] = useState<InterruptedCheckpoint | null>(() =>
    loadInterruptedCheckpoint()
  );

  const vibratedWordIndicesRef = useRef<Set<number>>(new Set());
  const vibratedExtraCountRef = useRef<number>(0);

  const speech = useArabicSpeechRecognizer(settings.speechLang);

  useEffect(() => {
    setSurahNumber(initialRange.surahNumber);
    setStartAyah(initialRange.startAyah);
    setEndAyah(initialRange.endAyah);
    setReport(null);
    setSelectedWord(null);
    speech.stopListening();
    speech.resetTranscript();
    vibratedWordIndicesRef.current.clear();
    vibratedExtraCountRef.current = 0;
    setElapsedSeconds(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRange.surahNumber, initialRange.startAyah, initialRange.endAyah]);

  const surah = useMemo(
    () => dataset.surahs.find((s) => s.number === surahNumber) || dataset.surahs[0],
    [dataset.surahs, surahNumber]
  );

  const clampedStart = Math.max(1, Math.min(startAyah, surah.ayahs.length));
  const clampedEnd = Math.max(clampedStart, Math.min(endAyah, surah.ayahs.length));

  const targetAyahs = useMemo(
    () => surah.ayahs.filter((a) => a.i >= clampedStart && a.i <= clampedEnd),
    [clampedEnd, clampedStart, surah.ayahs]
  );

  const expectedWords = useMemo(
    () => tokenizeAyahsToWords(surah.number, targetAyahs),
    [surah.number, targetAyahs]
  );

  const alignment = useMemo(
    () =>
      computeRecitationAlignment(
        expectedWords,
        surah.englishName,
        speech.finalTranscript,
        speech.interimTranscript,
        speech.alternativeTranscripts,
        speech.interimSettled
      ),
    [
      expectedWords,
      speech.alternativeTranscripts,
      speech.finalTranscript,
      speech.interimSettled,
      speech.interimTranscript,
      surah.englishName,
    ]
  );

  const isListeningActive =
    speech.engineState === 'listening' ||
    speech.engineState === 'reconnecting' ||
    speech.engineState === 'requesting_permission';

  useEffect(() => {
    if (!isListeningActive) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isListeningActive]);

  useEffect(() => {
    if (isListeningActive && speech.finalTranscript.trim().length > 0) {
      saveInterruptedCheckpoint({
        surahNumber: surah.number,
        startAyah: clampedStart,
        endAyah: clampedEnd,
        finalTranscript: speech.finalTranscript,
        savedAt: Date.now(),
      });
    }
  }, [clampedEnd, clampedStart, isListeningActive, speech.finalTranscript, surah.number]);

  // Vibrate phone immediately on newly confirmed or interim-settled mistake
  useEffect(() => {
    if (!isListeningActive) return;

    let hasNewMistake = false;
    for (const w of alignment.wordResults) {
      if (
        (w.status === 'incorrect' || w.status === 'missing') &&
        !vibratedWordIndicesRef.current.has(w.wordIndex)
      ) {
        vibratedWordIndicesRef.current.add(w.wordIndex);
        hasNewMistake = true;
      }
    }

    if (alignment.extraWords.length > vibratedExtraCountRef.current) {
      vibratedExtraCountRef.current = alignment.extraWords.length;
      hasNewMistake = true;
    }

    if (hasNewMistake) {
      setVibrationFlash(true);
      const t = window.setTimeout(() => setVibrationFlash(false), 750);
      if (
        settings.vibrationEnabled &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate([95, 45, 95]);
        } catch {
          // ignore
        }
      }
      return () => clearTimeout(t);
    }
  }, [
    alignment.extraWords.length,
    alignment.wordResults,
    isListeningActive,
    settings.vibrationEnabled,
  ]);

  const handleSurahChange = (nextSurahNum: number) => {
    const nextS = dataset.surahs.find((s) => s.number === nextSurahNum) || dataset.surahs[0];
    setSurahNumber(nextS.number);
    setStartAyah(1);
    setEndAyah(Math.min(nextS.ayahs.length, 45));
    setReport(null);
    setSelectedWord(null);
    setShowSurahDrawer(false);
    speech.stopListening();
    speech.resetTranscript();
    vibratedWordIndicesRef.current.clear();
    vibratedExtraCountRef.current = 0;
    setElapsedSeconds(0);
  };

  const handleStart = () => {
    setReport(null);
    setSelectedWord(null);
    vibratedWordIndicesRef.current.clear();
    vibratedExtraCountRef.current = 0;
    setElapsedSeconds(0);
    saveInterruptedCheckpoint(null);
    setInterruptedCp(null);

    if (
      settings.vibrationEnabled &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore
      }
    }
    speech.startListening(false);
  };

  const handleResume = () => {
    speech.startListening(true);
  };

  const handleStopAndReport = async (wasInterrupted = false) => {
    speech.stopListening();
    saveInterruptedCheckpoint(null);
    setInterruptedCp(null);

    const combinedText = [speech.finalTranscript, speech.interimTranscript]
      .filter(Boolean)
      .join(' ')
      .trim();

    const finalAlignment = computeRecitationAlignment(
      expectedWords,
      surah.englishName,
      combinedText,
      '',
      speech.alternativeTranscripts,
      true
    );

    const generated = buildRecitationReport({
      surahNumber: surah.number,
      surahName: surah.englishName,
      surahArabicName: surah.name,
      startAyah: clampedStart,
      endAyah: clampedEnd,
      juzNumber: targetAyahs[0]?.j || 1,
      hideMode,
      alignment: finalAlignment,
      transcript: combinedText,
      durationSeconds: elapsedSeconds,
      interrupted: wasInterrupted,
    });

    setReport(generated);
    setSavingReport(true);
    try {
      await onSaveReport(generated);
    } finally {
      setSavingReport(false);
    }
  };

  const handleRecoverCheckpoint = () => {
    if (!interruptedCp) return;
    setSurahNumber(interruptedCp.surahNumber);
    setStartAyah(interruptedCp.startAyah);
    setEndAyah(interruptedCp.endAyah);
    speech.seedTranscript(interruptedCp.finalTranscript);
    saveInterruptedCheckpoint(null);
    setInterruptedCp(null);
    speech.startListening(true);
  };

  const ayahBlocks = useMemo(() => {
    const wordsByAyah = new Map<number, RecitedWordResult[]>();
    for (const w of alignment.wordResults) {
      const arr = wordsByAyah.get(w.ayahNumber) || [];
      arr.push(w);
      wordsByAyah.set(w.ayahNumber, arr);
    }
    return targetAyahs.map((ayah) => {
      const words = wordsByAyah.get(ayah.i) || [];
      const anySpoken = words.some((w) => w.status !== 'pending');
      return { ayah, words, anySpoken };
    });
  }, [alignment.wordResults, targetAyahs]);

  const latestMatchedThreshold = useMemo(() => {
    let maxCorrect = -1;
    for (const w of alignment.wordResults) {
      if (w.status === 'correct' || w.status === 'tentative_correct') {
        maxCorrect = w.wordIndex;
      }
    }
    return maxCorrect;
  }, [alignment.wordResults]);

  const filteredSurahs = useMemo(() => {
    const q = surahQuery.trim().toLowerCase();
    if (!q) return dataset.surahs;
    return dataset.surahs.filter(
      (s) =>
        String(s.number) === q ||
        s.englishName.toLowerCase().includes(q) ||
        s.name.includes(surahQuery.trim())
    );
  }, [dataset.surahs, surahQuery]);

  // Exact Mushaf line-height in px so repeating-linear-gradient horizontal rules align seamlessly across every single row
  const mushafFontPx = Math.min(30, Math.max(20, settings.mushafFontSize));
  const mushafLineHeightPx = Math.round(mushafFontPx * 2.15);

  const vibrationSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Interrupted session recovery */}
      {interruptedCp && !isListeningActive && (
        <div className="rounded-xl border border-[#C6973F]/60 bg-[#F4E6CE] dark:bg-[#0D2B22] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            Interrupted session in Surah {interruptedCp.surahNumber} (Ayahs{' '}
            {interruptedCp.startAyah}–{interruptedCp.endAyah}) found.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRecoverCheckpoint}
              className="px-3 py-1.5 rounded-lg bg-[#063D2E] text-white font-semibold"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={() => {
                saveInterruptedCheckpoint(null);
                setInterruptedCp(null);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-[#5C4321]/30"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Alerts only if issue occurs */}
      {!speech.isSupported && (
        <div className="rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3 flex items-start gap-2 text-xs text-red-900 dark:text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>
            Browser speech recognition is unavailable here. Open in <strong>Google Chrome</strong> on Android or Desktop.
          </span>
        </div>
      )}

      {!isOnline && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-3 flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Offline: Mushaf &amp; progress work offline; browser voice recognition requires internet unless an Android offline Arabic speech pack is installed.
          </span>
        </div>
      )}

      {speech.errorMessage && (
        <div className="rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3 flex items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200">
          <div className="flex items-start gap-2">
            <MicOff className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{speech.errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void speech.verifyMicrophonePermission()}
            className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-semibold shrink-0"
          >
            Allow Mic
          </button>
        </div>
      )}

      {/* 1-to-1 Mushaf Page Card */}
      <section
        className={`rounded-2xl border shadow-sm overflow-hidden transition-colors bg-[#EAD8BA] dark:bg-[#09221B] ${
          vibrationFlash
            ? 'border-red-600 ring-2 ring-red-500/50'
            : 'border-[#B69B71]/60 dark:border-[#C6973F]/35'
        }`}
      >
        {/* Top Tarteel-Style Navigation Bar Inside the Parchment */}
        <div className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-[#5C4321]/15 dark:border-[#C6973F]/20 bg-[#E7D3B3]/90 dark:bg-[#0B2820]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSurahDrawer(true)}
              aria-label="Open Surahs Menu"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4B3922] dark:text-[#F4EFE6] hover:bg-black/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSurahDrawer(true)}
              aria-label="Search Surahs"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4B3922] dark:text-[#F4EFE6] hover:bg-black/5"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSurahDrawer(true)}
            className="flex items-center gap-2 text-center min-w-0 px-2 py-1 rounded-lg hover:bg-black/5"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#2D2214] dark:text-[#F4EFE6] truncate leading-tight">
                Chapter {surah.englishName}
              </p>
              <p className="text-[11px] font-mono-num text-[#6E5739] dark:text-[#D9B15E] leading-tight">
                Chapter {surah.number} | Verse {alignment.currentAyahNumber}
              </p>
            </div>
            <div className="flex flex-col text-[#6E5739] dark:text-[#D9B15E] shrink-0">
              <ChevronUp
                className="w-3.5 h-3.5 -mb-1"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isListeningActive && surah.number > 1) {
                    handleSurahChange(surah.number - 1);
                  }
                }}
              />
              <ChevronDown
                className="w-3.5 h-3.5"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isListeningActive && surah.number < 114) {
                    handleSurahChange(surah.number + 1);
                  }
                }}
              />
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const nextMode = hideMode === 'blind' ? 'visible' : 'blind';
                setHideMode(nextMode);
                void onUpdateSettings({ defaultHideMode: nextMode });
              }}
              title={hideMode === 'blind' ? 'Show Quran text' : 'Hide Quran text (Stop signs only)'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4B3922] dark:text-[#F4EFE6] hover:bg-black/5"
            >
              {hideMode === 'blind' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsDrawer((v) => !v)}
              aria-label="Range and Mic Settings"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4B3922] dark:text-[#F4EFE6] hover:bg-black/5"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <span className="hidden sm:inline-flex min-h-[40px] min-w-[32px] items-center justify-center text-[#4B3922] dark:text-[#D9B15E]">
              <Bookmark className="w-4 h-4 fill-current" />
            </span>
          </div>
        </div>

        {/* Optional Quick Settings Drawer (hidden by default so page matches screenshot cleanly) */}
        {showSettingsDrawer && (
          <div className="px-4 py-3 border-b border-[#5C4321]/15 dark:border-[#C6973F]/20 bg-[#F3E5CE] dark:bg-[#0D2B22] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold">Ayahs:</span>
              <input
                type="number"
                min={1}
                max={surah.ayahs.length}
                disabled={isListeningActive}
                value={clampedStart}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(surah.ayahs.length, Number(e.target.value) || 1));
                  setStartAyah(v);
                  if (v > endAyah) setEndAyah(v);
                }}
                className="w-14 px-2 py-1 rounded border border-[#5C4321]/30 bg-white/70 dark:bg-[#071D17] font-mono-num"
              />
              <span>–</span>
              <input
                type="number"
                min={clampedStart}
                max={surah.ayahs.length}
                disabled={isListeningActive}
                value={clampedEnd}
                onChange={(e) =>
                  setEndAyah(
                    Math.max(
                      clampedStart,
                      Math.min(surah.ayahs.length, Number(e.target.value) || clampedStart)
                    )
                  )
                }
                className="w-14 px-2 py-1 rounded border border-[#5C4321]/30 bg-white/70 dark:bg-[#071D17] font-mono-num"
              />
            </div>

            <select
              value={settings.speechLang}
              disabled={isListeningActive}
              onChange={(e) =>
                void onUpdateSettings({
                  speechLang: e.target.value as AppSettings['speechLang'],
                })
              }
              className="px-2.5 py-1 rounded border border-[#5C4321]/30 bg-white/70 dark:bg-[#071D17]"
            >
              <option value="ar-SA">Arabic (ar-SA)</option>
              <option value="ar-EG">Arabic (ar-EG)</option>
              <option value="ar">Arabic (ar)</option>
            </select>

            <button
              type="button"
              onClick={() =>
                void onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })
              }
              className="underline font-semibold"
            >
              Vibrate: {settings.vibrationEnabled ? (vibrationSupported ? 'On' : 'N/A') : 'Off'}
            </button>
          </div>
        )}

        {/* Mushaf Parchment Content */}
        <div className="px-4 sm:px-7 pt-3 pb-6">
          {/* Ornate Surah Banner */}
          <OrnateSurahBanner arabicTitle={surah.name} />

          {/* Bismillah softly rendered only when Show Text is enabled (hidden in Stop Signs mode so zero verses appear beforehand) */}
          {hideMode === 'visible' && surah.number !== 9 && surah.number !== 1 && (
            <div className="text-center py-2">
              <p className="font-arabic text-2xl sm:text-3xl text-[#2A1F12]/70 dark:text-[#F4EFE6]/75">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
              </p>
            </div>
          )}

          {/* Continuous Ruled Justified RTL Mushaf Sheet */}
          <div
            dir="rtl"
            className="font-arabic text-justify mt-2"
            style={{
              fontSize: `${mushafFontPx}px`,
              lineHeight: `${mushafLineHeightPx}px`,
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                mushafLineHeightPx - 1
              }px, rgba(92, 67, 33, 0.19) ${mushafLineHeightPx - 1}px, rgba(92, 67, 33, 0.19) ${mushafLineHeightPx}px)`,
            }}
          >
            {ayahBlocks.map(({ ayah, words, anySpoken }) => (
              <React.Fragment key={ayah.n}>
                {words.map((w) => {
                  const isMistake = w.status === 'incorrect' || w.status === 'missing';
                  const isCorrect = w.status === 'correct';
                  const isTentative = w.status === 'tentative_correct';
                  const isPending = w.status === 'pending';

                  const hiddenBlank = isPending && hideMode === 'blind';
                  const isSelected = selectedWord?.wordIndex === w.wordIndex;
                  const isFreshGreen =
                    (isCorrect || isTentative) &&
                    w.wordIndex >= Math.max(0, latestMatchedThreshold - 1);

                  if (hiddenBlank) {
                    // Pure character-free proportional spacer so circular Ayah rosettes flow in exact Mushaf positions with ZERO pre-written letters
                    return (
                      <React.Fragment key={w.wordIndex}>
                        <span
                          aria-hidden="true"
                          style={{ width: `${Math.max(1.65, w.expectedClean.length * 0.46)}em` }}
                          className="inline-block h-[1em] select-none"
                        />{' '}
                      </React.Fragment>
                    );
                  }

                  if (isMistake) {
                    if (hideMode === 'blind') {
                      // 1-to-1 with reference screenshot: crisp red underline right on the blank ruled Mushaf line; tap to inspect spoken vs expected word
                      return (
                        <React.Fragment key={w.wordIndex}>
                          <span
                            role="button"
                            tabIndex={0}
                            title={`Tap to inspect mistake (Ayah ${w.ayahNumber})`}
                            onClick={() => setSelectedWord(w)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedWord(w);
                              }
                            }}
                            style={{ width: `${Math.max(1.85, w.expectedClean.length * 0.48)}em` }}
                            className={`inline-block h-[1em] border-b-[2.5px] border-[#D93829] cursor-pointer transition-colors ${
                              isSelected ? 'bg-red-500/20 rounded-sm' : 'hover:bg-red-500/10'
                            }`}
                          />{' '}
                        </React.Fragment>
                      );
                    }

                    const displayMistake =
                      w.status === 'incorrect' && w.recognizedWord
                        ? w.recognizedWord
                        : w.expectedUthmani;

                    return (
                      <React.Fragment key={w.wordIndex}>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedWord(w)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedWord(w);
                            }
                          }}
                          className={`inline text-[#C8281E] dark:text-red-300 border-b-[2.5px] border-[#D93829] pb-0.5 cursor-pointer ${
                            isSelected ? 'bg-red-500/15 rounded-sm' : ''
                          }`}
                        >
                          {displayMistake}
                        </span>{' '}
                      </React.Fragment>
                    );
                  }

                  return (
                    <React.Fragment key={w.wordIndex}>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedWord(w)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedWord(w);
                          }
                        }}
                        className={`inline cursor-pointer transition-colors ${
                          isFreshGreen
                            ? 'text-[#1B8A4B] dark:text-emerald-400 font-bold'
                            : 'text-[#1D160D] dark:text-[#F4EFE6]'
                        } ${isSelected ? 'underline decoration-[#C6973F]' : ''}`}
                      >
                        {w.expectedUthmani}
                      </span>{' '}
                    </React.Fragment>
                  );
                })}
                <AyahRosette ayahNumber={ayah.i} reached={anySpoken} />{' '}
              </React.Fragment>
            ))}
          </div>

          {alignment.extraWords.length > 0 && (
            <div className="mt-4 pt-2 border-t border-red-600/25 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#C8281E] dark:text-red-400">Extra words:</span>
              <div dir="rtl" className="font-arabic flex flex-wrap gap-2 text-lg">
                {alignment.extraWords.map((ew, i) => (
                  <span
                    key={`${ew}-${i}`}
                    className="text-[#C8281E] dark:text-red-300 border-b-2 border-[#D93829]"
                  >
                    {ew}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sleek Embedded Mic Control Bar at Bottom of Mushaf Sheet */}
        <div className="px-4 py-3 border-t border-[#5C4321]/15 dark:border-[#C6973F]/20 bg-[#E6D1AE] dark:bg-[#0B2820] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {speech.engineState === 'idle' || speech.engineState === 'error' ? (
              <button
                type="button"
                disabled={!speech.isSupported}
                onClick={handleStart}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#063D2E] hover:bg-[#084C39] disabled:opacity-50 text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4 text-[#D9B15E]" />
                Start Mic
              </button>
            ) : speech.engineState === 'paused' ? (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#063D2E] text-white text-sm font-bold whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D9B15E]" />
                Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={() => speech.pauseListening()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full border border-[#5C4321]/35 bg-[#F4E6CE] dark:bg-[#071D17] text-[#2D2214] dark:text-[#F4EFE6] text-sm font-semibold whitespace-nowrap"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            {(isListeningActive ||
              speech.engineState === 'paused' ||
              speech.finalTranscript.trim().length > 0) && (
              <button
                type="button"
                onClick={() => void handleStopAndReport(false)}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#C8281E] hover:bg-red-800 text-white text-sm font-bold whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                STOP
              </button>
            )}

            {speech.finalTranscript.trim().length > 0 && !isListeningActive && (
              <button
                type="button"
                onClick={() => {
                  speech.resetTranscript();
                  setReport(null);
                  setSelectedWord(null);
                  vibratedWordIndicesRef.current.clear();
                  vibratedExtraCountRef.current = 0;
                  setElapsedSeconds(0);
                }}
                aria-label="Reset Recitation"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#5C4321]/30 text-[#4B3922] dark:text-[#F4EFE6]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-mono-num text-[#4B3922] dark:text-[#D9B15E]">
            <span className="font-semibold">
              {speech.engineState === 'listening'
                ? 'Listening'
                : speech.engineState === 'reconnecting'
                ? 'Active'
                : speech.engineState === 'paused'
                ? 'Paused'
                : 'Ready'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(elapsedSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {alignment.correctCount} ok / {alignment.incorrectCount + alignment.missingCount} err
            </span>
          </div>
        </div>
      </section>

      {/* Tap-to-Inspect Word Comparison Card (appears automatically when any red-underlined word is tapped) */}
      {selectedWord && (
        <section className="rounded-2xl border border-[#C6973F]/45 bg-white dark:bg-[#0D2B22] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#063D2E] dark:text-[#D9B15E]">
              Surah {selectedWord.surahNumber}:{selectedWord.ayahNumber} · Word #
              {selectedWord.wordIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => setSelectedWord(null)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17]">
              <p className="text-[11px] text-slate-500">Expected Quranic Word</p>
              <p className="font-arabic text-2xl text-[#063D2E] dark:text-[#F4EFE6] mt-0.5">
                {selectedWord.expectedUthmani}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900">
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Speech Recognition Heard
              </p>
              <p className="font-arabic text-xl text-red-700 dark:text-red-300 mt-0.5">
                {selectedWord.recognizedWord ||
                  (selectedWord.status === 'missing' ? '(Skipped / not heard)' : '—')}
              </p>
            </div>
          </div>
          {selectedWord.classification && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {selectedWord.classification === 'uncertain_pronunciation'
                ? 'Uncertain pronunciation feedback: close Arabic letters detected; standard speech-to-text cannot judge Tajweed rules or Makharij reliably.'
                : 'Confirmed text mismatch or skipped word.'}
            </p>
          )}
        </section>
      )}

      {/* Detailed STOP Report */}
      {report && (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-[#C6973F]/50 bg-white dark:bg-[#0D2B22] p-5 md:p-7 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15 pb-4">
            <div>
              <p className="text-xs font-semibold text-[#8A6118] dark:text-[#D9B15E]">
                Recitation Session Report · Saved Offline to IndexedDB
                {savingReport ? ' (Saving...)' : ''}
              </p>
              <h3 className="font-display text-2xl font-bold text-[#063D2E] dark:text-[#F4EFE6] mt-1">
                {report.surahName} — Ayahs {report.startAyah}–{report.endAyah}
              </h3>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-4xl font-bold text-[#063D2E] dark:text-[#D9B15E]">
                {report.accuracyPercent}%
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Accuracy
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Words', value: report.totalWords },
              {
                label: 'Correct Words',
                value: report.correctWords,
                cls: 'text-emerald-700 dark:text-emerald-400',
              },
              {
                label: 'Incorrect Words',
                value: report.incorrectWords,
                cls: 'text-red-700 dark:text-red-400',
              },
              {
                label: 'Missing Words',
                value: report.missingWords,
                cls: 'text-amber-700 dark:text-amber-400',
              },
              {
                label: 'Extra Words',
                value: report.extraWords,
                cls: 'text-orange-700 dark:text-orange-400',
              },
              {
                label: 'Mistakes',
                value: report.mistakes.length,
                cls: 'text-red-700 dark:text-red-400',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-3 space-y-1"
              >
                <p className="text-xs text-slate-600 dark:text-slate-400">{stat.label}</p>
                <p
                  className={`font-mono-num text-xl font-bold ${
                    stat.cls || 'text-[#063D2E] dark:text-[#F4EFE6]'
                  }`}
                >
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          {/* Visual Word Breakdown Chart */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold">Visual Word Distribution</span>
              <span className="font-mono-num">
                Confirmed: {report.confirmedMistakesCount} · Uncertain: {report.uncertainCount}
              </span>
            </div>
            <div className="h-3.5 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
              {report.attemptedWords + report.extraWords > 0 && (
                <>
                  <div
                    style={{
                      width: `${
                        (report.correctWords /
                          Math.max(1, report.attemptedWords + report.extraWords)) *
                        100
                      }%`,
                    }}
                    className="bg-emerald-600 h-full"
                  />
                  <div
                    style={{
                      width: `${
                        (report.incorrectWords /
                          Math.max(1, report.attemptedWords + report.extraWords)) *
                        100
                      }%`,
                    }}
                    className="bg-red-600 h-full"
                  />
                  <div
                    style={{
                      width: `${
                        (report.missingWords /
                          Math.max(1, report.attemptedWords + report.extraWords)) *
                        100
                      }%`,
                    }}
                    className="bg-amber-500 h-full"
                  />
                  <div
                    style={{
                      width: `${
                        (report.extraWords /
                          Math.max(1, report.attemptedWords + report.extraWords)) *
                        100
                      }%`,
                    }}
                    className="bg-orange-500 h-full"
                  />
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                Ayahs Completed Correctly ({report.ayahsCompletedCorrectly.length})
              </div>
              <p className="text-xs font-mono-num text-emerald-800 dark:text-emerald-200">
                {report.ayahsCompletedCorrectly.length > 0
                  ? report.ayahsCompletedCorrectly.map((a) => `${report.surahNumber}:${a}`).join(', ')
                  : 'None fully completed.'}
              </p>
            </div>

            <div className="rounded-xl border border-red-500/25 bg-red-50/60 dark:bg-red-950/30 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-red-900 dark:text-red-300">
                  <XCircle className="w-4 h-4" />
                  Ayahs Needing Revision ({report.ayahsNeedingRevision.length})
                </div>
                {report.ayahsNeedingRevision.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const minA = Math.min(...report.ayahsNeedingRevision);
                      const maxA = Math.max(...report.ayahsNeedingRevision);
                      setStartAyah(minA);
                      setEndAyah(maxA);
                      setReport(null);
                      speech.resetTranscript();
                    }}
                    className="text-xs font-semibold text-red-700 dark:text-red-300 underline whitespace-nowrap"
                  >
                    Revise Now
                  </button>
                )}
              </div>
              <p className="text-xs font-mono-num text-red-800 dark:text-red-200">
                {report.ayahsNeedingRevision.length > 0
                  ? report.ayahsNeedingRevision.map((a) => `${report.surahNumber}:${a}`).join(', ')
                  : 'Zero Ayahs flagged.'}
              </p>
            </div>
          </div>

          {report.mistakes.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#063D2E]/15 dark:border-[#C6973F]/20">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F1E7] dark:bg-[#071D17] text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Ayah</th>
                    <th className="px-3.5 py-2.5 font-semibold">Expected</th>
                    <th className="px-3.5 py-2.5 font-semibold">Recognized</th>
                    <th className="px-3.5 py-2.5 font-semibold">Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
                  {report.mistakes.map((m: DetectedMistake) => (
                    <tr key={m.id}>
                      <td className="px-3.5 py-2.5 font-mono-num font-semibold">
                        {m.surahNumber}:{m.ayahNumber}
                      </td>
                      <td className="px-3.5 py-2.5 font-arabic text-lg">{m.expectedWord}</td>
                      <td className="px-3.5 py-2.5 font-arabic text-lg text-red-700 dark:text-red-400">
                        {m.recognizedWord}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        {m.explanation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 114 Surahs Selector Modal Drawer */}
      {showSurahDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md max-h-[82vh] rounded-2xl bg-white dark:bg-[#0D2B22] border border-[#C6973F]/35 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15 flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Choose Surah (1–114)
              </h3>
              <button
                type="button"
                onClick={() => setShowSurahDrawer(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#071D17]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15">
              <input
                type="text"
                value={surahQuery}
                onChange={(e) => setSurahQuery(e.target.value)}
                placeholder="Search Surah name or number (e.g. 78, Naba, Fatiha)..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-[#F6F1E7]/60 dark:bg-[#071D17] text-sm"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
              {filteredSurahs.map((s) => (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => handleSurahChange(s.number)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 ${
                    s.number === surah.number
                      ? 'bg-[#063D2E] text-white'
                      : 'hover:bg-[#F6F1E7] dark:hover:bg-[#071D17]'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {s.number}. {s.englishName}
                    </p>
                    <p className="text-xs opacity-75">{s.ayahs.length} Verses</p>
                  </div>
                  <span className="font-arabic text-xl text-[#C6973F]">{s.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
