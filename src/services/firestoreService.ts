import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb } from '../lib/firebase';
import { buildPaymentLockId } from '../lib/dateUtils';
import { validateWhatsAppNumber } from '../lib/phone';
import {
  DEFAULT_SETTINGS,
  type AuditLog,
  type BackupPayload,
  type CreatePaymentInput,
  type OwnerProfile,
  type Payment,
  type PropertySettings,
  type ReceiptCounterSnapshot,
  type Tenant,
} from '../types';

function toIsoString(value: unknown): string {
  if (!value) return '';
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const seconds = Number((value as { seconds: unknown }).seconds);
    if (Number.isFinite(seconds)) return new Date(seconds * 1000).toISOString();
  }
  return '';
}

function toTimestampOrNow(isoString?: string | null): Timestamp {
  if (isoString) {
    const parsed = new Date(isoString);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }
  return Timestamp.now();
}

function mapTenant(id: string, data: DocumentData): Tenant {
  return {
    id,
    name: String(data.name ?? ''),
    flatNumber: String(data.flatNumber ?? ''),
    monthlyRent: Number(data.monthlyRent ?? 0),
    whatsappNumber: String(data.whatsappNumber ?? ''),
    status: data.status === 'inactive' ? 'inactive' : 'active',
    movedOutAt: data.movedOutAt ? toIsoString(data.movedOutAt) : null,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapPayment(id: string, data: DocumentData): Payment {
  return {
    id,
    tenantId: String(data.tenantId ?? ''),
    tenantNameSnapshot: String(data.tenantNameSnapshot ?? ''),
    flatNumberSnapshot: String(data.flatNumberSnapshot ?? ''),
    whatsappNumberSnapshot: data.whatsappNumberSnapshot ? String(data.whatsappNumberSnapshot) : undefined,
    rentMonth: Number(data.rentMonth ?? 1),
    rentYear: Number(data.rentYear ?? 2026),
    monthlyRentSnapshot: Number(data.monthlyRentSnapshot ?? 0),
    amountReceived: Number(data.amountReceived ?? 0),
    paymentDate: String(data.paymentDate ?? ''),
    paymentMode:
      data.paymentMode === 'UPI' || data.paymentMode === 'Bank Transfer' ? data.paymentMode : 'Cash',
    transactionReference: String(data.transactionReference ?? ''),
    receiptNumber: String(data.receiptNumber ?? ''),
    paymentType:
      data.paymentType === 'partial' || data.paymentType === 'additional' ? data.paymentType : 'full',
    notes: data.notes ? String(data.notes) : undefined,
    idempotencyKey: String(data.idempotencyKey ?? ''),
    createdAt: toIsoString(data.createdAt),
    createdBy: String(data.createdBy ?? ''),
    status: data.status === 'cancelled' ? 'cancelled' : 'valid',
    cancellationReason: data.cancellationReason ? String(data.cancellationReason) : undefined,
    cancelledAt: data.cancelledAt ? toIsoString(data.cancelledAt) : undefined,
    cancelledBy: data.cancelledBy ? String(data.cancelledBy) : undefined,
  };
}

function mapSettings(data: DocumentData | undefined): PropertySettings {
  if (!data) return DEFAULT_SETTINGS;
  const flatNumbers = Array.isArray(data.flatNumbers)
    ? data.flatNumbers.map((f) => String(f).trim()).filter(Boolean)
    : DEFAULT_SETTINGS.flatNumbers;
  return {
    propertyName: String(data.propertyName ?? DEFAULT_SETTINGS.propertyName),
    totalFlats: Number(data.totalFlats ?? flatNumbers.length),
    flatNumbers,
    collectionStartDay: Number(data.collectionStartDay ?? 1),
    collectionEndDay: Number(data.collectionEndDay ?? 5),
    receiptPrefix: String(data.receiptPrefix ?? 'CN').toUpperCase(),
    authorisedSignatory: String(data.authorisedSignatory ?? DEFAULT_SETTINGS.authorisedSignatory),
    address: String(data.address ?? ''),
    updatedAt: toIsoString(data.updatedAt),
    updatedBy: String(data.updatedBy ?? ''),
  };
}

function mapAuditLog(id: string, data: DocumentData): AuditLog {
  return {
    id,
    action: String(data.action ?? ''),
    entityType:
      data.entityType === 'tenant' ||
      data.entityType === 'payment' ||
      data.entityType === 'settings' ||
      data.entityType === 'backup'
        ? data.entityType
        : 'settings',
    entityId: String(data.entityId ?? ''),
    summary: String(data.summary ?? ''),
    createdAt: toIsoString(data.createdAt),
    createdBy: String(data.createdBy ?? ''),
    metadata:
      data.metadata && typeof data.metadata === 'object'
        ? (data.metadata as Record<string, string | number | boolean>)
        : undefined,
  };
}

export class AppFirestoreError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'AppFirestoreError';
  }
}

export function formatFirebaseErrorMessage(err: unknown): string {
  if (err instanceof AppFirestoreError) return err.message;
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code: unknown }).code);
    switch (code) {
      case 'permission-denied':
        return 'Permission denied. Verify your account is listed as an active owner in Firestore (owners/{uid}) and security rules are deployed.';
      case 'unavailable':
        return 'Unable to reach Firebase right now. Please check your internet connection and try again.';
      case 'deadline-exceeded':
        return 'The server took too long to respond. No receipt was issued — please retry safely.';
      case 'aborted':
        return 'Another update occurred simultaneously. Please retry the operation.';
      case 'failed-precondition':
        return 'A required Firestore index or precondition is missing. Ensure firestore.indexes.json is deployed.';
      case 'unauthenticated':
        return 'Your session has expired. Please sign in again.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email address or password. Please try again.';
      case 'auth/too-many-requests':
        return 'Too many unsuccessful login attempts. Please wait a few minutes and try again.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Authentication. Check your connection.';
      default:
        break;
    }
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred while communicating with Firebase.';
}

function assertOnlineForCriticalWrite(actionLabel: string): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new AppFirestoreError(
      'offline',
      `You are currently offline. Cannot ${actionLabel} until a reliable connection to Firebase is restored.`
    );
  }
}

// ---------------------------------------------------------------------------
// Owner Authorization
// ---------------------------------------------------------------------------

export async function fetchOwnerProfile(uid: string): Promise<OwnerProfile | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'owners', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (data.active !== true) return null;
  return {
    uid,
    email: String(data.email ?? ''),
    name: String(data.name ?? 'Owner'),
    role: 'owner',
    active: true,
  };
}

// ---------------------------------------------------------------------------
// Real-time Subscriptions
// ---------------------------------------------------------------------------

export function subscribeSettings(
  onData: (settings: PropertySettings) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'settings', 'property'),
    (snap) => {
      onData(mapSettings(snap.exists() ? snap.data() : undefined));
    },
    onError
  );
}

export function subscribeTenants(
  onData: (tenants: Tenant[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = requireDb();
  const q = query(collection(db, 'tenants'), orderBy('flatNumber', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapTenant(d.id, d.data()));
      list.sort((a, b) => a.flatNumber.localeCompare(b.flatNumber, undefined, { numeric: true }));
      onData(list);
    },
    onError
  );
}

export function subscribePayments(
  onData: (payments: Payment[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = requireDb();
  const q = query(collection(db, 'payments'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapPayment(d.id, d.data())));
    },
    onError
  );
}

export function subscribeAuditLogs(
  onData: (logs: AuditLog[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = requireDb();
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.slice(0, 100).map((d) => mapAuditLog(d.id, d.data())));
    },
    onError
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function savePropertySettings(
  next: Omit<PropertySettings, 'updatedAt' | 'updatedBy'>,
  uid: string
): Promise<void> {
  assertOnlineForCriticalWrite('save settings');
  const db = requireDb();
  const cleanedFlats = next.flatNumbers.map((f) => f.trim()).filter(Boolean);
  const uniqueFlats = Array.from(new Set(cleanedFlats));
  if (uniqueFlats.length !== cleanedFlats.length) {
    throw new AppFirestoreError('duplicate-flat', 'Flat numbers list contains duplicate entries.');
  }
  if (uniqueFlats.length !== next.totalFlats) {
    throw new AppFirestoreError(
      'flat-count-mismatch',
      `Please provide exactly ${next.totalFlats} unique flat numbers (currently ${uniqueFlats.length}).`
    );
  }

  const sanitizedPrefix = next.receiptPrefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!sanitizedPrefix || sanitizedPrefix.length > 10) {
    throw new AppFirestoreError('invalid-prefix', 'Receipt prefix must be 1–10 letters/numbers (e.g. CN).');
  }

  await setDoc(doc(db, 'settings', 'property'), {
    propertyName: next.propertyName.trim() || 'Chennakeshava Nilaya',
    totalFlats: next.totalFlats,
    flatNumbers: uniqueFlats,
    collectionStartDay: Math.max(1, Math.min(28, Math.floor(next.collectionStartDay))),
    collectionEndDay: Math.max(
      Math.max(1, Math.min(28, Math.floor(next.collectionStartDay))),
      Math.min(31, Math.floor(next.collectionEndDay))
    ),
    receiptPrefix: sanitizedPrefix,
    authorisedSignatory: next.authorisedSignatory.trim() || 'Authorised Signatory',
    address: next.address.trim(),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  });

  await setDoc(doc(collection(db, 'auditLogs')), {
    action: 'settings.updated',
    entityType: 'settings',
    entityId: 'property',
    summary: `Updated property settings (${next.totalFlats} flats, prefix ${sanitizedPrefix}).`,
    createdAt: serverTimestamp(),
    createdBy: uid,
  });
}

// ---------------------------------------------------------------------------
// Tenant Management (Transactional Flat Occupancy Enforcement)
// ---------------------------------------------------------------------------

export async function createTenant(
  input: { name: string; flatNumber: string; monthlyRent: number; whatsappNumber: string },
  uid: string
): Promise<Tenant> {
  assertOnlineForCriticalWrite('register a tenant');
  const db = requireDb();
  const name = input.name.trim();
  const flatNumber = input.flatNumber.trim();
  const monthlyRent = Number(input.monthlyRent);
  const phoneCheck = validateWhatsAppNumber(input.whatsappNumber);

  if (!name) throw new AppFirestoreError('validation', 'Tenant name is required.');
  if (!flatNumber) throw new AppFirestoreError('validation', 'Flat number is required.');
  if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
    throw new AppFirestoreError('validation', 'Monthly rent must be a positive INR amount.');
  }
  if (!phoneCheck.valid) {
    throw new AppFirestoreError('validation', phoneCheck.error ?? 'Invalid WhatsApp mobile number.');
  }

  const whatsappNumber = phoneCheck.normalized;
  const tenantRef = doc(collection(db, 'tenants'));
  const occupancyRef = doc(db, 'flatOccupancy', flatNumber);
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  await runTransaction(db, async (tx) => {
    const occSnap = await tx.get(occupancyRef);
    if (occSnap.exists()) {
      const existingTenantId = String(occSnap.data().tenantId ?? '');
      if (existingTenantId) {
        const existingTenantSnap = await tx.get(doc(db, 'tenants', existingTenantId));
        const existingName = existingTenantSnap.exists()
          ? String(existingTenantSnap.data().name ?? 'another tenant')
          : 'another tenant';
        throw new AppFirestoreError(
          'flat-occupied',
          `Flat ${flatNumber} already has an active tenant (${existingName}). Mark the previous tenant as moved out first.`
        );
      }
    }

    tx.set(tenantRef, {
      id: tenantRef.id,
      name,
      flatNumber,
      monthlyRent,
      whatsappNumber,
      status: 'active',
      movedOutAt: null,
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    tx.set(occupancyRef, {
      tenantId: tenantRef.id,
      flatNumber,
      updatedAt: nowTs,
    });

    tx.set(auditRef, {
      action: 'tenant.created',
      entityType: 'tenant',
      entityId: tenantRef.id,
      summary: `Registered tenant ${name} for Flat ${flatNumber} (INR ${monthlyRent}/month, WhatsApp ${whatsappNumber}).`,
      createdAt: nowTs,
      createdBy: uid,
    });
  });

  return {
    id: tenantRef.id,
    name,
    flatNumber,
    monthlyRent,
    whatsappNumber,
    status: 'active',
    movedOutAt: null,
    createdAt: nowTs.toDate().toISOString(),
    updatedAt: nowTs.toDate().toISOString(),
  };
}

export async function updateTenant(
  tenantId: string,
  input: { name: string; flatNumber: string; monthlyRent: number; whatsappNumber: string },
  uid: string
): Promise<void> {
  assertOnlineForCriticalWrite('update tenant details');
  const db = requireDb();
  const name = input.name.trim();
  const nextFlat = input.flatNumber.trim();
  const monthlyRent = Number(input.monthlyRent);
  const phoneCheck = validateWhatsAppNumber(input.whatsappNumber);

  if (!name) throw new AppFirestoreError('validation', 'Tenant name is required.');
  if (!nextFlat) throw new AppFirestoreError('validation', 'Flat number is required.');
  if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
    throw new AppFirestoreError('validation', 'Monthly rent must be a positive INR amount.');
  }
  if (!phoneCheck.valid) {
    throw new AppFirestoreError('validation', phoneCheck.error ?? 'Invalid WhatsApp mobile number.');
  }

  const whatsappNumber = phoneCheck.normalized;
  const tenantRef = doc(db, 'tenants', tenantId);
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  await runTransaction(db, async (tx) => {
    const tenantSnap = await tx.get(tenantRef);
    if (!tenantSnap.exists()) {
      throw new AppFirestoreError('not-found', 'Tenant record was not found.');
    }

    const current = tenantSnap.data();
    const prevFlat = String(current.flatNumber ?? '');
    const isActive = current.status === 'active';

    if (isActive && prevFlat !== nextFlat) {
      const nextOccRef = doc(db, 'flatOccupancy', nextFlat);
      const nextOccSnap = await tx.get(nextOccRef);
      if (nextOccSnap.exists() && String(nextOccSnap.data().tenantId ?? '') !== tenantId) {
        throw new AppFirestoreError(
          'flat-occupied',
          `Flat ${nextFlat} is already occupied by an active tenant. Choose a vacant flat.`
        );
      }

      if (prevFlat) {
        const prevOccRef = doc(db, 'flatOccupancy', prevFlat);
        tx.delete(prevOccRef);
      }
      tx.set(nextOccRef, {
        tenantId,
        flatNumber: nextFlat,
        updatedAt: nowTs,
      });
    }

    tx.update(tenantRef, {
      name,
      flatNumber: nextFlat,
      monthlyRent,
      whatsappNumber,
      updatedAt: nowTs,
    });

    tx.set(auditRef, {
      action: 'tenant.updated',
      entityType: 'tenant',
      entityId: tenantId,
      summary: `Updated tenant ${name} (Flat ${nextFlat}, INR ${monthlyRent}/month, WhatsApp ${whatsappNumber}). Historical receipts remain unchanged.`,
      createdAt: nowTs,
      createdBy: uid,
    });
  });
}

export async function markTenantInactive(tenantId: string, uid: string): Promise<void> {
  assertOnlineForCriticalWrite('mark tenant as moved out');
  const db = requireDb();
  const tenantRef = doc(db, 'tenants', tenantId);
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  await runTransaction(db, async (tx) => {
    const tenantSnap = await tx.get(tenantRef);
    if (!tenantSnap.exists()) {
      throw new AppFirestoreError('not-found', 'Tenant record was not found.');
    }
    const data = tenantSnap.data();
    const flatNumber = String(data.flatNumber ?? '');
    const name = String(data.name ?? '');

    if (flatNumber) {
      const occRef = doc(db, 'flatOccupancy', flatNumber);
      const occSnap = await tx.get(occRef);
      if (occSnap.exists() && String(occSnap.data().tenantId ?? '') === tenantId) {
        tx.delete(occRef);
      }
    }

    tx.update(tenantRef, {
      status: 'inactive',
      movedOutAt: nowTs,
      updatedAt: nowTs,
    });

    tx.set(auditRef, {
      action: 'tenant.moved_out',
      entityType: 'tenant',
      entityId: tenantId,
      summary: `Marked ${name} (Flat ${flatNumber}) as inactive / moved out. Payment history preserved.`,
      createdAt: nowTs,
      createdBy: uid,
    });
  });
}

export async function reactivateTenant(tenantId: string, uid: string): Promise<void> {
  assertOnlineForCriticalWrite('reactivate tenant');
  const db = requireDb();
  const tenantRef = doc(db, 'tenants', tenantId);
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  await runTransaction(db, async (tx) => {
    const tenantSnap = await tx.get(tenantRef);
    if (!tenantSnap.exists()) {
      throw new AppFirestoreError('not-found', 'Tenant record was not found.');
    }
    const data = tenantSnap.data();
    const flatNumber = String(data.flatNumber ?? '');
    const name = String(data.name ?? '');

    const occRef = doc(db, 'flatOccupancy', flatNumber);
    const occSnap = await tx.get(occRef);
    if (occSnap.exists() && String(occSnap.data().tenantId ?? '') !== tenantId) {
      throw new AppFirestoreError(
        'flat-occupied',
        `Flat ${flatNumber} is currently occupied by another active tenant. Edit this tenant's flat number before reactivating.`
      );
    }

    tx.set(occRef, {
      tenantId,
      flatNumber,
      updatedAt: nowTs,
    });

    tx.update(tenantRef, {
      status: 'active',
      movedOutAt: null,
      updatedAt: nowTs,
    });

    tx.set(auditRef, {
      action: 'tenant.reactivated',
      entityType: 'tenant',
      entityId: tenantId,
      summary: `Reactivated tenant ${name} for Flat ${flatNumber}.`,
      createdAt: nowTs,
      createdBy: uid,
    });
  });
}

// ---------------------------------------------------------------------------
// Payments & Atomic Receipt Issuance
// ---------------------------------------------------------------------------

export interface CreatePaymentResult {
  payment: Payment;
  recoveredFromIdempotency: boolean;
}

/**
 * Atomically records an immutable payment and generates a unique sequential receipt number
 * using a Firestore transaction. Guards against:
 * - Offline submission
 * - Duplicate submissions via client idempotencyKey
 * - Duplicate full payments for the same tenant and rent month/year
 * - Race conditions on receipt numbering
 */
export async function createPaymentAndIssueReceipt(
  input: CreatePaymentInput,
  settings: PropertySettings,
  uid: string
): Promise<CreatePaymentResult> {
  assertOnlineForCriticalWrite('save payment and issue a receipt');
  const db = requireDb();

  const amountReceived = Math.round(Number(input.amountReceived) * 100) / 100;
  if (!Number.isFinite(amountReceived) || amountReceived <= 0) {
    throw new AppFirestoreError('validation', 'Actual amount received must be greater than ₹0.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)) {
    throw new AppFirestoreError('validation', 'Please select a valid payment date.');
  }
  if (input.rentMonth < 1 || input.rentMonth > 12) {
    throw new AppFirestoreError('validation', 'Invalid rent month selected.');
  }
  if (input.rentYear < 2000 || input.rentYear > 2100) {
    throw new AppFirestoreError('validation', 'Invalid rent year selected.');
  }

  const prefix = (settings.receiptPrefix || 'CN').trim().toUpperCase();
  const lockId = buildPaymentLockId(input.tenant.id, input.rentYear, input.rentMonth);
  const counterRef = doc(db, 'counters', String(input.rentYear));
  const lockRef = doc(db, 'paymentLocks', lockId);
  const idempotencyRef = doc(db, 'receiptIdempotency', input.idempotencyKey);
  const paymentRef = doc(collection(db, 'payments'));
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  const txOutcome = await runTransaction(db, async (tx) => {
    // 1. Check idempotency key first (safe recovery for interrupted retries)
    const idemSnap = await tx.get(idempotencyRef);
    if (idemSnap.exists()) {
      const existingPaymentId = String(idemSnap.data().paymentId ?? '');
      if (existingPaymentId) {
        const existingPaySnap = await tx.get(doc(db, 'payments', existingPaymentId));
        if (existingPaySnap.exists()) {
          return {
            payment: mapPayment(existingPaySnap.id, existingPaySnap.data()),
            recoveredFromIdempotency: true,
          };
        }
      }
    }

    // 2. Read current tenant snapshot from server, period lock, and receipt year counter
    const tenantSnap = await tx.get(doc(db, 'tenants', input.tenant.id));
    if (!tenantSnap.exists()) {
      throw new AppFirestoreError('not-found', 'Selected tenant record no longer exists.');
    }
    const tenantData = tenantSnap.data();
    const tenantNameSnapshot = String(tenantData.name ?? input.tenant.name);
    const flatNumberSnapshot = String(tenantData.flatNumber ?? input.tenant.flatNumber);
    const whatsappNumberSnapshot = String(tenantData.whatsappNumber ?? input.tenant.whatsappNumber ?? '');
    const monthlyRentSnapshot = Number(tenantData.monthlyRent ?? input.tenant.monthlyRent);

    const lockSnap = await tx.get(lockRef);
    const counterSnap = await tx.get(counterRef);

    const existingTotalValid = lockSnap.exists() ? Number(lockSnap.data().totalValidAmount ?? 0) : 0;
    const existingActiveIds: string[] =
      lockSnap.exists() && Array.isArray(lockSnap.data().activePaymentIds)
        ? (lockSnap.data().activePaymentIds as string[])
        : [];
    const periodExpectedRent = lockSnap.exists()
      ? Number(lockSnap.data().monthlyRentSnapshot ?? monthlyRentSnapshot)
      : monthlyRentSnapshot;

    // 3. Enforce duplicate-payment prevention unless explicitly authorized partial/additional workflow
    if (existingActiveIds.length > 0 && !input.allowAdditionalPayment) {
      throw new AppFirestoreError(
        'duplicate-payment',
        `A receipt (${String(lockSnap.data()?.latestReceiptNumber ?? '')}) already exists for ${tenantNameSnapshot} for this rent period. Confirm the additional/partial payment option to record another payment.`
      );
    }

    if (existingActiveIds.length > 0 && input.allowAdditionalPayment) {
      if (input.paymentType === 'full') {
        throw new AppFirestoreError(
          'duplicate-payment',
          'A full payment receipt already exists for this tenant and month. Use "Additional Payment" if recording an extra/balance installment.'
        );
      }
    }

    // 4. Determine payment type strictly based on amounts
    const newTotalValid = Math.round((existingTotalValid + amountReceived) * 100) / 100;
    let resolvedType = input.paymentType;
    if (existingActiveIds.length === 0) {
      resolvedType = amountReceived < periodExpectedRent ? 'partial' : 'full';
    } else {
      resolvedType = 'additional';
    }

    // 5. Increment sequential receipt counter for the rent year
    const prevCounter = counterSnap.exists() ? Number(counterSnap.data().lastNumber ?? 0) : 0;
    const nextNumber = prevCounter + 1;
    const receiptNumber = `${prefix}-${input.rentYear}-${String(nextNumber).padStart(3, '0')}`;

    const paymentDoc: Record<string, unknown> = {
      id: paymentRef.id,
      tenantId: input.tenant.id,
      tenantNameSnapshot,
      flatNumberSnapshot,
      whatsappNumberSnapshot,
      rentMonth: input.rentMonth,
      rentYear: input.rentYear,
      monthlyRentSnapshot: existingActiveIds.length > 0 ? periodExpectedRent : monthlyRentSnapshot,
      amountReceived,
      paymentDate: input.paymentDate,
      paymentMode: input.paymentMode,
      transactionReference: input.transactionReference.trim(),
      receiptNumber,
      paymentType: resolvedType,
      idempotencyKey: input.idempotencyKey,
      createdAt: nowTs,
      createdBy: uid,
      status: 'valid',
    };

    if (input.notes && input.notes.trim()) {
      paymentDoc.notes = input.notes.trim();
    }

    // 6. Write all atomic documents inside the same transaction
    if (counterSnap.exists()) {
      tx.update(counterRef, {
        lastNumber: nextNumber,
        updatedAt: nowTs,
      });
    } else {
      tx.set(counterRef, {
        year: input.rentYear,
        lastNumber: nextNumber,
        updatedAt: nowTs,
      });
    }

    tx.set(paymentRef, paymentDoc);

    tx.set(lockRef, {
      tenantId: input.tenant.id,
      rentMonth: input.rentMonth,
      rentYear: input.rentYear,
      activePaymentIds: [...existingActiveIds, paymentRef.id],
      totalValidAmount: newTotalValid,
      monthlyRentSnapshot: existingActiveIds.length > 0 ? periodExpectedRent : monthlyRentSnapshot,
      latestReceiptNumber: receiptNumber,
      updatedAt: nowTs,
    });

    tx.set(idempotencyRef, {
      paymentId: paymentRef.id,
      receiptNumber,
      createdAt: nowTs,
      createdBy: uid,
    });

    tx.set(auditRef, {
      action: 'payment.created',
      entityType: 'payment',
      entityId: paymentRef.id,
      summary: `Issued ${receiptNumber} for ${tenantNameSnapshot} (Flat ${flatNumberSnapshot}) — INR ${amountReceived} (${resolvedType}).`,
      createdAt: nowTs,
      createdBy: uid,
      metadata: {
        receiptNumber,
        amountReceived,
        rentMonth: input.rentMonth,
        rentYear: input.rentYear,
      },
    });

    return {
      payment: mapPayment(paymentRef.id, paymentDoc),
      recoveredFromIdempotency: false,
    };
  });

  return txOutcome;
}

/**
 * Auditable cancellation of a payment receipt. Never deletes or modifies financial snapshot fields.
 * Updates paymentLocks so the owner can issue a corrected replacement receipt if needed.
 */
export async function cancelPaymentReceipt(
  paymentId: string,
  reason: string,
  uid: string
): Promise<void> {
  assertOnlineForCriticalWrite('cancel a receipt');
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    throw new AppFirestoreError(
      'validation',
      'Please enter a clear cancellation reason (at least 3 characters) for the audit trail.'
    );
  }

  const db = requireDb();
  const paymentRef = doc(db, 'payments', paymentId);
  const auditRef = doc(collection(db, 'auditLogs'));
  const nowTs = Timestamp.now();

  await runTransaction(db, async (tx) => {
    const paySnap = await tx.get(paymentRef);
    if (!paySnap.exists()) {
      throw new AppFirestoreError('not-found', 'Payment record was not found.');
    }
    const data = paySnap.data();
    if (data.status === 'cancelled') {
      throw new AppFirestoreError('already-cancelled', 'This receipt has already been cancelled.');
    }

    const tenantId = String(data.tenantId ?? '');
    const rentYear = Number(data.rentYear ?? 0);
    const rentMonth = Number(data.rentMonth ?? 0);
    const amount = Number(data.amountReceived ?? 0);
    const receiptNumber = String(data.receiptNumber ?? '');
    const lockId = buildPaymentLockId(tenantId, rentYear, rentMonth);
    const lockRef = doc(db, 'paymentLocks', lockId);
    const lockSnap = await tx.get(lockRef);

    tx.update(paymentRef, {
      status: 'cancelled',
      cancellationReason: trimmedReason,
      cancelledAt: nowTs,
      cancelledBy: uid,
    });

    if (lockSnap.exists()) {
      const lockData = lockSnap.data();
      const currentIds: string[] = Array.isArray(lockData.activePaymentIds)
        ? (lockData.activePaymentIds as string[])
        : [];
      const nextIds = currentIds.filter((id) => id !== paymentId);
      const nextTotal = Math.max(
        0,
        Math.round((Number(lockData.totalValidAmount ?? 0) - amount) * 100) / 100
      );
      tx.update(lockRef, {
        activePaymentIds: nextIds,
        totalValidAmount: nextIds.length === 0 ? 0 : nextTotal,
        updatedAt: nowTs,
      });
    }

    tx.set(auditRef, {
      action: 'payment.cancelled',
      entityType: 'payment',
      entityId: paymentId,
      summary: `Cancelled receipt ${receiptNumber} (INR ${amount}). Reason: ${trimmedReason}`,
      createdAt: nowTs,
      createdBy: uid,
      metadata: {
        receiptNumber,
        amountReceived: amount,
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Backup & Restore Operations
// ---------------------------------------------------------------------------

export async function fetchCountersSnapshot(): Promise<ReceiptCounterSnapshot[]> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'counters'));
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        year: Number(data.year ?? d.id),
        lastNumber: Number(data.lastNumber ?? 0),
        updatedAt: toIsoString(data.updatedAt),
      };
    })
    .filter((c) => Number.isFinite(c.year) && c.lastNumber >= 0)
    .sort((a, b) => a.year - b.year);
}

/**
 * Restores a validated JSON backup into Firestore in safe batches.
 * - Never deletes existing payment history.
 * - Only raises receipt counters (never decreases them) to avoid future receipt collisions.
 * - Rebuilds flatOccupancy for active tenants and paymentLocks for valid payments.
 */
export async function restoreFromBackup(
  payload: BackupPayload,
  options: { restoreSettings: boolean; restoreTenants: boolean; restorePayments: boolean },
  uid: string
): Promise<{
  tenantsRestored: number;
  paymentsRestored: number;
  paymentsSkippedExisting: number;
  settingsRestored: boolean;
}> {
  assertOnlineForCriticalWrite('restore backup');
  const db = requireDb();

  let tenantsRestored = 0;
  let paymentsRestored = 0;
  let paymentsSkippedExisting = 0;
  let settingsRestored = false;

  // Read existing payments first so we never overwrite immutable existing records
  const existingPaymentsSnap = await getDocs(collection(db, 'payments'));
  const existingPaymentIds = new Set(existingPaymentsSnap.docs.map((d) => d.id));
  const existingReceiptNumbers = new Set(
    existingPaymentsSnap.docs.map((d) => String(d.data().receiptNumber ?? ''))
  );

  // Batch helper (Firestore max 500 ops per batch; keep safe at 400)
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  if (options.restoreSettings) {
    ops.push((batch) => {
      batch.set(doc(db, 'settings', 'property'), {
        propertyName: payload.settings.propertyName,
        totalFlats: payload.settings.totalFlats,
        flatNumbers: payload.settings.flatNumbers,
        collectionStartDay: payload.settings.collectionStartDay,
        collectionEndDay: payload.settings.collectionEndDay,
        receiptPrefix: payload.settings.receiptPrefix,
        authorisedSignatory: payload.settings.authorisedSignatory,
        address: payload.settings.address || '',
        updatedAt: Timestamp.now(),
        updatedBy: uid,
      });
    });
    settingsRestored = true;
  }

  if (options.restoreTenants) {
    const activeFlatsSeen = new Set<string>();
    for (const tenant of payload.tenants) {
      ops.push((batch) => {
        batch.set(doc(db, 'tenants', tenant.id), {
          id: tenant.id,
          name: tenant.name,
          flatNumber: tenant.flatNumber,
          monthlyRent: tenant.monthlyRent,
          whatsappNumber: tenant.whatsappNumber,
          status: tenant.status,
          movedOutAt: tenant.movedOutAt ? toTimestampOrNow(tenant.movedOutAt) : null,
          createdAt: toTimestampOrNow(tenant.createdAt),
          updatedAt: Timestamp.now(),
        });
      });
      if (tenant.status === 'active' && !activeFlatsSeen.has(tenant.flatNumber)) {
        activeFlatsSeen.add(tenant.flatNumber);
        ops.push((batch) => {
          batch.set(doc(db, 'flatOccupancy', tenant.flatNumber), {
            tenantId: tenant.id,
            flatNumber: tenant.flatNumber,
            updatedAt: Timestamp.now(),
          });
        });
      }
      tenantsRestored++;
    }
  }

  if (options.restorePayments) {
    const mergedValidPayments: Payment[] = existingPaymentsSnap.docs
      .map((d) => mapPayment(d.id, d.data()))
      .filter((p) => p.status === 'valid');

    const maxCounterByYear = new Map<number, number>();
    const existingCountersSnap = await getDocs(collection(db, 'counters'));
    for (const cd of existingCountersSnap.docs) {
      const y = Number(cd.data().year ?? cd.id);
      const n = Number(cd.data().lastNumber ?? 0);
      maxCounterByYear.set(y, Math.max(maxCounterByYear.get(y) ?? 0, n));
    }
    for (const c of payload.counters) {
      maxCounterByYear.set(c.year, Math.max(maxCounterByYear.get(c.year) ?? 0, c.lastNumber));
    }

    for (const payment of payload.payments) {
      if (existingPaymentIds.has(payment.id) || existingReceiptNumbers.has(payment.receiptNumber)) {
        paymentsSkippedExisting++;
        continue;
      }

      const paymentDoc: Record<string, unknown> = {
        id: payment.id,
        tenantId: payment.tenantId,
        tenantNameSnapshot: payment.tenantNameSnapshot,
        flatNumberSnapshot: payment.flatNumberSnapshot,
        whatsappNumberSnapshot: payment.whatsappNumberSnapshot || '',
        rentMonth: payment.rentMonth,
        rentYear: payment.rentYear,
        monthlyRentSnapshot: payment.monthlyRentSnapshot,
        amountReceived: payment.amountReceived,
        paymentDate: payment.paymentDate,
        paymentMode: payment.paymentMode,
        transactionReference: payment.transactionReference || '',
        receiptNumber: payment.receiptNumber,
        paymentType: payment.paymentType,
        idempotencyKey: payment.idempotencyKey || `restored-${payment.id}`,
        createdAt: toTimestampOrNow(payment.createdAt),
        createdBy: uid,
        status: payment.status,
      };
      if (payment.notes) paymentDoc.notes = payment.notes;
      if (payment.status === 'cancelled') {
        paymentDoc.cancellationReason = payment.cancellationReason || 'Restored cancelled receipt';
        paymentDoc.cancelledAt = toTimestampOrNow(payment.cancelledAt);
        paymentDoc.cancelledBy = payment.cancelledBy || uid;
      }

      ops.push((batch) => {
        batch.set(doc(db, 'payments', payment.id), paymentDoc);
      });

      if (payment.status === 'valid') {
        mergedValidPayments.push(payment);
      }

      // Track highest sequence parsed from receiptNumber
      const seqMatch = /-(\d+)$/.exec(payment.receiptNumber);
      if (seqMatch) {
        const parsedSeq = Number(seqMatch[1]);
        if (Number.isFinite(parsedSeq)) {
          maxCounterByYear.set(
            payment.rentYear,
            Math.max(maxCounterByYear.get(payment.rentYear) ?? 0, parsedSeq)
          );
        }
      }

      paymentsRestored++;
    }

    // Update counters (monotonic increase only)
    for (const [year, lastNumber] of maxCounterByYear.entries()) {
      if (lastNumber >= 1) {
        ops.push((batch) => {
          batch.set(doc(db, 'counters', String(year)), {
            year,
            lastNumber,
            updatedAt: Timestamp.now(),
          });
        });
      }
    }

    // Rebuild paymentLocks cleanly from merged valid payments
    const lockMap = new Map<
      string,
      {
        tenantId: string;
        rentMonth: number;
        rentYear: number;
        activePaymentIds: string[];
        totalValidAmount: number;
        monthlyRentSnapshot: number;
        latestReceiptNumber: string;
      }
    >();

    for (const p of mergedValidPayments) {
      const lockId = buildPaymentLockId(p.tenantId, p.rentYear, p.rentMonth);
      const existing = lockMap.get(lockId);
      if (existing) {
        existing.activePaymentIds.push(p.id);
        existing.totalValidAmount = Math.round((existing.totalValidAmount + p.amountReceived) * 100) / 100;
        existing.latestReceiptNumber = p.receiptNumber;
      } else {
        lockMap.set(lockId, {
          tenantId: p.tenantId,
          rentMonth: p.rentMonth,
          rentYear: p.rentYear,
          activePaymentIds: [p.id],
          totalValidAmount: p.amountReceived,
          monthlyRentSnapshot: p.monthlyRentSnapshot,
          latestReceiptNumber: p.receiptNumber,
        });
      }
    }

    for (const [lockId, lock] of lockMap.entries()) {
      ops.push((batch) => {
        batch.set(doc(db, 'paymentLocks', lockId), {
          ...lock,
          updatedAt: Timestamp.now(),
        });
      });
    }
  }

  ops.push((batch) => {
    batch.set(doc(collection(db, 'auditLogs')), {
      action: 'backup.restored',
      entityType: 'backup',
      entityId: `restore-${Date.now()}`,
      summary: `Restored backup: ${tenantsRestored} tenants, ${paymentsRestored} new payments (${paymentsSkippedExisting} existing preserved), settings ${settingsRestored ? 'updated' : 'skipped'}.`,
      createdAt: Timestamp.now(),
      createdBy: uid,
    });
  });

  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const apply of slice) apply(batch);
    await batch.commit();
  }

  return {
    tenantsRestored,
    paymentsRestored,
    paymentsSkippedExisting,
    settingsRestored,
  };
}
