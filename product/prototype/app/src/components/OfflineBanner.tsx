import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

interface OfflineBannerProps {
  isOffline: boolean;
  pendingSyncCount?: number;
  onReconnectAttempt?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOffline,
  pendingSyncCount = 0,
  onReconnectAttempt,
}) => {
  if (!isOffline) return null;

  return (
    <aside
      aria-label="Offline connection alert"
      className="sticky top-0 z-50 bg-amber-500 text-slate-950 px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-between shadow-sm animate-in slide-in-from-top duration-200"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 shrink-0 text-slate-950" aria-hidden="true" />
        <span>
          You&apos;re offline — changes will send when you reconnect.
          {pendingSyncCount > 0 && (
            <span className="ml-1.5 opacity-90 font-semibold tabular-nums">
              ({pendingSyncCount} saved locally)
            </span>
          )}
        </span>
      </div>
      {onReconnectAttempt && (
        <button
          onClick={onReconnectAttempt}
          className="ml-2 px-2 py-0.5 rounded bg-black/10 hover:bg-black/20 text-xs font-semibold shrink-0 transition-colors flex items-center gap-1 min-h-[32px]"
          aria-label="Check connection"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </button>
      )}
    </aside>
  );
};
