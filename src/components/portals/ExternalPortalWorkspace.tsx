'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  FileText,
  FolderLock,
  Globe,
  LogOut,
  MessageSquare,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  ShoppingBag,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';
import { buildInvoicePrintHtml, formatMoney } from '@/lib/finance/accounting-core';
import { filterInvoicesForClient } from '@/lib/portals/portal-core';
import {
  clientRespondToQuotation,
  createPortalConversation,
  getConversationMessages,
  getExternalPortalMembershipsForUser,
  loadExternalPortalData,
  sendPortalMessage,
  updateExternalPortalProfile,
  vendorUpdatePurchaseOrder,
} from '@/lib/services/portals-service';
import type { ErpOrder } from '@/lib/types/finance';
import type {
  PortalConversation,
  PortalDocument,
  PortalMessage,
  PortalPurchaseOrder,
  PortalQuotation,
  PortalSettings,
  PortalUserRecord,
} from '@/lib/types/portals';
import { UploadPortalDocDialog } from './PortalDialogs';

type ClientOrVendorTab =
  | 'overview'
  | 'invoices'
  | 'quotations'
  | 'orders'
  | 'purchase_orders'
  | 'documents'
  | 'messages'
  | 'profile';

interface ExternalPortalPayload {
  settings: PortalSettings | null;
  invoices: ReturnType<typeof filterInvoicesForClient>;
  quotations: PortalQuotation[];
  orders: ErpOrder[];
  purchaseOrders: PortalPurchaseOrder[];
  conversations: PortalConversation[];
  documents: PortalDocument[];
}

export function ExternalPortalWorkspace() {
  const searchParams = useSearchParams();
  const wsParam = searchParams.get('ws') ?? '';
  const { user, loading: authLoading, logout } = useAuth();
  const { addToast } = useToast();

  const [memberships, setMemberships] = useState<PortalUserRecord[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [data, setData] = useState<ExternalPortalPayload | null>(null);
  const [fetching, setFetching] = useState<boolean>(true);
  const [tab, setTab] = useState<ClientOrVendorTab>('overview');

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [activeThread, setActiveThread] = useState<PortalConversation | null>(null);
  const [threadMessages, setThreadMessages] = useState<PortalMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newMessageBody, setNewMessageBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [poNoteById, setPoNoteById] = useState<Record<string, { ref: string; note: string }>>({});

  const activeMembership = useMemo(() => {
    if (memberships.length === 0) return null;
    if (selectedDocId) {
      const exact = memberships.find((m) => m.id === selectedDocId);
      if (exact) return exact;
    }
    if (wsParam) {
      const byWs = memberships.find((m) => m.workspaceId === wsParam);
      if (byWs) return byWs;
    }
    return memberships[0];
  }, [memberships, selectedDocId, wsParam]);

  const fetchPortalState = useCallback(async (uid: string, preferredDocId?: string) => {
    const list = await getExternalPortalMembershipsForUser(uid);
    const chosen =
      (preferredDocId && list.find((m) => m.id === preferredDocId)) ||
      (wsParam && list.find((m) => m.workspaceId === wsParam)) ||
      list[0] ||
      null;
    if (chosen && chosen.status === 'active') {
      const portalData = await loadExternalPortalData(chosen);
      return { list, portalData };
    }
    return { list, portalData: null };
  }, [wsParam]);

  const reloadAll = useCallback(async (uid: string, preferredDocId?: string) => {
    const res = await fetchPortalState(uid, preferredDocId);
    setMemberships(res.list);
    setData(res.portalData);
  }, [fetchPortalState]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      Promise.resolve().then(() => {
        setMemberships([]);
        setData(null);
        setFetching(false);
      });
      return;
    }
    let active = true;
    fetchPortalState(user.uid)
      .then((res) => {
        if (!active) return;
        setMemberships(res.list);
        setData(res.portalData);
        setFetching(false);
      })
      .catch(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user, fetchPortalState]);

  const handleOpenThread = async (thread: PortalConversation) => {
    if (!activeMembership) return;
    setActiveThread(thread);
    const msgs = await getConversationMessages(activeMembership.workspaceId, thread.id).catch(() => []);
    setThreadMessages(msgs);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !activeMembership || !replyText.trim()) return;
    setSendingMsg(true);
    try {
      const msg = await sendPortalMessage({
        thread: activeThread,
        senderId: activeMembership.userId,
        senderRole: activeMembership.role,
        senderName: activeMembership.displayName,
        body: replyText,
      });
      setThreadMessages((prev) => [...prev, msg]);
      setReplyText('');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleNewThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMembership || !newSubject.trim() || !newMessageBody.trim()) return;
    setSendingMsg(true);
    try {
      const created = await createPortalConversation({
        organizationId: activeMembership.organizationId,
        workspaceId: activeMembership.workspaceId,
        portalUserId: activeMembership.userId,
        participantEntityId: activeMembership.linkedEntityId,
        participantRole: activeMembership.role,
        participantName: activeMembership.companyName || activeMembership.displayName,
        participantEmail: activeMembership.email,
        subject: newSubject,
        initialBody: newMessageBody,
        senderId: activeMembership.userId,
        senderRole: activeMembership.role,
        senderName: activeMembership.displayName,
      });
      setNewSubject('');
      setNewMessageBody('');
      await reloadAll(activeMembership.userId, activeMembership.id);
      await handleOpenThread(created);
      addToast('success', 'Support / inquiry thread submitted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to open message thread.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handlePrintClientInvoice = (inv: ExternalPortalPayload['invoices'][number]) => {
    const html = buildInvoicePrintHtml(
      inv,
      data?.settings?.portalName ?? 'Craftline Partner Portal',
      '',
      data?.settings?.welcomeMessage ?? ''
    );
    const win = window.open('', '_blank', 'noopener,noreferrer,width=900,height=720');
    if (!win) {
      addToast('error', 'Allow pop-ups to print/download invoice.');
      return;
    }
    win.document.write(html);
    win.document.close();
  };

  const handleQuoteDecision = async (quote: PortalQuotation, decision: 'accepted' | 'rejected') => {
    if (!activeMembership) return;
    try {
      await clientRespondToQuotation({
        quote,
        decision,
        note: `${decision} via Client Portal`,
        actorId: activeMembership.userId,
      });
      addToast('success', `Quotation ${quote.quoteNumber} ${decision}.`);
      await reloadAll(activeMembership.userId, activeMembership.id);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to respond to quotation.');
    }
  };

  const handlePoUpdate = async (
    po: PortalPurchaseOrder,
    status: PortalPurchaseOrder['status']
  ) => {
    if (!activeMembership) return;
    const draft = poNoteById[po.id];
    try {
      await vendorUpdatePurchaseOrder({
        poId: po.id,
        status,
        deliveryTrackingNote: draft?.note ?? po.deliveryTrackingNote,
        vendorInvoiceRef: draft?.ref ?? po.vendorInvoiceRef,
        vendorDecisionNote: `Updated to ${status} via Vendor Portal`,
      });
      addToast('success', `PO ${po.poNumber} updated to ${status.replace('_', ' ')}.`);
      await reloadAll(activeMembership.userId, activeMembership.id);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update PO.');
    }
  };

  if (authLoading || fetching) {
    return <LoadingScreen message="Loading isolated Partner Portal…" />;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-cl-bg flex items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-cl-primary-10 text-cl-primary-deep">
            <Globe className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-cl-text-primary">Sign In Required</h1>
          <p className="text-xs text-cl-text-secondary">
            External Business Portals require your invited Client or Vendor credentials.
          </p>
          <div className="flex justify-center gap-2">
            <Link href={ROUTES.PORTALS.EXTERNAL_LOGIN}>
              <Button>Go to Portal Sign In</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!activeMembership) {
    return (
      <div className="min-h-screen bg-cl-bg flex items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-cl-warning-10 text-cl-warning">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-cl-text-primary">
            No External Portal Access Assigned
          </h1>
          <p className="text-xs text-cl-text-secondary">
            Signed in as <strong>{user.email}</strong>, which does not have an active client or
            vendor portal membership. Open the invite URL shared by your partner organization.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={ROUTES.PORTALS.EXTERNAL_LOGIN}>
              <Button variant="outline">Switch Account</Button>
            </Link>
            <Link href={ROUTES.DASHBOARD}>
              <Button variant="ghost">Internal Workspace</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (activeMembership.status === 'suspended') {
    return (
      <div className="min-h-screen bg-cl-bg flex items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <h1 className="text-lg font-semibold text-cl-error">Portal Access Suspended</h1>
          <p className="text-xs text-cl-text-secondary">
            Your external access for {activeMembership.email} is currently suspended. Please contact
            your account administrator.
          </p>
          <Button variant="outline" onClick={() => void logout()}>
            Sign Out
          </Button>
        </Card>
      </div>
    );
  }

  const portalName = data?.settings?.portalName ?? 'Craftline Partner Portal';
  const accentColor = data?.settings?.brandPrimaryColor ?? '#2563eb';
  const features = data?.settings?.features ?? {
    invoices: true,
    quotations: true,
    orders: true,
    purchaseOrders: true,
    documents: true,
    supportMessages: true,
  };
  const visibleAnnouncements = (data?.settings?.announcements ?? []).filter(
    (a) => a.audience === 'all' || a.audience === activeMembership.role
  );

  const clientNav: Array<{ id: ClientOrVendorTab; label: string; enabled: boolean }> = [
    { id: 'overview', label: 'Overview', enabled: true },
    { id: 'invoices', label: 'Invoices & Payments', enabled: features.invoices },
    { id: 'quotations', label: 'Quotations', enabled: features.quotations },
    { id: 'orders', label: 'Orders', enabled: features.orders },
    { id: 'documents', label: 'Shared Files', enabled: features.documents },
    { id: 'messages', label: 'Support Messages', enabled: features.supportMessages },
    { id: 'profile', label: 'My Profile', enabled: true },
  ];

  const vendorNav: Array<{ id: ClientOrVendorTab; label: string; enabled: boolean }> = [
    { id: 'overview', label: 'Overview', enabled: true },
    { id: 'purchase_orders', label: 'Purchase Orders', enabled: features.purchaseOrders },
    { id: 'documents', label: 'Tax & Contracts', enabled: features.documents },
    { id: 'messages', label: 'Vendor Queries', enabled: features.supportMessages },
    { id: 'profile', label: 'Vendor Profile', enabled: true },
  ];

  const activeNav = (activeMembership.role === 'client' ? clientNav : vendorNav).filter((n) => n.enabled);

  return (
    <div className="min-h-screen bg-cl-bg">
      <header className="bg-cl-surface border-b border-cl-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="h-9 w-9 rounded-[var(--cl-radius-md)] flex items-center justify-center text-white font-semibold shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              {portalName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-cl-text-primary truncate">{portalName}</span>
                <Badge variant={activeMembership.role === 'client' ? 'primary' : 'outline'}>
                  {activeMembership.role === 'client' ? 'Client Portal' : 'Vendor Portal'}
                </Badge>
              </div>
              <p className="text-[11px] text-cl-text-secondary truncate">
                {activeMembership.companyName || activeMembership.displayName} ({activeMembership.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {memberships.length > 1 && (
              <div className="w-48 hidden sm:block">
                <Select
                  value={activeMembership.id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedDocId(nextId);
                    void reloadAll(user.uid, nextId);
                  }}
                  options={memberships.map((m) => ({
                    value: m.id,
                    label: `${m.role.toUpperCase()} — ${m.workspaceId}`,
                  }))}
                />
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void reloadAll(user.uid, activeMembership.id)}
            >
              Refresh
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<LogOut className="h-3.5 w-3.5" />}
              onClick={() => void logout()}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-wrap gap-1.5 border-b border-cl-border pb-3">
          {activeNav.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setTab(n.id)}
              className={`px-3 py-1.5 rounded-[var(--cl-radius-md)] text-xs font-medium transition-colors cursor-pointer ${
                tab === n.id
                  ? 'bg-cl-primary-10 text-cl-primary-deep'
                  : 'text-cl-text-secondary hover:bg-cl-surface hover:text-cl-text-primary'
              }`}
            >
              {n.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <Card padding="md">
              <p className="text-sm font-medium text-cl-text-primary">
                {data?.settings?.welcomeMessage ??
                  'Welcome to your dedicated external portal. Review your records cleanly and securely.'}
              </p>
            </Card>

            {activeMembership.role === 'client' ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Your Invoices</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">{data?.invoices.length ?? 0}</p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Outstanding Balance</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5 text-cl-primary-deep">
                    {formatMoney(
                      (data?.invoices ?? []).reduce((a, i) => a + i.balanceDue, 0),
                      data?.invoices[0]?.currency ?? 'INR'
                    )}
                  </p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Quotations</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">{data?.quotations.length ?? 0}</p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Orders & Files</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">
                    {(data?.orders.length ?? 0) + (data?.documents.length ?? 0)}
                  </p>
                </Card>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Purchase Orders</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">
                    {data?.purchaseOrders.length ?? 0}
                  </p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Compliance Documents</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">{data?.documents.length ?? 0}</p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-cl-text-secondary">Vendor Threads</p>
                  <p className="text-xl font-semibold tabular-nums mt-0.5">
                    {data?.conversations.length ?? 0}
                  </p>
                </Card>
              </div>
            )}

            {visibleAnnouncements.length > 0 && (
              <Card padding="md">
                <CardHeader>
                  <CardTitle className="text-sm">Announcements</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {visibleAnnouncements.map((a) => (
                    <div key={a.id} className="p-3 rounded bg-cl-bg border border-cl-border">
                      <div className="font-semibold text-cl-text-primary">{a.title}</div>
                      <p className="text-cl-text-secondary mt-1">{a.body}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {tab === 'invoices' && activeMembership.role === 'client' && (
          <Card padding="md">
            <CardHeader>
              <CardTitle>Your Invoices & Payment Status</CardTitle>
              <CardDescription>Showing only invoices assigned to {activeMembership.email}</CardDescription>
            </CardHeader>
            <CardContent>
              {data && data.invoices.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Invoice #</th>
                        <th className="text-left px-3 py-2">Issue / Due</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Total</th>
                        <th className="text-right px-3 py-2">Paid</th>
                        <th className="text-right px-3 py-2">Balance</th>
                        <th className="text-right px-3 py-2">PDF / Print</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {data.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-3 py-2.5 font-mono font-medium">{inv.invoiceNumber}</td>
                          <td className="px-3 py-2.5">
                            {inv.issueDate} / {inv.dueDate}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={inv.status === 'paid' ? 'success' : inv.status === 'overdue' ? 'error' : 'warning'}>
                              {inv.status.replace('_', ' ')}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(inv.totalAmount, inv.currency)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-cl-success">{formatMoney(inv.paidAmount, inv.currency)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatMoney(inv.balanceDue, inv.currency)}</td>
                          <td className="px-3 py-2.5 text-right">
                            <Button size="sm" variant="outline" onClick={() => handlePrintClientInvoice(inv)}>
                              <Printer className="h-3.5 w-3.5 mr-1" />
                              Download PDF
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-8 text-center">No invoices shared with your account yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'quotations' && activeMembership.role === 'client' && (
          <Card padding="md">
            <CardHeader>
              <CardTitle>Proposals & Quotations</CardTitle>
              <CardDescription>Review and approve or decline proposals sent to your account</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {data && data.quotations.length > 0 ? (
                data.quotations.map((q) => (
                  <div key={q.id} className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{q.quoteNumber}</span>
                        <Badge variant={q.status === 'accepted' || q.status === 'converted' ? 'success' : q.status === 'rejected' ? 'error' : 'warning'}>
                          {q.status}
                        </Badge>
                      </div>
                      <p className="text-cl-text-secondary mt-1">
                        Valid until {q.validUntil} · {q.lineItems.length} line item(s) · Total:{' '}
                        <strong>{formatMoney(q.totalAmount, 'INR')}</strong>
                      </p>
                    </div>
                    {q.status === 'sent' && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => void handleQuoteDecision(q, 'accepted')}>
                          <CheckCircle2 className="h-3.5 w-3.5 text-cl-success mr-1" />
                          Accept Quote
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void handleQuoteDecision(q, 'rejected')}>
                          <XCircle className="h-3.5 w-3.5 text-cl-error mr-1" />
                          Decline
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-cl-text-secondary py-8 text-center">No quotations sent to your account yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'orders' && activeMembership.role === 'client' && (
          <Card padding="md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                Orders Tracking
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data && data.orders.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {data.orders.map((ord) => (
                    <div key={ord.id} className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border flex justify-between items-center">
                      <div>
                        <span className="font-mono font-semibold">{ord.orderNumber}</span>
                        <p className="text-cl-text-secondary mt-0.5">
                          {ord.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge variant="success">{ord.status}</Badge>
                        <div className="font-semibold tabular-nums mt-1">{formatMoney(ord.totalAmount, 'INR')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-8 text-center">No orders found for your account.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'purchase_orders' && activeMembership.role === 'vendor' && (
          <Card padding="md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4" />
                Assigned Purchase Orders
              </CardTitle>
              <CardDescription>Accept POs, update delivery status, and submit vendor invoice numbers</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {data && data.purchaseOrders.length > 0 ? (
                data.purchaseOrders.map((po) => {
                  const draft = poNoteById[po.id] ?? {
                    ref: po.vendorInvoiceRef,
                    note: po.deliveryTrackingNote,
                  };
                  return (
                    <div key={po.id} className="p-4 rounded-[var(--cl-radius-md)] border border-cl-border space-y-3">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div>
                          <span className="font-mono font-semibold text-sm">{po.poNumber}</span>
                          <span className="ml-2 text-cl-text-secondary">
                            Expected {po.expectedDeliveryDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={po.status === 'delivered' || po.status === 'accepted' ? 'success' : po.status === 'rejected' ? 'error' : 'warning'}>
                            {po.status.replace('_', ' ')}
                          </Badge>
                          <span className="font-semibold text-sm tabular-nums">
                            {formatMoney(po.totalAmount, 'INR')}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Vendor Invoice Ref"
                          value={draft.ref}
                          onChange={(e) =>
                            setPoNoteById((p) => ({
                              ...p,
                              [po.id]: { ref: e.target.value, note: draft.note },
                            }))
                          }
                          placeholder="VINV-2026-081"
                        />
                        <Input
                          label="Delivery / Dispatch Note"
                          value={draft.note}
                          onChange={(e) =>
                            setPoNoteById((p) => ({
                              ...p,
                              [po.id]: { ref: draft.ref, note: e.target.value },
                            }))
                          }
                          placeholder="Courier tracking / ETA update"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {po.status === 'issued' && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => void handlePoUpdate(po, 'accepted')}>
                              Accept PO
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => void handlePoUpdate(po, 'rejected')}>
                              Decline PO
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="outline" onClick={() => void handlePoUpdate(po, 'in_transit')}>
                          Mark In Transit
                        </Button>
                        <Button size="sm" onClick={() => void handlePoUpdate(po, 'delivered')}>
                          Mark Delivered
                        </Button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-cl-text-secondary py-8 text-center">No purchase orders assigned to your vendor account.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'documents' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FolderLock className="h-4 w-4" />
                  {activeMembership.role === 'vendor' ? 'Compliance, GST & Contract Files' : 'Shared Documents'}
                </CardTitle>
                <CardDescription>
                  Role & user-scoped access; non-expired documents only (&lt;= 480 KB inline or HTTPS link)
                </CardDescription>
              </div>
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setDocModalOpen(true)}>
                Upload File
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data && data.documents.length > 0 ? (
                data.documents.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-cl-border">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-cl-text-secondary" />
                      <div>
                        <div className="font-medium text-cl-text-primary">{d.title}</div>
                        <div className="text-[11px] text-cl-text-secondary capitalize">
                          {d.category} · {d.uploadedByRole === activeMembership.role ? 'Uploaded by you' : 'Shared by partner team'}
                        </div>
                      </div>
                    </div>
                    <a
                      href={d.fileDataOrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={d.fileDataOrUrl.startsWith('data:') ? d.title : undefined}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cl-border hover:bg-cl-bg font-medium"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>
                ))
              ) : (
                <p className="text-cl-text-secondary py-8 text-center">No shared documents available.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'messages' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="md" className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <MessageSquare className="h-4 w-4" />
                  Support & Direct Threads
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleNewThread} className="space-y-2 border-b border-cl-border pb-4">
                  <Input
                    label="New Request Subject"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="Billing clarification / Delivery update"
                    required
                  />
                  <Textarea
                    label="Message"
                    value={newMessageBody}
                    onChange={(e) => setNewMessageBody(e.target.value)}
                    required
                  />
                  <Button type="submit" size="sm" loading={sendingMsg}>
                    Submit New Thread
                  </Button>
                </form>

                <div className="space-y-2">
                  {(data?.conversations ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void handleOpenThread(t)}
                      className={`w-full text-left p-2.5 rounded-[var(--cl-radius-md)] border text-xs cursor-pointer ${
                        activeThread?.id === t.id
                          ? 'border-cl-primary bg-cl-primary-10/40'
                          : 'border-cl-border hover:bg-cl-bg'
                      }`}
                    >
                      <div className="flex justify-between">
                        <span className="font-semibold">{t.subject}</span>
                        <Badge variant={t.status === 'resolved' ? 'success' : 'warning'}>{t.status}</Badge>
                      </div>
                      <p className="text-cl-text-secondary truncate mt-1">{t.lastMessagePreview}</p>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card padding="md" className="lg:col-span-7">
              {activeThread ? (
                <div className="space-y-4">
                  <div className="border-b border-cl-border pb-2">
                    <h3 className="text-sm font-semibold">{activeThread.subject}</h3>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {threadMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-[var(--cl-radius-md)] text-xs ${
                          m.senderRole === activeMembership.role
                            ? 'bg-cl-primary-10/50 ml-6'
                            : 'bg-cl-bg border border-cl-border mr-6'
                        }`}
                      >
                        <div className="text-[11px] font-semibold mb-1">{m.senderName}</div>
                        <p>{m.body}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendReply} className="flex gap-2 pt-2 border-t border-cl-border">
                    <Input
                      placeholder="Write your reply..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                    <Button type="submit" loading={sendingMsg} icon={<Send className="h-3.5 w-3.5" />}>
                      Send
                    </Button>
                  </form>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-12 text-center">
                  Select a conversation thread or start a new request on the left.
                </p>
              )}
            </Card>
          </div>
        )}

        {tab === 'profile' && (
          <ExternalProfileEditor
            key={activeMembership.id}
            membership={activeMembership}
            onSaved={() => reloadAll(user.uid, activeMembership.id)}
          />
        )}

        <UploadPortalDocDialog
          key={docModalOpen ? 'ext-doc-open' : 'ext-doc-closed'}
          open={docModalOpen}
          onClose={() => setDocModalOpen(false)}
          organizationId={activeMembership.organizationId}
          workspaceId={activeMembership.workspaceId}
          actorId={activeMembership.userId}
          uploadedByRole={activeMembership.role}
          defaultTargetRole={activeMembership.role}
          defaultAssignedUserId={activeMembership.userId}
          defaultAssignedEntityId={activeMembership.linkedEntityId}
          lockRecipient
          onUploaded={() => reloadAll(user.uid, activeMembership.id)}
        />
      </main>
    </div>
  );
}

function ExternalProfileEditor({
  membership,
  onSaved,
}: {
  membership: PortalUserRecord;
  onSaved: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [displayName, setDisplayName] = useState(membership.displayName);
  const [phone, setPhone] = useState(membership.phone);
  const [address, setAddress] = useState(membership.address);
  const [gstin, setGstin] = useState(membership.gstin);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateExternalPortalProfile({
        portalUserDocId: membership.id,
        displayName,
        phone,
        address,
        gstin,
      });
      await onSaved();
      addToast('success', 'Portal profile updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding="md" className="max-w-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <UserCheck className="h-4 w-4" />
          Partner Profile & Tax Details
        </CardTitle>
        <CardDescription>Keep your contact, address & GSTIN up to date</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-3">
          <Input label="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="GSTIN" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} />
          </div>
          <Textarea label="Billing / Dispatch Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <Button type="submit" loading={saving}>
            Save Profile
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
