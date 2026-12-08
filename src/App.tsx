import { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, Mic, Moon, Settings2, Sun } from 'lucide-react';
import { InfoAndGuideView } from './components/InfoAndGuideView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAWidgets';
import { ProgressDashboardView } from './components/ProgressDashboardView';
import { QuranReaderView } from './components/QuranReaderView';
import { RecitationStudioView } from './components/RecitationStudioView';
import {
  buildJuzSummaries,
  clearAllProgress,
  DEFAULT_SETTINGS,
  getAllAyahMemory,
  getSettings,
  listRecitationSessions,
  loadCompleteQuran,
  saveRecitationSession,
  saveSettings,
  updateMemoryFromSession,
  upsertAyahMemoryBatch,
} from './services/quranDb';
import {
  ActiveTab,
  AppSettings,
  AyahMemoryState,
  QuranDataset,
  QuranSurah,
  RecitationSessionReport,
} from './types';

const NAV_TABS: { id: ActiveTab; label: string; shortLabel: string; icon: typeof BookOpen }[] = [
  { id: 'recite', label: 'Live Recite', shortLabel: 'Recite', icon: Mic },
  { id: 'reader', label: 'Quran Mushaf', shortLabel: 'Quran', icon: BookOpen },
  { id: 'progress', label: 'Hifz Progress', shortLabel: 'Progress', icon: BarChart3 },
  { id: 'guide', label: 'Offline & Setup', shortLabel: 'Setup', icon: Settings2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('recite');
  const [dataset, setDataset] = useState<QuranDataset | null>(null);
  const [loadedFromCache, setLoadedFromCache] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [memoryMap, setMemoryMap] = useState<Record<string, AyahMemoryState>>({});
  const [sessions, setSessions] = useState<RecitationSessionReport[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [reciteRange, setReciteRange] = useState<{
    surahNumber: number;
    startAyah: number;
    endAyah: number;
  }>({
    surahNumber: 78,
    startAyah: 1,
    endAyah: 40,
  });

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        const [quranResult, savedMem, savedSessions, savedSettings] = await Promise.all([
          loadCompleteQuran(),
          getAllAyahMemory(),
          listRecitationSessions(),
          getSettings(),
        ]);
        if (!mounted) return;
        setDataset(quranResult.dataset);
        setLoadedFromCache(quranResult.loadedFromCache);
        setMemoryMap(savedMem);
        setSessions(savedSessions);
        setSettings(savedSettings);
      } catch (err) {
        if (!mounted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load offline Quran database.'
        );
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.darkMode);
  }, [settings.darkMode]);

  const juzList = useMemo(
    () => (dataset ? buildJuzSummaries(dataset) : []),
    [dataset]
  );

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    await saveSettings(next);
  };

  const handleToggleAyahMemorized = async (
    surah: QuranSurah,
    ayahNum: number,
    juzNum: number
  ) => {
    const key = `${surah.number}:${ayahNum}`;
    const prev = memoryMap[key];
    const nextStatus = prev?.status === 'memorized' ? 'learning' : 'memorized';
    const nextRecord: AyahMemoryState = {
      key,
      surahNumber: surah.number,
      ayahNumber: ayahNum,
      juz: juzNum,
      status: nextStatus,
      lastAccuracy: prev?.lastAccuracy || (nextStatus === 'memorized' ? 100 : 0),
      attempts: prev?.attempts || 0,
      lastPracticedAt: Date.now(),
    };
    setMemoryMap((m) => ({ ...m, [key]: nextRecord }));
    await upsertAyahMemoryBatch([nextRecord]);
  };

  const handleMarkSurahMemorized = async (surah: QuranSurah, memorized: boolean) => {
    const now = Date.now();
    const updates: AyahMemoryState[] = surah.ayahs.map((a) => {
      const key = `${surah.number}:${a.i}`;
      const prev = memoryMap[key];
      return {
        key,
        surahNumber: surah.number,
        ayahNumber: a.i,
        juz: a.j,
        status: memorized ? 'memorized' : 'unseen',
        lastAccuracy: memorized ? Math.max(prev?.lastAccuracy || 100, 100) : 0,
        attempts: prev?.attempts || 0,
        lastPracticedAt: now,
      };
    });
    const nextMap = { ...memoryMap };
    for (const u of updates) nextMap[u.key] = u;
    setMemoryMap(nextMap);
    await upsertAyahMemoryBatch(updates);
  };

  const handleSaveReport = async (report: RecitationSessionReport) => {
    await saveRecitationSession(report);
    setSessions((prev) => [report, ...prev]);
    if (dataset) {
      const updatedMem = await updateMemoryFromSession(dataset, report, memoryMap);
      setMemoryMap(updatedMem);
    }
  };

  const handleStartRecitationRange = (
    surahNumber: number,
    startAyah: number,
    endAyah: number
  ) => {
    setReciteRange({ surahNumber, startAyah, endAyah });
    setActiveTab('recite');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetAllProgress = async () => {
    await clearAllProgress();
    setMemoryMap({});
    setSessions([]);
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F1E7] dark:bg-[#071D17] p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-300 dark:border-red-900 bg-white dark:bg-[#0D2B22] p-6 space-y-3">
          <h1 className="font-display text-2xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
            Quran Database Failed to Load
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] rounded-xl bg-[#063D2E] text-white text-sm font-semibold"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F1E7] dark:bg-[#071D17] p-6 gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#063D2E] dark:border-[#D9B15E] border-t-transparent animate-spin" />
        <p className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
          Loading Verified Quran (114 Surahs · 30 Juz)...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F1E7] dark:bg-[#071D17] text-[#10261F] dark:text-[#F4EFE6] pb-20 md:pb-10">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#063D2E] text-white border-b border-[#C6973F]/25 px-4 md:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('reader')}
          className="font-display text-lg md:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Hifz Al-Bayan
        </button>

        {/* Zone 2: Concise Single-Line Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'border-[#D9B15E] text-[#D9B15E]'
                    : 'border-transparent text-[#F6F1E7]/85 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action / Theme */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            aria-label={settings.darkMode ? 'Switch to light parchment theme' : 'Switch to night emerald theme'}
            onClick={() => void handleUpdateSettings({ darkMode: !settings.darkMode })}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-[#D9B15E] transition-colors"
          >
            {settings.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 py-5 md:py-7">
        {activeTab === 'reader' && (
          <QuranReaderView
            dataset={dataset}
            juzList={juzList}
            memoryMap={memoryMap}
            fontSize={settings.mushafFontSize}
            onChangeFontSize={(mushafFontSize) => void handleUpdateSettings({ mushafFontSize })}
            onToggleAyahMemorized={handleToggleAyahMemorized}
            onStartRecitationRange={handleStartRecitationRange}
          />
        )}

        {activeTab === 'recite' && (
          <RecitationStudioView
            dataset={dataset}
            settings={settings}
            initialRange={reciteRange}
            onUpdateSettings={handleUpdateSettings}
            onSaveReport={handleSaveReport}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressDashboardView
            dataset={dataset}
            juzList={juzList}
            memoryMap={memoryMap}
            sessions={sessions}
            dailyGoalAyahs={settings.dailyGoalAyahs}
            onStartRecitationRange={handleStartRecitationRange}
            onMarkSurahMemorized={handleMarkSurahMemorized}
          />
        )}

        {activeTab === 'guide' && (
          <InfoAndGuideView
            dataset={dataset}
            loadedFromCache={loadedFromCache}
            settings={settings}
            sessions={sessions}
            memoryMap={memoryMap}
            onUpdateSettings={handleUpdateSettings}
            onResetAllProgress={handleResetAllProgress}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone, <= 15% Viewport Height) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#052E23]/95 backdrop-blur-md border-t border-[#063D2E]/15 dark:border-[#C6973F]/25 grid grid-cols-4 h-16 pb-safe"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-[#063D2E] dark:text-[#D9B15E]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="mt-0.5 truncate">{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
