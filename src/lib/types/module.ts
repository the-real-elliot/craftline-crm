export type ModuleStatus = 'available' | 'coming_soon' | 'unavailable';

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: ModuleStatus;
  category: string;
  dependencies: string[];
  requiredRole: 'owner' | 'admin';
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
