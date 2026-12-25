export type TenantStatus = 'active' | 'inactive';

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer';

export type PaymentStatus = 'valid' | 'cancelled';

export type PaymentType = 'full' | 'partial' | 'additional';

export type MonthlyRentStatus = 'Paid' | 'Pending' | 'Partially Paid' | 'Vacant';

export type AppRoute = 'home' | 'tenants' | 'receipts' | 'history' | 'settings';

export interface OwnerProfile {
  uid: string;
  email: string;
  name: string;
  role: 'owner';
  active: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  flatNumber: string;
  monthlyRent: number;
  whatsappNumber: string; // E.164 format, default +91XXXXXXXXXX
  status: TenantStatus;
  movedOutAt: string | null; // ISO string normalized from Firestore Timestamp
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  tenantId: string;
  tenantNameSnapshot: string;
  flatNumberSnapshot: string;
  whatsappNumberSnapshot?: string;
  rentMonth: number; // 1-12
  rentYear: number;
  monthlyRentSnapshot: number;
  amountReceived: number;
  paymentDate: string; // YYYY-MM-DD in Asia/Kolkata
  paymentMode: PaymentMode;
  transactionReference: string;
  receiptNumber: string;
  paymentType: PaymentType;
  notes?: string;
  idempotencyKey: string;
  createdAt: string;
  createdBy: string;
  status: PaymentStatus;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface PropertySettings {
  propertyName: string;
  totalFlats: number;
  flatNumbers: string[];
  collectionStartDay: number;
  collectionEndDay: number;
  receiptPrefix: string;
  authorisedSignatory: string;
  address: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: 'tenant' | 'payment' | 'settings' | 'backup';
  entityId: string;
  summary: string;
  createdAt: string;
  createdBy: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface FlatMonthlyOverviewItem {
  flatNumber: string;
  status: MonthlyRentStatus;
  tenant: Tenant | null;
  tenantName: string | null;
  expectedRent: number | null;
  totalPaid: number;
  balanceDue: number;
  payments: Payment[];
  latestPayment: Payment | null;
  isHistoricalSnapshot: boolean;
  isOverdue: boolean;
  isWithinCollectionWindow: boolean;
  hasLatePayment: boolean;
}

export interface ReceiptCounterSnapshot {
  year: number;
  lastNumber: number;
  updatedAt: string;
}

export interface BackupPayload {
  schemaVersion: 1;
  appName: 'Chennakeshava Nilaya – Rent Receipt Manager';
  timezone: 'Asia/Kolkata';
  exportedAt: string;
  exportedBy: string;
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  counters: ReceiptCounterSnapshot[];
  auditLogs: AuditLog[];
}

export const DEFAULT_FLAT_NUMBERS: string[] = [
  '101', '102', '103', '104', '105', '106',
  '201', '202', '203', '204', '205', '206',
  '301', '302', '303', '304', '305', '306',
  '401', '402', '403', '404', '405', '406',
  '501', '502',
];

export const DEFAULT_SETTINGS: PropertySettings = {
  propertyName: 'Chennakeshava Nilaya',
  totalFlats: 26,
  flatNumbers: DEFAULT_FLAT_NUMBERS,
  collectionStartDay: 1,
  collectionEndDay: 5,
  receiptPrefix: 'CN',
  authorisedSignatory: 'Authorised Signatory',
  address: '',
  updatedAt: '',
  updatedBy: '',
};

export interface CreatePaymentInput {
  tenant: Tenant;
  rentMonth: number;
  rentYear: number;
  amountReceived: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMode: PaymentMode;
  transactionReference: string;
  paymentType: PaymentType;
  notes?: string;
  idempotencyKey: string;
  allowAdditionalPayment: boolean;
}

export interface ExistingPeriodPaymentSummary {
  totalValidAmount: number;
  monthlyRentSnapshot: number;
  validPayments: Payment[];
  remainingBalance: number;
}
