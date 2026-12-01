'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Blocks,
  Building2,
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { SidebarModuleGroup } from '@/components/layout/sidebar-module-group';
import { Avatar } from '@/components/ui/avatar';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import { getModuleById } from '@/lib/constants/modules';
import { createWorkspace } from '@/lib/services/workspace-service';
import { subscribeToUserUnreadNotifications } from '@/lib/services/notification-service';
import { validateWorkspaceName } from '@/lib/utils/validation';
import { useCustomThemeMotion } from '@/lib/hooks/use-custom-theme-motion';
import { usePendingStageTransition } from '@/components/layout/route-transition';
import { useTheme, isLuxuryTheme } from '@/lib/contexts/theme-context';
import { LuxuryStageBackdrop } from '@/components/theme/luxury-stage-backdrop';

gsap.registerPlugin(useGSAP);

const CORE_NAV = [
  { href: ROUTES.DASHBOARD, label: 'Dashboard', icon: Home },
  { href: ROUTES.MODULES, label: 'Modules', icon: Blocks },
  { href: ROUTES.NOTIFICATIONS, label: 'Notifications', icon: Bell },
  { href: ROUTES.SETTINGS.ROOT, label: 'Settings', icon: Settings },
];

function getBreadcrumbs(pathname: string): { label: string; href: string }[] {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return [{ label: 'Dashboard', href: ROUTES.DASHBOARD }];

  return segments.map((seg, idx) => {
    const href = '/' + segments.slice(0, idx + 1).join('/');
    const label = seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
    return { label, href };
  });
}

function PlatformShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, logout } = useAuth();
  const {
    currentOrganization,
    workspaces,
    currentWorkspace,
    currentRole,
    workspaceModules,
    switchWorkspace,
    refreshWorkspaceData,
  } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const { theme } = useTheme();
  const luxuryTheme = isLuxuryTheme(theme) ? theme : null;

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);
  const [unreadCountState, setUnreadCountState] = useState<{
    scopeKey: string;
    count: number;
  }>({ scopeKey: '', count: 0 });

  const searchListRef = useRef<HTMLDivElement>(null);
  const drawerPanelRef = useRef<HTMLElement>(null);
  const drawerScrimRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useCustomThemeMotion(mainRef, pathname);
  usePendingStageTransition(mainRef, pathname);

  const unreadScopeKey = user?.uid
    ? `${user.uid}:${currentWorkspace?.id ?? 'none'}`
    : null;
  const unreadNotificationsCount =
    unreadScopeKey && unreadCountState.scopeKey === unreadScopeKey
      ? unreadCountState.count
      : 0;

  useEffect(() => {
    if (!user?.uid || !unreadScopeKey) return;
    return subscribeToUserUnreadNotifications(
      user.uid,
      currentWorkspace?.id ?? null,
      (count) => {
        setUnreadCountState({ scopeKey: unreadScopeKey, count });
      }
    );
  }, [user?.uid, currentWorkspace?.id, unreadScopeKey]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette search
  useEffect(() => {
    function handleGlobalKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  useGSAP(
    () => {
      if (!mobileOpen || !drawerPanelRef.current || !drawerScrimRef.current) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      gsap.fromTo(
        drawerScrimRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.18, ease: 'power2.out' }
      );
      gsap.fromTo(
        drawerPanelRef.current,
        { x: -240 },
        { x: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform' }
      );
    },
    { dependencies: [mobileOpen] }
  );

  const activeModules = useMemo(
    () =>
      workspaceModules
        .filter((m) => m.isActive)
        .map((m) => getModuleById(m.moduleId))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [workspaceModules]
  );

  const breadcrumbs = useMemo(() => getBreadcrumbs(pathname), [pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const moduleEntries = activeModules.flatMap((m) =>
      (m.navItems ?? [{ label: m.name, href: m.baseHref ?? ROUTES.MODULES }]).map((nav) => ({
        label: `${m.name}: ${nav.label}`,
        href: nav.href,
        category: 'Active Module',
      }))
    );

    const items = [
      ...CORE_NAV.map((n) => ({ label: n.label, href: n.href, category: 'Platform' })),
      ...moduleEntries,
      { label: 'Profile Settings', href: ROUTES.SETTINGS.PROFILE, category: 'Settings' },
      { label: 'Organization Settings', href: ROUTES.SETTINGS.ORGANIZATION, category: 'Settings' },
      { label: 'Workspace Settings', href: ROUTES.SETTINGS.WORKSPACE, category: 'Settings' },
      { label: 'Team Management', href: ROUTES.SETTINGS.TEAM, category: 'Settings' },
      { label: 'Security Settings', href: ROUTES.SETTINGS.SECURITY, category: 'Settings' },
      { label: 'Appearance', href: ROUTES.SETTINGS.APPEARANCE, category: 'Settings' },
    ];
    if (!q) return items.slice(0, 8);
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
    );
  }, [searchQuery, activeModules]);

  useGSAP(
    () => {
      if (!searchOpen || !searchListRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          searchListRef.current,
          { opacity: 0, y: 4 },
          { opacity: 1, y: 0, duration: 0.16, ease: 'power2.out', clearProps: 'transform' }
        );
      });
      return () => mm.revert();
    },
    { dependencies: [searchOpen, searchQuery] }
  );

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !currentOrganization) return;

    const check = validateWorkspaceName(newWsName);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid workspace name.');
      return;
    }

    setCreatingWs(true);
    try {
      const ws = await createWorkspace(
        {
          uid: user.uid,
          displayName: profile?.displayName ?? user.displayName ?? user.email ?? 'Owner',
          email: user.email ?? '',
          photoURL: profile?.photoURL ?? user.photoURL,
        },
        {
          organizationId: currentOrganization.id,
          organizationName: currentOrganization.name,
          organizationBusinessType: currentOrganization.businessType,
          name: newWsName,
          description: newWsDesc,
        }
      );
      await refreshWorkspaceData();
      await switchWorkspace(ws.id);
      setNewWsOpen(false);
      setNewWsName('');
      setNewWsDesc('');
      addToast('success', `Workspace "${ws.name}" created.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setCreatingWs(false);
    }
  }

  async function handleSignOut() {
    await logout();
    router.replace(ROUTES.LOGIN);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="h-14 px-3.5 border-b border-cl-border flex items-center justify-between shrink-0">
        <Link href={ROUTES.DASHBOARD} className="flex items-center gap-2.5 font-semibold min-w-0">
          <BrandLogo className="h-7 w-7" />
          {!collapsed && <span className="tracking-[-0.01em] text-sm truncate">CRAFTLINE</span>}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 cursor-pointer"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace selector */}
      {!collapsed && (
        <div className="p-3 border-b border-cl-border">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-cl-text-secondary truncate">
              {currentOrganization?.name ?? 'Organization'}
            </span>
            {can('workspace:create') && currentOrganization && (
              <button
                type="button"
                onClick={() => setNewWsOpen(true)}
                className="text-cl-primary-deep hover:text-cl-primary cursor-pointer"
                title="Create workspace"
                aria-label="Create workspace"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {workspaces.length > 0 ? (
            <Select
              aria-label="Select workspace"
              value={currentWorkspace?.id ?? ''}
              onChange={(e) => switchWorkspace(e.target.value)}
              options={workspaces.map((ws) => ({ value: ws.id, label: ws.name }))}
              className="h-8 text-xs"
            />
          ) : (
            <Link
              href={ROUTES.ONBOARDING}
              className="text-xs font-medium text-cl-primary-deep hover:underline"
            >
              Complete workspace setup
            </Link>
          )}
        </div>
      )}

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1" aria-label="Main navigation">
        {CORE_NAV.map((item) => {
          const Icon = item.icon;
          const isNotifications = item.href === ROUTES.NOTIFICATIONS;
          const active =
            pathname === item.href ||
            (item.href !== ROUTES.DASHBOARD && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`cl-nav-link flex items-center gap-2.5 h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm transition-colors ${
                active
                  ? 'cl-nav-link-active bg-cl-primary-10 text-cl-primary-deep font-medium'
                  : 'text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary'
              }`}
              title={
                collapsed
                  ? isNotifications && unreadNotificationsCount > 0
                    ? `${item.label} (${unreadNotificationsCount} unread)`
                    : item.label
                  : undefined
              }
            >
              <span className="relative inline-flex shrink-0">
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {collapsed && isNotifications && unreadNotificationsCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-cl-primary"
                    aria-hidden="true"
                  />
                )}
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && isNotifications && unreadNotificationsCount > 0 && (
                <span className="ml-auto inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-cl-primary-solid text-[11px] font-semibold text-white tabular-nums">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </Link>
          );
        })}

        {!collapsed && (
          <div className="mt-4 pt-3 border-t border-cl-border">
            <p className="px-2.5 mb-2 text-xs font-medium text-cl-text-secondary">
              Active modules
            </p>
            {activeModules.length === 0 ? (
              <Link
                href={ROUTES.MODULES}
                onClick={() => setMobileOpen(false)}
                className="block px-2.5 py-1.5 text-xs text-cl-text-secondary hover:text-cl-primary-deep"
              >
                No modules active — Browse
              </Link>
            ) : (
              <div className="flex flex-col gap-1">
                {activeModules.map((mod) => (
                  <SidebarModuleGroup
                    key={`${currentWorkspace?.id ?? 'default'}-${mod.id}`}
                    module={mod}
                    workspaceId={currentWorkspace?.id ?? 'default'}
                    pathname={pathname}
                    onNavigate={() => setMobileOpen(false)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* User footer */}
      <div className="p-3 border-t border-cl-border flex items-center justify-between gap-2 shrink-0">
        <Link
          href={ROUTES.SETTINGS.PROFILE}
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0 hover:opacity-85"
        >
          <Avatar
            src={profile?.photoURL ?? user?.photoURL}
            name={profile?.displayName ?? user?.email ?? 'User'}
            size="sm"
          />
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-xs font-medium text-cl-text-primary truncate">
                {profile?.displayName ?? user?.displayName ?? 'Account'}
              </p>
              <p className="text-[11px] text-cl-text-secondary truncate capitalize">
                {currentRole ?? 'Member'}
              </p>
            </div>
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={handleSignOut}
            className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-error hover:bg-cl-error-10 cursor-pointer"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="cl-app-shell min-h-screen flex bg-cl-bg text-cl-text-primary">
      {luxuryTheme && <LuxuryStageBackdrop theme={luxuryTheme} />}
      {/* Desktop Sidebar */}
      <aside
        className={`cl-sidebar-surface hidden lg:flex flex-col border-r border-cl-border bg-cl-surface shrink-0 transition-[width] duration-[var(--cl-duration-normal)] ${
          collapsed ? 'w-16' : 'w-[260px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            ref={drawerScrimRef}
            className="cl-modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={drawerPanelRef}
            className="cl-sidebar-surface relative w-[260px] max-w-[85vw] cl-material-elevated border-r border-cl-border h-full z-10 shadow-cl-lg"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Sticky Header */}
        <header className="cl-header-surface sticky top-0 z-30 h-14 border-b border-cl-border bg-cl-surface px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm truncate">
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.href} className="flex items-center gap-1.5 truncate">
                  {idx > 0 && <span className="text-cl-text-secondary">/</span>}
                  <Link
                    href={crumb.href}
                    className={
                      idx === breadcrumbs.length - 1
                        ? 'font-medium text-cl-text-primary truncate'
                        : 'text-cl-text-secondary hover:text-cl-text-primary truncate'
                    }
                  >
                    {crumb.label}
                  </Link>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="h-8 px-2.5 inline-flex items-center gap-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg text-xs text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface transition-colors cursor-pointer"
              aria-label="Global search"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden md:inline-flex items-center rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-surface px-1.5 py-0.5 font-mono text-[10px] text-cl-text-secondary">
                ⌘K
              </kbd>
            </button>

              <Link
                href={ROUTES.NOTIFICATIONS}
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface transition-colors"
                aria-label={
                  unreadNotificationsCount > 0
                    ? `Notifications (${unreadNotificationsCount} unread)`
                    : 'Notifications'
                }
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {unreadNotificationsCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-cl-primary-solid text-[10px] font-semibold leading-none text-white tabular-nums"
                    aria-hidden="true"
                  >
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </span>
                )}
              </Link>

              <Link
                href={ROUTES.SETTINGS.PROFILE}
                aria-label="Open profile settings"
                className="ml-0.5 rounded-full ring-1 ring-inset ring-cl-border hover:ring-cl-primary/60 transition-colors"
              >
                <Avatar
                  src={profile?.photoURL ?? user?.photoURL}
                  name={profile?.displayName ?? user?.displayName ?? user?.email ?? 'User'}
                  size="sm"
                />
              </Link>
            </div>
          </header>

        {/* Page Content */}
        <main
          ref={mainRef}
          data-cl-page-stage="true"
          data-cl-pathname={pathname}
          className="cl-page-stage flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto"
        >
          {children}
        </main>
      </div>

      {/* Global Command Palette Search */}
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick navigation"
        description="Jump to any workspace page, active module, or setting"
      >
        <div className="flex flex-col gap-3">
          <Input
            placeholder="Filter pages and modules"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <div ref={searchListRef} className="flex flex-col gap-1 max-h-64 overflow-y-auto">
            {searchResults.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4 text-center">No matching results.</p>
            ) : (
              searchResults.map((item) => (
                <Link
                  key={`${item.category}-${item.label}`}
                  href={item.href}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-[var(--cl-radius-md)] hover:bg-cl-primary-10 text-sm transition-colors"
                >
                  <span className="font-medium text-cl-text-primary">{item.label}</span>
                  <span className="font-mono text-xs text-cl-text-secondary">{item.category}</span>
                </Link>
              ))
            )}
          </div>
          <div className="pt-2 border-t border-cl-border flex items-center justify-between text-[11px] text-cl-text-secondary">
            <span>Navigate with Tab / Enter</span>
            <span>
              <kbd className="rounded-[var(--cl-radius-sm)] border border-cl-border px-1.5 py-0.5 font-mono">
                Esc
              </kbd>{' '}
              to close
            </span>
          </div>
        </div>
      </Dialog>

      {/* Create Workspace Dialog */}
      <Dialog
        open={newWsOpen}
        onClose={() => setNewWsOpen(false)}
        title="Create workspace"
        description={`Add a new workspace inside ${currentOrganization?.name ?? 'your organization'}`}
      >
        <form onSubmit={handleCreateWorkspace} className="flex flex-col gap-4">
          <Input
            label="Workspace name"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="e.g. Sales Operations"
            required
          />
          <Textarea
            label="Description (optional)"
            value={newWsDesc}
            onChange={(e) => setNewWsDesc(e.target.value)}
            placeholder="Purpose of this workspace"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewWsOpen(false)} disabled={creatingWs}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingWs}>
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Create workspace
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function PlatformShell({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <PlatformShellInner>{children}</PlatformShellInner>
    </AuthGuard>
  );
}
