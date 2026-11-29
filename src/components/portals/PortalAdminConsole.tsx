'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderLock,
  Globe,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  UserPlus,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import {
  SparkNoticeBanner,
  extractFirestorePermissionMessage,
} from '@/components/finance/FinanceShared';
import { useAuth } from '@/lib/hooks/use-auth';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import { formatMoney } from '@/lib/finance/accounting-core';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getFinanceWorkspaceBundle } from '@/lib/services/finance-service';
import {
  convertQuotationToInvoice,
  getAdminPortalsBundle,
  getConversationMessages,
  revokePortalInvitation,
  savePortalSettings,
  sendPortalMessage,
  setPortalUserStatus,
  updateConversationStatus,
} from '@/lib/services/portals-service';
import type { CrmContact } from '@/lib/types/crm';
import type { FinanceSettings } from '@/lib/types/finance';
import type {
  PortalActivityEntry,
  PortalConversation,
  PortalDocument,
  PortalInvitation,
  PortalMessage,
  PortalPurchaseOrder,
  PortalQuotation,
  PortalSettings,
  PortalThreadStatus,
  PortalUserRecord,
} from '@/lib/types/portals';
import {
  CreatePurchaseOrderDialog,
  CreateQuotationDialog,
  InvitePortalUserDialog,
  StartPortalThreadDialog,
  UploadPortalDocDialog,
} from './PortalDialogs';

type PortalAdminTab =
  | 'users'
  | 'quotations'
  | 'purchase_orders'
  | 'messages'
  | 'documents'
  | 'activity'
  | 'settings';

interface PortalBundleState {
  settings: PortalSettings | null;
  financeSettings: FinanceSettings | null;
  users: PortalUserRecord[];
  invitations: PortalInvitation[];
  quotations: PortalQuotation[];
  purchaseOrders: PortalPurchaseOrder[];
  conversations: PortalConversation[];
  documents: PortalDocument[];
  activity: PortalActivityEntry[];
  contacts: CrmContact[];
}

function PortalSettingsForm({
  settings,
  organizationId,
  workspaceId,
  actorId,
  canManage,
  onSaved,
}: {
  settings: PortalSettings | null;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  canManage: boolean;
  onSaved: (s: PortalSettings) => void;
}) {
  const { addToast } = useToast();
  const [portalName, setPortalName] = useState(settings?.portalName ?? 'Craftline Partner Portal');
  const [portalSlug, setPortalSlug] = useState(settings?.portalSlug ?? workspaceId);
  const [brandPrimaryColor, setBrandPrimaryColor] = useState(
    settings?.brandPrimaryColor ?? '#2563eb'
  );
  const [logoDataOrUrl, setLogoDataOrUrl] = useState(settings?.logoDataOrUrl ?? '');
  const [welcomeMessage, setWelcomeMessage] = useState(
    settings?.welcomeMessage ??
      'Welcome to your external portal for viewing invoices, proposals, orders, and shared documents.'
  );
  const [features, setFeatures] = useState<PortalSettings['features']>(
    settings?.features ?? {
      invoices: true,
      quotations: true,
      orders: true,
      purchaseOrders: true,
      documents: true,
      supportMessages: true,
    }
  );
  const [announcements, setAnnouncements] = useState<PortalSettings['announcements']>(
    settings?.announcements ?? []
  );
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'client' | 'vendor'>('all');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nextAnn =
        annTitle.trim() && annBody.trim()
          ? [
              {
                id: `ann-${Date.now()}`,
                title: annTitle.trim(),
                body: annBody.trim(),
                audience: annAudience,
                publishedAt: new Date().toISOString().slice(0, 10),
              },
              ...announcements,
            ]
          : announcements;
      const saved = await savePortalSettings({
        organizationId,
        workspaceId,
        portalName,
        welcomeMessage,
        brandPrimaryColor,
        logoDataOrUrl,
        portalSlug,
        features,
        announcements: nextAnn,
        actorId,
      });
      setAnnouncements(nextAnn);
      setAnnTitle('');
      setAnnBody('');
      onSaved(saved);
      addToast('success', 'Portal branding & configuration saved.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save portal settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card padding="md" className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Portal Branding & Feature Toggles</CardTitle>
          <CardDescription>Customize external client & vendor portal appearance and sections</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Portal Display Name" value={portalName} onChange={(e) => setPortalName(e.target.value)} disabled={!canManage} />
            <Input label="Portal Slug" value={portalSlug} onChange={(e) => setPortalSlug(e.target.value)} disabled={!canManage} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Primary Accent Hex Color" value={brandPrimaryColor} onChange={(e) => setBrandPrimaryColor(e.target.value)} disabled={!canManage} />
            <Input label="Brand Logo URL (Optional)" value={logoDataOrUrl} onChange={(e) => setLogoDataOrUrl(e.target.value)} disabled={!canManage} placeholder="https://..." />
          </div>
          <Textarea label="Welcome Message" value={welcomeMessage} onChange={(e) => setWelcomeMessage(e.target.value)} disabled={!canManage} />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
            {(Object.keys(features) as Array<keyof PortalSettings['features']>).map((key) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={features[key]}
                  disabled={!canManage}
                  onChange={(e) => setFeatures((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving} disabled={!canManage}>
              Save Portal Configuration
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card padding="md" className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Portal Announcements</CardTitle>
          <CardDescription>Publish visible announcements to external clients & vendors</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input label="Announcement Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} disabled={!canManage} placeholder="Scheduled Maintenance / Q4 Catalog" />
          <Select
            label="Audience"
            value={annAudience}
            onChange={(e) => setAnnAudience(e.target.value as 'all' | 'client' | 'vendor')}
            disabled={!canManage}
            options={[
              { value: 'all', label: 'All External Partners' },
              { value: 'client', label: 'Clients Only' },
              { value: 'vendor', label: 'Vendors Only' },
            ]}
          />
          <Textarea label="Announcement Body" value={annBody} onChange={(e) => setAnnBody(e.target.value)} disabled={!canManage} />
          <p className="text-[11px] text-cl-text-secondary">Click Save Portal Configuration on the left to publish.</p>

          {announcements.length > 0 && (
            <div className="border-t border-cl-border pt-3 space-y-2 text-xs">
              {announcements.map((a) => (
                <div key={a.id} className="p-2 rounded bg-cl-bg border border-cl-border">
                  <div className="flex justify-between font-medium">
                    <span>{a.title}</span>
                    <Badge variant="outline">{a.audience}</Badge>
                  </div>
                  <p className="text-cl-text-secondary mt-1">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </form>
  );
}

export function PortalAdminConsole() {
  const { user } = useAuth();
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can, isAdminOrAbove, role } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const actorId = user?.uid ?? '';
  const canManage = can('modules:configure') || isAdminOrAbove || role === 'manager';

  const [tab, setTab] = useState<PortalAdminTab>('users');
  const [bundle, setBundle] = useState<PortalBundleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [threadOpen, setThreadOpen] = useState(false);

  const [activeThread, setActiveThread] = useState<PortalConversation | null>(null);
  const [threadMessages, setThreadMessages] = useState<PortalMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadAll = useCallback(async () => {
    if (!workspaceId || !organizationId) return null;
    const [portalBundle, financeBundle, contacts] = await Promise.all([
      getAdminPortalsBundle(workspaceId),
      getFinanceWorkspaceBundle(workspaceId).catch(() => null),
      getWorkspaceContacts(workspaceId, 150).catch(() => [] as CrmContact[]),
    ]);
    return {
      ...portalBundle,
      financeSettings: financeBundle?.settings ?? null,
      contacts,
    };
  }, [workspaceId, organizationId]);

  const refreshData = useCallback(async () => {
    if (!workspaceId || !organizationId) return;
    setLoading(true);
    try {
      const next = await loadAll();
      if (next) {
        setBundle(next);
        setPermissionNotice(null);
      }
    } catch (err) {
      setPermissionNotice(extractFirestorePermissionMessage(err, 'Unable to load Business Portals.'));
      setBundle((prev) =>
        prev ?? {
          settings: null,
          financeSettings: null,
          users: [],
          invitations: [],
          quotations: [],
          purchaseOrders: [],
          conversations: [],
          documents: [],
          activity: [],
          contacts: [],
        }
      );
    } finally {
      setLoading(false);
    }
  }, [workspaceId, organizationId, loadAll]);

  useEffect(() => {
    if (!workspaceId || !organizationId) return;
    let active = true;
    loadAll()
      .then((next) => {
        if (!active || !next) return;
        setBundle(next);
        setPermissionNotice(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPermissionNotice(extractFirestorePermissionMessage(err, 'Unable to load Business Portals.'));
        setBundle({
          settings: null,
          financeSettings: null,
          users: [],
          invitations: [],
          quotations: [],
          purchaseOrders: [],
          conversations: [],
          documents: [],
          activity: [],
          contacts: [],
        });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, organizationId, loadAll]);

  const openThread = async (thread: PortalConversation) => {
    setActiveThread(thread);
    try {
      const msgs = await getConversationMessages(workspaceId, thread.id);
      setThreadMessages(msgs);
    } catch {
      setThreadMessages([]);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const msg = await sendPortalMessage({
        thread: activeThread,
        senderId: actorId,
        senderRole: 'staff',
        senderName: 'Craftline Team',
        body: replyText,
      });
      setThreadMessages((prev) => [...prev, msg]);
      setReplyText('');
      await refreshData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleConvertQuote = async (quote: PortalQuotation) => {
    try {
      const inv = await convertQuotationToInvoice({
        quote,
        workspaceStateCode: bundle?.financeSettings?.stateCode ?? 'KA',
        currency: bundle?.financeSettings?.currency ?? 'INR',
        actorId,
      });
      addToast('success', `Quotation converted to posted Invoice ${inv.invoiceNumber}.`);
      await refreshData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to convert quotation.');
    }
  };

  const currency = bundle?.financeSettings?.currency ?? 'INR';
  const portalClients = (bundle?.users ?? []).filter((u) => u.role === 'client' && u.status === 'active');
  const portalVendors = (bundle?.users ?? []).filter((u) => u.role === 'vendor' && u.status === 'active');
  const pendingInvites = (bundle?.invitations ?? []).filter((i) => i.status === 'pending');

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Business Portals Console…" />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-cl-primary-deep" aria-hidden="true" />
              <h1 className="text-xl font-semibold tracking-tight text-cl-text-primary">
                Business Portals
              </h1>
            </div>
            <p className="text-sm text-cl-text-secondary mt-0.5">
              Invite external customers & suppliers into dedicated portals connected to CRM & Finance
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={ROUTES.PORTALS.EXTERNAL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-xs font-medium text-cl-text-primary hover:bg-cl-primary-10/60"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open External Portal
            </Link>
            <Button variant="outline" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void refreshData()}>
              Refresh
            </Button>
            {canManage && (
              <Button size="sm" icon={<UserPlus className="h-4 w-4" />} onClick={() => setInviteOpen(true)}>
                Invite Client / Vendor
              </Button>
            )}
          </div>
        </div>

        <SparkNoticeBanner permissionError={permissionNotice} />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Active Clients</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{portalClients.length}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Active Vendors</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{portalVendors.length}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Pending Invites</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{pendingInvites.length}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Quotations</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{bundle?.quotations.length ?? 0}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Purchase Orders</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{bundle?.purchaseOrders.length ?? 0}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-cl-text-secondary">Shared Documents</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{bundle?.documents.length ?? 0}</p>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-cl-border pb-3">
          {[
            { id: 'users', label: 'Users & Invites', icon: Users },
            { id: 'quotations', label: 'Client Quotations', icon: FileText },
            { id: 'purchase_orders', label: 'Vendor POs', icon: ArrowRightLeft },
            { id: 'messages', label: 'Messages & Support', icon: MessageSquare },
            { id: 'documents', label: 'Shared Documents', icon: FolderLock },
            { id: 'activity', label: 'Activity Log', icon: Clock },
            { id: 'settings', label: 'Branding & Notices', icon: Settings2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as PortalAdminTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--cl-radius-md)] text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-cl-primary-10 text-cl-primary-deep'
                    : 'text-cl-text-secondary hover:bg-cl-surface hover:text-cl-text-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'users' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="md" className="lg:col-span-7">
              <CardHeader>
                <CardTitle>External Portal Users</CardTitle>
                <CardDescription>Strict role boundary: external users never access internal Craftline workspaces</CardDescription>
              </CardHeader>
              <CardContent>
                {bundle && bundle.users.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    {bundle.users.map((u) => (
                      <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-cl-border">
                        <div>
                          <div className="font-medium text-cl-text-primary">
                            {u.displayName} {u.companyName ? `(${u.companyName})` : ''}
                          </div>
                          <div className="text-cl-text-secondary">
                            {u.email} · Entity ID: <span className="font-mono">{u.linkedEntityId}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={u.role === 'client' ? 'primary' : 'outline'}>{u.role}</Badge>
                          <Badge variant={u.status === 'active' ? 'success' : 'error'}>{u.status}</Badge>
                          {canManage && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                void setPortalUserStatus({
                                  portalUserDocId: u.id,
                                  status: u.status === 'active' ? 'suspended' : 'active',
                                }).then(() => refreshData());
                              }}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-6 text-center">No external users enrolled yet.</p>
                )}
              </CardContent>
            </Card>

            <Card padding="md" className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Pending & Recent Invitations</CardTitle>
                <CardDescription>Partner invitations expire after 7 days</CardDescription>
              </CardHeader>
              <CardContent>
                {bundle && bundle.invitations.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    {bundle.invitations.slice(0, 12).map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between gap-2 py-2 border-b border-cl-border">
                        <div>
                          <div className="font-medium">{inv.email}</div>
                          <div className="text-[11px] text-cl-text-secondary">
                            Role: {inv.role} · Delivery: {inv.emailDeliveryStatus}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={inv.status === 'pending' ? 'warning' : inv.status === 'accepted' ? 'success' : 'default'}>
                            {inv.status}
                          </Badge>
                          {inv.status === 'pending' && canManage && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void revokePortalInvitation(inv.id).then(() => refreshData())}
                            >
                              Revoke
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-6 text-center">No portal invitations created yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'quotations' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Client Quotations & Proposals</CardTitle>
                <CardDescription>Clients accept/reject in Portal; convert accepted quotes straight into Invoices</CardDescription>
              </div>
              {canManage && (
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setQuoteOpen(true)}>
                  New Quotation
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {bundle && bundle.quotations.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Quote #</th>
                        <th className="text-left px-3 py-2">Client</th>
                        <th className="text-left px-3 py-2">Valid Until</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Total</th>
                        <th className="text-right px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {bundle.quotations.map((q) => (
                        <tr key={q.id}>
                          <td className="px-3 py-2.5 font-mono">{q.quoteNumber}</td>
                          <td className="px-3 py-2.5">{q.customerName}</td>
                          <td className="px-3 py-2.5">{q.validUntil}</td>
                          <td className="px-3 py-2.5">
                            <Badge variant={q.status === 'accepted' || q.status === 'converted' ? 'success' : q.status === 'rejected' ? 'error' : 'warning'}>
                              {q.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {formatMoney(q.totalAmount, currency)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {!q.convertedInvoiceId && q.status === 'accepted' && canManage && (
                              <Button
                                size="sm"
                                variant="outline"
                                icon={<CheckCircle2 className="h-3.5 w-3.5 text-cl-success" />}
                                onClick={() => void handleConvertQuote(q)}
                              >
                                Convert to Invoice
                              </Button>
                            )}
                            {q.convertedInvoiceId && (
                              <span className="text-[11px] font-mono text-cl-text-secondary">
                                Converted
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-6 text-center">No quotations issued yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'purchase_orders' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Vendor Purchase Orders</CardTitle>
                <CardDescription>Track vendor confirmations, delivery status & vendor invoice references</CardDescription>
              </div>
              {canManage && (
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setPoOpen(true)}>
                  Issue Purchase Order
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {bundle && bundle.purchaseOrders.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">PO #</th>
                        <th className="text-left px-3 py-2">Vendor</th>
                        <th className="text-left px-3 py-2">Expected Delivery</th>
                        <th className="text-left px-3 py-2">Status & Tracking</th>
                        <th className="text-right px-3 py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {bundle.purchaseOrders.map((po) => (
                        <tr key={po.id}>
                          <td className="px-3 py-2.5 font-mono">{po.poNumber}</td>
                          <td className="px-3 py-2.5">
                            <div>{po.vendorName}</div>
                            {po.vendorInvoiceRef && (
                              <div className="text-[11px] text-cl-text-secondary font-mono">
                                Vendor Inv: {po.vendorInvoiceRef}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">{po.expectedDeliveryDate}</td>
                          <td className="px-3 py-2.5">
                            <Badge variant={po.status === 'delivered' || po.status === 'accepted' ? 'success' : po.status === 'rejected' ? 'error' : 'warning'}>
                              {po.status.replace('_', ' ')}
                            </Badge>
                            {po.deliveryTrackingNote && (
                              <div className="text-[11px] text-cl-text-secondary mt-0.5">{po.deliveryTrackingNote}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {formatMoney(po.totalAmount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-6 text-center">No purchase orders created yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'messages' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="md" className="lg:col-span-5">
              <CardHeader className="flex items-center justify-between gap-2">
                <CardTitle>Portal Threads</CardTitle>
                {canManage && (
                  <Button size="sm" variant="outline" icon={<Plus className="h-4 w-4" />} onClick={() => setThreadOpen(true)}>
                    New Thread
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {bundle && bundle.conversations.length > 0 ? (
                  bundle.conversations.map((thread) => (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => void openThread(thread)}
                      className={`w-full text-left p-3 rounded-[var(--cl-radius-md)] border transition-colors cursor-pointer text-xs ${
                        activeThread?.id === thread.id
                          ? 'border-cl-primary bg-cl-primary-10/40'
                          : 'border-cl-border hover:bg-cl-bg'
                      }`}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-cl-text-primary">{thread.subject}</span>
                        <Badge variant={thread.status === 'resolved' || thread.status === 'closed' ? 'success' : 'warning'}>
                          {thread.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <p className="text-cl-text-secondary mt-1">
                        {thread.participantName} ({thread.participantRole})
                      </p>
                      <p className="text-cl-text-secondary truncate mt-0.5">{thread.lastMessagePreview}</p>
                    </button>
                  ))
                ) : (
                  <p className="text-xs text-cl-text-secondary py-6 text-center">No messages yet.</p>
                )}
              </CardContent>
            </Card>

            <Card padding="md" className="lg:col-span-7">
              {activeThread ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cl-border pb-3">
                    <div>
                      <h3 className="text-sm font-semibold">{activeThread.subject}</h3>
                      <p className="text-xs text-cl-text-secondary">
                        With {activeThread.participantName} ({activeThread.participantEmail})
                      </p>
                    </div>
                    <div className="w-44">
                      <Select
                        value={activeThread.status}
                        onChange={(e) => {
                          const st = e.target.value as PortalThreadStatus;
                          void updateConversationStatus(activeThread.id, st).then(() => refreshData());
                        }}
                        options={[
                          { value: 'open', label: 'Open' },
                          { value: 'in_progress', label: 'In Progress' },
                          { value: 'waiting_for_response', label: 'Waiting Response' },
                          { value: 'resolved', label: 'Resolved' },
                          { value: 'closed', label: 'Closed' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {threadMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-[var(--cl-radius-md)] text-xs ${
                          m.senderRole === 'staff'
                            ? 'bg-cl-primary-10/50 ml-6'
                            : 'bg-cl-bg border border-cl-border mr-6'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] text-cl-text-secondary mb-1">
                          <span className="font-semibold text-cl-text-primary">{m.senderName}</span>
                          <span>{m.senderRole}</span>
                        </div>
                        <p>{m.body}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendReply} className="flex gap-2 pt-2 border-t border-cl-border">
                    <Input
                      placeholder="Reply to external partner..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                    <Button type="submit" loading={sendingReply} icon={<Send className="h-3.5 w-3.5" />}>
                      Send
                    </Button>
                  </form>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-12 text-center">
                  Select a conversation thread on the left to inspect and reply.
                </p>
              )}
            </Card>
          </div>
        )}

        {tab === 'documents' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Shared Documents</CardTitle>
                <CardDescription>Files up to 480 KB or restricted HTTPS links with partner access control</CardDescription>
              </div>
              {canManage && (
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setDocOpen(true)}>
                  Upload Document
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {bundle && bundle.documents.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {bundle.documents.map((d) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-cl-border">
                      <div>
                        <div className="font-medium text-cl-text-primary">{d.title}</div>
                        <div className="text-cl-text-secondary">
                          Category: {d.category} · Audience: {d.targetRole} · Uploaded by {d.uploadedByRole}
                        </div>
                      </div>
                      <a
                        href={d.fileDataOrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={d.fileDataOrUrl.startsWith('data:') ? d.title : undefined}
                        className="px-2.5 py-1 rounded border border-cl-border hover:bg-cl-bg font-medium"
                      >
                        Download
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-6 text-center">No shared documents uploaded yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'activity' && (
          <Card padding="md">
            <CardHeader>
              <CardTitle>Portal Activity Log</CardTitle>
              <CardDescription>Recent internal and external partner portal activity</CardDescription>
            </CardHeader>
            <CardContent>
              {bundle && bundle.activity.length > 0 ? (
                <div className="divide-y divide-cl-border text-xs">
                  {bundle.activity.map((entry) => (
                    <div key={entry.id} className="py-2.5 flex items-start justify-between gap-4">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={entry.actorRole === 'staff' ? 'default' : entry.actorRole === 'vendor' ? 'warning' : 'primary'}>
                            {entry.actorRole}
                          </Badge>
                          <span className="font-mono text-[11px] text-cl-text-secondary">
                            {entry.action}
                          </span>
                        </div>
                        <p className="font-medium text-cl-text-primary">{entry.summary}</p>
                      </div>
                      <span className="text-[11px] text-cl-text-secondary shrink-0 tabular-nums">
                        {entry.timestamp.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-6 text-center">
                  No portal activity logged yet.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'settings' && (
          <PortalSettingsForm
            key={`${bundle?.settings?.id ?? 'none'}-${bundle?.settings?.updatedAt?.getTime() ?? 0}`}
            settings={bundle?.settings ?? null}
            organizationId={organizationId}
            workspaceId={workspaceId}
            actorId={actorId}
            canManage={canManage}
            onSaved={(s) => setBundle((prev) => (prev ? { ...prev, settings: s } : prev))}
          />
        )}

        <InvitePortalUserDialog
          key={inviteOpen ? 'inv-open' : 'inv-closed'}
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          portalName={bundle?.settings?.portalName ?? currentWorkspace?.name ?? 'Craftline Portal'}
          actorId={actorId}
          contacts={bundle?.contacts ?? []}
          onCreated={refreshData}
        />

        <CreateQuotationDialog
          key={quoteOpen ? 'qt-open' : 'qt-closed'}
          open={quoteOpen}
          onClose={() => setQuoteOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          portalClients={portalClients}
          contacts={bundle?.contacts ?? []}
          onCreated={refreshData}
        />

        <CreatePurchaseOrderDialog
          key={poOpen ? 'po-open' : 'po-closed'}
          open={poOpen}
          onClose={() => setPoOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          portalVendors={portalVendors}
          onCreated={refreshData}
        />

        <UploadPortalDocDialog
          key={docOpen ? 'pdoc-open' : 'pdoc-closed'}
          open={docOpen}
          onClose={() => setDocOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          uploadedByRole="staff"
          portalUsers={bundle?.users ?? []}
          onUploaded={refreshData}
        />

        <StartPortalThreadDialog
          key={threadOpen ? 'pthread-open' : 'pthread-closed'}
          open={threadOpen}
          onClose={() => setThreadOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          portalUsers={bundle?.users ?? []}
          onCreated={refreshData}
        />
      </div>
    </PlatformShell>
  );
}
