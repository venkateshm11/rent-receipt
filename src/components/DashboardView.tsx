import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  AlertCircle,
  UserPlus,
  Users,
  FilePlus2,
  History,
  Download,
  Building,
  IndianRupee,
  Clock,
  Home as HomeIcon,
} from 'lucide-react';
import type {
  AppRoute,
  FlatMonthlyOverviewItem,
  MonthlyRentStatus,
  Payment,
  PropertySettings,
  Tenant,
} from '../types';
import {
  MONTH_NAMES,
  formatDisplayDate,
  formatRentPeriod,
  getCollectionWindowState,
  getCurrentIstDateParts,
  getSelectableYears,
} from '../lib/dateUtils';
import { formatINR } from '../lib/currency';
import { buildMonthlyFlatOverview, computeMonthlySummary } from '../lib/monthlyOverview';
import { RentStatusBadge } from './StatusBadge';

export function DashboardView({
  settings,
  tenants,
  payments,
  selectedMonth,
  selectedYear,
  onChangePeriod,
  onNavigate,
  onOpenAddTenant,
  onRecordRentForTenant,
  onDownloadReceipt,
}: {
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  selectedMonth: number;
  selectedYear: number;
  onChangePeriod: (month: number, year: number) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAddTenant: () => void;
  onRecordRentForTenant: (tenant: Tenant, month: number, year: number) => void;
  onDownloadReceipt: (payment: Payment) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'All' | MonthlyRentStatus>('All');
  const ist = getCurrentIstDateParts();
  const years = useMemo(() => getSelectableYears(ist.year), [ist.year]);

  const overview = useMemo(
    () => buildMonthlyFlatOverview(settings, tenants, payments, selectedMonth, selectedYear),
    [settings, tenants, payments, selectedMonth, selectedYear]
  );

  const activeTenantCount = useMemo(
    () => tenants.filter((t) => t.status === 'active').length,
    [tenants]
  );

  const stats = useMemo(
    () => computeMonthlySummary(overview, activeTenantCount),
    [overview, activeTenantCount]
  );

  const windowState = useMemo(
    () =>
      getCollectionWindowState(
        selectedMonth,
        selectedYear,
        settings.collectionStartDay,
        settings.collectionEndDay
      ),
    [selectedMonth, selectedYear, settings.collectionStartDay, settings.collectionEndDay]
  );

  const filteredFlats = useMemo(() => {
    if (statusFilter === 'All') return overview;
    return overview.filter((f) => f.status === statusFilter);
  }, [overview, statusFilter]);

  const collectionPercent =
    stats.expectedAmount > 0
      ? Math.min(100, Math.round((stats.collectedAmount / stats.expectedAmount) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header + Month/Year Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            Monthly Overview
          </p>
          <h1
            className="text-2xl font-bold tracking-tight text-[#132E22] sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {formatRentPeriod(selectedMonth, selectedYear)}
          </h1>
          <p className="mt-0.5 text-xs text-[#6C7871]">
            Today: {formatDisplayDate(ist.isoDate)} (Asia/Kolkata) · Collection window:{' '}
            {settings.collectionStartDay}st–{settings.collectionEndDay}th
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="dash-month">
            Select month
          </label>
          <select
            id="dash-month"
            value={selectedMonth}
            onChange={(e) => onChangePeriod(Number(e.target.value), selectedYear)}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-sm font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="dash-year">
            Select year
          </label>
          <select
            id="dash-year"
            value={selectedYear}
            onChange={(e) => onChangePeriod(selectedMonth, Number(e.target.value))}
            className="rounded-xl border border-[#CBD2CC] bg-white px-3 py-2 text-sm font-medium text-[#17211C] focus:border-[#1B4332] focus:outline-none"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Collection Window Indicator Banner */}
      <div
        className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${
          windowState.phase === 'open'
            ? 'border-[#B8DAC7] bg-[#EBF5EF] text-[#143527]'
            : windowState.phase === 'overdue'
              ? 'border-[#F1C4AE] bg-[#FDF2EC] text-[#8E360E]'
              : 'border-[#E3E7E3] bg-white text-[#4D5952]'
        }`}
      >
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            windowState.phase === 'open'
              ? 'bg-[#1B4332] text-white'
              : windowState.phase === 'overdue'
                ? 'bg-[#C24F17] text-white'
                : 'bg-[#F0F2EF] text-[#4D5952]'
          }`}
        >
          {windowState.phase === 'open' ? (
            <CalendarClock className="h-4 w-4" />
          ) : windowState.phase === 'overdue' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <Clock className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{windowState.label}</p>
          <p className="mt-0.5 text-xs opacity-90 leading-relaxed">{windowState.description}</p>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <section aria-label="Property summary statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-[#E3E7E3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6C7871]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Total Flats</span>
            <Building className="h-4 w-4 text-[#1B4332]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#17211C] tabular-nums">{stats.totalFlats}</p>
          <p className="mt-0.5 text-[11px] text-[#6C7871]">Residential units</p>
        </div>

        <div className="rounded-2xl border border-[#E3E7E3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6C7871]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Active Tenants</span>
            <Users className="h-4 w-4 text-[#2D6A4F]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#17211C] tabular-nums">{stats.activeTenants}</p>
          <p className="mt-0.5 text-[11px] text-[#6C7871]">Currently occupied</p>
        </div>

        <div className="rounded-2xl border border-[#E3E7E3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6C7871]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Vacant Flats</span>
            <HomeIcon className="h-4 w-4 text-[#6C7871]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#17211C] tabular-nums">{stats.vacantFlats}</p>
          <p className="mt-0.5 text-[11px] text-[#6C7871]">Ready for tenant</p>
        </div>

        <div className="col-span-2 rounded-2xl border border-[#B8DAC7] bg-[#1B4332] p-4 text-white sm:col-span-3 lg:col-span-1">
          <div className="flex items-center justify-between text-[#C8E0D2]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Collected</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums">{formatINR(stats.collectedAmount)}</p>
          <div className="mt-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#A8D5BC] transition-all"
                style={{ width: `${collectionPercent}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] text-[#D8E8DF] tabular-nums">
              {collectionPercent}% of {formatINR(stats.expectedAmount)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#B8DAC7] bg-[#F2F8F4] p-4">
          <div className="flex items-center justify-between text-[#1B4332]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Paid Flats</span>
            <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1B4332] tabular-nums">{stats.paidFlats}</p>
          <p className="mt-0.5 text-[11px] text-[#4D5952]">
            {stats.partiallyPaidFlats > 0 ? `+ ${stats.partiallyPaidFlats} partial` : 'Full rent paid'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#F3D8B1] bg-[#FEF9F0] p-4">
          <div className="flex items-center justify-between text-[#94560A]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">Pending</span>
            <Clock className="h-4 w-4 text-[#C26A14]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#94560A] tabular-nums">{stats.pendingFlats}</p>
          <p className="mt-0.5 text-[11px] text-[#8C5A1E] tabular-nums">
            {formatINR(stats.pendingAmount)} due
          </p>
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6C7871] mb-2.5">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={onOpenAddTenant}
            className="flex items-center gap-2.5 rounded-xl border border-[#E3E7E3] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#1B4332]/40 hover:bg-[#F2F7F4]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EC] text-[#1B4332]">
              <UserPlus className="h-4.5 w-4.5" />
            </span>
            <span className="text-xs font-semibold text-[#17211C]">Add Tenant</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tenants')}
            className="flex items-center gap-2.5 rounded-xl border border-[#E3E7E3] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#1B4332]/40 hover:bg-[#F2F7F4]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EC] text-[#1B4332]">
              <Users className="h-4.5 w-4.5" />
            </span>
            <span className="text-xs font-semibold text-[#17211C]">View Tenants</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('receipts')}
            className="flex items-center gap-2.5 rounded-xl border border-[#1B4332] bg-[#1B4332] px-3.5 py-3 text-left text-white transition-colors hover:bg-[#235741]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <FilePlus2 className="h-4.5 w-4.5" />
            </span>
            <span className="text-xs font-semibold">Generate Receipt</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="flex items-center gap-2.5 rounded-xl border border-[#E3E7E3] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#1B4332]/40 hover:bg-[#F2F7F4]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EC] text-[#1B4332]">
              <History className="h-4.5 w-4.5" />
            </span>
            <span className="text-xs font-semibold text-[#17211C]">Payment History</span>
          </button>
        </div>
      </section>

      {/* All 26 Flats Monthly Rent Tracker */}
      <section aria-label="Monthly rent tracking for all flats">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-[#17211C]">
              All {settings.totalFlats} Flats · {formatRentPeriod(selectedMonth, selectedYear)}
            </h2>
            <p className="text-xs text-[#6C7871]">
              Rent is only marked Paid after you record and verify receipt of payment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter flats by payment status">
            {(['All', 'Paid', 'Pending', 'Partially Paid', 'Vacant'] as const).map((filter) => {
              const count =
                filter === 'All'
                  ? stats.totalFlats
                  : filter === 'Paid'
                    ? stats.paidFlats
                    : filter === 'Pending'
                      ? stats.pendingFlats
                      : filter === 'Partially Paid'
                        ? stats.partiallyPaidFlats
                        : stats.vacantFlats;
              const active = statusFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStatusFilter(filter)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                      : 'border-[#E3E7E3] bg-white text-[#4D5952] hover:bg-[#F2F7F4]'
                  }`}
                >
                  {filter} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredFlats.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD2CC] bg-white py-10 px-4 text-center">
            <p className="text-sm font-semibold text-[#17211C]">No flats match “{statusFilter}”</p>
            <p className="mt-1 text-xs text-[#6C7871]">Select another filter above to view all flats.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFlats.map((item) => (
              <FlatTrackerCard
                key={item.flatNumber}
                item={item}
                onRecord={() => {
                  if (item.tenant) {
                    onRecordRentForTenant(item.tenant, selectedMonth, selectedYear);
                  }
                }}
                onDownload={() => {
                  if (item.latestPayment) {
                    onDownloadReceipt(item.latestPayment);
                  }
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FlatTrackerCard({
  item,
  onRecord,
  onDownload,
}: {
  item: FlatMonthlyOverviewItem;
  onRecord: () => void;
  onDownload: () => void;
}) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[#E3E7E3] bg-white p-4 transition-colors hover:border-[#CBD2CC]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 min-w-11 items-center justify-center rounded-lg bg-[#F2F7F4] px-2 text-sm font-bold text-[#1B4332] tabular-nums">
              {item.flatNumber}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#17211C]">
                {item.tenantName ?? 'Vacant Flat'}
              </p>
              {item.expectedRent !== null ? (
                <p className="text-xs text-[#6C7871] tabular-nums">
                  Rent: {formatINR(item.expectedRent)}
                </p>
              ) : (
                <p className="text-xs text-[#8E9A93]">No active tenant</p>
              )}
            </div>
          </div>
        </div>
        <RentStatusBadge status={item.status} isOverdue={item.isOverdue} />
      </div>

      <div className="mt-3 pt-3 border-t border-[#F0F2EF] flex items-center justify-between gap-2">
        <div className="min-w-0 text-[11px] text-[#6C7871]">
          {item.status === 'Paid' && item.latestPayment ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono font-medium text-[#1B4332]">
                {item.latestPayment.receiptNumber}
              </span>
              {item.hasLatePayment ? (
                <span className="rounded bg-[#FEF6E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#94560A]">
                  Paid after 5th
                </span>
              ) : null}
            </div>
          ) : item.status === 'Partially Paid' ? (
            <span className="tabular-nums text-[#1E4E79] font-medium">
              Paid {formatINR(item.totalPaid)} · Bal {formatINR(item.balanceDue)}
            </span>
          ) : item.status === 'Pending' ? (
            <span className={item.isOverdue ? 'text-[#9C3E11] font-medium' : ''}>
              {item.isOverdue ? 'Payment overdue' : 'Awaiting payment'}
            </span>
          ) : (
            <span>Unoccupied</span>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          {item.latestPayment ? (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD2CC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#17211C] hover:bg-[#F2F7F4]"
            >
              <Download className="h-3 w-3" />
              PDF
            </button>
          ) : null}

          {item.tenant && (item.status === 'Pending' || item.status === 'Partially Paid') ? (
            <button
              type="button"
              onClick={onRecord}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#235741]"
            >
              Record
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
