import React, {useState} from 'react';
import {Download, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Instalar Cisteks Studio Analysis como App en este dispositivo"
        className="btn-steam-green flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded text-xs font-extrabold uppercase tracking-wider shadow cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span className={compact ? 'hidden sm:inline' : ''}>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar en iPhone o iPad"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded bg-steam-blue/20 hover:bg-steam-blue text-steam-blue hover:text-steam-topbar text-xs font-bold border border-steam-blue/40 transition cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          <span className={compact ? 'hidden sm:inline' : ''}>Instalar iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-xl bg-steam-topbar border border-steam-blue/40 p-6 shadow-2xl space-y-4 animate-modal">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  Instalar en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-steam-muted hover:text-white p-1 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-xs text-steam-text leading-relaxed list-decimal list-inside">
                <li>
                  Abre esta app en <strong className="text-white">Safari</strong>.
                </li>
                <li>
                  Toca el botón <strong className="text-steam-blue">Compartir</strong> (cuadro con flecha hacia arriba) en la barra inferior.
                </li>
                <li>
                  Desliza y selecciona{' '}
                  <strong className="text-steam-pos">Agregar a inicio</strong> (Add to Home Screen).
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full btn-steam-blue py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
