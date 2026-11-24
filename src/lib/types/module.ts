export type ModuleStatus = 'available' | 'coming_soon' | 'unavailable';

export interface ModuleNavItem {
  label: string;
  href: string;
}

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: ModuleStatus;
  category: string;
  dependencies: string[];
  requiredRole: 'owner' | 'admin';
  baseHref?: string;
  navItems?: ModuleNavItem[];
}

export interface WorkspaceModule {
  id: string;
  workspaceId: string;
  organizationId: string;
  moduleId: string;
  activatedBy: string;
  activatedAt: Date;
  config: Record<string, unknown>;
  isActive: boolean;
}
