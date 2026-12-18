import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  LogOut,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { PaymentChannel } from '../types';
import {
  computePeriodReport,
  getMonthRange,
  getTodayStr,
  getWeekRange,
} from '../utils/finance';
import { PWAInstallButton } from './PWAInstallButton';
import { ShopHeaderPill } from './ShopHeaderPill';

type ExportRange = 'today' | 'week' | 'month' | 'all';

export const ParametresPage: React.FC = () => {
  const {
    user,
    storageMode,
    settings,
    transactions,
    categories,
    paymentMethods,
    balances,
    localBackupCount,
    loginWithGoogle,
    logout,
    syncLocalToCloud,
    updateShopSettings,
    addCategory,
    deleteCategory,
    addPaymentMethod,
    togglePaymentMethod,
    deletePaymentMethod,
    exportBackupJson,
    importBackupJson,
  } = usePos();

  const [shopName, setShopName] = useState(settings.shopName);
  const [currency, setCurrency] = useState(settings.currency);
  const [marginPct, setMarginPct] = useState(String(settings.estimatedMarginPercent));
  const [openCash, setOpenCash] = useState(String(settings.openingCashBalance));
  const [openDigital, setOpenDigital] = useState(String(settings.openingDigitalBalance));

  const [newCatName, setNewCatName] = useState('');
  const [newPmName, setNewPmName] = useState('');
  const [newPmChannel, setNewPmChannel] = useState<PaymentChannel>('digital');
  const [exportRange, setExportRange] = useState<ExportRange>('month');

  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShopName(settings.shopName);
    setCurrency(settings.currency);
    setMarginPct(String(settings.estimatedMarginPercent));
    setOpenCash(String(settings.openingCashBalance));
    setOpenDigital(String(settings.openingDigitalBalance));
  }, [settings]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    try {
      await updateShopSettings({
        shopName: shopName.trim() || 'Ma Mercerie',
        currency: currency.trim() || 'FCFA',
        estimatedMarginPercent: Math.max(0, Math.min(95, Number(marginPct) || 30)),
        openingCashBalance: Math.max(0, Math.round(Number(openCash) || 0)),
        openingDigitalBalance: Math.max(0, Math.round(Number(openDigital) || 0)),
      });
      showToast('Paramètres enregistrés');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await addCategory(newCatName.trim(), 'expense');
    setNewCatName('');
    showToast('Catégorie ajoutée');
  };

  const handleAddMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) return;
    await addPaymentMethod(newPmName.trim(), newPmChannel);
    setNewPmName('');
    showToast('Mode de paiement ajouté');
  };

  const getExportDates = () => {
    const today = getTodayStr();
    if (exportRange === 'today') return { start: today, end: today };
    if (exportRange === 'week') return getWeekRange();
    if (exportRange === 'month') return getMonthRange();
    return { start: '2020-01-01', end: '2099-12-31' };
  };

  const handleExportExcel = async () => {
    const { start, end } = getExportDates();
    const report = computePeriodReport(transactions, settings, start, end);
    const { exportReportToExcel } = await import('../utils/export');
    exportReportToExcel(settings, report, balances, transactions);
    showToast('Fichier Excel généré');
  };

  const handleExportPDF = async () => {
    const { start, end } = getExportDates();
    const report = computePeriodReport(transactions, settings, start, end);
    const { exportReportToPDF } = await import('../utils/export');
    exportReportToPDF(settings, report, balances, transactions);
    showToast('Fichier PDF généré');
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Sauvegarde_${settings.shopName.replace(/[^a-zA-Z0-9]/g, '_')}_${getTodayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde JSON téléchargée');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importBackupJson(text);
      showToast(`${count} opération(s) importée(s)`);
    } catch {
      setErrorMsg('Fichier de sauvegarde invalide.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSyncLocal = async () => {
    try {
      const count = await syncLocalToCloud();
      showToast(`${count} opération(s) locales synchronisée(s)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Échec de synchronisation.');
    }
  };

  const expenseCategories = categories.filter((c) => c.kind === 'expense');

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="px-4 pt-safe pb-5 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Paramètres</h1>
            <p className="text-xs text-white/80 mt-0.5">{settings.shopName}</p>
          </div>
          <ShopHeaderPill />
        </div>
      </div>

      {/* White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-6 pb-24 lg:px-8 lg:py-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Shop Info & Exports */}
          <div className="lg:col-span-6 space-y-6">
            {/* Shop Config */}
            <form
              onSubmit={(e) => void handleSaveShop(e)}
              className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-5 space-y-4"
            >
              <h2 className="text-sm font-bold text-[#0E2B2E]">Informations de la mercerie</h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nom de la mercerie
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Devise
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0E2B2E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Marge brute moyenne estimée (% pour calcul du bénéfice)
                </label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  value={marginPct}
                  onChange={(e) => setMarginPct(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#0E2B2E]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Exemple : 30% signifie que sur 10 000 FCFA de vente, le coût des articles vendus est estimé à 7 000 FCFA.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fond initial Espèces
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={openCash}
                    onChange={(e) => setOpenCash(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fond initial Digital
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={openDigital}
                    onChange={(e) => setOpenDigital(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full py-3 rounded-full bg-[#006B68] hover:bg-[#005855] text-white font-semibold text-sm transition-colors"
              >
                {savingSettings ? 'Sauvegarde...' : 'Enregistrer les paramètres'}
              </button>
            </form>

            {/* Export Excel & PDF */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0E2B2E]">
                  Exportation des rapports (Excel & PDF)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Téléchargez vos ventes, dépenses, achats et bénéfice estimé
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['today', "Aujourd'hui"],
                    ['week', 'Cette semaine'],
                    ['month', 'Ce mois'],
                    ['all', 'Tout l’historique'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setExportRange(val)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      exportRange === val
                        ? 'bg-[#006B68] text-white'
                        : 'bg-[#F4F7FA] text-slate-700 hover:bg-[#E8EFF5]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void handleExportExcel()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 py-3 px-4 text-xs font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Exporter Excel
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPDF()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-orange-500 bg-orange-50 text-orange-800 hover:bg-orange-100 py-3 px-4 text-xs font-bold transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  Exporter PDF
                </button>
              </div>
            </div>

            {/* Cloud Sync, Backup & PWA Install */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0E2B2E]">
                Sauvegarde, synchronisation & installation mobile
              </h2>

              {storageMode === 'cloud' && user ? (
                <div className="rounded-xl bg-[#F4F7FA] p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Cloud className="w-5 h-5 text-[#006B68] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0E2B2E] truncate">
                        Synchronisé : {user.email}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Multi-appareils + sauvegarde hors connexion active
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Déconnexion
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5">
                  <p className="text-xs text-amber-900">
                    Mode local actif (cet appareil uniquement). Connectez un compte Google pour synchroniser entre Android, iPhone et ordinateur.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loginWithGoogle()}
                    className="w-full py-2.5 rounded-xl bg-[#006B68] text-white text-xs font-semibold hover:bg-[#005855]"
                  >
                    Connecter Google (Synchronisation Cloud)
                  </button>
                </div>
              )}

              {storageMode === 'cloud' && localBackupCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleSyncLocal()}
                  className="w-full py-2.5 rounded-xl bg-[#FF9500] text-white text-xs font-semibold hover:bg-[#E88600]"
                >
                  Importer {localBackupCount} opération(s) locales vers mon compte Google
                </button>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFB] hover:bg-slate-100 py-2.5 px-3 text-xs font-semibold text-[#0E2B2E]"
                >
                  <Download className="w-4 h-4" />
                  Sauvegarde JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFB] hover:bg-slate-100 py-2.5 px-3 text-xs font-semibold text-[#0E2B2E]"
                >
                  <Upload className="w-4 h-4" />
                  Restaurer JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={(e) => void handleImportBackup(e)}
                  className="hidden"
                />
              </div>

              <PWAInstallButton />
            </div>
          </div>

          {/* Right Column: Categories & Payment Methods */}
          <div className="lg:col-span-6 space-y-6">
            {/* Categories Management */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0E2B2E]">Catégories de dépenses</h2>

              <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
                <input
                  type="text"
                  maxLength={64}
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nouvelle catégorie (ex : Emballages)"
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:border-[#006B68]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#006B68] text-white px-4 py-2 text-xs font-semibold hover:bg-[#005855]"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter
                </button>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                {expenseCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium text-[#0E2B2E]">{cat.name}</span>
                    {!cat.isDefault ? (
                      <button
                        type="button"
                        onClick={() => void deleteCategory(cat.id)}
                        aria-label={`Supprimer ${cat.name}`}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Par défaut</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Methods Management */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0E2B2E]">Modes de paiement</h2>

              <form onSubmit={(e) => void handleAddMethod(e)} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={newPmName}
                    onChange={(e) => setNewPmName(e.target.value)}
                    placeholder="Ex : MTN MoMo, Mixx by Yas, Free Money..."
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:border-[#006B68]"
                  />
                  <select
                    value={newPmChannel}
                    onChange={(e) => setNewPmChannel(e.target.value as PaymentChannel)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="digital">Digital</option>
                    <option value="cash">Espèces</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-[#F4F7FA] hover:bg-[#E8EFF5] text-[#006B68] py-2.5 text-xs font-bold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter ce mode de paiement
                </button>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                {paymentMethods.map((pm) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm gap-2"
                  >
                    <div>
                      <p className="font-medium text-[#0E2B2E]">{pm.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {pm.channel === 'cash' ? 'Caisse espèces' : 'Portefeuille numérique'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void togglePaymentMethod(pm.id, !pm.active)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          pm.active
                            ? 'bg-[#D1EAE7] text-[#006B68]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {pm.active ? 'Actif' : 'Inactif'}
                      </button>
                      {!pm.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => void deletePaymentMethod(pm.id)}
                          aria-label={`Supprimer ${pm.name}`}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
