import React, { useState } from 'react';
import {
  BarChart3,
  ListOrdered,
  Package,
  PackagePlus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Store,
  WifiOff,
} from 'lucide-react';
import { AchatsPage } from './components/AchatsPage';
import { AuthGate } from './components/AuthGate';
import { CaissePage } from './components/CaissePage';
import { DepensesPage } from './components/DepensesPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParametresPage } from './components/ParametresPage';
import { PinLockScreen } from './components/PinLockScreen';
import { ProduitsPage } from './components/ProduitsPage';
import { RapportsPage } from './components/RapportsPage';
import { TransactionsPage } from './components/TransactionsPage';
import { PosProvider, usePos } from './context/PosContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AppPage } from './types';

function AppShell() {
  const { authReady, storageMode, settings, isPinLocked } = usePos();
  const isOnline = useOnlineStatus();
  const [activePage, setActivePage] = useState<AppPage>('caisse');

  if (!authReady) {
    return (
      <div className="min-h-screen pos-header-bg flex items-center justify-center text-white text-sm font-semibold">
        Chargement de la caisse...
      </div>
    );
  }

  if (storageMode === 'unselected') {
    return <AuthGate />;
  }

  const bottomTabs: { id: AppPage; label: string; icon: React.ReactNode }[] = [
    { id: 'caisse', label: 'Caisse', icon: <ShoppingCart className="w-5 h-5" /> },
    { id: 'produits', label: 'Produits', icon: <Package className="w-5 h-5" /> },
    { id: 'transactions', label: 'Journal', icon: <ListOrdered className="w-5 h-5" /> },
    { id: 'rapports', label: 'Rapports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'parametres', label: 'Réglages', icon: <Settings className="w-5 h-5" /> },
  ];

  const desktopNavItems: { id: AppPage; label: string; icon: React.ReactNode }[] = [
    { id: 'caisse', label: 'Caisse', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'produits', label: 'Produits', icon: <Package className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'depenses', label: 'Dépenses & Retraits', icon: <ReceiptText className="w-4 h-4" /> },
    { id: 'achats', label: 'Achats stock', icon: <PackagePlus className="w-4 h-4" /> },
    { id: 'rapports', label: 'Rapports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'parametres', label: 'Paramètres', icon: <Settings className="w-4 h-4" /> },
  ];

  const isBottomTabActive = (tabId: AppPage) => {
    if (tabId === 'transactions' && (activePage === 'depenses' || activePage === 'achats')) {
      return false;
    }
    return activePage === tabId;
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F8]">
      {isPinLocked && <PinLockScreen />}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl pos-header-bg text-white flex items-center justify-center shrink-0 shadow-xs">
            <Store className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0E2B2E] truncate">{settings.shopName}</p>
            <p className="text-[11px] font-medium text-slate-500">{settings.currency}</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {desktopNavItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? 'pos-header-bg text-white shadow-xs'
                    : 'text-slate-600 hover:bg-[#F3F7F9] hover:text-[#0E2B2E]'
                }`}
              >
                {item.icon}
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {!isOnline && (
          <div className="m-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Hors connexion</span>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 min-w-0 flex flex-col min-h-screen">
        {!isOnline && (
          <div className="lg:hidden bg-amber-500 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Hors connexion · Synchronisation automatique au retour</span>
          </div>
        )}

        <div className="flex-1 flex flex-col">
          {activePage === 'caisse' && <CaissePage onNavigate={setActivePage} />}
          {activePage === 'produits' && <ProduitsPage onNavigate={setActivePage} />}
          {activePage === 'transactions' && <TransactionsPage onNavigate={setActivePage} />}
          {activePage === 'depenses' && <DepensesPage onNavigate={setActivePage} />}
          {activePage === 'achats' && <AchatsPage onNavigate={setActivePage} />}
          {activePage === 'rapports' && <RapportsPage onNavigate={setActivePage} />}
          {activePage === 'parametres' && <ParametresPage />}
        </div>
      </main>

      {/* Mobile Bottom 5-Tab Bar */}
      <nav
        aria-label="Navigation principale"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(14,43,46,0.05)] pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {bottomTabs.map((tab) => {
            const active = isBottomTabActive(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePage(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors min-h-[44px] ${
                  active ? 'text-[#006B68]' : 'text-slate-500 hover:text-[#0E2B2E]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-[#006B68]" />
                )}
                <span className={active ? 'scale-105 transition-transform' : ''}>
                  {tab.icon}
                </span>
                <span className={`text-[10px] whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PosProvider>
        <AppShell />
      </PosProvider>
    </ErrorBoundary>
  );
}
