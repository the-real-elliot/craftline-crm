'use client';

import { useState } from 'react';

const PORTAL_FUTURE_STR = (days: number) =>
  new Date(new Date().getTime() + days * 86_400_000).toISOString().slice(0, 10);
import { Copy, Plus, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import { readFileAsSparkDataUrl } from '@/components/finance/FinanceShared';
import {
  createPortalConversation,
  createPortalInvitation,
  createPortalPurchaseOrder,
  createPortalQuotation,
  uploadPortalDocument,
} from '@/lib/services/portals-service';
import type { CrmContact } from '@/lib/types/crm';
import type {
  ExternalPortalRole,
  PortalDocumentCategory,
  PortalUserRecord,
} from '@/lib/types/portals';

export function InvitePortalUserDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  portalName,
  actorId,
  contacts,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  portalName: string;
  actorId: string;
  contacts: CrmContact[];
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [role, setRole] = useState<ExternalPortalRole>('client');
  const [linkedEntityId, setLinkedEntityId] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSelectContact = (cId: string) => {
    setLinkedEntityId(cId);
    const match = contacts.find((c) => c.id === cId);
    if (match) {
      setDisplayName(match.fullName);
      setEmail(match.email);
      setCompanyName(match.company || match.accountName || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://craftline.site';
      const res = await createPortalInvitation({
        organizationId,
        workspaceId,
        portalName,
        email,
        displayName,
        companyName,
        role,
        linkedEntityId,
        baseUrl: origin,
        actorId,
      });
      setGeneratedUrl(res.inviteUrl);
      addToast('success', 'Portal invitation generated (token hashed with SHA-256).');
      await onCreated();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create portal invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Invite External Client or Vendor"
      description="Token is shown once and stored as a SHA-256 digest in Firestore. Spark mode generates manual invite links."
      maxWidth="md"
    >
      {generatedUrl ? (
        <div className="space-y-4">
          <div className="rounded-[var(--cl-radius-md)] border border-cl-success/40 bg-cl-success-10/40 p-3 text-xs space-y-2">
            <p className="font-semibold text-cl-text-primary">
              One-Time External Invite Link Ready (manual_link mode)
            </p>
            <p className="text-cl-text-secondary">
              Craftline Spark mode does not send outbound email automatically. Share this URL directly
              with <strong>{email}</strong>:
            </p>
            <div className="font-mono text-[11px] bg-cl-surface p-2 rounded border border-cl-border break-all">
              {generatedUrl}
            </div>
            <Button
              size="sm"
              variant="outline"
              icon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => {
                void navigator.clipboard.writeText(generatedUrl);
                addToast('success', 'Invite URL copied.');
              }}
            >
              Copy Invite URL
            </Button>
          </div>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Portal Role"
              value={role}
              onChange={(e) => setRole(e.target.value as ExternalPortalRole)}
              options={[
                { value: 'client', label: 'Client (Customer Portal)' },
                { value: 'vendor', label: 'Vendor (Supplier Portal)' },
              ]}
            />
            <Select
              label="Link CRM Contact (Optional)"
              value={linkedEntityId}
              onChange={(e) => handleSelectContact(e.target.value)}
              options={[
                { value: '', label: 'Independent / Manual ID' },
                ...contacts.map((c) => ({ value: c.id, label: `${c.fullName} (${c.email})` })),
              ]}
            />
          </div>
          <Input
            label="Invited Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
            <Input
              label="Company / Vendor Name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Generate Invite Link
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function CreateQuotationDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  portalClients,
  contacts,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  portalClients: PortalUserRecord[];
  contacts: CrmContact[];
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [customerId, setCustomerId] = useState(portalClients[0]?.linkedEntityId ?? '');
  const [customerName, setCustomerName] = useState(portalClients[0]?.displayName ?? '');
  const [customerEmail, setCustomerEmail] = useState(portalClients[0]?.email ?? '');
  const [validUntil, setValidUntil] = useState(PORTAL_FUTURE_STR(14));
  const [items, setItems] = useState([{ description: '', quantity: '1', unitPrice: '5000', gstRate: '18' }]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSelectClient = (id: string) => {
    setCustomerId(id);
    const p = portalClients.find((u) => u.linkedEntityId === id);
    if (p) {
      setCustomerName(p.companyName || p.displayName);
      setCustomerEmail(p.email);
      return;
    }
    const c = contacts.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.fullName);
      setCustomerEmail(c.email);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createPortalQuotation({
        organizationId,
        workspaceId,
        customerId,
        customerName,
        customerEmail,
        validUntil,
        lineItems: items.map((l) => ({
          description: l.description || 'Proposal Item',
          quantity: Number(l.quantity) || 1,
          unitPrice: Number(l.unitPrice) || 0,
          gstRate: Number(l.gstRate) || 0,
        })),
        notes,
        actorId,
      });
      addToast('success', 'Quotation sent to client portal.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create quotation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Create Client Quotation" maxWidth="md">
      <form onSubmit={handleSubmit} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Select Client"
            value={customerId}
            onChange={(e) => handleSelectClient(e.target.value)}
            options={[
              { value: '', label: 'Custom / Manual Client' },
              ...portalClients.map((u) => ({
                value: u.linkedEntityId,
                label: `Portal Client: ${u.displayName} (${u.email})`,
              })),
              ...contacts.map((c) => ({
                value: c.id,
                label: `CRM Contact: ${c.fullName}`,
              })),
            ]}
          />
          <Input label="Valid Until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Client Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
          <Input label="Client Email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} required />
        </div>
        <div className="space-y-2 border-y border-cl-border py-3">
          {items.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-5">
                <Input
                  label={idx === 0 ? 'Item / Deliverable' : undefined}
                  value={l.description}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                  }
                  required
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Qty' : undefined}
                  type="number"
                  value={l.quantity}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Rate' : undefined}
                  type="number"
                  value={l.unitPrice}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)))
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'GST%' : undefined}
                  type="number"
                  value={l.gstRate}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, gstRate: e.target.value } : r)))
                  }
                />
              </div>
              <div className="col-span-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={items.length <= 1}
                  onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-3.5 w-3.5 text-cl-error" />
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setItems((p) => [...p, { description: '', quantity: '1', unitPrice: '0', gstRate: '18' }])}
          >
            Add Line
          </Button>
        </div>
        <Textarea label="Scope & Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Publish Quotation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CreatePurchaseOrderDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  portalVendors,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  portalVendors: PortalUserRecord[];
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [vendorId, setVendorId] = useState(portalVendors[0]?.linkedEntityId ?? '');
  const [vendorName, setVendorName] = useState(portalVendors[0]?.displayName ?? '');
  const [vendorEmail, setVendorEmail] = useState(portalVendors[0]?.email ?? '');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(PORTAL_FUTURE_STR(10));
  const [items, setItems] = useState([{ description: '', quantity: '1', unitCost: '2500', gstRate: '18' }]);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectVendor = (id: string) => {
    setVendorId(id);
    const v = portalVendors.find((u) => u.linkedEntityId === id);
    if (v) {
      setVendorName(v.companyName || v.displayName);
      setVendorEmail(v.email);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createPortalPurchaseOrder({
        organizationId,
        workspaceId,
        vendorId,
        vendorName,
        vendorEmail,
        expectedDeliveryDate,
        lineItems: items.map((l) => ({
          description: l.description || 'Supply Deliverable',
          quantity: Number(l.quantity) || 1,
          unitCost: Number(l.unitCost) || 0,
          gstRate: Number(l.gstRate) || 0,
        })),
        actorId,
      });
      addToast('success', 'Purchase order issued to vendor portal.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to issue purchase order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Issue Vendor Purchase Order" maxWidth="md">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Select Portal Vendor"
            value={vendorId}
            onChange={(e) => handleSelectVendor(e.target.value)}
            options={[
              { value: '', label: 'Manual Vendor Entry' },
              ...portalVendors.map((v) => ({
                value: v.linkedEntityId,
                label: `${v.companyName || v.displayName} (${v.email})`,
              })),
            ]}
          />
          <Input
            label="Expected Delivery"
            type="date"
            value={expectedDeliveryDate}
            onChange={(e) => setExpectedDeliveryDate(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Vendor Name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} required />
          <Input label="Vendor Email" value={vendorEmail} onChange={(e) => setVendorEmail(e.target.value)} required />
        </div>
        <div className="space-y-2 border-y border-cl-border py-3">
          {items.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-5">
                <Input
                  label={idx === 0 ? 'Description' : undefined}
                  value={l.description}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                  }
                  required
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Qty' : undefined}
                  type="number"
                  value={l.quantity}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                  }
                />
              </div>
              <div className="col-span-3">
                <Input
                  label={idx === 0 ? 'Unit Cost' : undefined}
                  type="number"
                  value={l.unitCost}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r)))
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'GST%' : undefined}
                  type="number"
                  value={l.gstRate}
                  onChange={(e) =>
                    setItems((p) => p.map((r, i) => (i === idx ? { ...r, gstRate: e.target.value } : r)))
                  }
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Issue PO
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function UploadPortalDocDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  uploadedByRole,
  defaultTargetRole = 'client',
  defaultAssignedUserId = '',
  defaultAssignedEntityId = '',
  lockRecipient = false,
  portalUsers = [],
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  uploadedByRole: 'staff' | ExternalPortalRole;
  defaultTargetRole?: 'all_portal' | ExternalPortalRole;
  defaultAssignedUserId?: string;
  defaultAssignedEntityId?: string;
  lockRecipient?: boolean;
  portalUsers?: PortalUserRecord[];
  onUploaded: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PortalDocumentCategory>('contract');
  const [targetRole, setTargetRole] = useState<'all_portal' | ExternalPortalRole>(defaultTargetRole);
  const [assignedUserId, setAssignedUserId] = useState(defaultAssignedUserId);
  const [assignedEntityId, setAssignedEntityId] = useState(defaultAssignedEntityId);
  const [expiresDate, setExpiresDate] = useState('');
  const [fileDataOrUrl, setFileDataOrUrl] = useState('');
  const [mimeType, setMimeType] = useState('application/pdf');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await readFileAsSparkDataUrl(file);
      if (!title) setTitle(file.name);
      setFileDataOrUrl(res.dataUrl);
      setMimeType(res.mimeType);
      setSizeBytes(res.sizeBytes);
      addToast('success', `Document staged (${Math.round(res.sizeBytes / 1024)} KB).`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to stage document.');
    }
  };

  const handlePickRecipient = (uid: string) => {
    setAssignedUserId(uid);
    const match = portalUsers.find((u) => u.userId === uid);
    if (match) {
      setAssignedEntityId(match.linkedEntityId);
      setTargetRole(match.role);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await uploadPortalDocument({
        organizationId,
        workspaceId,
        title,
        category,
        targetRole,
        assignedUserId,
        assignedEntityId,
        uploadedBy: actorId,
        uploadedByRole,
        mimeType,
        sizeBytes,
        fileDataOrUrl,
        expiresAt: expiresDate ? new Date(`${expiresDate}T23:59:59Z`) : null,
      });
      addToast('success', 'Scoped portal document uploaded.');
      await onUploaded();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to upload portal document.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Upload Scoped Portal Document"
      description="Spark Free plan stores validated files <= 480 KB or restricted HTTPS links with role/entity ACL."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Document Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as PortalDocumentCategory)}
            options={[
              { value: 'contract', label: 'Contract / MSA' },
              { value: 'invoice', label: 'Invoice / Statement' },
              { value: 'tax', label: 'Tax Document' },
              { value: 'gst', label: 'GST Certificate' },
              { value: 'registration', label: 'Registration / KYC' },
              { value: 'deliverable', label: 'Project Deliverable' },
              { value: 'other', label: 'Other' },
            ]}
          />
        </div>

        {!lockRecipient && (
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Target Audience"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as 'all_portal' | ExternalPortalRole)}
              options={[
                { value: 'client', label: 'Clients Only' },
                { value: 'vendor', label: 'Vendors Only' },
                { value: 'all_portal', label: 'All Portal Partners' },
              ]}
            />
            <Select
              label="Restrict to Specific User (Optional)"
              value={assignedUserId}
              onChange={(e) => handlePickRecipient(e.target.value)}
              options={[
                { value: '', label: 'Role-wide (matching role/entity)' },
                ...portalUsers.map((u) => ({
                  value: u.userId,
                  label: `${u.displayName} (${u.role})`,
                })),
              ]}
            />
          </div>
        )}

        <div className="space-y-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-cl-text-primary">File (&lt;= 480 KB) or HTTPS URL</span>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-cl-primary-deep cursor-pointer hover:underline">
              <Upload className="h-3.5 w-3.5" />
              <span>Choose File</span>
              <input type="file" accept=".pdf,image/*,.csv,.txt" className="hidden" onChange={handleFilePick} />
            </label>
          </div>
          <Input
            placeholder="https://... or upload a file <= 480 KB"
            value={fileDataOrUrl.startsWith('data:') ? `[Embedded Data URL: ${Math.round(fileDataOrUrl.length / 1024)} KB]` : fileDataOrUrl}
            onChange={(e) => {
              setFileDataOrUrl(e.target.value);
              setSizeBytes(0);
            }}
          />
        </div>

        {!lockRecipient && (
          <Input
            label="Access Expiration Date (Optional)"
            type="date"
            value={expiresDate}
            onChange={(e) => setExpiresDate(e.target.value)}
          />
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Publish Document
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function StartPortalThreadDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  portalUsers,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  portalUsers: PortalUserRecord[];
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [portalUserId, setPortalUserId] = useState(portalUsers[0]?.userId ?? '');
  const [subject, setSubject] = useState('');
  const [initialBody, setInitialBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = portalUsers.find((u) => u.userId === portalUserId);
    if (!target) {
      addToast('error', 'Select an active client or vendor first.');
      return;
    }
    setSubmitting(true);
    try {
      await createPortalConversation({
        organizationId,
        workspaceId,
        portalUserId: target.userId,
        participantEntityId: target.linkedEntityId,
        participantRole: target.role,
        participantName: target.companyName || target.displayName,
        participantEmail: target.email,
        subject,
        initialBody,
        senderId: actorId,
        senderRole: 'staff',
        senderName: 'Craftline Team',
      });
      addToast('success', 'Conversation thread opened.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to start conversation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Message External Client or Vendor" maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <Select
          label="External Partner"
          value={portalUserId}
          onChange={(e) => setPortalUserId(e.target.value)}
          options={portalUsers.map((u) => ({
            value: u.userId,
            label: `${u.displayName} (${u.role})`,
          }))}
        />
        <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
        <Textarea label="Message" value={initialBody} onChange={(e) => setInitialBody(e.target.value)} required />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} disabled={portalUsers.length === 0}>
            Send Message
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
