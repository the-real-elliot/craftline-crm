import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getFirebaseApp, getFirebaseConfigStatus } from './config';
import { AppError } from '@/lib/utils/errors';

let cachedDb: Firestore | null = null;
let emulatorConnected = false;

/** Collection name constants for type safety */
export const COLLECTIONS = {
  USERS: 'users',
  ORGANIZATIONS: 'organizations',
  ORGANIZATION_MEMBERS: 'organizationMembers',
  WORKSPACES: 'workspaces',
  WORKSPACE_MEMBERS: 'workspaceMembers',
  INVITATIONS: 'invitations',
  WORKSPACE_MODULES: 'workspaceModules',
  NOTIFICATIONS: 'notifications',
  ACTIVITY_LOGS: 'activityLogs',
  USER_PREFERENCES: 'userPreferences',
  CRM_CONTACTS: 'crmContacts',
  CRM_ACCOUNTS: 'crmAccounts',
  CRM_LEADS: 'crmLeads',
  CRM_DEALS: 'crmDeals',
  CRM_TASKS: 'crmTasks',
  CRM_INTERACTIONS: 'crmInteractions',
  CRM_ACTIVITIES: 'crmActivities',
  CRM_MEETINGS: 'crmMeetings',
  CRM_TICKETS: 'crmTickets',
  CRM_PIPELINES: 'crmPipelines',
  CRM_SETTINGS: 'crmSettings',
  WEBSTUDIO_PROJECTS: 'webstudioProjects',
  WEBSTUDIO_VERSIONS: 'webstudioVersions',
  WEBSTUDIO_ASSETS: 'webstudioAssets',
  WEBSTUDIO_DOMAINS: 'webstudioDomains',
  WEBSTUDIO_DOMAIN_VERIFICATIONS: 'webstudioDomainVerifications',
  WEBSTUDIO_SITE_PUBLICATIONS: 'webstudioSitePublications',
  ANALYTICS_EVENTS: 'analyticsEvents',
  ANALYTICS_DAILY: 'analyticsDaily',
  ANALYTICS_HOURLY: 'analyticsHourly',
  API_KEYS: 'apiKeys',
  API_LOGS: 'apiLogs',
  API_RATE_LIMITS: 'apiRateLimits',
  BACKEND_ENDPOINTS: 'backendEndpoints',
  BACKEND_CONFIGS: 'backendConfigs',
  BACKEND_DIAGNOSTICS: 'backendDiagnostics',
  FINANCE_SETTINGS: 'financeSettings',
  CHART_OF_ACCOUNTS: 'chartOfAccounts',
  JOURNAL_ENTRIES: 'journalEntries',
  FINANCE_INVOICES: 'financeInvoices',
  FINANCE_CREDIT_NOTES: 'financeCreditNotes',
  FINANCE_EXPENSES: 'financeExpenses',
  FINANCE_PAYMENTS: 'financePayments',
  FINANCE_AUDIT_LOGS: 'financeAuditLogs',
  ERP_CATALOG_ITEMS: 'erpCatalogItems',
  ERP_ORDERS: 'erpOrders',
  PORTAL_SETTINGS: 'portalSettings',
  PORTAL_USERS: 'portalUsers',
  PORTAL_INVITATIONS: 'portalInvitations',
  PORTAL_QUOTATIONS: 'portalQuotations',
  PORTAL_PURCHASE_ORDERS: 'portalPurchaseOrders',
  PORTAL_CONVERSATIONS: 'portalConversations',
  PORTAL_MESSAGES: 'portalMessages',
  PORTAL_DOCUMENTS: 'portalDocuments',
  PORTAL_ACTIVITY: 'portalActivity',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];

/**
 * Returns the singleton Cloud Firestore instance, or null if Firebase is not configured.
 */
export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb;

  const app = getFirebaseApp();
  if (!app) return null;

  cachedDb = getFirestore(app);

  if (
    !emulatorConnected &&
    typeof window !== 'undefined' &&
    getFirebaseConfigStatus().useEmulators &&
    window.location.hostname === 'localhost'
  ) {
    connectFirestoreEmulator(cachedDb, '127.0.0.1', 8080);
    emulatorConnected = true;
  }

  return cachedDb;
}

/**
 * Returns the Cloud Firestore instance or throws a clear AppError if unconfigured.
 */
export function requireFirebaseDb(): Firestore {
  const dbInstance = getFirebaseDb();
  if (!dbInstance) {
    throw new AppError(
      'Cloud Firestore is not configured. Check your .env.local settings.',
      'firebase/not-configured',
      500
    );
  }
  return dbInstance;
}
