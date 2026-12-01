'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Kanban,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Avatar } from '@/components/ui/avatar';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
  getUserAllNotifications,
  markNotificationRead,
  subscribeToUserUnreadNotifications,
} from '@/lib/services/notification-service';
import type { Notification } from '@/lib/types/notification';
import { CrmDataProvider, useCrmData } from '@/components/crm/crm-data-context';
import { useTheme, isLuxuryTheme } from '@/lib/contexts/theme-context';
import { LuxuryStageBackdrop } from '@/components/theme/luxury-stage-backdrop';
import { updateUserPreferences } from '@/lib/services/user-service';
import { formatRelativeTime } from '@/lib/utils/format';
import { useCustomThemeMotion } from '@/lib/hooks/use-custom-theme-motion';
import { usePendingStageTransition } from '@/components/layout/route-transition';
import './crm-theme.css';

interface CrmNavSection {
  title: string;
  items: Array<{
    href: string;
    label: string;
    icon: typeof LayoutDashboard;
    badgeKey?: 'leads' | 'tasks' | 'tickets';
  }>;
}

const CRM_NAV_SECTIONS: CrmNavSection[] = [
  {
    title: 'Workspace',
    items: [
      { href: ROUTES.CRM.ROOT, label: 'Sales Console', icon: LayoutDashboard },
      { href: ROUTES.CRM.REPORTS, label: 'Reports & Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Sales Cloud',
    items: [
      { href: ROUTES.CRM.LEADS, label: 'Leads', icon: UserCheck, badgeKey: 'leads' },
      { href: ROUTES.CRM.ACCOUNTS, label: 'Accounts', icon: Building2 },
      { href: ROUTES.CRM.CONTACTS, label: 'Contacts', icon: Users },
      { href: ROUTES.CRM.PIPELINE, label: 'Pipeline Board', icon: Kanban },
      { href: ROUTES.CRM.DEALS, label: 'Deals & Opps', icon: Briefcase },
    ],
  },
  {
    title: 'Service & Productivity',
    items: [
      { href: ROUTES.CRM.SUPPORT, label: 'Support Cases', icon: LifeBuoy, badgeKey: 'tickets' },
      { href: ROUTES.CRM.TASKS, label: 'Tasks', icon: CheckSquare, badgeKey: 'tasks' },
      { href: ROUTES.CRM.CALENDAR, label: 'Calendar', icon: CalendarDays },
      { href: ROUTES.CRM.ACTIVITIES, label: 'Activities & Audit', icon: Activity },
    ],
  },
  {
    title: 'Administration',
    items: [
      { href: ROUTES.CRM.TEAM, label: 'Team & Roles', icon: Shield },
      { href: ROUTES.CRM.SETTINGS, label: 'CRM Settings', icon: Settings },
    ],
  },
];

const ALL_CRM_NAV_ITEMS = CRM_NAV_SECTIONS.flatMap((s) => s.items);

function CrmShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, logout } = useAuth();
  const {
    currentOrganization,
    workspaces,
    currentWorkspace,
    currentRole,
    switchWorkspace,
  } = useWorkspace();
  const { can } = usePermissions();
  const {
    accounts,
    contacts,
    leads,
    deals,
    tasks,
    tickets,
    meetings,
    refreshing,
    refreshCrmData,
  } = useCrmData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, resolvedTheme, setTheme } = useTheme();
  const crmTheme = resolvedTheme;
  const luxuryTheme = isLuxuryTheme(theme) ? theme : null;

  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifications, setRecentNotifications] = useState<Notification[]>([]);

  const quickAddRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useCustomThemeMotion(mainRef, pathname);
  usePendingStageTransition(mainRef, pathname);

  useEffect(() => {
    if (!user?.uid) return;
    return subscribeToUserUnreadNotifications(
      user.uid,
      currentWorkspace?.id ?? null,
      (count) => setUnreadCount(count)
    );
  }, [user?.uid, currentWorkspace?.id]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (quickAddRef.current && !quickAddRef.current.contains(e.target as Node)) {
        setQuickAddOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  function toggleTheme() {
    const nextTheme = crmTheme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    if (user?.uid) {
      updateUserPreferences(user.uid, { theme: nextTheme }).catch(() => {});
    }
  }

  async function openNotificationsPopover() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user?.uid) {
      const list = await getUserAllNotifications(user.uid, currentWorkspace?.id ?? null, 8).catch(
        () => []
      );
      setRecentNotifications(list);
    }
  }

  async function handleMarkNotifRead(n: Notification) {
    if (!n.isRead) {
      await markNotificationRead(n.id).catch(() => {});
      setRecentNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
    }
    if (n.actionUrl) {
      setNotifOpen(false);
      router.push(n.actionUrl);
    }
  }

  const navBadges = useMemo(() => {
    const openLeads = leads.filter((l) => l.status !== 'converted' && l.status !== 'unqualified').length;
    const openTasks = tasks.filter((t) => !t.completed).length;
    const openTickets = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed').length;
    return {
      leads: openLeads,
      tasks: openTasks,
      tickets: openTickets,
    };
  }, [leads, tasks, tickets]);

  const currentNavLabel = useMemo(() => {
    const matched = ALL_CRM_NAV_ITEMS.find((i) => i.href === pathname);
    return matched?.label ?? 'CRM';
  }, [pathname]);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();

    const navMatches = ALL_CRM_NAV_ITEMS.filter(
      (i) => !q || i.label.toLowerCase().includes(q)
    ).map((i) => ({
      id: `nav-${i.href}`,
      title: i.label,
      subtitle: 'CRM Navigation',
      href: i.href,
      badge: 'Page',
    }));

    const quickCreates = can('records:create')
      ? [
          { label: 'New Lead', href: `${ROUTES.CRM.LEADS}?new=1` },
          { label: 'New Account', href: `${ROUTES.CRM.ACCOUNTS}?new=1` },
          { label: 'New Contact', href: `${ROUTES.CRM.CONTACTS}?new=1` },
          { label: 'New Deal', href: `${ROUTES.CRM.DEALS}?new=1` },
          { label: 'New Support Case', href: `${ROUTES.CRM.SUPPORT}?new=1` },
          { label: 'New Meeting', href: `${ROUTES.CRM.CALENDAR}?new=1` },
          { label: 'New Task', href: `${ROUTES.CRM.TASKS}?new=1` },
        ]
          .filter((a) => !q || a.label.toLowerCase().includes(q))
          .map((a) => ({
            id: `create-${a.href}`,
            title: a.label,
            subtitle: 'Quick Create Action',
            href: a.href,
            badge: 'Action',
          }))
      : [];

    if (!q) {
      return [...quickCreates.slice(0, 4), ...navMatches.slice(0, 6)];
    }

    const recordMatches = [
      ...accounts
        .filter((a) => a.name.toLowerCase().includes(q) || a.industry.toLowerCase().includes(q))
        .slice(0, 4)
        .map((a) => ({
          id: `acc-${a.id}`,
          title: a.name,
          subtitle: a.industry || a.accountTier,
          href: `${ROUTES.CRM.ACCOUNTS}?id=${a.id}`,
          badge: 'Account',
        })),
      ...contacts
        .filter(
          (c) =>
            c.fullName.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.company.toLowerCase().includes(q)
        )
        .slice(0, 4)
        .map((c) => ({
          id: `con-${c.id}`,
          title: c.fullName,
          subtitle: `${c.company || c.email}`,
          href: `${ROUTES.CRM.CONTACTS}?id=${c.id}`,
          badge: 'Contact',
        })),
      ...leads
        .filter(
          (l) =>
            l.fullName.toLowerCase().includes(q) ||
            l.company.toLowerCase().includes(q) ||
            l.email.toLowerCase().includes(q)
        )
        .slice(0, 4)
        .map((l) => ({
          id: `lead-${l.id}`,
          title: l.fullName,
          subtitle: `${l.company || l.email} · ${l.status}`,
          href: `${ROUTES.CRM.LEADS}?id=${l.id}`,
          badge: 'Lead',
        })),
      ...deals
        .filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.contactName.toLowerCase().includes(q) ||
            (d.accountName ?? '').toLowerCase().includes(q)
        )
        .slice(0, 4)
        .map((d) => ({
          id: `deal-${d.id}`,
          title: d.title,
          subtitle: `${d.accountName || d.contactName || 'Deal'} · ${d.stage}`,
          href: `${ROUTES.CRM.DEALS}?id=${d.id}`,
          badge: 'Deal',
        })),
      ...tickets
        .filter(
          (t) =>
            t.subject.toLowerCase().includes(q) ||
            t.ticketNumber.toLowerCase().includes(q) ||
            t.accountName.toLowerCase().includes(q)
        )
        .slice(0, 4)
        .map((t) => ({
          id: `ticket-${t.id}`,
          title: `${t.ticketNumber}: ${t.subject}`,
          subtitle: `${t.priority} · ${t.status}`,
          href: `${ROUTES.CRM.SUPPORT}?id=${t.id}`,
          badge: 'Case',
        })),
      ...meetings
        .filter((m) => m.title.toLowerCase().includes(q))
        .slice(0, 3)
        .map((m) => ({
          id: `mtg-${m.id}`,
          title: m.title,
          subtitle: m.accountName || m.contactName || 'Meeting',
          href: ROUTES.CRM.CALENDAR,
          badge: 'Meeting',
        })),
    ];

    return [...recordMatches, ...quickCreates, ...navMatches].slice(0, 14);
  }, [commandQuery, can, accounts, contacts, leads, deals, tickets, meetings]);

  const displayName = profile?.displayName ?? user?.displayName ?? user?.email ?? 'Account';

  async function handleSignOut() {
    await logout();
    router.replace(ROUTES.LOGIN);
  }

  const sidebarBody = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-3.5 border-b border-cl-border flex items-center justify-between shrink-0">
        <Link href={ROUTES.CRM.ROOT} className="flex items-center gap-2.5 font-semibold min-w-0">
          <BrandLogo className="h-7 w-7 shrink-0" />
          {!collapsed && (
            <span className="tracking-[-0.02em] text-sm text-cl-text-primary truncate">
              Craftline <span className="text-cl-primary">CRM</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 cursor-pointer"
          aria-label={collapsed ? 'Expand CRM sidebar' : 'Collapse CRM sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary"
          aria-label="Close CRM navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!collapsed && (
        <div className="p-3 border-b border-cl-border flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-cl-text-secondary truncate">
              {currentOrganization?.name ?? 'Organization'}
            </span>
            <span className="inline-flex items-center rounded-full bg-cl-primary-10 px-2 py-0.5 text-[10px] font-semibold text-cl-primary-deep capitalize shrink-0">
              {currentRole ?? 'member'}
            </span>
          </div>
          {workspaces.length > 0 && (
            <Select
              aria-label="Select CRM workspace"
              value={currentWorkspace?.id ?? ''}
              onChange={(e) => switchWorkspace(e.target.value)}
              options={workspaces.map((ws) => ({ value: ws.id, label: ws.name }))}
              className="h-8 text-xs"
            />
          )}
        </div>
      )}

      <nav className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-4" aria-label="CRM navigation">
        {CRM_NAV_SECTIONS.map((section) => (
          <div key={section.title} className="flex flex-col gap-0.5">
            {!collapsed && (
              <p className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-cl-text-secondary/80">
                {section.title}
              </p>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              const badgeCount = item.badgeKey ? navBadges[item.badgeKey] : 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`cl-nav-link flex items-center gap-2.5 h-8 px-2.5 rounded-[var(--cl-radius-md)] text-[13px] transition-colors ${
                    active
                      ? 'cl-nav-link-active bg-cl-primary-10 text-cl-primary-deep font-semibold'
                      : 'text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                  {!collapsed && badgeCount > 0 && (
                    <span className="inline-flex min-w-5 h-4 px-1.5 items-center justify-center rounded-full bg-cl-border/50 text-[10px] font-semibold text-cl-text-primary tabular-nums">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-2.5 border-t border-cl-border flex flex-col gap-2 shrink-0">
        <Link
          href={ROUTES.DASHBOARD}
          onClick={() => setMobileOpen(false)}
          title={collapsed ? 'Back to Craftline Platform' : undefined}
          className="flex items-center gap-2 h-8 px-2.5 rounded-[var(--cl-radius-md)] text-xs font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Platform Dashboard</span>}
        </Link>

        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <Link
            href={ROUTES.SETTINGS.PROFILE}
            className="flex items-center gap-2 min-w-0 hover:opacity-85"
          >
            <Avatar src={profile?.photoURL ?? user?.photoURL} name={displayName} size="sm" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-cl-text-primary truncate">{displayName}</p>
                <p className="text-[10px] text-cl-text-secondary truncate capitalize">
                  {currentRole ?? 'Member'}
                </p>
              </div>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={handleSignOut}
              className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-error hover:bg-cl-error-10 cursor-pointer shrink-0"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      data-crm-theme={crmTheme}
      className="cl-app-shell crm-workspace min-h-screen flex bg-cl-bg text-cl-text-primary transition-colors duration-200"
    >
      {luxuryTheme && <LuxuryStageBackdrop theme={luxuryTheme} />}
      {/* Desktop CRM Sidebar */}
      <aside
        className={`cl-sidebar-surface hidden lg:flex flex-col border-r border-cl-border bg-cl-surface shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        {sidebarBody}
      </aside>

      {/* Mobile CRM Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="cl-modal-backdrop fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="cl-sidebar-surface relative w-[256px] max-w-[85vw] cl-material-elevated border-r border-cl-border h-full z-10 shadow-cl-lg">
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="cl-header-surface sticky top-0 z-30 h-14 cl-material-chrome border-b border-cl-border px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary"
              aria-label="Open CRM navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-cl-text-secondary font-medium truncate">
                {currentWorkspace?.name ?? 'CRM'}
              </span>
              <span className="hidden sm:inline text-cl-text-secondary">/</span>
              <span className="font-semibold text-cl-text-primary truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Command / Search Bar */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="h-8 px-2.5 sm:w-56 inline-flex items-center justify-between gap-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-xs text-cl-text-secondary hover:text-cl-text-primary hover:border-cl-primary/40 transition-colors cursor-pointer"
              aria-label="Search CRM records and commands"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">Search CRM…</span>
              </span>
              <kbd className="hidden md:inline-flex items-center rounded border border-cl-border bg-cl-bg px-1.5 py-0.5 font-mono text-[10px]">
                ⌘K
              </kbd>
            </button>

            {/* Quick Create Menu */}
            {can('records:create') && (
              <div ref={quickAddRef} className="relative">
                <Button
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setQuickAddOpen((o) => !o)}
                  aria-expanded={quickAddOpen}
                >
                  <span className="hidden sm:inline">Quick Add</span>
                </Button>
                {quickAddOpen && (
                  <div className="cl-popover-surface absolute right-0 top-full mt-1.5 z-40 w-48 rounded-[var(--cl-radius-lg)] border border-cl-border cl-material-elevated p-1.5 shadow-cl-lg">
                    {[
                      { label: 'New Lead', href: `${ROUTES.CRM.LEADS}?new=1` },
                      { label: 'New Account', href: `${ROUTES.CRM.ACCOUNTS}?new=1` },
                      { label: 'New Contact', href: `${ROUTES.CRM.CONTACTS}?new=1` },
                      { label: 'New Deal', href: `${ROUTES.CRM.DEALS}?new=1` },
                      { label: 'New Support Case', href: `${ROUTES.CRM.SUPPORT}?new=1` },
                      { label: 'New Meeting', href: `${ROUTES.CRM.CALENDAR}?new=1` },
                      { label: 'New Task', href: `${ROUTES.CRM.TASKS}?new=1` },
                    ].map((action) => (
                      <Link
                        key={action.href}
                        href={action.href}
                        onClick={() => setQuickAddOpen(false)}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--cl-radius-sm)] text-xs font-medium text-cl-text-primary hover:bg-cl-primary-10 transition-colors"
                      >
                        <Plus className="h-3 w-3 text-cl-primary-deep" />
                        {action.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Refresh Sync */}
            <button
              type="button"
              onClick={() => void refreshCrmData(true)}
              disabled={refreshing}
              title="Refresh CRM data"
              aria-label="Refresh CRM data"
              className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* CRM Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={crmTheme === 'light' ? 'Switch CRM to Dark mode' : 'Switch CRM to Light mode'}
              aria-label="Toggle CRM color theme"
              className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary cursor-pointer"
            >
              {crmTheme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => void openNotificationsPopover()}
                aria-label="CRM notifications"
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-cl-primary-solid text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="cl-popover-surface absolute right-0 top-full mt-1.5 z-40 w-80 max-w-[90vw] rounded-[var(--cl-radius-lg)] border border-cl-border cl-material-elevated p-3 shadow-cl-lg">
                  <div className="flex items-center justify-between pb-2 border-b border-cl-border">
                    <span className="text-xs font-semibold text-cl-text-primary">Notifications</span>
                    <Link
                      href={ROUTES.NOTIFICATIONS}
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-medium text-cl-primary-deep hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {recentNotifications.length === 0 ? (
                    <p className="text-xs text-cl-text-secondary py-4 text-center">
                      You are all caught up.
                    </p>
                  ) : (
                    <ul className="divide-y divide-cl-border max-h-64 overflow-y-auto mt-1">
                      {recentNotifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => void handleMarkNotifRead(n)}
                            className="w-full text-left py-2 px-1.5 rounded hover:bg-cl-primary-10/40 flex items-start justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs truncate ${
                                  n.isRead ? 'text-cl-text-secondary' : 'font-semibold text-cl-text-primary'
                                }`}
                              >
                                {n.title}
                              </p>
                              <p className="text-[11px] text-cl-text-secondary truncate">{n.message}</p>
                              <p className="text-[10px] text-cl-text-secondary/75 mt-0.5">
                                {formatRelativeTime(n.createdAt)}
                              </p>
                            </div>
                            {n.isRead && <Check className="h-3 w-3 text-cl-success shrink-0 mt-0.5" />}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main
          ref={mainRef}
          data-cl-page-stage="true"
          data-cl-pathname={pathname}
          className="cl-page-stage flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto"
        >
          {children}
        </main>
      </div>

      {/* Global CRM Command Palette */}
      <Dialog
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        title="CRM Command & Global Search"
        description="Search accounts, contacts, leads, deals, cases, meetings, or jump to any CRM view"
        maxWidth="lg"
      >
        <div className="flex flex-col gap-3">
          <Input
            placeholder="Type a record name, case #, email, company, or command…"
            value={commandQuery}
            onChange={(e) => setCommandQuery(e.target.value)}
            autoFocus
          />
          <div className="flex flex-col gap-1 max-h-80 overflow-y-auto">
            {commandResults.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-6 text-center">
                No matching CRM records or commands.
              </p>
            ) : (
              commandResults.map((res) => (
                <Link
                  key={res.id}
                  href={res.href}
                  onClick={() => {
                    setCommandOpen(false);
                    setCommandQuery('');
                  }}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--cl-radius-md)] hover:bg-cl-primary-10 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-cl-text-primary truncate">{res.title}</p>
                    <p className="text-xs text-cl-text-secondary truncate">{res.subtitle}</p>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-cl-bg border border-cl-border text-cl-text-secondary shrink-0">
                    {res.badge}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export function CrmShell({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <CrmDataProvider>
        <CrmShellInner>{children}</CrmShellInner>
      </CrmDataProvider>
    </AuthGuard>
  );
}
