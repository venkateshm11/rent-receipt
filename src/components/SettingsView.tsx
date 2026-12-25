import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Save,
  Download,
  Upload,
  FileSpreadsheet,
  FileJson,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  LogOut,
  Smartphone,
  ScrollText,
  Info,
} from 'lucide-react';
import type { AuditLog, OwnerProfile, Payment, PropertySettings, Tenant } from '../types';
import {
  exportFullBackupJson,
  exportPaymentsCsv,
  exportTenantsCsv,
  validateBackupJson,
  type BackupValidationResult,
} from '../lib/backup';
import { formatIstDateTime } from '../lib/dateUtils';
import {
  fetchCountersSnapshot,
  formatFirebaseErrorMessage,
  restoreFromBackup,
  savePropertySettings,
} from '../services/firestoreService';
import { ModalDialog } from './ModalDialog';

export function SettingsView({
  settings,
  tenants,
  payments,
  auditLogs,
  owner,
  isOnline,
  canInstall,
  isInstalled,
  onInstall,
  onSignOut,
  onToast,
}: {
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  auditLogs: AuditLog[];
  owner: OwnerProfile;
  isOnline: boolean;
  canInstall: boolean;
  isInstalled: boolean;
  onInstall: () => void;
  onSignOut: () => void;
  onToast: (tone: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [propertyName, setPropertyName] = useState(settings.propertyName);
  const [totalFlats, setTotalFlats] = useState(String(settings.totalFlats));
  const [flatNumbersText, setFlatNumbersText] = useState(settings.flatNumbers.join(', '));
  const [receiptPrefix, setReceiptPrefix] = useState(settings.receiptPrefix);
  const [collectionStartDay, setCollectionStartDay] = useState(String(settings.collectionStartDay));
  const [collectionEndDay, setCollectionEndDay] = useState(String(settings.collectionEndDay));
  const [authorisedSignatory, setAuthorisedSignatory] = useState(settings.authorisedSignatory);
  const [address, setAddress] = useState(settings.address);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSeed, setSettingsSeed] = useState(settings.updatedAt + '|' + settings.flatNumbers.length);

  // Sync local inputs when remote settings update
  const currentSeed = settings.updatedAt + '|' + settings.flatNumbers.length;
  if (currentSeed !== settingsSeed) {
    setSettingsSeed(currentSeed);
    setPropertyName(settings.propertyName);
    setTotalFlats(String(settings.totalFlats));
    setFlatNumbersText(settings.flatNumbers.join(', '));
    setReceiptPrefix(settings.receiptPrefix);
    setCollectionStartDay(String(settings.collectionStartDay));
    setCollectionEndDay(String(settings.collectionEndDay));
    setAuthorisedSignatory(settings.authorisedSignatory);
    setAddress(settings.address);
  }

  const [exportingJson, setExportingJson] = useState(false);
  const [restoreValidation, setRestoreValidation] = useState<BackupValidationResult | null>(null);
  const [restoreOptions, setRestoreOptions] = useState({
    restoreSettings: true,
    restoreTenants: true,
    restorePayments: true,
  });
  const [restoreConfirmCheck, setRestoreConfirmCheck] = useState(false);
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedFlatList = flatNumbersText
    .split(/[\n,]+/)
    .map((f) => f.trim())
    .filter(Boolean);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await savePropertySettings(
        {
          propertyName,
          totalFlats: Number(totalFlats),
          flatNumbers: parsedFlatList,
          collectionStartDay: Number(collectionStartDay),
          collectionEndDay: Number(collectionEndDay),
          receiptPrefix,
          authorisedSignatory,
          address,
        },
        owner.uid
      );
      onToast('success', 'Property & receipt settings saved.');
    } catch (err) {
      onToast('error', formatFirebaseErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportTenants = () => {
    const fileName = exportTenantsCsv(tenants);
    onToast('success', `Exported ${tenants.length} tenant records (${fileName}).`);
  };

  const handleExportPayments = () => {
    const fileName = exportPaymentsCsv(payments);
    onToast('success', `Exported ${payments.length} payment records (${fileName}).`);
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    try {
      const counters = isOnline ? await fetchCountersSnapshot() : [];
      const fileName = exportFullBackupJson({
        settings,
        tenants,
        payments,
        counters,
        auditLogs,
        exportedBy: owner.email || owner.uid,
      });
      onToast('success', `Complete JSON backup downloaded (${fileName}).`);
    } catch (err) {
      onToast('error', formatFirebaseErrorMessage(err));
    } finally {
      setExportingJson(false);
    }
  };

  const handleSelectBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      setRestoreValidation(result);
      setRestoreConfirmCheck(false);
      setRestoreConfirmText('');
    } catch {
      onToast('error', 'Could not read the selected backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreValidation?.payload) return;
    if (!restoreConfirmCheck || restoreConfirmText.trim().toUpperCase() !== 'RESTORE') {
      onToast('error', 'Please tick the confirmation box and type RESTORE to continue.');
      return;
    }
    setRestoring(true);
    try {
      const result = await restoreFromBackup(restoreValidation.payload, restoreOptions, owner.uid);
      onToast(
        'success',
        `Restore complete: ${result.tenantsRestored} tenants, ${result.paymentsRestored} new payments added (${result.paymentsSkippedExisting} existing preserved).`
      );
      setRestoreValidation(null);
    } catch (err) {
      onToast('error', formatFirebaseErrorMessage(err));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
          Configuration & Data Safety
        </p>
        <h1
          className="text-2xl font-bold tracking-tight text-[#132E22] sm:text-3xl"
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          Settings & Backup
        </h1>
        <p className="mt-0.5 text-xs text-[#6C7871]">
          Manage your 26 flats, receipt numbering prefix, backups, and owner account.
        </p>
      </div>

      {/* Backup & Restore Card */}
      <section className="rounded-2xl border border-[#E3E7E3] bg-white p-5 space-y-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3EC] text-[#1B4332]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#17211C]">Backup & Data Safety</h2>
            <p className="text-xs text-[#6C7871] leading-relaxed">
              Payment history is never deleted through the app. Export regular backups to keep an
              independent copy of every tenant and receipt.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={handleExportTenants}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#17211C] hover:bg-[#F2F7F4]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#2D6A4F]" />
            Tenants CSV
          </button>

          <button
            type="button"
            onClick={handleExportPayments}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#17211C] hover:bg-[#F2F7F4]"
          >
            <Download className="h-4 w-4 text-[#2D6A4F]" />
            Payments CSV
          </button>

          <button
            type="button"
            onClick={() => void handleExportJson()}
            disabled={exportingJson}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#235741] disabled:opacity-60"
          >
            <FileJson className="h-4 w-4" />
            {exportingJson ? 'Exporting...' : 'Full JSON Backup'}
          </button>
        </div>

        <div className="border-t border-[#E3E7E3] pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#17211C]">Restore from JSON Backup</p>
            <p className="text-[11px] text-[#6C7871]">
              Validates the file before showing a confirmation preview. Existing payments are never
              overwritten.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleSelectBackupFile(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#CBD2CC] bg-[#F7F8F6] px-4 py-2 text-xs font-semibold text-[#17211C] hover:bg-[#F0F2EF] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Select JSON File
          </button>
        </div>

        <div className="rounded-xl border border-[#E3E7E3] bg-[#F7F8F6] p-3.5 text-[11px] text-[#4D5952] space-y-1.5 leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold text-[#17211C]">
            <Info className="h-3.5 w-3.5 text-[#2D6A4F]" />
            Recommended Backup Routine
          </div>
          <ul className="list-disc list-inside space-y-1">
            <li>
              <strong>Monthly (after the 5th):</strong> Export <em>Payments CSV</em> and store in
              Google Drive or email it to yourself.
            </li>
            <li>
              <strong>Weekly / Quarterly:</strong> Download a <em>Full JSON Backup</em> (includes
              tenants, payments, settings, and receipt sequence counters).
            </li>
            <li>
              <strong>Independent Firestore Backup:</strong> On Blaze plan, scheduled managed exports
              are available via{' '}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px]">
                gcloud firestore export gs://&lt;bucket&gt;
              </code>
              . On the free Spark plan, regular JSON/CSV exports from this screen keep your records
              100% portable and safe.
            </li>
          </ul>
        </div>
      </section>

      {/* Property & Flat Configuration */}
      <section className="rounded-2xl border border-[#E3E7E3] bg-white p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#17211C] mb-1">Property & Receipt Configuration</h2>
        <p className="text-xs text-[#6C7871] mb-4">
          Changes here apply to future receipts and monthly overview layouts.
        </p>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-prop-name" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Property Name
              </label>
              <input
                id="set-prop-name"
                type="text"
                required
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-prefix" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Receipt Number Prefix
              </label>
              <input
                id="set-prefix"
                type="text"
                required
                maxLength={10}
                value={receiptPrefix}
                onChange={(e) => setReceiptPrefix(e.target.value.toUpperCase())}
                placeholder="CN"
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm font-mono uppercase text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#6C7871]">
                Format preview: <span className="font-mono">{receiptPrefix || 'CN'}-2026-001</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-signatory" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Authorised Signatory Label (PDF)
              </label>
              <input
                id="set-signatory"
                type="text"
                maxLength={120}
                value={authorisedSignatory}
                onChange={(e) => setAuthorisedSignatory(e.target.value)}
                placeholder="Authorised Signatory"
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-address" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Property Address <span className="font-normal text-[#8E9A93]">(optional, printed on PDF)</span>
              </label>
              <input
                id="set-address"
                type="text"
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, Area, City – PIN"
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-total-flats" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Total Flats
              </label>
              <input
                id="set-total-flats"
                type="number"
                min={1}
                max={200}
                required
                value={totalFlats}
                onChange={(e) => setTotalFlats(e.target.value)}
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-sm tabular-nums text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="set-win-start" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Window Start Day
              </label>
              <input
                id="set-win-start"
                type="number"
                min={1}
                max={28}
                required
                value={collectionStartDay}
                onChange={(e) => setCollectionStartDay(e.target.value)}
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-sm tabular-nums text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="set-win-end" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Window End Day
              </label>
              <input
                id="set-win-end"
                type="number"
                min={1}
                max={31}
                required
                value={collectionEndDay}
                onChange={(e) => setCollectionEndDay(e.target.value)}
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-sm tabular-nums text-[#17211C] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="set-flats" className="text-xs font-semibold text-[#17211C]">
                Flat Number List (comma or newline separated)
              </label>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  parsedFlatList.length === Number(totalFlats)
                    ? 'text-[#2D6A4F]'
                    : 'text-[#9C3E11]'
                }`}
              >
                {parsedFlatList.length} / {totalFlats || 0} flats
              </span>
            </div>
            <textarea
              id="set-flats"
              rows={3}
              value={flatNumbersText}
              onChange={(e) => setFlatNumbersText(e.target.value)}
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-xs font-mono text-[#17211C] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings || !isOnline}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#235741] disabled:opacity-55"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </section>

      {/* Audit Log */}
      {auditLogs.length > 0 ? (
        <section className="rounded-2xl border border-[#E3E7E3] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <ScrollText className="h-4 w-4 text-[#2D6A4F]" />
            <h2 className="text-base font-bold text-[#17211C]">Recent Audit Activity</h2>
          </div>
          <ul className="divide-y divide-[#F0F2EF] max-h-64 overflow-y-auto">
            {auditLogs.slice(0, 15).map((log) => (
              <li key={log.id} className="py-2.5 text-xs flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[#17211C]">{log.summary}</span>
                <span className="text-[10px] text-[#6C7871] shrink-0 sm:ml-4">
                  {formatIstDateTime(log.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* App & Owner Account */}
      <section className="rounded-2xl border border-[#E3E7E3] bg-white p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#17211C]">
            <Smartphone className="h-4 w-4 text-[#2D6A4F]" />
            Owner Account & PWA
          </div>
          <p className="text-xs text-[#6C7871] truncate">
            Signed in as <strong className="text-[#17211C]">{owner.email}</strong>
          </p>
          <p className="text-[11px] font-mono text-[#8E9A93] truncate">UID: {owner.uid}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canInstall ? (
            <button
              type="button"
              onClick={onInstall}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8DAC7] bg-[#E8F3EC] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#DCEFE4]"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          ) : isInstalled ? (
            <span className="rounded-xl bg-[#F2F7F4] px-3 py-2 text-xs font-medium text-[#2D6A4F]">
              Installed as App
            </span>
          ) : null}

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C3C3] bg-white px-3.5 py-2 text-xs font-semibold text-[#9B2C2C] hover:bg-[#FEF2F2]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </section>

      {/* Restore Preview & Confirmation Modal */}
      <ModalDialog
        open={restoreValidation !== null}
        onClose={() => setRestoreValidation(null)}
        title={restoreValidation?.valid ? 'Confirm Backup Restore' : 'Invalid Backup File'}
        description={
          restoreValidation?.valid
            ? 'Review the validated contents below before applying changes to Firestore.'
            : 'This file cannot be restored until the errors below are resolved.'
        }
        maxWidthClass="max-w-lg"
      >
        {restoreValidation && !restoreValidation.valid ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3.5 text-xs text-[#9B2C2C] space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4" />
                Validation Failed ({restoreValidation.errors.length})
              </div>
              <ul className="list-disc list-inside space-y-1">
                {restoreValidation.errors.slice(0, 12).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setRestoreValidation(null)}
                className="rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>
        ) : restoreValidation?.summary ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#E3E7E3] bg-[#F7F8F6] p-3.5 text-xs">
              <div>
                <dt className="text-[#6C7871]">Backup Date (IST)</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {formatIstDateTime(restoreValidation.summary.exportedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Tenants</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {restoreValidation.summary.tenantCount} ({restoreValidation.summary.activeTenantCount} active)
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Payments</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {restoreValidation.summary.paymentCount} ({restoreValidation.summary.validPaymentCount} valid,{' '}
                  {restoreValidation.summary.cancelledPaymentCount} cancelled)
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Receipt Counters</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {restoreValidation.summary.counterCount} year(s)
                </dd>
              </div>
            </dl>

            {restoreValidation.warnings.length > 0 ? (
              <div className="rounded-xl border border-[#F3D8B1] bg-[#FEF6E8] p-3 text-xs text-[#8C4F08] space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4" />
                  Warnings
                </div>
                <ul className="list-disc list-inside space-y-0.5">
                  {restoreValidation.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#17211C]">Select sections to restore:</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreOptions.restoreSettings}
                  onChange={(e) =>
                    setRestoreOptions((o) => ({ ...o, restoreSettings: e.target.checked }))
                  }
                />
                <span>Property & Flat Settings (overwrites current settings)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreOptions.restoreTenants}
                  onChange={(e) =>
                    setRestoreOptions((o) => ({ ...o, restoreTenants: e.target.checked }))
                  }
                />
                <span>Tenants (merges/updates tenant records & occupancy locks)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreOptions.restorePayments}
                  onChange={(e) =>
                    setRestoreOptions((o) => ({ ...o, restorePayments: e.target.checked }))
                  }
                />
                <span>Payments (adds missing records only — existing payments preserved)</span>
              </label>
            </div>

            <div className="space-y-2 border-t border-[#E3E7E3] pt-3">
              <label className="flex items-start gap-2 text-xs text-[#4D5952] cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreConfirmCheck}
                  onChange={(e) => setRestoreConfirmCheck(e.target.checked)}
                  className="mt-0.5"
                />
                <span>I confirm I have reviewed this backup and want to restore the selected data.</span>
              </label>
              <div>
                <label htmlFor="restore-confirm-input" className="block text-xs font-semibold text-[#17211C] mb-1">
                  Type <code className="rounded bg-[#F0F2EF] px-1 py-0.5 font-mono">RESTORE</code> to confirm
                </label>
                <input
                  id="restore-confirm-input"
                  type="text"
                  value={restoreConfirmText}
                  onChange={(e) => setRestoreConfirmText(e.target.value)}
                  placeholder="RESTORE"
                  className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2 text-sm font-mono uppercase focus:border-[#1B4332] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreValidation(null)}
                className="rounded-xl border border-[#CBD2CC] bg-white px-4 py-2 text-xs font-semibold text-[#4D5952]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  restoring ||
                  !isOnline ||
                  !restoreConfirmCheck ||
                  restoreConfirmText.trim().toUpperCase() !== 'RESTORE' ||
                  (!restoreOptions.restoreSettings &&
                    !restoreOptions.restoreTenants &&
                    !restoreOptions.restorePayments)
                }
                onClick={() => void handleConfirmRestore()}
                className="rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235741] disabled:opacity-50"
              >
                {restoring ? 'Restoring...' : 'Restore Backup'}
              </button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
