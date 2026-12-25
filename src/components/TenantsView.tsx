import { useMemo, useState, type FormEvent } from 'react';
import {
  Search,
  UserPlus,
  Edit3,
  UserMinus,
  RotateCcw,
  FilePlus2,
  History,
  AlertCircle,
  Users,
  MessageCircle,
} from 'lucide-react';
import type { PropertySettings, Tenant } from '../types';
import { formatINR } from '../lib/currency';
import { formatDisplayDate } from '../lib/dateUtils';
import {
  buildWhatsAppChatUrl,
  formatWhatsAppDisplay,
  validateWhatsAppNumber,
} from '../lib/phone';
import {
  createTenant,
  formatFirebaseErrorMessage,
  markTenantInactive,
  reactivateTenant,
  updateTenant,
} from '../services/firestoreService';
import { ModalDialog } from './ModalDialog';

export function TenantsView({
  settings,
  tenants,
  uid,
  isOnline,
  addModalOpen,
  onSetAddModalOpen,
  onGenerateReceipt,
  onViewHistory,
  onToast,
}: {
  settings: PropertySettings;
  tenants: Tenant[];
  uid: string;
  isOnline: boolean;
  addModalOpen: boolean;
  onSetAddModalOpen: (open: boolean) => void;
  onGenerateReceipt: (tenant: Tenant) => void;
  onViewHistory: (tenant: Tenant) => void;
  onToast: (tone: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState<'active' | 'inactive' | 'all'>('active');
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [moveOutTarget, setMoveOutTarget] = useState<Tenant | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const activeByFlat = useMemo(() => {
    const map = new Map<string, Tenant>();
    for (const t of tenants) {
      if (t.status === 'active') map.set(t.flatNumber, t);
    }
    return map;
  }, [tenants]);

  const counts = useMemo(() => {
    const active = tenants.filter((t) => t.status === 'active').length;
    return { active, inactive: tenants.length - active, all: tenants.length };
  }, [tenants]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants
      .filter((t) => (statusTab === 'all' ? true : t.status === statusTab))
      .filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.flatNumber.toLowerCase().includes(q) ||
          (t.whatsappNumber || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return a.flatNumber.localeCompare(b.flatNumber, undefined, { numeric: true });
      });
  }, [tenants, searchQuery, statusTab]);

  const handleConfirmMoveOut = async () => {
    if (!moveOutTarget) return;
    setProcessingId(moveOutTarget.id);
    try {
      await markTenantInactive(moveOutTarget.id, uid);
      onToast(
        'success',
        `${moveOutTarget.name} (Flat ${moveOutTarget.flatNumber}) marked as moved out. Historical payment records are preserved.`
      );
      setMoveOutTarget(null);
    } catch (err) {
      onToast('error', formatFirebaseErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  };

  const handleReactivate = async (tenant: Tenant) => {
    setProcessingId(tenant.id);
    try {
      await reactivateTenant(tenant.id, uid);
      onToast('success', `${tenant.name} reactivated for Flat ${tenant.flatNumber}.`);
    } catch (err) {
      onToast('error', formatFirebaseErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            Tenant Directory
          </p>
          <h1
            className="text-2xl font-bold tracking-tight text-[#132E22] sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Registered Tenants
          </h1>
          <p className="mt-0.5 text-xs text-[#6C7871]">
            {counts.active} active · {settings.totalFlats - counts.active} vacant flats · {counts.inactive} moved out
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSetAddModalOpen(true)}
          disabled={!isOnline}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#235741] disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" />
          Add Tenant
        </button>
      </div>

      {/* Search & Status Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6C7871]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by tenant name or flat number..."
            className="w-full rounded-xl border border-[#CBD2CC] bg-white pl-10 pr-4 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
          />
        </div>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="Tenant status filter">
          {(
            [
              ['active', `Active (${counts.active})`],
              ['inactive', `Moved Out (${counts.inactive})`],
              ['all', `All (${counts.all})`],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusTab === tab}
              onClick={() => setStatusTab(tab)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                statusTab === tab
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : 'border-[#E3E7E3] bg-white text-[#4D5952] hover:bg-[#F2F7F4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tenant Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD2CC] bg-white px-5 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F7F4] text-[#1B4332]">
            <Users className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-[#17211C]">
            {searchQuery
              ? 'No tenants match your search'
              : statusTab === 'inactive'
                ? 'No moved-out tenants yet'
                : 'No tenants registered yet'}
          </p>
          <p className="mt-1 text-xs text-[#6C7871]">
            {searchQuery
              ? 'Try searching by a different name or flat number.'
              : 'Register tenants once and reuse them every month to generate rent receipts.'}
          </p>
          {!searchQuery && statusTab !== 'inactive' ? (
            <button
              type="button"
              onClick={() => onSetAddModalOpen(true)}
              disabled={!isOnline}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235741] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              Register First Tenant
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((tenant) => (
            <div
              key={tenant.id}
              className="rounded-2xl border border-[#E3E7E3] bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-11 min-w-13 shrink-0 items-center justify-center rounded-xl px-2 text-sm font-bold tabular-nums ${
                      tenant.status === 'active'
                        ? 'bg-[#E8F3EC] text-[#1B4332]'
                        : 'bg-[#F2F4F2] text-[#5A655E]'
                    }`}
                  >
                    {tenant.flatNumber}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#17211C]">{tenant.name}</p>
                    <p className="text-xs font-semibold text-[#2D6A4F] tabular-nums">
                      {formatINR(tenant.monthlyRent)} / month
                    </p>
                    {tenant.whatsappNumber ? (
                      <a
                        href={buildWhatsAppChatUrl(tenant.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open WhatsApp chat with ${tenant.name} (${formatWhatsAppDisplay(tenant.whatsappNumber)})`}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#1E7B48] hover:text-[#155C34] hover:underline tabular-nums"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0 fill-[#E8F5EE]" />
                        <span>{formatWhatsAppDisplay(tenant.whatsappNumber)}</span>
                      </a>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#9C3E11]">
                        WhatsApp number missing — tap Edit to add
                      </p>
                    )}
                    {tenant.status === 'inactive' && tenant.movedOutAt ? (
                      <p className="text-[11px] text-[#6C7871]">
                        Moved out {formatDisplayDate(tenant.movedOutAt)}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      tenant.status === 'active'
                        ? 'border-[#B8DAC7] bg-[#E8F5EE] text-[#1B4332]'
                        : 'border-[#D8DDD9] bg-[#F2F4F2] text-[#5A655E]'
                    }`}
                  >
                    {tenant.status === 'active' ? 'Active' : 'Moved Out'}
                  </span>
                  {tenant.whatsappNumber ? (
                    <a
                      href={buildWhatsAppChatUrl(tenant.whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Chat with ${tenant.name} on WhatsApp`}
                      aria-label={`Chat with ${tenant.name} on WhatsApp`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#B8DAC7] bg-[#E8F5EE] text-[#1E7B48] hover:bg-[#D5ECE0] transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F0F2EF] pt-3">
                {tenant.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => onGenerateReceipt(tenant)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#235741]"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Receipt
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => onViewHistory(tenant)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD2CC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17211C] hover:bg-[#F2F7F4]"
                >
                  <History className="h-3.5 w-3.5" />
                  History
                </button>

                <button
                  type="button"
                  onClick={() => setEditingTenant(tenant)}
                  disabled={!isOnline}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD2CC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17211C] hover:bg-[#F2F7F4] disabled:opacity-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>

                {tenant.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => setMoveOutTarget(tenant)}
                    disabled={!isOnline || processingId === tenant.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C3C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#9B2C2C] hover:bg-[#FEF2F2] disabled:opacity-50 ml-auto"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Move Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleReactivate(tenant)}
                    disabled={!isOnline || processingId === tenant.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B8DAC7] bg-[#F2F8F4] px-2.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#E8F3EC] disabled:opacity-50 ml-auto"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reactivate
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Tenant Modal */}
      <TenantFormModal
        open={addModalOpen}
        mode="create"
        initialTenant={null}
        settings={settings}
        activeByFlat={activeByFlat}
        uid={uid}
        onClose={() => onSetAddModalOpen(false)}
        onSaved={(msg) => {
          onToast('success', msg);
          onSetAddModalOpen(false);
        }}
      />

      {/* Edit Tenant Modal */}
      <TenantFormModal
        open={editingTenant !== null}
        mode="edit"
        initialTenant={editingTenant}
        settings={settings}
        activeByFlat={activeByFlat}
        uid={uid}
        onClose={() => setEditingTenant(null)}
        onSaved={(msg) => {
          onToast('success', msg);
          setEditingTenant(null);
        }}
      />

      {/* Move Out Confirmation Dialog */}
      <ModalDialog
        open={moveOutTarget !== null}
        onClose={() => setMoveOutTarget(null)}
        title="Mark Tenant as Moved Out"
        description={
          moveOutTarget
            ? `Flat ${moveOutTarget.flatNumber} will become Vacant once ${moveOutTarget.name} is marked inactive.`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {moveOutTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#B8DAC7] bg-[#F2F8F4] p-3.5 text-xs text-[#143527] leading-relaxed">
              <strong>Historical records are safe:</strong> Marking this tenant as moved out does{' '}
              <em>not</em> delete their profile or any past rent payment receipts. Past receipts remain
              permanently downloadable from Payment History.
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setMoveOutTarget(null)}
                className="rounded-xl border border-[#CBD2CC] bg-white px-4 py-2 text-xs font-semibold text-[#4D5952] hover:bg-[#F0F2EF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmMoveOut()}
                disabled={processingId === moveOutTarget.id || !isOnline}
                className="inline-flex items-center gap-2 rounded-xl bg-[#9B2C2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E2323] disabled:opacity-50"
              >
                {processingId === moveOutTarget.id ? 'Updating...' : 'Confirm Move Out'}
              </button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}

/**
 * Tenant registration / editing modal with required fields:
 * - Tenant Name
 * - Flat Number
 * - Monthly Rent Amount (INR)
 * - WhatsApp Mobile Number (default +91)
 */
export function TenantFormModal({
  open,
  mode,
  initialTenant,
  settings,
  activeByFlat,
  uid,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialTenant: Tenant | null;
  settings: PropertySettings;
  activeByFlat: Map<string, Tenant>;
  uid: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(initialTenant?.name ?? '');
  const [flatNumber, setFlatNumber] = useState(initialTenant?.flatNumber ?? '');
  const [monthlyRent, setMonthlyRent] = useState(
    initialTenant ? String(initialTenant.monthlyRent) : ''
  );
  const [whatsappNumber, setWhatsappNumber] = useState(initialTenant?.whatsappNumber ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSeedId, setLastSeedId] = useState<string>('__none__');

  // Re-sync form values cleanly when modal opens for a different tenant or create mode
  const seedId = open ? (mode === 'edit' && initialTenant ? initialTenant.id : '__create__') : '__closed__';
  if (seedId !== lastSeedId) {
    setLastSeedId(seedId);
    if (open) {
      setError(null);
      if (mode === 'edit' && initialTenant) {
        setName(initialTenant.name);
        setFlatNumber(initialTenant.flatNumber);
        setMonthlyRent(String(initialTenant.monthlyRent));
        setWhatsappNumber(
          initialTenant.whatsappNumber?.startsWith('+91')
            ? initialTenant.whatsappNumber.slice(3)
            : initialTenant.whatsappNumber ?? ''
        );
      } else {
        setName('');
        const firstVacant = settings.flatNumbers.find((f) => !activeByFlat.has(f)) ?? '';
        setFlatNumber(firstVacant);
        setMonthlyRent('');
        setWhatsappNumber('');
      }
    }
  }

  const phonePreview = whatsappNumber.trim() ? validateWhatsAppNumber(whatsappNumber) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedRent = Number(monthlyRent);
    const phoneCheck = validateWhatsAppNumber(whatsappNumber);

    if (!trimmedName) {
      setError('Tenant name is required.');
      return;
    }
    if (!flatNumber) {
      setError('Please select a flat number.');
      return;
    }
    if (!Number.isFinite(parsedRent) || parsedRent <= 0) {
      setError('Enter a valid monthly rent amount in INR.');
      return;
    }
    if (!phoneCheck.valid) {
      setError(phoneCheck.error ?? 'Enter a valid WhatsApp mobile number.');
      return;
    }

    const existingOccupant = activeByFlat.get(flatNumber);
    if (
      (mode === 'create' && existingOccupant) ||
      (mode === 'edit' &&
        initialTenant?.status === 'active' &&
        existingOccupant &&
        existingOccupant.id !== initialTenant.id)
    ) {
      setError(
        `Flat ${flatNumber} is already occupied by ${existingOccupant.name}. Choose a vacant flat or mark the current tenant as moved out first.`
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createTenant(
          {
            name: trimmedName,
            flatNumber,
            monthlyRent: parsedRent,
            whatsappNumber: phoneCheck.normalized,
          },
          uid
        );
        onSaved(`Registered ${trimmedName} for Flat ${flatNumber}.`);
      } else if (initialTenant) {
        await updateTenant(
          initialTenant.id,
          {
            name: trimmedName,
            flatNumber,
            monthlyRent: parsedRent,
            whatsappNumber: phoneCheck.normalized,
          },
          uid
        );
        onSaved(
          `Updated ${trimmedName} (Flat ${flatNumber}). Past receipts remain unchanged.`
        );
      }
    } catch (err) {
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Register New Tenant' : 'Edit Tenant Details'}
      description={
        mode === 'create'
          ? 'Register once and reuse every month for rent receipt generation.'
          : 'Changes apply to future receipts only. Existing payment snapshots remain immutable.'
      }
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3 text-xs font-medium text-[#9B2C2C]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="tenant-name" className="block text-xs font-semibold text-[#17211C] mb-1.5">
            Tenant Name <span className="text-[#B42318]">*</span>
          </label>
          <input
            id="tenant-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rajesh Kumar"
            className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
          />
        </div>

        <div>
          <label htmlFor="tenant-flat" className="block text-xs font-semibold text-[#17211C] mb-1.5">
            Flat Number <span className="text-[#B42318]">*</span>
          </label>
          <select
            id="tenant-flat"
            required
            value={flatNumber}
            onChange={(e) => setFlatNumber(e.target.value)}
            className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
          >
            <option value="">Select a flat...</option>
            {settings.flatNumbers.map((flat) => {
              const occupant = activeByFlat.get(flat);
              const isOccupiedByOther =
                occupant !== undefined &&
                (mode === 'create' || (initialTenant?.status === 'active' && occupant.id !== initialTenant.id));
              return (
                <option key={flat} value={flat} disabled={isOccupiedByOther}>
                  Flat {flat}
                  {isOccupiedByOther
                    ? ` (Occupied — ${occupant.name})`
                    : occupant && initialTenant?.id === occupant.id
                      ? ' (Current)'
                      : ' (Vacant)'}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label htmlFor="tenant-rent" className="block text-xs font-semibold text-[#17211C] mb-1.5">
            Monthly Rent Amount (INR) <span className="text-[#B42318]">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#6C7871]">
              ₹
            </span>
            <input
              id="tenant-rent"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              required
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
              placeholder="e.g. 15000"
              className="w-full rounded-xl border border-[#CBD2CC] bg-white pl-8 pr-3.5 py-2.5 text-sm text-[#17211C] tabular-nums placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
            />
          </div>
        </div>

        <div>
          <label htmlFor="tenant-whatsapp" className="block text-xs font-semibold text-[#17211C] mb-1.5">
            WhatsApp Mobile Number <span className="text-[#B42318]">*</span>
          </label>
          <div className="flex items-stretch rounded-xl border border-[#CBD2CC] bg-white overflow-hidden focus-within:border-[#1B4332] focus-within:ring-2 focus-within:ring-[#1B4332]/15">
            <span className="inline-flex items-center gap-1 border-r border-[#E3E7E3] bg-[#F2F7F4] px-3 text-xs font-semibold text-[#1B4332] shrink-0">
              <MessageCircle className="h-3.5 w-3.5 text-[#1E7B48]" />
              +91
            </span>
            <input
              id="tenant-whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              required
              maxLength={18}
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="98765 43210"
              className="w-full bg-white px-3 py-2.5 text-sm text-[#17211C] tabular-nums placeholder:text-[#8E9A93] focus:outline-none"
            />
          </div>
          {phonePreview ? (
            phonePreview.valid ? (
              <p className="mt-1 text-[11px] font-medium text-[#2D6A4F]">
                Saved as {formatWhatsAppDisplay(phonePreview.normalized)}
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-medium text-[#9B2C2C]">{phonePreview.error}</p>
            )
          ) : (
            <p className="mt-1 text-[11px] text-[#6C7871]">
              Indian +91 is used by default (or enter another country code starting with +).
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#CBD2CC] bg-white px-4 py-2.5 text-xs font-semibold text-[#4D5952] hover:bg-[#F0F2EF]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#235741] disabled:opacity-60"
          >
            {submitting
              ? 'Saving...'
              : mode === 'create'
                ? 'Register Tenant'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
