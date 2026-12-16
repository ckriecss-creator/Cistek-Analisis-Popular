import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#4d3812] border border-steam-warn px-3 py-2 text-xs font-semibold text-steam-warn shadow-2xl">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modo sin conexión — Guardando localmente hasta recuperar red.</span>
    </div>
  );
};
