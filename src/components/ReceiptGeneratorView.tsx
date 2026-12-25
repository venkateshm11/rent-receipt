import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Download,
  Share2,
  MessageCircle,
  WifiOff,
  FilePlus2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { Payment, PaymentMode, PaymentType, PropertySettings, Tenant } from '../types';
import { amountToIndianWords, formatINR } from '../lib/currency';
import { formatWhatsAppDisplay } from '../lib/phone';
import {
  MONTH_NAMES,
  formatDisplayDate,
  formatRentPeriod,
  generateIdempotencyKey,
  getCurrentIstDateParts,
  getSelectableYears,
  isPaymentAfterCollectionWindow,
} from '../lib/dateUtils';
import { summarizeExistingPeriodPayments } from '../lib/monthlyOverview';
import {
  createPaymentAndIssueReceipt,
  formatFirebaseErrorMessage,
} from '../services/firestoreService';

export interface ReceiptPrefill {
  tenantId: string;
  month: number;
  year: number;
  nonce: number;
}

const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Bank Transfer'];

export function ReceiptGeneratorView({
  settings,
  tenants,
  payments,
  uid,
  isOnline,
  prefill,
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
  prefill: ReceiptPrefill | null;
  onDownloadReceipt: (payment: Payment) => void;
  onShareNative: (payment: Payment) => Promise<void>;
  onShareWhatsApp: (payment: Payment) => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', message: string) => void;
}) {
  const ist = getCurrentIstDateParts();
  const years = useMemo(() => getSelectableYears(ist.year), [ist.year]);

  const [includeInactive, setIncludeInactive] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [rentMonth, setRentMonth] = useState<number>(ist.month);
  const [rentYear, setRentYear] = useState<number>(ist.year);
  const [amountReceived, setAmountReceived] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(ist.isoDate);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [transactionReference, setTransactionReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [allowAdditionalPayment, setAllowAdditionalPayment] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<Payment | null>(null);
  const [recoveredFlag, setRecoveredFlag] = useState(false);
  const [lastPrefillNonce, setLastPrefillNonce] = useState<number>(-1);

  const selectableTenants = useMemo(() => {
    const list = tenants.filter((t) => (includeInactive ? true : t.status === 'active'));
    return list.sort((a, b) => a.flatNumber.localeCompare(b.flatNumber, undefined, { numeric: true }));
  }, [tenants, includeInactive]);

  // Apply prefill from Dashboard / Tenants view cleanly
  if (prefill && prefill.nonce !== lastPrefillNonce) {
    setLastPrefillNonce(prefill.nonce);
    const target = tenants.find((t) => t.id === prefill.tenantId);
    if (target) {
      if (target.status === 'inactive') setIncludeInactive(true);
      setSelectedTenantId(target.id);
      setRentMonth(prefill.month);
      setRentYear(prefill.year);
      const summary = summarizeExistingPeriodPayments(payments, target, prefill.month, prefill.year);
      const suggestedAmount =
        summary && summary.remainingBalance > 0 ? summary.remainingBalance : target.monthlyRent;
      setAmountReceived(String(suggestedAmount));
      setPaymentDate(ist.isoDate);
      setTransactionReference('');
      setNotes('');
      setAllowAdditionalPayment(false);
      setSavedReceipt(null);
      setRecoveredFlag(false);
      setFormError(null);
      setIdempotencyKey(generateIdempotencyKey());
    }
  }

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? null,
    [tenants, selectedTenantId]
  );

  const existingSummary = useMemo(
    () => summarizeExistingPeriodPayments(payments, selectedTenant, rentMonth, rentYear),
    [payments, selectedTenant, rentMonth, rentYear]
  );

  const parsedAmount = Number(amountReceived);
  const isLateDate = useMemo(
    () => isPaymentAfterCollectionWindow(paymentDate, rentMonth, rentYear, settings.collectionEndDay),
    [paymentDate, rentMonth, rentYear, settings.collectionEndDay]
  );

  const inferredType: PaymentType = useMemo(() => {
    if (existingSummary) return 'additional';
    if (!selectedTenant || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return 'full';
    return parsedAmount < selectedTenant.monthlyRent ? 'partial' : 'full';
  }, [existingSummary, selectedTenant, parsedAmount]);

  const handleSelectTenant = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setAllowAdditionalPayment(false);
    setFormError(null);
    setIdempotencyKey(generateIdempotencyKey());
    const tenant = tenants.find((t) => t.id === tenantId);
    if (tenant) {
      const summary = summarizeExistingPeriodPayments(payments, tenant, rentMonth, rentYear);
      setAmountReceived(
        String(summary && summary.remainingBalance > 0 ? summary.remainingBalance : tenant.monthlyRent)
      );
    } else {
      setAmountReceived('');
    }
  };

  const handlePeriodChange = (nextMonth: number, nextYear: number) => {
    setRentMonth(nextMonth);
    setRentYear(nextYear);
    setAllowAdditionalPayment(false);
    setFormError(null);
    setIdempotencyKey(generateIdempotencyKey());
    if (selectedTenant) {
      const summary = summarizeExistingPeriodPayments(payments, selectedTenant, nextMonth, nextYear);
      setAmountReceived(
        String(
          summary && summary.remainingBalance > 0
            ? summary.remainingBalance
            : selectedTenant.monthlyRent
        )
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setFormError(
        'You are offline. Cannot save payment or issue a receipt while Firestore is unreachable.'
      );
      return;
    }
    if (!selectedTenant) {
      setFormError('Please select a tenant first.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount received greater than ₹0.');
      return;
    }
    if (!paymentDate) {
      setFormError('Select the actual payment date.');
      return;
    }
    if (existingSummary && !allowAdditionalPayment) {
      setFormError(
        'A receipt already exists for this tenant and rent period. Tick the confirmation box to record an additional or partial payment.'
      );
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await createPaymentAndIssueReceipt(
        {
          tenant: selectedTenant,
          rentMonth,
          rentYear,
          amountReceived: parsedAmount,
          paymentDate,
          paymentMode,
          transactionReference,
          paymentType: inferredType,
          notes,
          idempotencyKey,
          allowAdditionalPayment: Boolean(existingSummary && allowAdditionalPayment),
        },
        settings,
        uid
      );
      setSavedReceipt(result.payment);
      setRecoveredFlag(result.recoveredFromIdempotency);
      onToast(
        'success',
        result.recoveredFromIdempotency
          ? `Recovered existing receipt ${result.payment.receiptNumber} safely (no duplicate created).`
          : `Payment saved permanently. Receipt ${result.payment.receiptNumber} issued.`
      );
    } catch (err) {
      setFormError(formatFirebaseErrorMessage(err));
      // Keep the SAME idempotencyKey on failure so a safe retry cannot duplicate if server already committed!
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSavedReceipt(null);
    setRecoveredFlag(false);
    setSelectedTenantId('');
    setAmountReceived('');
    setTransactionReference('');
    setNotes('');
    setAllowAdditionalPayment(false);
    setFormError(null);
    setPaymentDate(ist.isoDate);
    setIdempotencyKey(generateIdempotencyKey());
  };

  // Post-save confirmation panel (strictly separated from PDF generation!)
  if (savedReceipt) {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="rounded-2xl border border-[#B8DAC7] bg-white p-6 shadow-sm text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F5EE] text-[#1B4332]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            {recoveredFlag ? 'Existing Receipt Verified' : 'Payment Saved in Firestore'}
          </p>
          <h1
            className="mt-1 text-3xl font-bold text-[#132E22] tracking-tight"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {savedReceipt.receiptNumber}
          </h1>
          <p className="mt-1.5 text-xs text-[#6C7871]">
            This payment record is now permanently saved. Generate, download, or share the PDF receipt
            below — PDF generation is local to your device and never alters the saved record.
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#E3E7E3] bg-[#F7F8F6] p-4 text-left text-xs">
            <div>
              <dt className="text-[#6C7871]">Tenant</dt>
              <dd className="mt-0.5 font-semibold text-[#17211C]">{savedReceipt.tenantNameSnapshot}</dd>
            </div>
            <div>
              <dt className="text-[#6C7871]">Flat Number</dt>
              <dd className="mt-0.5 font-semibold text-[#17211C]">
                Flat {savedReceipt.flatNumberSnapshot}
              </dd>
            </div>
            <div>
              <dt className="text-[#6C7871]">Rent Period</dt>
              <dd className="mt-0.5 font-semibold text-[#17211C]">
                {formatRentPeriod(savedReceipt.rentMonth, savedReceipt.rentYear)}
              </dd>
            </div>
            <div>
              <dt className="text-[#6C7871]">Amount Received</dt>
              <dd className="mt-0.5 font-bold text-[#1B4332] tabular-nums">
                {formatINR(savedReceipt.amountReceived)}
              </dd>
            </div>
            <div>
              <dt className="text-[#6C7871]">Actual Payment Date</dt>
              <dd className="mt-0.5 font-semibold text-[#17211C]">
                {formatDisplayDate(savedReceipt.paymentDate)}
              </dd>
            </div>
            <div>
              <dt className="text-[#6C7871]">Mode</dt>
              <dd className="mt-0.5 font-semibold text-[#17211C]">
                {savedReceipt.paymentMode}
                {savedReceipt.transactionReference ? ` · ${savedReceipt.transactionReference}` : ''}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => onDownloadReceipt(savedReceipt)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-3 text-sm font-semibold text-white hover:bg-[#235741]"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => void onShareWhatsApp(savedReceipt)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#B8DAC7] bg-[#E8F5EE] px-4 py-3 text-sm font-semibold text-[#1B4332] hover:bg-[#DCEFE4]"
            >
              <MessageCircle className="h-4 w-4" />
              Share via WhatsApp
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[#6C7871] leading-relaxed">
            Opens the system share sheet with the PDF when supported, or downloads the PDF and opens{' '}
            {savedReceipt.whatsappNumberSnapshot
              ? `${formatWhatsAppDisplay(savedReceipt.whatsappNumberSnapshot)}'s`
              : "the tenant's"}{' '}
            WhatsApp chat so you can attach and send it.
          </p>

          <button
            type="button"
            onClick={() => void onShareNative(savedReceipt)}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#CBD2CC] bg-white px-4 py-2.5 text-xs font-semibold text-[#17211C] hover:bg-[#F2F7F4]"
          >
            <Share2 className="h-3.5 w-3.5" />
            More Share Options (PDF)
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Record Another Payment
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
          Record Rent & Issue Receipt
        </p>
        <h1
          className="text-2xl font-bold tracking-tight text-[#132E22] sm:text-3xl"
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          Generate Rent Receipt
        </h1>
        <p className="mt-0.5 text-xs text-[#6C7871]">
          Sequential receipt numbers ({settings.receiptPrefix}-{rentYear}-XXX) are assigned atomically
          only after Firestore confirms persistence.
        </p>
      </div>

      {!isOnline ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#F3D8B1] bg-[#FEF6E8] p-4 text-xs text-[#8C4F08]"
        >
          <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Offline — Receipt Issuance Paused</p>
            <p className="mt-0.5">
              To prevent duplicate or unrecorded receipts, payments can only be saved when connected to
              Firebase.
            </p>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E3E7E3] bg-white p-5 shadow-xs space-y-5 sm:p-6"
        noValidate
      >
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3.5 text-xs font-medium text-[#9B2C2C]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        ) : null}

        {/* Tenant Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="receipt-tenant" className="text-xs font-semibold text-[#17211C]">
              Select Tenant <span className="text-[#B42318]">*</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6C7871] cursor-pointer">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-[#CBD2CC] text-[#1B4332] focus:ring-[#1B4332]"
              />
              Include moved-out tenants
            </label>
          </div>
          <select
            id="receipt-tenant"
            required
            value={selectedTenantId}
            onChange={(e) => handleSelectTenant(e.target.value)}
            className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
          >
            <option value="">Choose a tenant...</option>
            {selectableTenants.map((t) => (
              <option key={t.id} value={t.id}>
                Flat {t.flatNumber} — {t.name} ({formatINR(t.monthlyRent)})
                {t.status === 'inactive' ? ' [Moved Out]' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Auto-populated Snapshot Card */}
        {selectedTenant ? (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#B8DAC7] bg-[#F2F8F4] p-3.5 text-xs sm:grid-cols-4">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#4D5952]">
                Tenant Name
              </span>
              <span className="mt-0.5 block truncate font-bold text-[#132E22]">
                {selectedTenant.name}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#4D5952]">
                Flat Number
              </span>
              <span className="mt-0.5 block font-bold text-[#132E22]">
                Flat {selectedTenant.flatNumber}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#4D5952]">
                Monthly Rent
              </span>
              <span className="mt-0.5 block font-bold text-[#1B4332] tabular-nums">
                {formatINR(selectedTenant.monthlyRent)}
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#4D5952]">
                WhatsApp
              </span>
              <span className="mt-0.5 block truncate font-semibold text-[#1E7B48] tabular-nums">
                {formatWhatsAppDisplay(selectedTenant.whatsappNumber)}
              </span>
            </div>
          </div>
        ) : null}

        {/* Rent Month & Year */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="receipt-month" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Rent Month <span className="text-[#B42318]">*</span>
            </label>
            <select
              id="receipt-month"
              value={rentMonth}
              onChange={(e) => handlePeriodChange(Number(e.target.value), rentYear)}
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="receipt-year" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Rent Year <span className="text-[#B42318]">*</span>
            </label>
            <select
              id="receipt-year"
              value={rentYear}
              onChange={(e) => handlePeriodChange(rentMonth, Number(e.target.value))}
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Duplicate Payment Prevention Alert */}
        {existingSummary ? (
          <div className="rounded-xl border border-[#F3D8B1] bg-[#FEF6E8] p-4 space-y-2.5">
            <div className="flex items-start gap-2.5 text-xs text-[#8C4F08]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#C26A14]" />
              <div>
                <p className="font-bold">
                  Existing receipt found for {formatRentPeriod(rentMonth, rentYear)}
                </p>
                <p className="mt-1 leading-relaxed">
                  Already recorded:{' '}
                  <strong className="tabular-nums">{formatINR(existingSummary.totalValidAmount)}</strong>{' '}
                  of{' '}
                  <strong className="tabular-nums">
                    {formatINR(existingSummary.monthlyRentSnapshot)}
                  </strong>{' '}
                  ({existingSummary.validPayments.map((p) => p.receiptNumber).join(', ')}).
                  {existingSummary.remainingBalance > 0
                    ? ` Remaining balance: ${formatINR(existingSummary.remainingBalance)}.`
                    : ' This month is already marked Paid in full.'}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-lg bg-white/80 p-2.5 text-xs text-[#17211C] cursor-pointer border border-[#F3D8B1]">
              <input
                type="checkbox"
                checked={allowAdditionalPayment}
                onChange={(e) => setAllowAdditionalPayment(e.target.checked)}
                className="mt-0.5 rounded border-[#CBD2CC] text-[#1B4332] focus:ring-[#1B4332]"
              />
              <span>
                I explicitly authorise issuing an <strong>additional / balance receipt</strong> for{' '}
                {formatRentPeriod(rentMonth, rentYear)}.
              </span>
            </label>
          </div>
        ) : null}

        {/* Amount Received + Payment Date */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="receipt-amount" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Actual Amount Received (INR) <span className="text-[#B42318]">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#6C7871]">
                ₹
              </span>
              <input
                id="receipt-amount"
                type="number"
                inputMode="decimal"
                min="1"
                step="0.01"
                required
                value={amountReceived}
                onChange={(e) => {
                  setAmountReceived(e.target.value);
                  setIdempotencyKey(generateIdempotencyKey());
                }}
                placeholder="Enter amount received"
                className="w-full rounded-xl border border-[#CBD2CC] bg-white pl-8 pr-3.5 py-2.5 text-sm font-semibold text-[#17211C] tabular-nums placeholder:font-normal placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
            </div>
            {selectedTenant && Number.isFinite(parsedAmount) && parsedAmount > 0 ? (
              <p className="mt-1 text-[11px] font-medium text-[#2D6A4F]">
                {inferredType === 'partial'
                  ? `Will be recorded as Partial Payment (${formatINR(selectedTenant.monthlyRent - parsedAmount)} remaining)`
                  : inferredType === 'additional'
                    ? 'Will be recorded as Additional Payment'
                    : 'Full monthly rent payment'}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="receipt-date" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Actual Payment Date <span className="text-[#B42318]">*</span>
            </label>
            <input
              id="receipt-date"
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
            />
            {isLateDate ? (
              <p className="mt-1 text-[11px] font-medium text-[#9C3E11]">
                After the {settings.collectionEndDay}th — recorded honestly with actual late payment date.
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-[#6C7871]">
                Within the {settings.collectionStartDay}st–{settings.collectionEndDay}th window (IST).
              </p>
            )}
          </div>
        </div>

        {/* Amount in Words Preview */}
        {Number.isFinite(parsedAmount) && parsedAmount > 0 ? (
          <div className="rounded-xl bg-[#F7F8F6] border border-[#E3E7E3] px-3.5 py-2.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6C7871]">
              Amount in Words (Printed on Receipt)
            </span>
            <p className="mt-0.5 text-xs font-semibold text-[#17211C]">
              {amountToIndianWords(parsedAmount)}
            </p>
          </div>
        ) : null}

        {/* Payment Mode */}
        <div>
          <span className="block text-xs font-semibold text-[#17211C] mb-1.5">
            Payment Mode <span className="text-[#B42318]">*</span>
          </span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment mode">
            {PAYMENT_MODES.map((mode) => {
              const active = paymentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPaymentMode(mode)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                      : 'border-[#CBD2CC] bg-white text-[#4D5952] hover:bg-[#F2F7F4]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Transaction Reference & Notes */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="receipt-ref" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Transaction Reference <span className="text-[#8E9A93] font-normal">(optional)</span>
            </label>
            <input
              id="receipt-ref"
              type="text"
              maxLength={120}
              value={transactionReference}
              onChange={(e) => setTransactionReference(e.target.value)}
              placeholder={paymentMode === 'Cash' ? 'Optional cash note' : 'UPI / UTR / IMPS Ref'}
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="receipt-notes" className="block text-xs font-semibold text-[#17211C] mb-1.5">
              Note <span className="text-[#8E9A93] font-normal">(optional)</span>
            </label>
            <input
              id="receipt-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Balance payment"
              className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[#F2F7F4] px-3.5 py-2.5 text-[11px] text-[#4D5952]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#2D6A4F] mt-0.5" />
          <span>
            Payment records are immutable once saved. If you ever need to correct a mistake, use the
            auditable cancellation workflow in Payment History.
          </span>
        </div>

        <button
          type="submit"
          disabled={
            submitting ||
            !isOnline ||
            !selectedTenant ||
            (existingSummary !== null && !allowAdditionalPayment)
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#235741] disabled:opacity-55"
        >
          {submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Saving to Firestore & issuing receipt...
            </>
          ) : (
            <>
              <FilePlus2 className="h-4 w-4" />
              Save Payment & Issue Receipt
            </>
          )}
        </button>
      </form>
    </div>
  );
}
