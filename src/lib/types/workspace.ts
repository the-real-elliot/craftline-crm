export interface Workspace {
  id: string;
  organizationId: string;
  organizationName?: string;
  organizationBusinessType?: string;
  name: string;
  slug: string;
  description: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateWorkspaceInput {
  organizationId: string;
  organizationName?: string;
  organizationBusinessType?: string;
  name: string;
  description: string;
}
