import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Mic,
  TrendingUp,
} from 'lucide-react';
import {
  AyahMemoryState,
  JuzSummary,
  QuranDataset,
  QuranSurah,
  RecitationSessionReport,
} from '../types';

interface ProgressDashboardViewProps {
  dataset: QuranDataset;
  juzList: JuzSummary[];
  memoryMap: Record<string, AyahMemoryState>;
  sessions: RecitationSessionReport[];
  dailyGoalAyahs: number;
  onStartRecitationRange: (surahNumber: number, startAyah: number, endAyah: number) => void;
  onMarkSurahMemorized: (surah: QuranSurah, memorized: boolean) => Promise<void>;
}

function getLocalDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const ProgressDashboardView: React.FC<ProgressDashboardViewProps> = ({
  dataset,
  juzList,
  memoryMap,
  sessions,
  dailyGoalAyahs,
  onStartRecitationRange,
  onMarkSurahMemorized,
}) => {
  const [matrixTab, setMatrixTab] = useState<'juz' | 'surahs'>('juz');
  const [selectedSession, setSelectedSession] = useState<RecitationSessionReport | null>(null);

  const stats = useMemo(() => {
    const memoryValues = Object.values(memoryMap);
    const memorizedAyahs = memoryValues.filter((m) => m.status === 'memorized').length;
    const revisionAyahsList = memoryValues.filter((m) => m.status === 'needs_revision');
    const overallPercent = Number(((memorizedAyahs / dataset.totalAyahs) * 100).toFixed(2));

    let completedSurahs = 0;
    const surahProgress = dataset.surahs.map((s) => {
      const mem = s.ayahs.filter(
        (a) => memoryMap[`${s.number}:${a.i}`]?.status === 'memorized'
      ).length;
      const rev = s.ayahs.filter(
        (a) => memoryMap[`${s.number}:${a.i}`]?.status === 'needs_revision'
      ).length;
      if (mem === s.ayahs.length && s.ayahs.length > 0) completedSurahs++;
      return {
        surah: s,
        memorized: mem,
        revision: rev,
        percent: Math.round((mem / s.ayahs.length) * 100),
      };
    });

    const juzCounts = new Map<number, { total: number; memorized: number }>();
    for (const s of dataset.surahs) {
      for (const a of s.ayahs) {
        const entry = juzCounts.get(a.j) || { total: 0, memorized: 0 };
        entry.total++;
        if (memoryMap[`${s.number}:${a.i}`]?.status === 'memorized') {
          entry.memorized++;
        }
        juzCounts.set(a.j, entry);
      }
    }

    let completedJuz = 0;
    const juzProgress = juzList.map((j) => {
      const counts = juzCounts.get(j.juzNumber) || { total: j.ayahCount, memorized: 0 };
      if (counts.total > 0 && counts.memorized === counts.total) completedJuz++;
      return {
        ...j,
        memorized: counts.memorized,
        percent: counts.total > 0 ? Math.round((counts.memorized / counts.total) * 100) : 0,
      };
    });

    // Daily & 7-day weekly progress computed from real saved sessions + memory timestamps
    const todayKey = getLocalDateKey(Date.now());
    const last7Days: { key: string; label: string; ayahsPracticed: number; sessionsCount: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = getLocalDateKey(d.getTime());
      const daySessions = sessions.filter((s) => s.dateKey === key);
      const uniqueAyahs = new Set<string>();
      for (const ds of daySessions) {
        for (let a = ds.startAyah; a <= ds.endAyah; a++) {
          uniqueAyahs.add(`${ds.surahNumber}:${a}`);
        }
      }
      for (const m of memoryValues) {
        if (m.lastPracticedAt && getLocalDateKey(m.lastPracticedAt) === key) {
          uniqueAyahs.add(m.key);
        }
      }
      last7Days.push({
        key,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        ayahsPracticed: uniqueAyahs.size,
        sessionsCount: daySessions.length,
      });
    }

    const todayPracticed =
      last7Days.find((d) => d.key === todayKey)?.ayahsPracticed || 0;

    return {
      memorizedAyahs,
      revisionAyahsList,
      overallPercent,
      completedSurahs,
      completedJuz,
      surahProgress,
      juzProgress,
      last7Days,
      todayPracticed,
    };
  }, [dataset.surahs, dataset.totalAyahs, juzList, memoryMap, sessions]);

  const recentAccuracyPoints = useMemo(() => {
    return [...sessions].slice(0, 12).reverse();
  }, [sessions]);

  const weeklyMax = Math.max(
    dailyGoalAyahs,
    ...stats.last7Days.map((d) => d.ayahsPracticed),
    1
  );

  // SVG Circular Progress Ring math
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - Math.min(100, stats.overallPercent) / 100);

  return (
    <div className="space-y-6">
      {/* Top Emerald Summary Hero */}
      <section className="rounded-2xl bg-[#063D2E] text-white p-6 md:p-8 islamic-tile-pattern border border-[#C6973F]/30">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-4 flex items-center gap-5">
            <svg width="120" height="120" viewBox="0 0 120 120" className="shrink-0">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#D9B15E"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 60 60)"
              />
              <text
                x="60"
                y="64"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="20"
                fontWeight="700"
                className="font-mono-num"
              >
                {stats.overallPercent}%
              </text>
            </svg>
            <div>
              <p className="text-xs font-medium text-[#D9B15E]">Overall Quran Memorization</p>
              <h2 className="font-display text-2xl md:text-3xl font-bold mt-1">
                {stats.memorizedAyahs.toLocaleString()} / {dataset.totalAyahs.toLocaleString()} Ayahs
              </h2>
              <p className="text-xs text-[#F6F1E7]/80 mt-1">
                Saved locally in IndexedDB across restarts
              </p>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: 'Completed Surahs', value: `${stats.completedSurahs} / 114` },
              { label: 'Completed Juz', value: `${stats.completedJuz} / 30` },
              {
                label: 'Ayahs Needing Revision',
                value: `${stats.revisionAyahsList.length}`,
              },
              {
                label: "Today's Progress",
                value: `${stats.todayPracticed} / ${dailyGoalAyahs}`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl bg-white/10 border border-white/10 p-4 space-y-1"
              >
                <p className="text-xs text-[#F6F1E7]/75">{kpi.label}</p>
                <p className="font-mono-num text-xl md:text-2xl font-bold text-white">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Daily & Weekly Progress + Recitation Accuracy History Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Bar Chart */}
        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Daily &amp; 7-Day Progress
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ayahs practiced per day (Daily goal: {dailyGoalAyahs} Ayahs)
              </p>
            </div>
            <Calendar className="w-5 h-5 text-[#C6973F]" />
          </div>

          <div className="h-44 flex items-end justify-between gap-2 pt-4">
            {stats.last7Days.map((day) => {
              const heightPct = Math.round((day.ayahsPracticed / weeklyMax) * 100);
              const metGoal = day.ayahsPracticed >= dailyGoalAyahs;
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono-num text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {day.ayahsPracticed}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end bg-[#F6F1E7] dark:bg-[#071D17] rounded-t-lg overflow-hidden">
                    <div
                      style={{ height: `${Math.max(day.ayahsPracticed > 0 ? 8 : 0, heightPct)}%` }}
                      className={`w-full rounded-t-lg transition-all ${
                        metGoal ? 'bg-[#063D2E] dark:bg-[#C6973F]' : 'bg-[#0F6B4E]/75'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recitation Accuracy History Chart */}
        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Recitation Accuracy History
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real measured accuracy from completed STOP reports ({sessions.length} total)
              </p>
            </div>
            <TrendingUp className="w-5 h-5 text-[#C6973F]" />
          </div>

          {recentAccuracyPoints.length === 0 ? (
            <div className="h-44 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] flex flex-col items-center justify-center p-4 text-center space-y-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                No recitation sessions recorded yet.
              </p>
              <button
                type="button"
                onClick={() => onStartRecitationRange(1, 1, 7)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#063D2E] text-white text-xs font-semibold"
              >
                <Mic className="w-3.5 h-3.5 text-[#D9B15E]" />
                Start First Recitation (Al-Fatiha)
              </button>
            </div>
          ) : (
            <div className="h-44 w-full">
              <svg viewBox="0 0 360 150" className="w-full h-full overflow-visible">
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = 125 - (tick / 100) * 105;
                  return (
                    <g key={tick}>
                      <line
                        x1="28"
                        y1={y}
                        x2="350"
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.1"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="22"
                        y={y + 3}
                        textAnchor="end"
                        fontSize="9"
                        fill="currentColor"
                        opacity="0.55"
                        className="font-mono-num"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}
                {recentAccuracyPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#C6973F"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={recentAccuracyPoints
                      .map((pt, idx) => {
                        const x =
                          36 +
                          (idx / Math.max(1, recentAccuracyPoints.length - 1)) * 304;
                        const y = 125 - (pt.accuracyPercent / 100) * 105;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}
                {recentAccuracyPoints.map((pt, idx) => {
                  const x =
                    recentAccuracyPoints.length === 1
                      ? 188
                      : 36 + (idx / Math.max(1, recentAccuracyPoints.length - 1)) * 304;
                  const y = 125 - (pt.accuracyPercent / 100) * 105;
                  return (
                    <g key={pt.id}>
                      <circle cx={x} cy={y} r="4.5" fill="#063D2E" stroke="#D9B15E" strokeWidth="2" />
                      <text
                        x={x}
                        y={y - 9}
                        textAnchor="middle"
                        fontSize="9"
                        fill="currentColor"
                        className="font-mono-num font-semibold"
                      >
                        {pt.accuracyPercent}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </section>

      {/* Ayahs Needing Revision Queue */}
      {stats.revisionAyahsList.length > 0 && (
        <section className="rounded-2xl border border-red-500/30 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Ayahs Needing Revision ({stats.revisionAyahsList.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                const first = stats.revisionAyahsList[0];
                const sameSurah = stats.revisionAyahsList
                  .filter((a) => a.surahNumber === first.surahNumber)
                  .map((a) => a.ayahNumber);
                onStartRecitationRange(
                  first.surahNumber,
                  Math.min(...sameSurah),
                  Math.max(...sameSurah)
                );
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              Revise First Group Now
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.revisionAyahsList.slice(0, 30).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  onStartRecitationRange(item.surahNumber, item.ayahNumber, item.ayahNumber)
                }
                className="min-h-[36px] px-3 py-1 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-xs font-mono-num font-semibold text-red-800 dark:text-red-200 hover:bg-red-100"
              >
                {item.surahNumber}:{item.ayahNumber} ({item.lastAccuracy}%)
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Recitation Sessions */}
      {sessions.length > 0 && (
        <section className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
          <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
            Saved Recitation History
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[#063D2E]/10 dark:border-[#C6973F]/15">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F1E7] dark:bg-[#071D17] text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Date</th>
                  <th className="px-3.5 py-2.5 font-semibold">Surah &amp; Ayahs</th>
                  <th className="px-3.5 py-2.5 font-semibold">Accuracy</th>
                  <th className="px-3.5 py-2.5 font-semibold">Words (C / W / M)</th>
                  <th className="px-3.5 py-2.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10">
                {sessions.slice(0, 15).map((s) => (
                  <tr key={s.id}>
                    <td className="px-3.5 py-3 font-mono-num whitespace-nowrap">
                      {new Date(s.timestamp).toLocaleDateString()}
                    </td>
                    <td className="px-3.5 py-3 font-semibold">
                      {s.surahName} ({s.startAyah}–{s.endAyah})
                    </td>
                    <td className="px-3.5 py-3 font-mono-num font-bold text-[#063D2E] dark:text-[#D9B15E]">
                      {s.accuracyPercent}%
                    </td>
                    <td className="px-3.5 py-3 font-mono-num text-slate-600 dark:text-slate-300">
                      {s.correctWords} / {s.incorrectWords} / {s.missingWords}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedSession(selectedSession?.id === s.id ? null : s)
                        }
                        className="text-[#063D2E] dark:text-[#D9B15E] font-semibold underline mr-3"
                      >
                        {selectedSession?.id === s.id ? 'Hide' : 'Details'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onStartRecitationRange(s.surahNumber, s.startAyah, s.endAyah)
                        }
                        className="text-[#8A6118] dark:text-[#F4EFE6] font-semibold underline"
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedSession && (
            <div className="rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-4 space-y-2 text-xs">
              <p className="font-bold text-[#063D2E] dark:text-[#D9B15E]">
                {selectedSession.surahName} ({selectedSession.startAyah}–{selectedSession.endAyah}) —{' '}
                {selectedSession.mistakes.length} mistake(s)
              </p>
              {selectedSession.mistakes.length === 0 ? (
                <p className="text-emerald-700 dark:text-emerald-300">
                  No mistakes detected in this session.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {selectedSession.mistakes.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-semibold">
                        {m.surahNumber}:{m.ayahNumber}
                      </span>
                      <span>Expected:</span>
                      <span className="font-arabic text-base">{m.expectedWord}</span>
                      <span>· Understood:</span>
                      <span className="font-arabic text-base text-red-700 dark:text-red-400">
                        {m.recognizedWord}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* 30 Juz & 114 Surahs Completion Matrix */}
      <section className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
              Complete Quran Coverage Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track progress across all 30 Juz and all 114 Surahs
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] self-start">
            <button
              type="button"
              onClick={() => setMatrixTab('juz')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                matrixTab === 'juz'
                  ? 'bg-[#063D2E] text-white'
                  : 'text-[#063D2E]/75 dark:text-[#F4EFE6]/75'
              }`}
            >
              30 Juz
            </button>
            <button
              type="button"
              onClick={() => setMatrixTab('surahs')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                matrixTab === 'surahs'
                  ? 'bg-[#063D2E] text-white'
                  : 'text-[#063D2E]/75 dark:text-[#F4EFE6]/75'
              }`}
            >
              114 Surahs
            </button>
          </div>
        </div>

        {matrixTab === 'juz' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {stats.juzProgress.map((j) => (
              <div
                key={j.juzNumber}
                className="rounded-xl border border-[#063D2E]/10 dark:border-[#C6973F]/15 bg-[#F6F1E7]/50 dark:bg-[#071D17] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                    Juz {j.juzNumber}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#8A6118] dark:text-[#D9B15E]">
                    {j.percent}%
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  {j.startSurahName} {j.startAyah} – {j.endSurahName} {j.endAyah}
                </p>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${j.percent}%` }}
                    className="h-full bg-[#063D2E] dark:bg-[#C6973F]"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  <span>
                    {j.memorized} / {j.ayahCount} Ayahs
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onStartRecitationRange(
                        j.startSurah,
                        j.startAyah,
                        Math.min(
                          dataset.surahs[j.startSurah - 1]?.ayahs.length || j.startAyah,
                          j.startAyah + 14
                        )
                      )
                    }
                    className="font-sans font-semibold text-[#063D2E] dark:text-[#D9B15E] hover:underline"
                  >
                    Recite Juz Start
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {stats.surahProgress.map(({ surah, memorized, percent }) => {
              const isFull = memorized === surah.ayahs.length;
              return (
                <div
                  key={surah.number}
                  className="rounded-xl border border-[#063D2E]/10 dark:border-[#C6973F]/15 bg-[#F6F1E7]/50 dark:bg-[#071D17] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#063D2E] dark:text-[#F4EFE6] truncate">
                      {surah.number}. {surah.englishName}
                    </span>
                    <span className="font-arabic text-lg text-[#8A6118] dark:text-[#D9B15E] shrink-0">
                      {surah.name.replace(/^سُورَةُ\s+/, '')}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${percent}%` }}
                      className="h-full bg-[#063D2E] dark:bg-[#C6973F]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num text-slate-600 dark:text-slate-400">
                      {memorized}/{surah.ayahs.length} ({percent}%)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void onMarkSurahMemorized(surah, !isFull)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#063D2E] dark:text-[#D9B15E] hover:underline"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {isFull ? 'Unmark' : 'Mark Full'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onStartRecitationRange(
                            surah.number,
                            1,
                            Math.min(surah.ayahs.length, 15)
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                      >
                        <BookOpen className="w-3 h-3" />
                        Test
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
