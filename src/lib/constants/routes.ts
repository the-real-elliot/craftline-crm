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
