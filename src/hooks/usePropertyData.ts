import { useEffect, useState } from 'react';
import {
  formatFirebaseErrorMessage,
  subscribeAuditLogs,
  subscribePayments,
  subscribeSettings,
  subscribeTenants,
} from '../services/firestoreService';
import { DEFAULT_SETTINGS, type AuditLog, type Payment, type PropertySettings, type Tenant } from '../types';

export interface PropertyDataState {
  settings: PropertySettings;
  tenants: Tenant[];
  payments: Payment[];
  auditLogs: AuditLog[];
  loading: boolean;
  error: string | null;
  retryKey: number;
  retry: () => void;
}

export function usePropertyData(enabled: boolean): PropertyDataState {
  const [settings, setSettings] = useState<PropertySettings>(DEFAULT_SETTINGS);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const ready = { settings: false, tenants: false, payments: false };

    const markReady = (key: keyof typeof ready) => {
      ready[key] = true;
      if (ready.settings && ready.tenants && ready.payments) {
        setLoading(false);
      }
    };

    const handleErr = (err: unknown) => {
      setError(formatFirebaseErrorMessage(err));
      setLoading(false);
    };

    const unsubSettings = subscribeSettings((data) => {
      setSettings(data);
      markReady('settings');
    }, handleErr);

    const unsubTenants = subscribeTenants((data) => {
      setTenants(data);
      markReady('tenants');
    }, handleErr);

    const unsubPayments = subscribePayments((data) => {
      setPayments(data);
      markReady('payments');
    }, handleErr);

    const unsubAudit = subscribeAuditLogs(
      (data) => setAuditLogs(data),
      () => {
        // Audit logs failure shouldn't block core dashboard usage
      }
    );

    return () => {
      unsubSettings();
      unsubTenants();
      unsubPayments();
      unsubAudit();
    };
  }, [enabled, retryKey]);

  return {
    settings,
    tenants,
    payments,
    auditLogs,
    loading,
    error,
    retryKey,
    retry: () => setRetryKey((k) => k + 1),
  };
}
