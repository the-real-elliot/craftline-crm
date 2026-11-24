'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Blocks,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useTheme } from '@/lib/contexts/theme-context';
import { ROUTES } from '@/lib/constants/routes';
import { getModuleById } from '@/lib/constants/modules';
import { createWorkspace } from '@/lib/services/workspace-service';
import { validateWorkspaceName } from '@/lib/utils/validation';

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
  const { resolvedTheme, setTheme } = useTheme();
  const { addToast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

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
    const items = [
      ...CORE_NAV.map((n) => ({ label: n.label, href: n.href, category: 'Platform' })),
      { label: 'Profile Settings', href: ROUTES.SETTINGS.PROFILE, category: 'Settings' },
      { label: 'Organization Settings', href: ROUTES.SETTINGS.ORGANIZATION, category: 'Settings' },
      { label: 'Workspace Settings', href: ROUTES.SETTINGS.WORKSPACE, category: 'Settings' },
      { label: 'Team Management', href: ROUTES.SETTINGS.TEAM, category: 'Settings' },
      { label: 'Security Settings', href: ROUTES.SETTINGS.SECURITY, category: 'Settings' },
      { label: 'Appearance', href: ROUTES.SETTINGS.APPEARANCE, category: 'Settings' },
      ...activeModules.map((m) => ({
        label: `${m.name} Module`,
        href: ROUTES.MODULES,
        category: 'Active Module',
      })),
    ];
    if (!q) return items.slice(0, 8);
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
    );
  }, [searchQuery, activeModules]);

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
          <span className="h-7 w-7 rounded-[var(--cl-radius-md)] bg-cl-primary flex items-center justify-center text-white shrink-0">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          {!collapsed && <span className="tracking-tight text-sm truncate">CRAFTLINE</span>}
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
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium text-cl-text-secondary truncate">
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
            <div className="relative">
              <select
                aria-label="Select workspace"
                value={currentWorkspace?.id ?? ''}
                onChange={(e) => switchWorkspace(e.target.value)}
                className="w-full h-8 appearance-none rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg px-2.5 pr-7 text-xs font-medium text-cl-text-primary focus:outline-none focus:ring-2 focus:ring-cl-primary"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-cl-text-secondary" />
            </div>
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
          const active =
            pathname === item.href ||
            (item.href !== ROUTES.DASHBOARD && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-[var(--cl-radius-md)] text-sm transition-colors ${
                active
                  ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                  : 'text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary'
              }`}
              title={collapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {!collapsed && (
          <div className="mt-4 pt-3 border-t border-cl-border">
            <p className="px-2.5 mb-1.5 text-[11px] font-medium text-cl-text-secondary">
              Active Modules
            </p>
            {activeModules.length === 0 ? (
              <Link
                href={ROUTES.MODULES}
                className="block px-2.5 py-1.5 text-xs text-cl-text-secondary hover:text-cl-primary-deep"
              >
                No modules active — Browse
              </Link>
            ) : (
              activeModules.map((mod) =>
                mod.id === 'crm' ? (
                  <div key={mod.id} className="flex flex-col gap-0.5">
                    <Link
                      href={ROUTES.CRM.ROOT}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm ${
                        pathname.startsWith(ROUTES.CRM.ROOT)
                          ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                          : 'text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">CRM</span>
                      </span>
                      <Badge variant="success">On</Badge>
                    </Link>
                    <div className="pl-5 flex flex-col gap-0.5 mt-0.5">
                      {[
                        { href: ROUTES.CRM.ROOT, label: 'Overview' },
                        { href: ROUTES.CRM.CONTACTS, label: 'Contacts' },
                        { href: ROUTES.CRM.LEADS, label: 'Leads' },
                        { href: ROUTES.CRM.PIPELINE, label: 'Pipeline' },
                        { href: ROUTES.CRM.DEALS, label: 'Deals' },
                        { href: ROUTES.CRM.TASKS, label: 'Tasks' },
                      ].map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setMobileOpen(false)}
                          className={`h-7 px-2 flex items-center rounded-[var(--cl-radius-sm)] text-xs transition-colors ${
                            pathname === sub.href
                              ? 'text-cl-primary-deep font-medium bg-cl-primary-10/60'
                              : 'text-cl-text-secondary hover:text-cl-text-primary'
                          }`}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : (
                  <Link
                    key={mod.id}
                    href={ROUTES.MODULES}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{mod.name}</span>
                    </span>
                    <Badge variant="success">On</Badge>
                  </Link>
                )
              )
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
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-cl-bg text-cl-text-primary">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-cl-border bg-cl-surface shrink-0 transition-[width] duration-[var(--cl-duration-normal)] ${
          collapsed ? 'w-16' : 'w-[260px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[260px] max-w-[85vw] bg-cl-surface border-r border-cl-border h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-14 border-b border-cl-border bg-cl-surface px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border text-cl-text-secondary"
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="h-8 px-2.5 inline-flex items-center gap-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg text-xs text-cl-text-secondary hover:text-cl-text-primary cursor-pointer"
              aria-label="Global search"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search…</span>
            </button>

            <Link
              href={ROUTES.NOTIFICATIONS}
              className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 transition-colors cursor-pointer"
              aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Dialog */}
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick navigation"
        description="Jump to a workspace page, module, or settings section."
      >
        <div className="flex flex-col gap-3">
          <Input
            placeholder="Type to filter…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
            {searchResults.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4 text-center">No matching results.</p>
            ) : (
              searchResults.map((item) => (
                <Link
                  key={`${item.category}-${item.label}`}
                  href={item.href}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-[var(--cl-radius-md)] hover:bg-cl-primary-10 text-sm"
                >
                  <span className="font-medium text-cl-text-primary">{item.label}</span>
                  <span className="text-xs text-cl-text-secondary">{item.category}</span>
                </Link>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {/* Create Workspace Dialog */}
      <Dialog
        open={newWsOpen}
        onClose={() => setNewWsOpen(false)}
        title="Create workspace"
        description={`Add a new workspace inside ${currentOrganization?.name ?? 'your organization'}.`}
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
