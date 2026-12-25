import type {
  AuditLog,
  BackupPayload,
  Payment,
  PropertySettings,
  ReceiptCounterSnapshot,
  Tenant,
} from '../types';
import { formatRentPeriod, getCurrentIstDateParts } from './dateUtils';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function exportTenantsCsv(tenants: Tenant[]): string {
  const headers = [
    'Tenant ID',
    'Tenant Name',
    'Flat Number',
    'Monthly Rent (INR)',
    'WhatsApp Number',
    'Status',
    'Moved Out At (IST)',
    'Created At',
    'Updated At',
  ];
  const rows = tenants.map((t) => [
    t.id,
    t.name,
    t.flatNumber,
    t.monthlyRent,
    t.whatsappNumber,
    t.status,
    t.movedOutAt ?? '',
    t.createdAt,
    t.updatedAt,
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const fileName = `chennakeshava-nilaya_tenants_${getCurrentIstDateParts().isoDate}.csv`;
  triggerFileDownload(csv, fileName, 'text/csv;charset=utf-8');
  return fileName;
}

export function exportPaymentsCsv(payments: Payment[]): string {
  const headers = [
    'Payment ID',
    'Receipt Number',
    'Status',
    'Tenant ID',
    'Tenant Name Snapshot',
    'Flat Number Snapshot',
    'WhatsApp Number Snapshot',
    'Rent Period',
    'Rent Month',
    'Rent Year',
    'Monthly Rent Snapshot (INR)',
    'Amount Received (INR)',
    'Payment Date',
    'Payment Mode',
    'Transaction Reference',
    'Payment Type',
    'Notes',
    'Cancellation Reason',
    'Cancelled At',
    'Created At',
    'Created By',
  ];
  const rows = payments.map((p) => [
    p.id,
    p.receiptNumber,
    p.status,
    p.tenantId,
    p.tenantNameSnapshot,
    p.flatNumberSnapshot,
    p.whatsappNumberSnapshot ?? '',
    formatRentPeriod(p.rentMonth, p.rentYear),
    p.rentMonth,
    p.rentYear,
    p.monthlyRentSnapshot,
    p.amountReceived,
    p.paymentDate,
    p.paymentMode,
    p.transactionReference,
    p.paymentType,
    p.notes ?? '',
    p.cancellationReason ?? '',
    p.cancelledAt ?? '',
    p.createdAt,
    p.createdBy,
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const fileName = `chennakeshava-nilaya_payments_${getCurrentIstDateParts().isoDate}.csv`;
  triggerFileDownload(csv, fileName, 'text/csv;charset=utf-8');
  return fileName;
}

export function exportFullBackupJson(params: {
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  counters: ReceiptCounterSnapshot[];
  auditLogs: AuditLog[];
  exportedBy: string;
}): string {
  const payload: BackupPayload = {
    schemaVersion: 1,
    appName: 'Chennakeshava Nilaya – Rent Receipt Manager',
    timezone: 'Asia/Kolkata',
    exportedAt: new Date().toISOString(),
    exportedBy: params.exportedBy,
    settings: params.settings,
    tenants: params.tenants,
    payments: params.payments,
    counters: params.counters,
    auditLogs: params.auditLogs,
  };
  const json = JSON.stringify(payload, null, 2);
  const fileName = `chennakeshava-nilaya_backup_${getCurrentIstDateParts().isoDate}.json`;
  triggerFileDownload(json, fileName, 'application/json;charset=utf-8');
  return fileName;
}

export interface BackupValidationResult {
  valid: boolean;
  payload: BackupPayload | null;
  errors: string[];
  warnings: string[];
  summary: {
    tenantCount: number;
    activeTenantCount: number;
    paymentCount: number;
    validPaymentCount: number;
    cancelledPaymentCount: number;
    counterCount: number;
    exportedAt: string;
  } | null;
}

export function validateBackupJson(rawText: string): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      payload: null,
      errors: ['The selected file is not valid JSON.'],
      warnings: [],
      summary: null,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      payload: null,
      errors: ['Invalid backup format: root value must be a JSON object.'],
      warnings: [],
      summary: null,
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion (${String(obj.schemaVersion)}). Expected 1.`);
  }

  const settings = obj.settings as Partial<PropertySettings> | undefined;
  if (!settings || typeof settings !== 'object') {
    errors.push('Missing "settings" object.');
  } else {
    if (!Array.isArray(settings.flatNumbers) || settings.flatNumbers.length === 0) {
      errors.push('settings.flatNumbers must be a non-empty array of flat numbers.');
    }
    if (typeof settings.totalFlats !== 'number' || settings.totalFlats < 1) {
      errors.push('settings.totalFlats must be a positive number.');
    } else if (Array.isArray(settings.flatNumbers) && settings.flatNumbers.length !== settings.totalFlats) {
      errors.push(
        `settings.totalFlats (${settings.totalFlats}) does not match flatNumbers length (${settings.flatNumbers.length}).`
      );
    }
  }

  if (!Array.isArray(obj.tenants)) {
    errors.push('Missing or invalid "tenants" array.');
  }
  if (!Array.isArray(obj.payments)) {
    errors.push('Missing or invalid "payments" array.');
  }

  const tenants = Array.isArray(obj.tenants) ? (obj.tenants as Tenant[]) : [];
  const payments = Array.isArray(obj.payments) ? (obj.payments as Payment[]) : [];
  const counters = Array.isArray(obj.counters) ? (obj.counters as ReceiptCounterSnapshot[]) : [];
  const auditLogs = Array.isArray(obj.auditLogs) ? (obj.auditLogs as AuditLog[]) : [];

  const activeFlats = new Map<string, string>();
  const tenantIds = new Set<string>();
  tenants.forEach((t, idx) => {
    if (!t || typeof t !== 'object') {
      errors.push(`Tenant #${idx + 1} is invalid.`);
      return;
    }
    if (!t.id || typeof t.id !== 'string') errors.push(`Tenant #${idx + 1} is missing a valid id.`);
    if (tenantIds.has(t.id)) errors.push(`Duplicate tenant id "${t.id}".`);
    tenantIds.add(t.id);
    if (!t.name || typeof t.name !== 'string') errors.push(`Tenant #${idx + 1} is missing a name.`);
    if (!t.flatNumber || typeof t.flatNumber !== 'string') {
      errors.push(`Tenant #${idx + 1} is missing a flatNumber.`);
    }
    if (typeof t.monthlyRent !== 'number' || t.monthlyRent <= 0) {
      errors.push(`Tenant "${t.name || idx + 1}" has an invalid monthlyRent.`);
    }
    if (!t.whatsappNumber || !/^\+[1-9]\d{7,14}$/.test(t.whatsappNumber)) {
      errors.push(
        `Tenant "${t.name || idx + 1}" is missing a valid E.164 whatsappNumber (e.g. +919876543210).`
      );
    }
    if (t.status !== 'active' && t.status !== 'inactive') {
      errors.push(`Tenant "${t.name || idx + 1}" has an invalid status.`);
    }
    if (t.status === 'active') {
      const existing = activeFlats.get(t.flatNumber);
      if (existing) {
        warnings.push(
          `Multiple active tenants share Flat ${t.flatNumber} (${existing} and ${t.name}). Only the first active occupancy lock will be written.`
        );
      } else {
        activeFlats.set(t.flatNumber, t.name);
      }
    }
  });

  const receiptNumbers = new Set<string>();
  const paymentIds = new Set<string>();
  payments.forEach((p, idx) => {
    if (!p || typeof p !== 'object') {
      errors.push(`Payment #${idx + 1} is invalid.`);
      return;
    }
    if (!p.id || typeof p.id !== 'string') errors.push(`Payment #${idx + 1} is missing an id.`);
    if (paymentIds.has(p.id)) errors.push(`Duplicate payment id "${p.id}".`);
    paymentIds.add(p.id);
    if (!p.receiptNumber || typeof p.receiptNumber !== 'string') {
      errors.push(`Payment #${idx + 1} is missing a receiptNumber.`);
    } else if (receiptNumbers.has(p.receiptNumber)) {
      errors.push(`Duplicate receipt number "${p.receiptNumber}" inside backup file.`);
    } else {
      receiptNumbers.add(p.receiptNumber);
    }
    if (typeof p.amountReceived !== 'number' || p.amountReceived <= 0) {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid amountReceived.`);
    }
    if (typeof p.rentMonth !== 'number' || p.rentMonth < 1 || p.rentMonth > 12) {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid rentMonth.`);
    }
    if (typeof p.rentYear !== 'number' || p.rentYear < 2000 || p.rentYear > 2100) {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid rentYear.`);
    }
    if (!p.paymentDate || !/^\d{4}-\d{2}-\d{2}$/.test(p.paymentDate)) {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid paymentDate.`);
    }
    if (p.paymentMode !== 'Cash' && p.paymentMode !== 'UPI' && p.paymentMode !== 'Bank Transfer') {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid paymentMode.`);
    }
    if (p.status !== 'valid' && p.status !== 'cancelled') {
      errors.push(`Payment "${p.receiptNumber || idx + 1}" has an invalid status.`);
    }
  });

  if (counters.length === 0 && payments.length > 0) {
    warnings.push('No receipt counters found in backup; counters will be recalculated from receipt numbers.');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      payload: null,
      errors,
      warnings,
      summary: null,
    };
  }

  const validPaymentCount = payments.filter((p) => p.status === 'valid').length;
  const cancelledPaymentCount = payments.filter((p) => p.status === 'cancelled').length;
  const activeTenantCount = tenants.filter((t) => t.status === 'active').length;

  const payload: BackupPayload = {
    schemaVersion: 1,
    appName: 'Chennakeshava Nilaya – Rent Receipt Manager',
    timezone: 'Asia/Kolkata',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    exportedBy: typeof obj.exportedBy === 'string' ? obj.exportedBy : '',
    settings: settings as PropertySettings,
    tenants,
    payments,
    counters,
    auditLogs,
  };

  return {
    valid: true,
    payload,
    errors: [],
    warnings,
    summary: {
      tenantCount: tenants.length,
      activeTenantCount,
      paymentCount: payments.length,
      validPaymentCount,
      cancelledPaymentCount,
      counterCount: counters.length,
      exportedAt: payload.exportedAt,
    },
  };
}
