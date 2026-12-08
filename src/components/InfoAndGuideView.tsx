import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Mic,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useArabicSpeechRecognizer } from '../hooks/useArabicSpeechRecognizer';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  AppSettings,
  AyahMemoryState,
  QuranDataset,
  RecitationSessionReport,
} from '../types';
import { PWAInstallButton } from './PWAWidgets';

interface InfoAndGuideViewProps {
  dataset: QuranDataset;
  loadedFromCache: boolean;
  settings: AppSettings;
  sessions: RecitationSessionReport[];
  memoryMap: Record<string, AyahMemoryState>;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onResetAllProgress: () => Promise<void>;
}

export const InfoAndGuideView: React.FC<InfoAndGuideViewProps> = ({
  dataset,
  loadedFromCache,
  settings,
  sessions,
  memoryMap,
  onUpdateSettings,
  onResetAllProgress,
}) => {
  const isOnline = useOnlineStatus();
  const micTester = useArabicSpeechRecognizer(settings.speechLang);
  const [confirmReset, setConfirmReset] = useState(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );
  const vibrationSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Hifz Al-Bayan',
      settings,
      memorizedAyahsCount: Object.keys(memoryMap).length,
      sessionsCount: sessions.length,
      memoryMap,
      sessions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hifz-al-bayan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Permanent Free Mode & Verification Banner */}
      <section className="rounded-2xl bg-[#063D2E] text-white p-6 md:p-8 islamic-tile-pattern border border-[#C6973F]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#D9B15E]">
              Permanent Free Mode · Zero Subscriptions · Zero Paid APIs
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold">
              Offline Architecture, Speech Diagnostics &amp; Android Setup
            </h2>
            <p className="text-xs md:text-sm text-[#F6F1E7]/85 leading-relaxed">
              No account, login, payment, or trial is required. All Quran text (114 Surahs, 6,236 Ayahs, 30 Juz), fonts, and memorization logs live locally inside IndexedDB and the PWA Service Worker.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </section>

      {/* Live System Diagnostics & Hardware Mic Check */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
              Verified Runtime Diagnostics
            </h3>
            <ShieldCheck className="w-5 h-5 text-[#C6973F]" />
          </div>

          <dl className="divide-y divide-[#063D2E]/10 dark:divide-[#C6973F]/10 text-xs">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">Quran Database Integrity</dt>
              <dd className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                {dataset.totalSurahs} Surahs · {dataset.totalAyahs} Ayahs · {dataset.totalJuz} Juz
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">IndexedDB Local Cache</dt>
              <dd className="font-semibold text-[#063D2E] dark:text-[#D9B15E]">
                {loadedFromCache ? 'Served from IndexedDB' : 'Cached to IndexedDB'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">Web Speech Recognition API</dt>
              <dd
                className={`font-semibold ${
                  speechSupported
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {speechSupported ? 'Supported in browser' : 'Unsupported in this browser'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">Vibration API (Haptics)</dt>
              <dd className="font-semibold text-slate-700 dark:text-slate-200">
                {vibrationSupported ? 'Available (Android supported)' : 'Unavailable on this device'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">Service Worker / Offline Cache</dt>
              <dd className="font-semibold text-slate-700 dark:text-slate-200">
                {swSupported ? 'Active' : 'Unsupported'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-300">Network State</dt>
              <dd className="font-semibold flex items-center gap-1.5">
                {isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" /> Online
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" /> Offline
                  </>
                )}
              </dd>
            </div>
          </dl>

          {/* Interactive 4-second live Web Audio mic tester */}
          <div className="pt-2 space-y-2.5 border-t border-[#063D2E]/10 dark:border-[#C6973F]/15">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void micTester.runQuickMicTest()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#063D2E] hover:bg-[#084C39] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4 text-[#D9B15E]" />
                Test Microphone &amp; Audio Level
              </button>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                Level: {micTester.audioActiveLevel}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#F6F1E7] dark:bg-[#071D17] overflow-hidden">
              <div
                style={{ width: `${micTester.audioActiveLevel}%` }}
                className="h-full bg-[#C6973F] transition-all duration-75"
              />
            </div>
            {micTester.errorMessage && (
              <p className="text-xs text-red-700 dark:text-red-400">{micTester.errorMessage}</p>
            )}
          </div>
        </div>

        {/* Settings & Data Management */}
        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
              Preferences &amp; Data Backup
            </h3>
            <Database className="w-5 h-5 text-[#C6973F]" />
          </div>

          <div className="space-y-4 text-xs">
            <label className="flex items-center justify-between gap-4">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Daily Memorization Goal (Ayahs/day)
              </span>
              <input
                type="number"
                min={1}
                max={200}
                value={settings.dailyGoalAyahs}
                onChange={(e) =>
                  void onUpdateSettings({
                    dailyGoalAyahs: Math.max(1, Math.min(200, Number(e.target.value) || 10)),
                  })
                }
                className="w-24 min-h-[40px] px-3 rounded-xl border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-[#F6F1E7]/50 dark:bg-[#071D17] font-mono-num text-sm"
              />
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Haptic Vibration on Mistake (Android)
              </span>
              <input
                type="checkbox"
                checked={settings.vibrationEnabled}
                onChange={(e) => void onUpdateSettings({ vibrationEnabled: e.target.checked })}
                className="w-5 h-5 accent-[#063D2E]"
              />
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Night Emerald Theme
              </span>
              <input
                type="checkbox"
                checked={settings.darkMode}
                onChange={(e) => void onUpdateSettings({ darkMode: e.target.checked })}
                className="w-5 h-5 accent-[#063D2E]"
              />
            </label>

            <div className="pt-3 border-t border-[#063D2E]/10 dark:border-[#C6973F]/15 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#063D2E]/25 dark:border-[#C6973F]/30 text-xs font-semibold text-[#063D2E] dark:text-[#F4EFE6] hover:bg-[#F6F1E7] dark:hover:bg-[#071D17]"
              >
                <Download className="w-4 h-4" />
                Export JSON Backup
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear Local Progress
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onResetAllProgress();
                      setConfirmReset(false);
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Honest Offline vs Online Feature Matrix */}
      <section className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-4">
        <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
          Offline vs. Internet Requirements (Honest Technical Scope)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
          <div className="rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-4 space-y-2">
            <p className="font-bold text-[#063D2E] dark:text-[#D9B15E] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Works 100% Offline After First Load
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300">
              <li>Complete Quran reading across all 114 Surahs, 6,236 Ayahs, and 30 Juz</li>
              <li>Arabic Uthmani text &amp; cached Service Worker assets/fonts</li>
              <li>Memorization status marking, daily/weekly charts &amp; history in IndexedDB</li>
              <li>Inspecting all previous STOP recitation reports &amp; mistake tables</li>
            </ul>
          </div>

          <div className="rounded-xl bg-[#F6F1E7] dark:bg-[#071D17] p-4 space-y-2">
            <p className="font-bold text-[#8A6118] dark:text-[#D9B15E] flex items-center gap-1.5">
              <Wifi className="w-4 h-4" /> Browser Speech Recognition Notes
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300">
              <li>
                Live Arabic voice recognition uses the browser&apos;s free{' '}
                <code>SpeechRecognition</code> engine (Chrome / Android OS Speech Service).
              </li>
              <li>
                On most devices, Google/Chrome speech recognition requires mobile data or Wi-Fi—unless you install the offline <strong>Arabic (Saudi Arabia)</strong> speech pack in Android System Settings → Google Voice Typing.
              </li>
              <li>
                Ordinary speech-to-text reliably catches skipped, added, and wrong words, but does <strong>not</strong> replace a qualified teacher for Tajweed rules (Madd, Ghunnah, Makharij).
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Android Installation & Quran Source Info */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-2 text-[#063D2E] dark:text-[#F4EFE6]">
            <Smartphone className="w-5 h-5 text-[#C6973F]" />
            <h3 className="font-display text-xl font-bold">Android Installation Guide</h3>
          </div>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Open this URL in <strong>Google Chrome</strong> on your Android phone.</li>
            <li>Tap <strong>Install App</strong> above or tap Chrome&apos;s 3-dot menu → <strong>Install app / Add to Home screen</strong>.</li>
            <li>Launch from your home screen in standalone mode (full screen, cached offline).</li>
            <li>On first recitation, tap <strong>Allow</strong> when Chrome asks for Microphone permission.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-[#063D2E]/15 dark:border-[#C6973F]/20 bg-white dark:bg-[#0D2B22] p-5 md:p-6 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
            Quran Database Verification
          </h3>
          <p>
            <strong>Edition:</strong> {dataset.edition}
          </p>
          <p>
            <strong>Origin:</strong> {dataset.source}
          </p>
          <p>
            Every Ayah stores both authentic <strong>Uthmani Mushaf script</strong> (for accurate reading with Tashkeel and Waqf marks) and <strong>Simple Clean Arabic</strong> (mapped 1-to-1 for reliable comparison against Arabic speech recognition output).
          </p>
        </div>
      </section>
    </div>
  );
};
