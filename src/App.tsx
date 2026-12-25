import { useCallback, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { isFirebaseConfigured } from './lib/firebase';
import { getCurrentIstDateParts } from './lib/dateUtils';
import {
  downloadReceiptPdf,
  shareReceiptPdfNative,
  shareReceiptViaWhatsApp,
} from './lib/pdfReceipt';
import { useAuth } from './hooks/useAuth';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePropertyData } from './hooks/usePropertyData';
import { usePwaInstall } from './hooks/usePwaInstall';
import type { AppRoute, Payment, Tenant } from './types';
import { AppShell } from './components/AppShell';
import { LoginView } from './components/LoginView';
import { FirebaseSetupScreen, UnauthorizedOwnerScreen } from './components/SetupScreens';
import { DashboardView } from './components/DashboardView';
import { TenantsView } from './components/TenantsView';
import { ReceiptGeneratorView, type ReceiptPrefill } from './components/ReceiptGeneratorView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { ToastContainer, type ToastMessage } from './components/Toast';

export default function App() {
  const isOnline = useOnlineStatus();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const auth = useAuth();
  const ist = getCurrentIstDateParts();

  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedMonth, setSelectedMonth] = useState<number>(ist.month);
  const [selectedYear, setSelectedYear] = useState<number>(ist.year);
  const [addTenantModalOpen, setAddTenantModalOpen] = useState(false);
  const [receiptPrefill, setReceiptPrefill] = useState<ReceiptPrefill | null>(null);
  const [historyTenantFilter, setHistoryTenantFilter] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isAuthorized = Boolean(auth.user && auth.owner);
  const propertyData = usePropertyData(isAuthorized);

  const pushToast = useCallback((tone: ToastMessage['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleDownloadReceipt = useCallback(
    (payment: Payment) => {
      try {
        const fileName = downloadReceiptPdf(payment, propertyData.settings);
        pushToast('success', `Downloaded ${fileName}`);
      } catch {
        pushToast('error', 'Failed to generate PDF receipt. Please try again.');
      }
    },
    [propertyData.settings, pushToast]
  );

  const handleShareNative = useCallback(
    async (payment: Payment) => {
      const outcome = await shareReceiptPdfNative(payment, propertyData.settings);
      if (outcome === 'unsupported') {
        handleDownloadReceipt(payment);
        pushToast('info', 'Direct file sharing is not supported on this browser — PDF downloaded instead.');
      }
    },
    [propertyData.settings, handleDownloadReceipt, pushToast]
  );

  const handleShareWhatsApp = useCallback(
    async (payment: Payment) => {
      const tenantPhone =
        propertyData.tenants.find((t) => t.id === payment.tenantId)?.whatsappNumber ||
        payment.whatsappNumberSnapshot ||
        '';
      const outcome = await shareReceiptViaWhatsApp(payment, propertyData.settings, tenantPhone);
      if (outcome.status === 'share-sheet-opened') {
        pushToast(
          'info',
          'Share sheet opened with the PDF receipt. Complete sending in WhatsApp.'
        );
      } else if (outcome.status === 'fallback-chat-opened') {
        pushToast(
          'info',
          outcome.openedDirectChat
            ? `PDF downloaded (${outcome.fileName}) and tenant's WhatsApp chat opened. Attach the PDF and tap Send.`
            : `PDF downloaded (${outcome.fileName}) and WhatsApp opened. Select the tenant, attach the PDF, and tap Send.`
        );
      }
    },
    [propertyData.settings, propertyData.tenants, pushToast]
  );

  const handleRecordRentForTenant = useCallback((tenant: Tenant, month: number, year: number) => {
    setReceiptPrefill({ tenantId: tenant.id, month, year, nonce: Date.now() });
    setRoute('receipts');
  }, []);

  const handleOpenAddTenant = useCallback(() => {
    setRoute('tenants');
    setAddTenantModalOpen(true);
  }, []);

  const handleViewTenantHistory = useCallback((tenant: Tenant) => {
    setHistoryTenantFilter(tenant.id);
    setRoute('history');
  }, []);

  // 1. Unconfigured Firebase env guard (no mock data)
  if (!isFirebaseConfigured) {
    return <FirebaseSetupScreen />;
  }

  // 2. Auth loading splash
  if (auth.loading) {
    return (
      <div className="min-h-dvh bg-[#F7F8F6] flex flex-col items-center justify-center gap-3 px-4">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#1B4332]/20 border-t-[#1B4332]" />
        <p className="text-xs font-medium text-[#4D5952]">Verifying owner access...</p>
      </div>
    );
  }

  // 3. Not signed in
  if (!auth.user) {
    return (
      <LoginView onSignIn={auth.signIn} externalError={auth.authError} isOnline={isOnline} />
    );
  }

  // 4. Signed in, but not authorized in owners/{uid}
  if (auth.unauthorized || !auth.owner) {
    return (
      <UnauthorizedOwnerScreen
        uid={auth.user.uid}
        email={auth.user.email ?? 'Unknown email'}
        onRecheck={auth.recheckAuthorization}
        onSignOut={auth.signOut}
      />
    );
  }

  return (
    <>
      <AppShell
        route={route}
        onNavigate={setRoute}
        settings={propertyData.settings}
        owner={auth.owner}
        isOnline={isOnline}
        canInstall={canInstall}
        onInstall={() => void promptInstall()}
        onSignOut={() => void auth.signOut()}
      >
        {propertyData.error ? (
          <div
            role="alert"
            className="mb-5 flex flex-col gap-3 rounded-2xl border border-[#F2C3C3] bg-[#FEF2F2] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5 text-xs text-[#9B2C2C]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Firestore Connection Issue</p>
                <p className="mt-0.5 leading-relaxed">{propertyData.error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={propertyData.retry}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white border border-[#F2C3C3] px-3.5 py-2 text-xs font-semibold text-[#9B2C2C] hover:bg-[#FDECEC]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : null}

        {propertyData.loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#1B4332]/20 border-t-[#1B4332]" />
            <p className="text-xs font-medium text-[#6C7871]">
              Loading Chennakeshava Nilaya records...
            </p>
          </div>
        ) : route === 'home' ? (
          <DashboardView
            settings={propertyData.settings}
            tenants={propertyData.tenants}
            payments={propertyData.payments}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onChangePeriod={(m, y) => {
              setSelectedMonth(m);
              setSelectedYear(y);
            }}
            onNavigate={setRoute}
            onOpenAddTenant={handleOpenAddTenant}
            onRecordRentForTenant={handleRecordRentForTenant}
            onDownloadReceipt={handleDownloadReceipt}
          />
        ) : route === 'tenants' ? (
          <TenantsView
            settings={propertyData.settings}
            tenants={propertyData.tenants}
            uid={auth.owner.uid}
            isOnline={isOnline}
            addModalOpen={addTenantModalOpen}
            onSetAddModalOpen={setAddTenantModalOpen}
            onGenerateReceipt={(tenant) =>
              handleRecordRentForTenant(tenant, selectedMonth, selectedYear)
            }
            onViewHistory={handleViewTenantHistory}
            onToast={pushToast}
          />
        ) : route === 'receipts' ? (
          <ReceiptGeneratorView
            settings={propertyData.settings}
            tenants={propertyData.tenants}
            payments={propertyData.payments}
            uid={auth.owner.uid}
            isOnline={isOnline}
            prefill={receiptPrefill}
            onDownloadReceipt={handleDownloadReceipt}
            onShareNative={handleShareNative}
            onShareWhatsApp={handleShareWhatsApp}
            onToast={pushToast}
          />
        ) : route === 'history' ? (
          <HistoryView
            settings={propertyData.settings}
            tenants={propertyData.tenants}
            payments={propertyData.payments}
            uid={auth.owner.uid}
            isOnline={isOnline}
            initialTenantFilter={historyTenantFilter}
            onClearInitialTenantFilter={() => setHistoryTenantFilter(null)}
            onDownloadReceipt={handleDownloadReceipt}
            onShareNative={handleShareNative}
            onShareWhatsApp={handleShareWhatsApp}
            onToast={pushToast}
          />
        ) : (
          <SettingsView
            settings={propertyData.settings}
            tenants={propertyData.tenants}
            payments={propertyData.payments}
            auditLogs={propertyData.auditLogs}
            owner={auth.owner}
            isOnline={isOnline}
            canInstall={canInstall}
            isInstalled={isInstalled}
            onInstall={() => void promptInstall()}
            onSignOut={() => void auth.signOut()}
            onToast={pushToast}
          />
        )}
      </AppShell>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
