import { getFirestore } from 'firebase/firestore';
import { app } from './config';

export const db = getFirestore(app);

/** Collection name constants for type safety */
export const COLLECTIONS = {
  USERS: 'users',
  ORGANIZATIONS: 'organizations',
  WORKSPACES: 'workspaces',
  WORKSPACE_MEMBERS: 'workspaceMembers',
  INVITATIONS: 'invitations',
  WORKSPACE_MODULES: 'workspaceModules',
  NOTIFICATIONS: 'notifications',
  ACTIVITY_LOGS: 'activityLogs',
  USER_PREFERENCES: 'userPreferences',
} as const;
