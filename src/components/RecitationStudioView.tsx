import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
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
      className="inline-flex items-center justify-center align-middle mx-1.5 select-none"
      title={`Ayah ${ayahNumber}`}
    >
      <svg
        viewBox="0 0 40 40"
        className={`w-[1.22em] h-[1.22em] transition-opacity ${
          reached ? 'opacity-100' : 'opacity-70'
        }`}
      >
        <circle
          cx="20"
          cy="20"
          r="15.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          className="text-[#7A5928] dark:text-[#D9B15E]"
        />
        <circle
          cx="20"
          cy="20"
          r="12.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeDasharray="2.2 1.8"
          className="text-[#7A5928] dark:text-[#D9B15E]"
        />
        <path
          d="M20 2 L22 5.5 M20 38 L22 34.5 M2 20 L5.5 22 M38 20 L34.5 22 M7.3 7.3 L10 10 M32.7 32.7 L30 30 M32.7 7.3 L30 10 M7.3 32.7 L10 30"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          className="text-[#7A5928] dark:text-[#D9B15E]"
        />
        <text
          x="20"
          y="21.5"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={label.length >= 3 ? '10.5' : '12.5'}
          fontWeight="700"
          fill="currentColor"
          className="font-arabic text-[#2A2013] dark:text-[#F4EFE6]"
        >
          {label}
        </text>
      </svg>
    </span>
  );
};

const SurahHeaderCartouche: React.FC<{ arabicTitle: string }> = ({ arabicTitle }) => (
  <div className="relative flex items-center justify-center py-2.5 px-4 border-y-2 border-[#7A5928]/55 dark:border-[#C6973F]/45 bg-[#EBD9BA]/70 dark:bg-[#08211A]">
    <div className="hidden sm:flex items-center gap-1.5 text-[#7A5928]/60 dark:text-[#D9B15E]/60">
      <svg viewBox="0 0 64 24" className="w-14 h-5 fill-none stroke-current" strokeWidth="1.2">
        <path d="M2 12 Q18 2 32 12 Q18 22 2 12 Z" />
        <circle cx="44" cy="12" r="5" />
        <path d="M52 12 L62 12" />
      </svg>
    </div>
    <div className="px-6 py-1 rounded-full border border-[#7A5928]/60 dark:border-[#C6973F]/55 bg-[#F6EBD8] dark:bg-[#0D2B22]">
      <h3 className="font-arabic text-2xl md:text-3xl font-bold text-[#1D160E] dark:text-[#F4EFE6] leading-tight">
        {arabicTitle}
      </h3>
    </div>
    <div className="hidden sm:flex items-center gap-1.5 text-[#7A5928]/60 dark:text-[#D9B15E]/60">
      <svg viewBox="0 0 64 24" className="w-14 h-5 fill-none stroke-current" strokeWidth="1.2">
        <path d="M2 12 L12 12" />
        <circle cx="20" cy="12" r="5" />
        <path d="M30 12 Q46 2 62 12 Q46 22 30 12 Z" />
      </svg>
    </div>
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

  // Trigger phone vibration immediately on new mistake without interrupting recitation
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
    // Keep long Surahs responsive on one Mushaf sheet (e.g. up to 45 ayahs at a time, or full Surah if <= 45)
    setEndAyah(Math.min(nextS.ayahs.length, 45));
    setReport(null);
    setSelectedWord(null);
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

  // Group continuous flow by Ayah so Ayahs flow inline side-by-side inside the Mushaf block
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

  // Identify the latest 2 correctly matched word indices so they highlight in fresh emerald like the screenshot
  const latestMatchedThreshold = useMemo(() => {
    let maxCorrect = -1;
    for (const w of alignment.wordResults) {
      if (w.status === 'correct' || w.status === 'tentative_correct') {
        maxCorrect = w.wordIndex;
      }
    }
    return maxCorrect;
  }, [alignment.wordResults]);

  const vibrationSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  return (
    <div className="space-y-5">
      {/* Interrupted session recovery prompt */}
      {interruptedCp && !isListeningActive && (
        <div className="rounded-2xl border border-[#C6973F]/50 bg-[#FFFDF8] dark:bg-[#0D2B22] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#063D2E] dark:text-[#D9B15E]">
              Interrupted Recitation Session Detected
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Surah {interruptedCp.surahNumber} (Ayahs {interruptedCp.startAyah}–
              {interruptedCp.endAyah}) was interrupted earlier. Resume with your spoken progress?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRecoverCheckpoint}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#063D2E] text-white text-xs font-semibold hover:bg-[#084C39] transition-colors whitespace-nowrap"
            >
              Resume Session
            </button>
            <button
              type="button"
              onClick={() => {
                saveInterruptedCheckpoint(null);
                setInterruptedCp(null);
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Top Mushaf Range & Controls Toolbar */}
      <section className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isListeningActive || surah.number <= 1}
              onClick={() => handleSurahChange(Math.max(1, surah.number - 1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 disabled:opacity-40 hover:bg-[#F6F1E7] dark:hover:bg-[#071D17]"
              aria-label="Previous Surah"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              value={surah.number}
              disabled={isListeningActive}
              onChange={(e) => handleSurahChange(Number(e.target.value))}
              className="min-h-[40px] px-3 rounded-xl border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-[#F6F1E7]/70 dark:bg-[#071D17] text-sm font-semibold text-[#10261F] dark:text-[#F4EFE6] disabled:opacity-60"
            >
              {dataset.surahs.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.englishName} ({s.ayahs.length})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={isListeningActive || surah.number >= 114}
              onClick={() => handleSurahChange(Math.min(114, surah.number + 1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 disabled:opacity-40 hover:bg-[#F6F1E7] dark:hover:bg-[#071D17]"
              aria-label="Next Surah"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Ayah range & Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Ayahs</span>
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
                className="w-16 min-h-[38px] px-2 rounded-lg border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-[#F6F1E7]/60 dark:bg-[#071D17] font-mono-num text-center"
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
                className="w-16 min-h-[38px] px-2 rounded-lg border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-[#F6F1E7]/60 dark:bg-[#071D17] font-mono-num text-center"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17]">
              {(
                [
                  { id: 'blind', label: 'Stop Signs', icon: EyeOff },
                  { id: 'visible', label: 'Show Text', icon: Eye },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = hideMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setHideMode(opt.id);
                      void onUpdateSettings({ defaultHideMode: opt.id });
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#063D2E] text-white'
                        : 'text-[#063D2E]/75 dark:text-[#F4EFE6]/75'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Alerts */}
        {!speech.isSupported && (
          <div className="rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3.5 flex items-start gap-2.5 text-xs text-red-900 dark:text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>
              Web Speech API is unavailable in this browser. On Android phones, open this app in <strong>Google Chrome</strong>.
            </span>
          </div>
        )}

        {!isOnline && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Offline mode active: browser speech-to-text requires internet unless an offline Arabic speech pack is installed in Android System Settings.
            </span>
          </div>
        )}

        {speech.errorMessage && (
          <div className="rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3.5 flex items-start gap-2.5 text-xs text-red-900 dark:text-red-200">
            <MicOff className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>{speech.errorMessage}</p>
              <button
                type="button"
                onClick={() => void speech.verifyMicrophonePermission()}
                className="px-3 py-1 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                Re-check Microphone
              </button>
            </div>
          </div>
        )}

        {/* Primary Mic & Stop Actions */}
        <div className="pt-3 border-t border-[#063D2E]/10 dark:border-[#C6973F]/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {speech.engineState === 'idle' || speech.engineState === 'error' ? (
              <button
                type="button"
                disabled={!speech.isSupported}
                onClick={handleStart}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#063D2E] hover:bg-[#084C39] disabled:opacity-50 text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4 text-[#D9B15E]" />
                Start Mic &amp; Recite
              </button>
            ) : speech.engineState === 'paused' ? (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#063D2E] hover:bg-[#084C39] text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D9B15E]" />
                Resume Mic
              </button>
            ) : (
              <button
                type="button"
                onClick={() => speech.pauseListening()}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#063D2E]/25 dark:border-[#C6973F]/35 text-[#063D2E] dark:text-[#F4EFE6] text-sm font-semibold whitespace-nowrap"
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
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current" />
                STOP &amp; Report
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
                className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-[#063D2E] dark:text-[#D9B15E]">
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
              Chapter {surah.number} | Verse {alignment.currentAyahNumber}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() =>
                void onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })
              }
              className="underline decoration-dotted"
            >
              Vibrate: {settings.vibrationEnabled ? (vibrationSupported ? 'On' : 'N/A') : 'Off'}
            </button>
          </div>
        </div>
      </section>

      {/* Authentic Mushaf Parchment Sheet + Mistake Inspector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-8 rounded-2xl border-2 transition-colors bg-[#F4E6CE] dark:bg-[#0B261E] p-4 sm:p-6 md:p-8 shadow-sm ${
            vibrationFlash
              ? 'border-red-600 ring-2 ring-red-500/40'
              : 'border-[#C6973F]/50'
          }`}
        >
          {/* Compact Top Sheet Meta */}
          <div className="flex items-center justify-between text-xs text-[#6B5434] dark:text-[#D9B15E]/85 pb-3 font-medium">
            <span>
              Chapter {surah.englishName} · Chapter {surah.number} | Verse{' '}
              {alignment.currentAyahNumber}
            </span>
            <span className="font-mono-num">
              {alignment.correctCount} correct · {alignment.incorrectCount + alignment.missingCount}{' '}
              mistakes
            </span>
          </div>

          {/* Ornate Surah Banner Frame */}
          <SurahHeaderCartouche arabicTitle={surah.name} />

          {/* Bismillah Header only shown when Show Text mode is active (never pre-printed in Stop Signs Only mode) */}
          {hideMode === 'visible' && surah.number !== 9 && surah.number !== 1 && (
            <div className="text-center py-3">
              <p className="font-arabic text-2xl md:text-3xl text-[#2D2418]/75 dark:text-[#F4EFE6]/80">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
              </p>
            </div>
          )}

          {/* Continuous Justified RTL Mushaf Page: Zero pre-written letters in Stop Signs mode; only Ayah stop medallions + faint lines until recited */}
          <div
            dir="rtl"
            className="font-arabic text-justify pt-3 leading-[2.55]"
            style={{ fontSize: `${settings.mushafFontSize}px` }}
          >
            {ayahBlocks.map(({ ayah, words, anySpoken }) => (
              <React.Fragment key={ayah.n}>
                {words.map((w, idxInAyah) => {
                  const isMistake = w.status === 'incorrect' || w.status === 'missing';
                  const isCorrect = w.status === 'correct';
                  const isTentative = w.status === 'tentative_correct';
                  const isPending = w.status === 'pending';

                  const hiddenBlank =
                    isPending &&
                    (hideMode === 'blind' || (hideMode === 'partial' && idxInAyah > 0));

                  const isSelected = selectedWord?.wordIndex === w.wordIndex;
                  const isFreshGreen =
                    (isCorrect || isTentative) &&
                    w.wordIndex >= Math.max(0, latestMatchedThreshold - 1);

                  if (hiddenBlank) {
                    // Pure character-free blank spacer on ruled Mushaf line (ZERO Arabic letters in DOM!)
                    return (
                      <React.Fragment key={w.wordIndex}>
                        <span
                          aria-hidden="true"
                          style={{ width: `${Math.max(1.7, w.expectedClean.length * 0.48)}em` }}
                          className="inline-block h-[0.95em] align-baseline border-b border-[#8A6118]/25 dark:border-[#C6973F]/25 select-none"
                        />{' '}
                      </React.Fragment>
                    );
                  }

                  if (isMistake) {
                    // Mistake: show what user recited (or blank red-underlined gap if skipped) with bold red underline underneath
                    const mistakeText =
                      w.status === 'incorrect' && w.recognizedWord
                        ? w.recognizedWord
                        : '\u00A0\u00A0\u00A0\u00A0\u00A0';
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
                          className={`inline text-red-700 dark:text-red-300 border-b-[3px] border-red-600 bg-red-500/10 px-1 rounded-sm cursor-pointer ${
                            isSelected ? 'ring-2 ring-[#C6973F]' : ''
                          }`}
                        >
                          {mistakeText}
                        </span>{' '}
                      </React.Fragment>
                    );
                  }

                  const spanCls = isFreshGreen
                    ? 'inline text-[#0E7A4E] dark:text-emerald-400 font-bold border-b border-transparent px-0.5 cursor-pointer'
                    : 'inline text-[#1C160E] dark:text-[#F4EFE6] border-b border-transparent hover:bg-[#E7D4B3]/60 dark:hover:bg-[#10362B] rounded-sm px-0.5 transition-colors cursor-pointer';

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
                        className={`${spanCls} ${
                          isSelected ? 'ring-2 ring-[#C6973F]' : ''
                        }`}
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
            <div className="mt-5 pt-3 border-t border-red-700/20 space-y-1.5">
              <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                Extra / Repeated Words Spoken:
              </p>
              <div dir="rtl" className="font-arabic flex flex-wrap gap-2 text-xl">
                {alignment.extraWords.map((ew, i) => (
                  <span
                    key={`${ew}-${i}`}
                    className="text-red-700 dark:text-red-300 border-b-2 border-red-600 px-1.5"
                  >
                    {ew}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Mistake Inspector & Live Microphone Stream */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#063D2E] dark:text-[#D9B15E]">
              Word &amp; Mistake Inspector
            </h3>
            {selectedWord ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between font-mono-num text-slate-500 dark:text-slate-400">
                  <span>
                    Surah {selectedWord.surahNumber}:{selectedWord.ayahNumber}
                  </span>
                  <span>Word #{selectedWord.wordIndex + 1}</span>
                </div>

                <div className="p-3 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Expected Quranic Word
                  </p>
                  <p className="font-arabic text-2xl text-[#063D2E] dark:text-[#F4EFE6]">
                    {selectedWord.expectedUthmani}
                  </p>
                </div>

                <div
                  className={`p-3 rounded-xl space-y-1 ${
                    selectedWord.status === 'incorrect' || selectedWord.status === 'missing'
                      ? 'bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900'
                  }`}
                >
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Speech Recognition Understood
                  </p>
                  <p className="font-arabic text-xl text-slate-900 dark:text-white">
                    {selectedWord.recognizedWord ||
                      (selectedWord.status === 'missing'
                        ? '(Skipped / not detected)'
                        : 'Not spoken yet')}
                  </p>
                </div>

                {selectedWord.classification && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    <strong>
                      {selectedWord.classification === 'confirmed_text_mismatch'
                        ? 'Confirmed Text Mismatch: '
                        : selectedWord.classification === 'missing_word'
                        ? 'Missing Word: '
                        : 'Uncertain Pronunciation Feedback: '}
                    </strong>
                    {selectedWord.classification === 'uncertain_pronunciation'
                      ? 'Letters are closely related; standard speech-to-text may have misheard Makharij or Tajweed. Verify pronunciation carefully.'
                      : 'Clearly differed from or skipped the expected Quranic word.'}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Tap any red-underlined slot on the Mushaf sheet to inspect the expected Quranic word vs. what speech recognition heard.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-bold text-[#063D2E] dark:text-[#D9B15E]">
                Live Microphone Transcript
              </h3>
              <span className="font-mono-num text-slate-500 dark:text-slate-400">
                Keepalive: {speech.restartCount}
              </span>
            </div>
            <div
              dir="rtl"
              className="font-arabic min-h-[96px] max-h-[190px] overflow-y-auto rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-3.5 text-lg text-[#10261F] dark:text-[#F4EFE6]"
            >
              {speech.finalTranscript || speech.interimTranscript ? (
                <>
                  <span>{speech.finalTranscript} </span>
                  <span className="text-[#8A6118] dark:text-[#D9B15E] opacity-85">
                    {speech.interimTranscript}
                  </span>
                </>
              ) : (
                <span
                  className="font-sans text-xs text-slate-500 dark:text-slate-400 block text-left"
                  dir="ltr"
                >
                  Press &ldquo;Start Mic &amp; Recite&rdquo; and recite aloud. Words appear live in the Mushaf lines as you speak.
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#C6973F]/30 bg-[#FFFDF8] dark:bg-[#0D2B22] px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
            <Volume2 className="w-4 h-4 text-[#B4842E] dark:text-[#D9B15E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Ordinary speech-to-text detects missing, added, and substituted words accurately, but cannot verify every Tajweed rule (Madd duration, Ghunnah, Makharij).
            </p>
          </div>
        </aside>
      </section>

      {/* Detailed STOP Report */}
      {report && (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-[#C6973F]/50 bg-white dark:bg-[#0D2B22] p-6 md:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15 pb-5">
            <div>
              <p className="text-xs font-semibold text-[#8A6118] dark:text-[#D9B15E]">
                Recitation Session Report · Saved Offline to IndexedDB
                {savingReport ? ' (Saving...)' : ''}
              </p>
              <h3 className="font-display text-2xl md:text-3xl font-bold text-[#063D2E] dark:text-[#F4EFE6] mt-1">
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

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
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
                label: 'Detected Mistakes',
                value: report.mistakes.length,
                cls: 'text-red-700 dark:text-red-400',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-3.5 space-y-1"
              >
                <p className="text-xs text-slate-600 dark:text-slate-400">{stat.label}</p>
                <p
                  className={`font-mono-num text-2xl font-bold ${
                    stat.cls || 'text-[#063D2E] dark:text-[#F4EFE6]'
                  }`}
                >
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold">Visual Word Distribution</span>
              <span className="font-mono-num">
                Confirmed mistakes: {report.confirmedMistakesCount} · Uncertain pronunciation:{' '}
                {report.uncertainCount}
              </span>
            </div>
            <div className="h-4 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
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
                    title={`Correct: ${report.correctWords}`}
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
                    title={`Incorrect: ${report.incorrectWords}`}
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
                    title={`Missing: ${report.missingWords}`}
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
                    title={`Extra: ${report.extraWords}`}
                  />
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                Ayahs Completed Correctly ({report.ayahsCompletedCorrectly.length})
              </div>
              <p className="text-xs font-mono-num text-emerald-800 dark:text-emerald-200">
                {report.ayahsCompletedCorrectly.length > 0
                  ? report.ayahsCompletedCorrectly.map((a) => `${report.surahNumber}:${a}`).join(', ')
                  : 'None fully completed in this recording.'}
              </p>
            </div>

            <div className="rounded-xl border border-red-500/25 bg-red-50/60 dark:bg-red-950/30 p-4 space-y-2">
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
                    Revise These Ayahs
                  </button>
                )}
              </div>
              <p className="text-xs font-mono-num text-red-800 dark:text-red-200">
                {report.ayahsNeedingRevision.length > 0
                  ? report.ayahsNeedingRevision.map((a) => `${report.surahNumber}:${a}`).join(', ')
                  : 'Zero Ayahs flagged for revision.'}
              </p>
            </div>
          </div>

          {report.mistakes.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Every Detected Mistake (Exact Ayah &amp; Word)
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[#063D2E]/15 dark:border-[#C6973F]/20">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F1E7] dark:bg-[#071D17] text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Ayah</th>
                      <th className="px-3.5 py-2.5 font-semibold">Expected Quranic Word</th>
                      <th className="px-3.5 py-2.5 font-semibold">Speech Recognized</th>
                      <th className="px-3.5 py-2.5 font-semibold">Type &amp; Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
                    {report.mistakes.map((m: DetectedMistake) => (
                      <tr key={m.id}>
                        <td className="px-3.5 py-3 font-mono-num font-semibold whitespace-nowrap">
                          {m.surahNumber}:{m.ayahNumber}
                        </td>
                        <td className="px-3.5 py-3 font-arabic text-lg text-[#063D2E] dark:text-[#F4EFE6]">
                          {m.expectedWord}
                        </td>
                        <td className="px-3.5 py-3 font-arabic text-lg text-red-700 dark:text-red-400">
                          {m.recognizedWord}
                        </td>
                        <td className="px-3.5 py-3 text-slate-600 dark:text-slate-300">
                          <span className="font-semibold block">
                            {m.classification === 'confirmed_text_mismatch'
                              ? 'Confirmed Text Mismatch'
                              : m.classification === 'missing_word'
                              ? 'Missing Word'
                              : m.classification === 'extra_word'
                              ? 'Extra Word'
                              : 'Uncertain Pronunciation'}
                          </span>
                          <span className="text-[11px]">{m.explanation}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
