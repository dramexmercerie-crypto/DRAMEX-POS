import React, { useState } from 'react';
import { Delete, Lock, Store } from 'lucide-react';
import { usePos } from '../context/PosContext';

export const PinLockScreen: React.FC = () => {
  const { settings, unlockWithPin } = usePos();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleDigit = async (digit: string) => {
    if (checking || pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    setError(false);

    if (next.length >= 4) {
      setChecking(true);
      const ok = await unlockWithPin(next);
      setChecking(false);
      if (ok) {
        setPin('');
        return;
      }
      if (next.length >= 6) {
        setError(true);
        setTimeout(() => {
          setPin('');
          setError(false);
        }, 650);
      }
    }
  };

  const handleSubmit = async () => {
    if (pin.length < 4 || checking) return;
    setChecking(true);
    const ok = await unlockWithPin(pin);
    setChecking(false);
    if (!ok) {
      setError(true);
      setTimeout(() => {
        setPin('');
        setError(false);
      }, 650);
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  };

  const handleClear = () => {
    if (checking) return;
    setPin('');
    setError(false);
  };

  return (
    <div className="fixed inset-0 z-[100] pos-header-bg flex flex-col items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 text-white flex items-center justify-center shadow-lg">
          <Store className="w-8 h-8" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-white tracking-tight text-center">
          {settings.shopName}
        </h1>
        <p className="mt-1 text-xs font-medium text-white/80 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          Entrez votre code PIN pour ouvrir la caisse
        </p>

        {/* PIN Dots */}
        <div className="mt-6 flex items-center gap-3.5 h-8">
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const filled = i < pin.length;
            const visible = i < 4 || filled;
            if (!visible) return null;
            return (
              <span
                key={i}
                className={`w-4 h-4 rounded-full border-2 transition-all ${
                  error
                    ? 'bg-rose-400 border-rose-300 scale-110'
                    : filled
                      ? 'bg-[#FF9500] border-[#FFB340] scale-110'
                      : 'bg-white/10 border-white/50'
                }`}
              />
            );
          })}
        </div>

        <p
          className={`mt-2 text-xs font-semibold h-5 ${
            error ? 'text-rose-200' : 'text-transparent select-none'
          }`}
        >
          Code PIN incorrect. Réessayez.
        </p>

        {/* Tactile White Keypad */}
        <div className="mt-4 w-full bg-white rounded-3xl p-4 shadow-2xl">
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => void handleDigit(d)}
                className="keypad-key h-16 rounded-2xl text-2xl font-bold text-[#0E2B2E] tabular-nums flex items-center justify-center"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClear}
              className="keypad-key-accent h-16 rounded-2xl text-sm font-bold text-[#005B58] flex items-center justify-center"
            >
              AC
            </button>
            <button
              type="button"
              onClick={() => void handleDigit('0')}
              className="keypad-key h-16 rounded-2xl text-2xl font-bold text-[#0E2B2E] tabular-nums flex items-center justify-center"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Effacer"
              className="keypad-key h-16 rounded-2xl text-rose-600 flex items-center justify-center"
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>

          {pin.length >= 4 && (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={checking}
              className="mt-3 w-full h-12 rounded-full cta-orange-active text-white font-bold text-sm"
            >
              {checking ? 'Vérification...' : 'Déverrouiller'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
