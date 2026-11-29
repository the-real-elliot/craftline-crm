export type ExternalPortalRole = 'client' | 'vendor';

export type PortalThreadStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_for_response'
  | 'resolved'
  | 'closed';

export interface PortalSettings {
  id: string; // workspaceId
  organizationId: string;
  workspaceId: string;
  portalName: string;
  welcomeMessage: string;
  brandPrimaryColor: string;
  logoDataOrUrl: string;
  portalSlug: string;
  features: {
    invoices: boolean;
    quotations: boolean;
    orders: boolean;
    purchaseOrders: boolean;
    documents: boolean;
    supportMessages: boolean;
  };
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    audience: 'all' | 'client' | 'vendor';
    publishedAt: string;
  }>;
  updatedBy: string;
  updatedAt: Date;
}

export interface PortalUserRecord {
  id: string; // `${workspaceId}_${userId}`
  userId: string;
  organizationId: string;
  workspaceId: string;
  role: ExternalPortalRole;
  email: string;
  displayName: string;
  companyName: string;
  phone: string;
  address: string;
  gstin: string;
  linkedEntityId: string; // e.g. crmContact/Account ID for clients, or vendor ID
  status: 'active' | 'suspended';
  invitationId: string | null;
  lastLoginAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PortalInvitation {
  id: string;
  organizationId: string;
  workspaceId: string;
  portalName: string;
  email: string;
  displayName: string;
  companyName: string;
  role: ExternalPortalRole;
  linkedEntityId: string;
  tokenHash: string;
  inviteTokenPreview: string; // First 8 chars only
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  emailDeliveryStatus: 'manual_link' | 'worker_sent' | 'failed';
  invitedBy: string;
  acceptedBy: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PortalQuotation {
  id: string;
  organizationId: string;
  workspaceId: string;
  quoteNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  validUntil: string;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  notes: string;
  clientDecisionNote: string;
  decidedAt: Date | null;
  convertedInvoiceId: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PortalPurchaseOrder {
  id: string;
  organizationId: string;
  workspaceId: string;
  poNumber: string;
  vendorId: string;
  vendorName: string;
  vendorEmail: string;
  expectedDeliveryDate: string;
  status: 'issued' | 'accepted' | 'rejected' | 'in_transit' | 'delivered' | 'billed';
  lineItems: Array<{
    description: string;
    quantity: number;
    unitCost: number;
    gstRate: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  deliveryTrackingNote: string;
  vendorInvoiceRef: string;
  vendorDecisionNote: string;
  updatedByRole: 'staff' | 'vendor';
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PortalConversation {
  id: string;
  organizationId: string;
  workspaceId: string;
  portalUserId: string; // uid of external user or linkedEntityId
  participantEntityId: string;
  participantRole: ExternalPortalRole;
  participantName: string;
  participantEmail: string;
  subject: string;
  status: PortalThreadStatus;
  unreadByStaff: boolean;
  unreadByExternal: boolean;
  lastMessagePreview: string;
  lastMessageAt: Date;
  createdAt: Date;
}

export interface PortalMessage {
  id: string;
  threadId: string;
  organizationId: string;
  workspaceId: string;
  senderId: string;
  senderRole: 'staff' | ExternalPortalRole;
  senderName: string;
  body: string;
  attachmentName: string;
  attachmentDataOrUrl: string;
  createdAt: Date;
}

export type PortalDocumentCategory =
  | 'invoice'
  | 'contract'
  | 'tax'
  | 'gst'
  | 'registration'
  | 'deliverable'
  | 'other';

export interface PortalDocument {
  id: string;
  organizationId: string;
  workspaceId: string;
  title: string;
  category: PortalDocumentCategory;
  targetRole: 'all_portal' | ExternalPortalRole;
  assignedUserId: string; // Optional specific UID or ''
  assignedEntityId: string; // Linked client/vendor ID for tenant isolation
  uploadedBy: string;
  uploadedByRole: 'staff' | ExternalPortalRole;
  mimeType: string;
  sizeBytes: number;
  fileDataOrUrl: string; // Spark-safe <=480 KB base64 or safe URL; never open public storage bucket
  expiresAt: Date | null;
  downloadCount: number;
  history: Array<{
    action: 'uploaded' | 'downloaded';
    actorId: string;
    actorRole: 'staff' | ExternalPortalRole;
    at: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface PortalActivityEntry {
  id: string;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  actorRole: 'staff' | ExternalPortalRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  timestamp: Date;
}
