import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'full' }> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#C6973F] hover:bg-[#b58732] text-[#052E23] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          variant === 'full' ? 'w-full px-4 py-2.5 text-sm' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[#C6973F]/60 text-[#C6973F] hover:bg-[#C6973F]/10 font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
            variant === 'full' ? 'w-full px-4 py-2.5 text-sm' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#063D2E]/20 dark:border-[#C6973F]/25 bg-white dark:bg-[#0D2B22] p-6">
              <h3 className="font-display text-xl font-bold text-[#063D2E] dark:text-[#F4EFE6]">
                Install on iPhone or iPad
              </h3>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#063D2E] hover:bg-[#084C39] text-white py-2.5 text-sm font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-[#C6973F]/50 bg-[#052E23] px-3.5 py-2 text-xs font-medium text-[#F6F1E7] shadow-lg"
    >
      <WifiOff className="w-4 h-4 text-[#D9B15E] shrink-0" />
      <span>Offline mode — Quran reading &amp; local progress active</span>
    </div>
  );
};
