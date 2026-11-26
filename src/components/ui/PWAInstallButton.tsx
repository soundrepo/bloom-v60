import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#30231D] dark:text-[#FFFBF5]">
              Install BLOOM on your device
            </h3>
            <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C] mt-0.5">
              Launch full-screen from your home screen and brew offline anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-sm font-semibold hover:opacity-90 transition whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            {isIOS ? 'Install guide' : 'Install App'}
          </button>
        </div>
        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#30231D]/15 dark:border-[#F5EFE6]/15 bg-[#FFFBF5] dark:bg-[#241D19] text-[#30231D] dark:text-[#F5EFE6] text-xs font-semibold hover:border-[#C97852] transition whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5 text-[#C97852]" />
        Install App
      </button>
      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

const InstallGuideModal: React.FC<{ isIOS: boolean; onClose: () => void }> = ({
  isIOS,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pwa-install-guide-title"
  >
    <div className="w-full max-w-md rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] p-6 shadow-xl border border-[#30231D]/10 dark:border-[#F5EFE6]/10">
      <div className="flex items-center justify-between">
        <h3
          id="pwa-install-guide-title"
          className="text-lg font-semibold text-[#30231D] dark:text-[#FFFBF5]"
        >
          Install BLOOM
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close install instructions"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#8B7C70] hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      {isIOS ? (
        <ol className="mt-4 space-y-2.5 text-sm text-[#30231D] dark:text-[#E5D7C8] list-decimal list-inside">
          <li>
            Tap the <Share className="inline w-4 h-4 mx-1 text-[#C97852]" />{' '}
            <strong>Share</strong> button in Safari.
          </li>
          <li>
            Scroll down and choose <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong> to use BLOOM full-screen and offline.
          </li>
        </ol>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-[#8B7C70] dark:text-[#B7A99C]">
          Open your browser menu and select <strong>Install BLOOM</strong> or{' '}
          <strong>Add to Home Screen</strong>. All recipes, timers, and your
          brewing journal work completely offline once installed.
        </p>
      )}
      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full min-h-[44px] rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-sm font-semibold"
      >
        Got it
      </button>
    </div>
  </div>
);

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — recipes, timer, and local journal remain fully available.</span>
    </div>
  );
};
