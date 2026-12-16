import React from 'react';
import {RefreshCw, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  pendingSyncCount?: number;
  isSyncingPending?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  pendingSyncCount = 0,
  isSyncingPending = false,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline && !isSyncingPending) return null;

  if (isOnline && isSyncingPending) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-steam-topbar border border-steam-blue px-3 py-2 text-xs font-semibold text-steam-blue shadow-2xl">
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
        <span>
          Conexión recuperada — Subiendo cambios pendientes a la nube...
        </span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#4d3812] border border-steam-warn px-3 py-2 text-xs font-semibold text-steam-warn shadow-2xl">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        Modo sin conexión — Guardando en el dispositivo
        {pendingSyncCount > 0
          ? ` (${pendingSyncCount} ${pendingSyncCount === 1 ? 'cambio pendiente' : 'cambios pendientes'} al volver la red)`
          : ' (se subirá automáticamente al reconectar)'}
        .
      </span>
    </div>
  );
};
