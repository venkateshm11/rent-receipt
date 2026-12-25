import { useMemo, useState } from 'react';
import {
  Search,
  Download,
  MessageCircle,
  Share2,
  Eye,
  Ban,
  Receipt,
  AlertCircle,
  FilterX,
} from 'lucide-react';
import type { Payment, PropertySettings, Tenant } from '../types';
import { formatINR } from '../lib/currency';
import {
  MONTH_NAMES,
  formatDisplayDate,
  formatIstDateTime,
  formatRentPeriod,
  getCurrentIstDateParts,
  isPaymentAfterCollectionWindow,
} from '../lib/dateUtils';
import { cancelPaymentReceipt, formatFirebaseErrorMessage } from '../services/firestoreService';
import { PaymentStatusBadge } from './StatusBadge';
import { ModalDialog } from './ModalDialog';

export function HistoryView({
  settings,
  tenants,
  payments,
  uid,
  isOnline,
  initialTenantFilter,
  onClearInitialTenantFilter,
  onDownloadReceipt,
  onShareNative,
  onShareWhatsApp,
  onToast,
}: {
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  uid: string;
  isOnline: boolean;
  initialTenantFilter: string | null;
  onClearInitialTenantFilter: () => void;
  onDownloadReceipt: (payment: Payment) => void;
  onShareNative: (payment: Payment) => Promise<void>;
  onShareWhatsApp: (payment: Payment) => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', message: string) => void;
}) {
  const ist = getCurrentIstDateParts();
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [flatFilter, setFlatFilter] = useState<string>('all');
  const [tenantFilter, setTenantFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'cancelled'>('all');
  const [lastAppliedInitial, setLastAppliedInitial] = useState<string | null>(null);

  const [detailPayment, setDetailPayment] = useState<Payment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Payment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  if (initialTenantFilter && initialTenantFilter !== lastAppliedInitial) {
    setLastAppliedInitial(initialTenantFilter);
    setTenantFilter(initialTenantFilter);
    onClearInitialTenantFilter();
  }

  const availableYears = useMemo(() => {
    const years = new Set<number>([ist.year]);
    for (const p of payments) years.add(p.rentYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [payments, ist.year]);

  const tenantFilterOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const t of tenants) {
      map.set(t.id, {
        id: t.id,
        label: `${t.name} (Flat ${t.flatNumber}${t.status === 'inactive' ? ' · Moved Out' : ''})`,
      });
    }
    for (const p of payments) {
      if (!map.has(p.tenantId)) {
        map.set(p.tenantId, {
          id: p.tenantId,
          label: `${p.tenantNameSnapshot} (Flat ${p.flatNumberSnapshot})`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [tenants, payments]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (monthFilter !== 'all' && p.rentMonth !== Number(monthFilter)) return false;
      if (yearFilter !== 'all' && p.rentYear !== Number(yearFilter)) return false;
      if (flatFilter !== 'all' && p.flatNumberSnapshot !== flatFilter) return false;
      if (tenantFilter !== 'all' && p.tenantId !== tenantFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const hit =
          p.receiptNumber.toLowerCase().includes(q) ||
          p.tenantNameSnapshot.toLowerCase().includes(q) ||
          p.flatNumberSnapshot.toLowerCase().includes(q) ||
          p.transactionReference.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [payments, searchQuery, monthFilter, yearFilter, flatFilter, tenantFilter, statusFilter]);

  const validTotal = useMemo(
    () =>
      Math.round(
        filtered.filter((p) => p.status === 'valid').reduce((sum, p) => sum + p.amountReceived, 0) *
          100
      ) / 100,
    [filtered]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    monthFilter !== 'all' ||
    yearFilter !== 'all' ||
    flatFilter !== 'all' ||
    tenantFilter !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setMonthFilter('all');
    setYearFilter('all');
    setFlatFilter('all');
    setTenantFilter('all');
    setStatusFilter('all');
    setLastAppliedInitial(null);
  };

  const openCancelModal = (payment: Payment) => {
    setCancelTarget(payment);
    setCancelReason('');
    setCancelConfirmed(false);
    setCancelError(null);
    setDetailPayment(null);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      setCancelError('Please provide a clear reason for cancelling this receipt (minimum 3 characters).');
      return;
    }
    if (!cancelConfirmed) {
      setCancelError('Please confirm that you understand cancellations are permanent and auditable.');
      return;
    }
    setCancelError(null);
    setCancelling(true);
    try {
      await cancelPaymentReceipt(cancelTarget.id, cancelReason, uid);
      onToast(
        'info',
        `Receipt ${cancelTarget.receiptNumber} marked CANCELLED. Original record remains preserved in audit history.`
      );
      setCancelTarget(null);
    } catch (err) {
      setCancelError(formatFirebaseErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            Permanent Ledger
          </p>
          <h1
            className="text-2xl font-bold tracking-tight text-[#132E22] sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Payment History
          </h1>
          <p className="mt-0.5 text-xs text-[#6C7871]">
            Historical PDF receipts are always regenerated from immutable payment snapshots.
          </p>
        </div>

        <div className="rounded-xl border border-[#B8DAC7] bg-[#F2F8F4] px-4 py-2.5 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4D5952]">
            Valid Total ({filtered.filter((p) => p.status === 'valid').length} receipts)
          </p>
          <p className="text-lg font-bold text-[#1B4332] tabular-nums">{formatINR(validTotal)}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#E3E7E3] bg-white p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6C7871]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by receipt number (e.g. CN-2026-001), tenant, flat, or reference..."
            className="w-full rounded-xl border border-[#CBD2CC] bg-white pl-10 pr-4 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <select
            aria-label="Filter by month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-xs font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="all">All Months</option>
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={String(idx + 1)}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-xs font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="all">All Years</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by flat number"
            value={flatFilter}
            onChange={(e) => setFlatFilter(e.target.value)}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-xs font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="all">All Flats</option>
            {settings.flatNumbers.map((flat) => (
              <option key={flat} value={flat}>
                Flat {flat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by tenant"
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            className="col-span-2 rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-xs font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none sm:col-span-1"
          >
            <option value="all">All Tenants</option>
            {tenantFilterOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'valid' | 'cancelled')}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-xs font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="valid">Valid Only</option>
            <option value="cancelled">Cancelled Only</option>
          </select>
        </div>

        {hasActiveFilters ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332]"
            >
              <FilterX className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          </div>
        ) : null}
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD2CC] bg-white px-5 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F7F4] text-[#1B4332]">
            <Receipt className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-[#17211C]">
            {payments.length === 0 ? 'No payment records yet' : 'No matching receipts found'}
          </p>
          <p className="mt-1 text-xs text-[#6C7871]">
            {payments.length === 0
              ? 'Recorded rent payments and generated receipts will appear here permanently.'
              : 'Adjust your search query or filters to view other historical receipts.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((payment) => {
            const late = isPaymentAfterCollectionWindow(
              payment.paymentDate,
              payment.rentMonth,
              payment.rentYear,
              settings.collectionEndDay
            );
            return (
              <div
                key={payment.id}
                className={`rounded-2xl border bg-white p-4 transition-colors ${
                  payment.status === 'cancelled'
                    ? 'border-[#F2C3C3] bg-[#FFFBFB]'
                    : 'border-[#E3E7E3]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#1B4332] bg-[#E8F3EC] px-2 py-0.5 rounded-md">
                        {payment.receiptNumber}
                      </span>
                      <PaymentStatusBadge status={payment.status} />
                      {payment.paymentType !== 'full' ? (
                        <span className="rounded-full bg-[#EAF2F8] border border-[#BDD6EA] px-2 py-0.5 text-[10px] font-semibold text-[#1E4E79] capitalize">
                          {payment.paymentType}
                        </span>
                      ) : null}
                      {late && payment.status === 'valid' ? (
                        <span className="rounded-full bg-[#FEF6E8] border border-[#F3D8B1] px-2 py-0.5 text-[10px] font-semibold text-[#94560A]">
                          Late (after {settings.collectionEndDay}th)
                        </span>
                      ) : null}
                    </div>

                    <p className="text-sm font-bold text-[#17211C]">
                      {payment.tenantNameSnapshot}{' '}
                      <span className="font-medium text-[#6C7871]">
                        · Flat {payment.flatNumberSnapshot}
                      </span>
                    </p>

                    <p className="text-xs text-[#6C7871]">
                      Period: <strong className="text-[#4D5952]">{formatRentPeriod(payment.rentMonth, payment.rentYear)}</strong>{' '}
                      · Paid: {formatDisplayDate(payment.paymentDate)} · {payment.paymentMode}
                      {payment.transactionReference ? ` (${payment.transactionReference})` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end shrink-0 border-t border-[#F0F2EF] pt-3 sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <p
                        className={`text-lg font-bold tabular-nums ${
                          payment.status === 'cancelled'
                            ? 'text-[#9B2C2C] line-through'
                            : 'text-[#1B4332]'
                        }`}
                      >
                        {formatINR(payment.amountReceived)}
                      </p>
                      <p className="text-[11px] text-[#6C7871] tabular-nums">
                        Rent: {formatINR(payment.monthlyRentSnapshot)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDownloadReceipt(payment)}
                        title="Download PDF receipt"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#235741]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => void onShareWhatsApp(payment)}
                        title="Share via WhatsApp"
                        aria-label={`Share ${payment.receiptNumber} on WhatsApp`}
                        className="inline-flex items-center justify-center rounded-lg border border-[#B8DAC7] bg-[#E8F5EE] p-1.5 text-[#1B4332] hover:bg-[#DCEFE4]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailPayment(payment)}
                        title="View receipt details"
                        aria-label={`View details for ${payment.receiptNumber}`}
                        className="inline-flex items-center justify-center rounded-lg border border-[#CBD2CC] bg-white p-1.5 text-[#4D5952] hover:bg-[#F2F7F4]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Payment Detail Modal */}
      <ModalDialog
        open={detailPayment !== null}
        onClose={() => setDetailPayment(null)}
        title={detailPayment ? `Receipt ${detailPayment.receiptNumber}` : 'Receipt Details'}
        description="Immutable payment snapshot stored permanently in Cloud Firestore."
        maxWidthClass="max-w-lg"
      >
        {detailPayment ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <PaymentStatusBadge status={detailPayment.status} />
              <span className="text-xs text-[#6C7871]">
                Recorded {formatIstDateTime(detailPayment.createdAt)}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-[#E3E7E3] bg-[#F7F8F6] p-4 text-xs">
              <div>
                <dt className="text-[#6C7871]">Tenant Name (Snapshot)</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {detailPayment.tenantNameSnapshot}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Flat Number (Snapshot)</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  Flat {detailPayment.flatNumberSnapshot}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Rent Period</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {formatRentPeriod(detailPayment.rentMonth, detailPayment.rentYear)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Monthly Rent (Snapshot)</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C] tabular-nums">
                  {formatINR(detailPayment.monthlyRentSnapshot)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Amount Received</dt>
                <dd className="mt-0.5 font-bold text-[#1B4332] tabular-nums">
                  {formatINR(detailPayment.amountReceived)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Actual Payment Date</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">
                  {formatDisplayDate(detailPayment.paymentDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Payment Mode</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C]">{detailPayment.paymentMode}</dd>
              </div>
              <div>
                <dt className="text-[#6C7871]">Transaction Reference</dt>
                <dd className="mt-0.5 font-semibold text-[#17211C] break-all">
                  {detailPayment.transactionReference || 'N/A'}
                </dd>
              </div>
              {detailPayment.notes ? (
                <div className="col-span-2">
                  <dt className="text-[#6C7871]">Notes</dt>
                  <dd className="mt-0.5 text-[#17211C]">{detailPayment.notes}</dd>
                </div>
              ) : null}
            </dl>

            {detailPayment.status === 'cancelled' ? (
              <div className="rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3.5 text-xs text-[#9B2C2C]">
                <p className="font-bold">Cancellation Record</p>
                <p className="mt-1">Reason: {detailPayment.cancellationReason}</p>
                {detailPayment.cancelledAt ? (
                  <p className="mt-0.5 opacity-85">
                    Cancelled on {formatIstDateTime(detailPayment.cancelledAt)}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onDownloadReceipt(detailPayment)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1B4332] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#235741]"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => void onShareWhatsApp(detailPayment)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#B8DAC7] bg-[#E8F5EE] px-4 py-2.5 text-xs font-semibold text-[#1B4332] hover:bg-[#DCEFE4]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => void onShareNative(detailPayment)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-xs font-semibold text-[#17211C] hover:bg-[#F2F7F4]"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {detailPayment.status === 'valid' ? (
              <div className="border-t border-[#E3E7E3] pt-3 flex justify-end">
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => openCancelModal(detailPayment)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C3C3] bg-white px-3 py-1.5 text-xs font-semibold text-[#9B2C2C] hover:bg-[#FEF2F2] disabled:opacity-50"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Cancel Receipt (Auditable)
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalDialog>

      {/* Auditable Cancellation Modal */}
      <ModalDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Cancel Payment Receipt"
        description={
          cancelTarget
            ? `Auditable cancellation for ${cancelTarget.receiptNumber} (${formatINR(cancelTarget.amountReceived)}).`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {cancelTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#F3D8B1] bg-[#FEF6E8] p-3 text-xs text-[#8C4F08] leading-relaxed">
              This will <strong>never delete</strong> the payment record. The receipt will be
              permanently marked <strong>CANCELLED</strong> with your reason and timestamp, and a
              corrected replacement receipt can then be issued if needed.
            </div>

            {cancelError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3 text-xs font-medium text-[#9B2C2C]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{cancelError}</span>
              </div>
            ) : null}

            <div>
              <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Reason for Cancellation <span className="text-[#B42318]">*</span>
              </label>
              <textarea
                id="cancel-reason"
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Entered wrong payment amount — will reissue corrected receipt."
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#4D5952] cursor-pointer">
              <input
                type="checkbox"
                checked={cancelConfirmed}
                onChange={(e) => setCancelConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-[#CBD2CC] text-[#9B2C2C]"
              />
              <span>
                I confirm cancelling <strong>{cancelTarget.receiptNumber}</strong> permanently in the
                audit trail.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-[#CBD2CC] bg-white px-4 py-2 text-xs font-semibold text-[#4D5952] hover:bg-[#F0F2EF]"
              >
                Keep Valid
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCancel()}
                disabled={cancelling || !isOnline}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B2C2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E2323] disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
