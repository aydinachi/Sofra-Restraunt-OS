import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  message: string;
  queuedCount: number;
  queuedLabel: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  message,
  queuedCount,
  queuedLabel,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline && queuedCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-lg md:bottom-4"
    >
      {!isOnline ? (
        <>
          <WifiOff className="h-4 w-4 text-amber-700 shrink-0" />
          <span>{message}</span>
          {queuedCount > 0 && (
            <span className="font-mono tabular-nums font-semibold">
              ({queuedCount} {queuedLabel})
            </span>
          )}
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-700 shrink-0" />
          <span>
            {queuedLabel}: {queuedCount}
          </span>
        </>
      )}
    </div>
  );
};
