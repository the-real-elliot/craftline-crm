export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  VERIFY_EMAIL: '/verify-email',
  ONBOARDING: '/onboarding',
  DASHBOARD: '/dashboard',
  MODULES: '/modules',
  NOTIFICATIONS: '/notifications',
  ANALYTICS: {
    ROOT: '/analytics',
  },
  API_MANAGEMENT: {
    ROOT: '/api-management',
  },
  BACKEND: {
    ROOT: '/backend',
  },
  HOSTING: {
    ROOT: '/hosting',
  },
  FINANCE: {
    ROOT: '/finance',
  },
  PORTALS: {
    ROOT: '/portals',
    EXTERNAL: '/portal',
    EXTERNAL_LOGIN: '/portal/login',
  },
  WEBSTUDIO: {
    ROOT: '/webstudio',
    DOMAINS: '/webstudio/domains',
    SITE: '/site',
  },
  CRM: {
    ROOT: '/crm',
    CONTACTS: '/crm/contacts',
    ACCOUNTS: '/crm/accounts',
    LEADS: '/crm/leads',
    PIPELINE: '/crm/pipeline',
    DEALS: '/crm/deals',
    TASKS: '/crm/tasks',
    CALENDAR: '/crm/calendar',
    SUPPORT: '/crm/support',
    ACTIVITIES: '/crm/activities',
    REPORTS: '/crm/reports',
    TEAM: '/crm/team',
    SETTINGS: '/crm/settings',
  },
  SETTINGS: {
    ROOT: '/settings',
    PROFILE: '/settings/profile',
    ORGANIZATION: '/settings/organization',
    WORKSPACE: '/settings/workspace',
    TEAM: '/settings/team',
    SECURITY: '/settings/security',
    APPEARANCE: '/settings/appearance',
    NOTIFICATIONS: '/settings/notifications',
  },
} as const;

export const AUTH_ROUTES = [
  ROUTES.LOGIN,
  ROUTES.REGISTER,
  ROUTES.FORGOT_PASSWORD,
  ROUTES.VERIFY_EMAIL,
] as const;

export const PUBLIC_ROUTES = [ROUTES.HOME, ...AUTH_ROUTES] as const;
