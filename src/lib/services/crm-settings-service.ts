import { doc, getDoc, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import { DEFAULT_CRM_SETTINGS, type CrmSettings } from '@/lib/types/crm';
import { validateCrmSettingsInput } from '@/lib/utils/crm-validation';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

export async function getCrmSettings(workspaceId: string, organizationId: string = ''): Promise<CrmSettings> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.CRM_SETTINGS, workspaceId));
  if (!snap.exists()) {
    return {
      workspaceId,
      organizationId,
      ...DEFAULT_CRM_SETTINGS,
      updatedBy: '',
      updatedAt: new Date(),
    };
  }
  const data = snap.data();
  const sla = (data.slaHours ?? {}) as Record<string, unknown>;

  return {
    workspaceId,
    organizationId: String(data.organizationId ?? organizationId),
    currency:
      data.currency === 'EUR' ||
      data.currency === 'GBP' ||
      data.currency === 'INR' ||
      data.currency === 'CAD' ||
      data.currency === 'AUD'
        ? data.currency
        : 'USD',
    fiscalYearStartMonth:
      typeof data.fiscalYearStartMonth === 'number' ? data.fiscalYearStartMonth : 1,
    defaultDealCloseDays:
      typeof data.defaultDealCloseDays === 'number' ? data.defaultDealCloseDays : 30,
    autoScoreLeads: data.autoScoreLeads !== false,
    slaHours: {
      urgent: typeof sla.urgent === 'number' ? sla.urgent : DEFAULT_CRM_SETTINGS.slaHours.urgent,
      high: typeof sla.high === 'number' ? sla.high : DEFAULT_CRM_SETTINGS.slaHours.high,
      medium: typeof sla.medium === 'number' ? sla.medium : DEFAULT_CRM_SETTINGS.slaHours.medium,
      low: typeof sla.low === 'number' ? sla.low : DEFAULT_CRM_SETTINGS.slaHours.low,
    },
    customLeadSources: Array.isArray(data.customLeadSources)
      ? data.customLeadSources.map(String)
      : DEFAULT_CRM_SETTINGS.customLeadSources,
    customIndustries: Array.isArray(data.customIndustries)
      ? data.customIndustries.map(String)
      : DEFAULT_CRM_SETTINGS.customIndustries,
    customTicketCategories: Array.isArray(data.customTicketCategories)
      ? data.customTicketCategories.map(String)
      : DEFAULT_CRM_SETTINGS.customTicketCategories,
    customTags: Array.isArray(data.customTags)
      ? data.customTags.map(String)
      : DEFAULT_CRM_SETTINGS.customTags,
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function saveCrmSettings(
  workspaceId: string,
  organizationId: string,
  actorId: string,
  settings: Omit<CrmSettings, 'workspaceId' | 'organizationId' | 'updatedBy' | 'updatedAt'>
): Promise<CrmSettings> {
  const check = validateCrmSettingsInput({
    fiscalYearStartMonth: settings.fiscalYearStartMonth,
    defaultDealCloseDays: settings.defaultDealCloseDays,
    slaHours: settings.slaHours,
  });
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid CRM settings.', 'crm/invalid-settings', 400);
  }

  const db = requireFirebaseDb();
  const payload = {
    workspaceId,
    organizationId,
    currency: settings.currency,
    fiscalYearStartMonth: settings.fiscalYearStartMonth,
    defaultDealCloseDays: settings.defaultDealCloseDays,
    autoScoreLeads: settings.autoScoreLeads,
    slaHours: settings.slaHours,
    customLeadSources: settings.customLeadSources.map((s) => s.trim()).filter(Boolean),
    customIndustries: settings.customIndustries.map((s) => s.trim()).filter(Boolean),
    customTicketCategories: settings.customTicketCategories.map((s) => s.trim()).filter(Boolean),
    customTags: settings.customTags.map((s) => s.trim()).filter(Boolean),
    updatedBy: actorId,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, COLLECTIONS.CRM_SETTINGS, workspaceId), payload, { merge: true });

  return {
    ...payload,
    updatedAt: new Date(),
  };
}
