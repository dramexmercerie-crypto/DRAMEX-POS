import React, { useState } from 'react';
import { Cloud, Smartphone, Store } from 'lucide-react';
import { usePos } from '../context/PosContext';

export const AuthGate: React.FC = () => {
  const { loginWithGoogle, chooseLocalMode } = usePos();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'La connexion Google a été annulée. Vous pouvez réessayer ou utiliser le mode local.'
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen pos-header-bg flex flex-col justify-between p-5 sm:p-8">
      <div className="max-w-md w-full mx-auto pt-8 text-center text-white">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FFA01A] to-[#EA7800] text-white flex items-center justify-center mx-auto shadow-lg">
          <Store className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold mt-5 tracking-tight">
          Caisse Mercerie
        </h1>
        <p className="text-sm text-white/85 mt-2 leading-relaxed">
          Encaissez vos ventes en quelques secondes, suivez vos espèces, Wave, Orange Money, dépenses et achats de stock.
        </p>
      </div>

      <div className="max-w-md w-full mx-auto bg-white rounded-[28px] p-6 shadow-2xl space-y-4 mt-8">
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleLogin()}
          className="w-full py-3.5 px-4 rounded-full cta-orange-active text-white font-bold text-sm flex items-center justify-center gap-2.5 transition-all disabled:opacity-60"
        >
          <Cloud className="w-4 h-4" />
          <span>{loading ? 'Connexion...' : 'Continuer avec Google (Sync Cloud)'}</span>
        </button>

        <p className="text-[11px] text-center text-slate-500">
          Recommandé pour retrouver votre caisse sur Android, iPhone et ordinateur, même hors connexion.
        </p>

        <div className="relative py-1">
          <div className="border-t border-slate-200" />
        </div>

        <button
          type="button"
          onClick={chooseLocalMode}
          className="w-full py-3 px-4 rounded-full border border-slate-200 bg-[#F4F7FA] hover:bg-[#E8EFF5] text-[#0E2B2E] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <Smartphone className="w-4 h-4 text-[#006B68]" />
          <span>Utiliser sans compte (cet appareil)</span>
        </button>

        {errorMsg && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
            {errorMsg}
          </p>
        )}
      </div>

      <p className="text-center text-xs text-white/60 pt-6 pb-2">
        Simple · Rapide · FCFA
      </p>
    </div>
  );
};
