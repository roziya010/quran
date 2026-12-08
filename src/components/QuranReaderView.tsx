import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mic,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AyahMemoryState,
  JuzSummary,
  QuranDataset,
  QuranSurah,
} from '../types';

interface QuranReaderViewProps {
  dataset: QuranDataset;
  juzList: JuzSummary[];
  memoryMap: Record<string, AyahMemoryState>;
  fontSize: number;
  onChangeFontSize: (next: number) => void;
  onToggleAyahMemorized: (surah: QuranSurah, ayahNum: number, juzNum: number) => Promise<void>;
  onStartRecitationRange: (surahNumber: number, startAyah: number, endAyah: number) => void;
}

function toArabicIndicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

export const QuranReaderView: React.FC<QuranReaderViewProps> = ({
  dataset,
  juzList,
  memoryMap,
  fontSize,
  onChangeFontSize,
  onToggleAyahMemorized,
  onStartRecitationRange,
}) => {
  const [browseMode, setBrowseMode] = useState<'surahs' | 'juz'>('surahs');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(1);
  const [selectedJuzFilter, setSelectedJuzFilter] = useState<number | null>(null);
  const [showMobileIndex, setShowMobileIndex] = useState<boolean>(false);

  const selectedSurah = useMemo(
    () => dataset.surahs.find((s) => s.number === selectedSurahNum) || dataset.surahs[0],
    [dataset.surahs, selectedSurahNum]
  );

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dataset.surahs;
    return dataset.surahs.filter(
      (s) =>
        String(s.number) === q ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(searchQuery.trim())
    );
  }, [dataset.surahs, searchQuery]);

  const displayedAyahs = useMemo(() => {
    if (!selectedJuzFilter) return selectedSurah.ayahs;
    const filtered = selectedSurah.ayahs.filter((a) => a.j === selectedJuzFilter);
    return filtered.length > 0 ? filtered : selectedSurah.ayahs;
  }, [selectedJuzFilter, selectedSurah]);

  const surahMemorizedCount = useMemo(() => {
    return selectedSurah.ayahs.filter(
      (a) => memoryMap[`${selectedSurah.number}:${a.i}`]?.status === 'memorized'
    ).length;
  }, [memoryMap, selectedSurah]);

  const handleSelectSurah = (surahNumber: number, juzFilter: number | null = null) => {
    setSelectedSurahNum(surahNumber);
    setSelectedJuzFilter(juzFilter);
    setShowMobileIndex(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Mobile Index Toggle */}
      <div className="lg:hidden flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowMobileIndex((v) => !v)}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-[#0D2B22] border border-[#063D2E]/15 dark:border-[#C6973F]/20 text-sm font-semibold text-[#063D2E] dark:text-[#F4EFE6]"
        >
          <BookOpen className="w-4 h-4 text-[#C6973F]" />
          {showMobileIndex ? 'Hide Index' : `Browse 114 Surahs & 30 Juz`}
        </button>

        <button
          type="button"
          onClick={() =>
            onStartRecitationRange(
              selectedSurah.number,
              displayedAyahs[0]?.i || 1,
              displayedAyahs[displayedAyahs.length - 1]?.i || selectedSurah.ayahs.length
            )
          }
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#063D2E] hover:bg-[#084C39] text-white text-sm font-semibold transition-colors whitespace-nowrap"
        >
          <Mic className="w-4 h-4 text-[#D9B15E]" />
          Recite Surah
        </button>
      </div>

      {/* Left Sidebar: 114 Surahs & 30 Juz Browser */}
      <aside
        className={`${
          showMobileIndex ? 'block' : 'hidden'
        } lg:block lg:col-span-4 rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] overflow-hidden`}
      >
        <div className="p-4 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15 space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17]">
            <button
              type="button"
              onClick={() => setBrowseMode('surahs')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                browseMode === 'surahs'
                  ? 'bg-[#063D2E] text-white'
                  : 'text-[#063D2E]/75 dark:text-[#F4EFE6]/75 hover:text-[#063D2E]'
              }`}
            >
              114 Surahs
            </button>
            <button
              type="button"
              onClick={() => setBrowseMode('juz')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                browseMode === 'juz'
                  ? 'bg-[#063D2E] text-white'
                  : 'text-[#063D2E]/75 dark:text-[#F4EFE6]/75 hover:text-[#063D2E]'
              }`}
            >
              30 Juz
            </button>
          </div>

          {browseMode === 'surahs' && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Surah name or number..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-[#F6F1E7]/60 dark:bg-[#071D17] text-sm text-[#10261F] dark:text-[#F4EFE6] focus:outline-none focus:ring-2 focus:ring-[#C6973F]"
              />
            </div>
          )}
        </div>

        <div className="max-h-[540px] overflow-y-auto divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
          {browseMode === 'surahs'
            ? filteredSurahs.map((s) => {
                const active = s.number === selectedSurah.number;
                const memCount = s.ayahs.filter(
                  (a) => memoryMap[`${s.number}:${a.i}`]?.status === 'memorized'
                ).length;
                return (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => handleSelectSurah(s.number, null)}
                    className={`w-full min-h-[58px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'bg-[#063D2E] text-white'
                        : 'hover:bg-[#F6F1E7]/70 dark:hover:bg-[#071D17]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono-num text-xs font-semibold w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                          active
                            ? 'border-[#C6973F] text-[#D9B15E]'
                            : 'border-[#063D2E]/15 dark:border-[#C6973F]/20 text-[#063D2E] dark:text-[#D9B15E]'
                        }`}
                      >
                        {s.number}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{s.englishName}</p>
                        <p
                          className={`text-xs truncate ${
                            active ? 'text-[#F6F1E7]/75' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {s.revelationType} · {s.ayahs.length} Ayahs
                          {memCount > 0 ? ` · ${memCount} memorized` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-arabic text-lg shrink-0 ${
                        active ? 'text-[#D9B15E]' : 'text-[#063D2E] dark:text-[#F4EFE6]'
                      }`}
                    >
                      {s.name.replace(/^سُورَةُ\s+/, '')}
                    </span>
                  </button>
                );
              })
            : juzList.map((j) => {
                const isActive =
                  selectedJuzFilter === j.juzNumber &&
                  selectedSurah.number >= j.startSurah &&
                  selectedSurah.number <= j.endSurah;
                return (
                  <button
                    key={j.juzNumber}
                    type="button"
                    onClick={() => handleSelectSurah(j.startSurah, j.juzNumber)}
                    className={`w-full min-h-[60px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-[#063D2E] text-white'
                        : 'hover:bg-[#F6F1E7]/70 dark:hover:bg-[#071D17]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">Juz {j.juzNumber}</p>
                      <p
                        className={`text-xs truncate ${
                          isActive ? 'text-[#F6F1E7]/75' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {j.startSurahName} {j.startAyah} – {j.endSurahName} {j.endAyah}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num text-xs font-semibold shrink-0 ${
                        isActive ? 'text-[#D9B15E]' : 'text-[#063D2E] dark:text-[#D9B15E]'
                      }`}
                    >
                      {j.ayahCount} Ayahs
                    </span>
                  </button>
                );
              })}
        </div>
      </aside>

      {/* Main Mushaf Reading Stage */}
      <section className="lg:col-span-8 space-y-5">
        {/* Emerald Islamic Banner Header */}
        <div className="rounded-2xl bg-[#063D2E] text-white p-6 md:p-7 islamic-tile-pattern border border-[#C6973F]/30">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#D9B15E]">
                Surah {selectedSurah.number} · {selectedSurah.revelationType} ·{' '}
                {selectedSurah.ayahs.length} Ayahs · Juz {displayedAyahs[0]?.j || 1}
              </p>
              <h2 className="font-display text-3xl md:text-4xl font-bold mt-1 text-white">
                {selectedSurah.englishName} — {selectedSurah.englishNameTranslation}
              </h2>
              <p className="text-xs text-[#F6F1E7]/80 mt-2 font-mono-num">
                Memorized in this Surah: {surahMemorizedCount} / {selectedSurah.ayahs.length} Ayahs
                {selectedJuzFilter ? ` · Filtered to Juz ${selectedJuzFilter}` : ''}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
              <p className="font-arabic text-3xl text-[#D9B15E] leading-none">
                {selectedSurah.name}
              </p>
              <button
                type="button"
                onClick={() =>
                  onStartRecitationRange(
                    selectedSurah.number,
                    displayedAyahs[0]?.i || 1,
                    Math.min(
                      displayedAyahs[displayedAyahs.length - 1]?.i || selectedSurah.ayahs.length,
                      (displayedAyahs[0]?.i || 1) + 14
                    )
                  )
                }
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#C6973F] hover:bg-[#d8a74a] text-[#052E23] text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                Recite &amp; Check
              </button>
            </div>
          </div>

          {/* Toolbar */}
          <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedSurah.number <= 1}
                onClick={() => handleSelectSurah(Math.max(1, selectedSurah.number - 1), null)}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <button
                type="button"
                disabled={selectedSurah.number >= 114}
                onClick={() => handleSelectSurah(Math.min(114, selectedSurah.number + 1), null)}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-medium transition-colors whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedJuzFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedJuzFilter(null)}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#C6973F]/20 hover:bg-[#C6973F]/30 text-[#D9B15E] text-xs font-medium transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Show All Ayahs
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease Arabic font size"
                onClick={() => onChangeFontSize(Math.max(20, fontSize - 2))}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-xs text-[#F6F1E7]/90 w-10 text-center">
                {fontSize}px
              </span>
              <button
                type="button"
                aria-label="Increase Arabic font size"
                onClick={() => onChangeFontSize(Math.min(42, fontSize + 2))}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mushaf Parchment Page */}
        <div className="rounded-2xl border border-[#C6973F]/30 bg-white dark:bg-[#0D2B22] p-5 md:p-8 space-y-6">
          {selectedSurah.number !== 1 && selectedSurah.number !== 9 && (
            <div className="text-center pb-5 border-b border-[#063D2E]/10 dark:border-[#C6973F]/15">
              <p className="font-arabic text-2xl md:text-3xl text-[#063D2E] dark:text-[#D9B15E]">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
              </p>
            </div>
          )}

          <div className="divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
            {displayedAyahs.map((ayah) => {
              const mem = memoryMap[`${selectedSurah.number}:${ayah.i}`];
              const isMemorized = mem?.status === 'memorized';
              const needsRevision = mem?.status === 'needs_revision';

              return (
                <article key={ayah.n} className="py-5 first:pt-1 last:pb-1 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      <span className="font-semibold text-[#063D2E] dark:text-[#D9B15E]">
                        {selectedSurah.number}:{ayah.i}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Juz {ayah.j}</span>
                      <span aria-hidden="true">·</span>
                      <span>Page {ayah.p}</span>
                      {needsRevision && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-700 dark:text-red-400 font-sans font-semibold">
                            Needs revision
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleAyahMemorized(selectedSurah, ayah.i, ayah.j)
                        }
                        className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          isMemorized
                            ? 'bg-[#063D2E] text-white'
                            : 'border border-[#063D2E]/20 dark:border-[#C6973F]/25 text-[#063D2E] dark:text-[#F4EFE6] hover:bg-[#F6F1E7] dark:hover:bg-[#071D17]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isMemorized ? 'Memorized' : 'Mark Memorized'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onStartRecitationRange(
                            selectedSurah.number,
                            ayah.i,
                            Math.min(selectedSurah.ayahs.length, ayah.i + 6)
                          )
                        }
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#C6973F]/50 text-[#8A6118] dark:text-[#D9B15E] hover:bg-[#C6973F]/10 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        Recite
                      </button>
                    </div>
                  </div>

                  <p
                    className="font-arabic text-right text-[#10261F] dark:text-[#F4EFE6] leading-[2.2]"
                    style={{ fontSize: `${fontSize}px` }}
                  >
                    {ayah.t}{' '}
                    <span className="inline-block text-[#B4842E] dark:text-[#D9B15E] mx-1">
                      ۝{toArabicIndicDigits(ayah.i)}
                    </span>
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
