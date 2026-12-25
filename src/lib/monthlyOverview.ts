import type {
  ExistingPeriodPaymentSummary,
  FlatMonthlyOverviewItem,
  Payment,
  PropertySettings,
  Tenant,
} from '../types';
import { getCollectionWindowState, isPaymentAfterCollectionWindow } from './dateUtils';

/**
 * Computes the complete monthly overview for all configured flats (26 flats by default).
 * Uses Asia/Kolkata timezone and never automatically marks any rent as paid.
 */
export function buildMonthlyFlatOverview(
  settings: PropertySettings,
  tenants: Tenant[],
  payments: Payment[],
  month: number,
  year: number
): FlatMonthlyOverviewItem[] {
  const windowState = getCollectionWindowState(
    month,
    year,
    settings.collectionStartDay,
    settings.collectionEndDay
  );

  const activeByFlat = new Map<string, Tenant>();
  for (const t of tenants) {
    if (t.status === 'active') {
      activeByFlat.set(t.flatNumber, t);
    }
  }

  const periodPaymentsByFlat = new Map<string, Payment[]>();
  for (const p of payments) {
    if (p.rentMonth === month && p.rentYear === year && p.status === 'valid') {
      const list = periodPaymentsByFlat.get(p.flatNumberSnapshot) ?? [];
      list.push(p);
      periodPaymentsByFlat.set(p.flatNumberSnapshot, list);
    }
  }

  return settings.flatNumbers.map((flatNumber) => {
    const activeTenant = activeByFlat.get(flatNumber) ?? null;
    const flatValidPayments = (periodPaymentsByFlat.get(flatNumber) ?? []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const totalPaid =
      Math.round(flatValidPayments.reduce((sum, p) => sum + p.amountReceived, 0) * 100) / 100;
    const latestPayment = flatValidPayments[0] ?? null;
    const hasLatePayment = flatValidPayments.some((p) =>
      isPaymentAfterCollectionWindow(p.paymentDate, month, year, settings.collectionEndDay)
    );

    // If payments exist for this period (even if tenant later moved out), show snapshot faithfully
    if (flatValidPayments.length > 0 && latestPayment) {
      const expectedRent = latestPayment.monthlyRentSnapshot;
      const balanceDue = Math.max(0, Math.round((expectedRent - totalPaid) * 100) / 100);
      const status = totalPaid >= expectedRent ? 'Paid' : 'Partially Paid';
      return {
        flatNumber,
        status,
        tenant: activeTenant,
        tenantName: latestPayment.tenantNameSnapshot,
        expectedRent,
        totalPaid,
        balanceDue,
        payments: flatValidPayments,
        latestPayment,
        isHistoricalSnapshot: !activeTenant || activeTenant.id !== latestPayment.tenantId,
        isOverdue: false,
        isWithinCollectionWindow: windowState.phase === 'open',
        hasLatePayment,
      };
    }

    // No valid payment for this period
    if (activeTenant) {
      return {
        flatNumber,
        status: 'Pending',
        tenant: activeTenant,
        tenantName: activeTenant.name,
        expectedRent: activeTenant.monthlyRent,
        totalPaid: 0,
        balanceDue: activeTenant.monthlyRent,
        payments: [],
        latestPayment: null,
        isHistoricalSnapshot: false,
        isOverdue: windowState.phase === 'overdue' || windowState.phase === 'past',
        isWithinCollectionWindow: windowState.phase === 'open',
        hasLatePayment: false,
      };
    }

    // Truly vacant flat with no payment recorded for this period
    return {
      flatNumber,
      status: 'Vacant',
      tenant: null,
      tenantName: null,
      expectedRent: null,
      totalPaid: 0,
      balanceDue: 0,
      payments: [],
      latestPayment: null,
      isHistoricalSnapshot: false,
      isOverdue: false,
      isWithinCollectionWindow: windowState.phase === 'open',
      hasLatePayment: false,
    };
  });
}

export interface MonthlySummaryStats {
  totalFlats: number;
  activeTenants: number;
  vacantFlats: number;
  collectedAmount: number;
  expectedAmount: number;
  pendingAmount: number;
  paidFlats: number;
  partiallyPaidFlats: number;
  pendingFlats: number;
  overdueFlats: number;
}

export function computeMonthlySummary(items: FlatMonthlyOverviewItem[], activeTenantCount: number): MonthlySummaryStats {
  let collectedAmount = 0;
  let expectedAmount = 0;
  let paidFlats = 0;
  let partiallyPaidFlats = 0;
  let pendingFlats = 0;
  let vacantFlats = 0;
  let overdueFlats = 0;

  for (const item of items) {
    collectedAmount += item.totalPaid;
    if (item.expectedRent !== null) expectedAmount += item.expectedRent;
    if (item.status === 'Paid') paidFlats++;
    else if (item.status === 'Partially Paid') partiallyPaidFlats++;
    else if (item.status === 'Pending') {
      pendingFlats++;
      if (item.isOverdue) overdueFlats++;
    } else if (item.status === 'Vacant') vacantFlats++;
  }

  return {
    totalFlats: items.length,
    activeTenants: activeTenantCount,
    vacantFlats,
    collectedAmount: Math.round(collectedAmount * 100) / 100,
    expectedAmount: Math.round(expectedAmount * 100) / 100,
    pendingAmount: Math.max(0, Math.round((expectedAmount - collectedAmount) * 100) / 100),
    paidFlats,
    partiallyPaidFlats,
    pendingFlats,
    overdueFlats,
  };
}

export function summarizeExistingPeriodPayments(
  payments: Payment[],
  tenant: Tenant | null,
  month: number,
  year: number
): ExistingPeriodPaymentSummary | null {
  if (!tenant) return null;
  const validPayments = payments
    .filter(
      (p) =>
        p.tenantId === tenant.id &&
        p.rentMonth === month &&
        p.rentYear === year &&
        p.status === 'valid'
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (validPayments.length === 0) return null;
  const totalValidAmount =
    Math.round(validPayments.reduce((sum, p) => sum + p.amountReceived, 0) * 100) / 100;
  const monthlyRentSnapshot = validPayments[0].monthlyRentSnapshot;
  return {
    totalValidAmount,
    monthlyRentSnapshot,
    validPayments,
    remainingBalance: Math.max(0, Math.round((monthlyRentSnapshot - totalValidAmount) * 100) / 100),
  };
}
