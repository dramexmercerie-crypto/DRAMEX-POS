import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
        Application installée sur cet appareil
      </p>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#006B68] hover:bg-[#005855] px-4 py-3 text-sm font-semibold text-white transition-colors"
      >
        <Download className="w-4 h-4" />
        Installer l’application sur cet appareil
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#006B68] text-[#006B68] hover:bg-[#F3F8F8] px-4 py-3 text-sm font-semibold transition-colors"
        >
          <Smartphone className="w-4 h-4" />
          Installer sur iPhone / iPad
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-[#0E2B2E]">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 space-y-2 mt-3 list-decimal list-inside">
                <li>
                  Appuyez sur le bouton <strong>Partager</strong> en bas de Safari.
                </li>
                <li>
                  Faites défiler et appuyez sur <strong>Sur l’écran d’accueil</strong>.
                </li>
                <li>
                  Appuyez sur <strong>Ajouter</strong> en haut à droite.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-full bg-[#006B68] py-3 text-sm font-semibold text-white"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <p className="text-xs text-slate-500">
      Sur Android ou ordinateur (Chrome / Edge), utilisez « Installer l’application » dans le menu du navigateur pour l’ajouter à l’écran d’accueil.
    </p>
  );
};
