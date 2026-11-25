'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Blocks,
  Building2,
  Check,
  CheckCircle2,
  Layers,
  Users,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { PendingInvitationsPanel } from '@/components/workspace/pending-invitations-panel';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { useTheme, type ThemeMode } from '@/lib/contexts/theme-context';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import { BUSINESS_TYPES } from '@/lib/types/organization';
import { createOrganization } from '@/lib/services/organization-service';
import { createWorkspace } from '@/lib/services/workspace-service';
import { activateWorkspaceModule } from '@/lib/services/module-service';
import { updateAccountProfile } from '@/lib/services/auth-service';
import { updateUserPreferences, updateUserProfile } from '@/lib/services/user-service';
import { logActivity } from '@/lib/services/activity-service';
import { ThemedBackground } from '@/components/ui/themed-background';
import {
  appendInviteParam,
  readPendingInviteId,
  sanitizeInviteParam,
  savePendingInviteId,
} from '@/lib/utils/invitations';
import {
  validateDisplayName,
  validateOrganizationName,
  validateWorkspaceName,
} from '@/lib/utils/validation';

const TOTAL_STEPS = 5;

const STEP_LABELS = [
  'Profile',
  'Organization',
  'Workspace',
  'Modules',
  'Complete',
];

function OnboardingWizard() {
  const { user, profile, refreshUserAndProfile } = useAuth();
  const { workspaces, refreshWorkspaceData } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();
  const [dismissedInvite, setDismissedInvite] = useState(false);

  const [step, setStep] = useState<number>(() => {
    const saved = profile?.onboardingStep ?? 1;
    return saved >= 1 && saved <= TOTAL_STEPS ? saved : 1;
  });

  // Step 1: Profile
  const [displayName, setDisplayName] = useState(profile?.displayName ?? user?.displayName ?? '');

  // Step 2: Business / Organization
  const [orgName, setOrgName] = useState('');
  const [businessType, setBusinessType] = useState<string>(BUSINESS_TYPES[0]);
  const [orgDescription, setOrgDescription] = useState('');

  // Step 3: Workspace & preferences
  const [workspaceName, setWorkspaceName] = useState('Main Workspace');
  const [workspaceDescription, setWorkspaceDescription] = useState('');

  // Step 4: Initial module selection (only available modules can be toggled)
  const [selectedModules, setSelectedModules] = useState<string[]>(['crm']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (queryInvite) {
      savePendingInviteId(queryInvite);
    }
  }, [queryInvite]);

  useEffect(() => {
    if (profile?.onboardingComplete) {
      router.replace(appendInviteParam(ROUTES.DASHBOARD, dismissedInvite ? null : inviteId));
    }
  }, [profile?.onboardingComplete, router, inviteId, dismissedInvite]);

  async function persistStep(nextStep: number) {
    setStep(nextStep);
    if (user?.uid) {
      updateUserProfile(user.uid, { onboardingStep: nextStep }).catch(() => {
        // Non-fatal progress save
      });
    }
  }

  function toggleModule(moduleId: string) {
    setSelectedModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  }

  async function handleNextStep(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (step === 1) {
      const check = validateDisplayName(displayName);
      if (!check.valid) {
        setError(check.error ?? 'Invalid name.');
        return;
      }
      setSubmitting(true);
      try {
        await updateAccountProfile({ displayName, photoURL: profile?.photoURL ?? null });
        await persistStep(2);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save profile.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (step === 2) {
      const check = validateOrganizationName(orgName);
      if (!check.valid) {
        setError(check.error ?? 'Invalid organization name.');
        return;
      }
      await persistStep(3);
      return;
    }

    if (step === 3) {
      const check = validateWorkspaceName(workspaceName);
      if (!check.valid) {
        setError(check.error ?? 'Invalid workspace name.');
        return;
      }
      await persistStep(4);
      return;
    }

    if (step === 4) {
      await persistStep(5);
      return;
    }

    // Step 5: Finalize organization, workspace, modules, and onboarding flag
    if (!user) return;
    setSubmitting(true);
    try {
      // Duplicate workspace prevention
      if (workspaces.length > 0) {
        await updateUserProfile(user.uid, { onboardingComplete: true, onboardingStep: TOTAL_STEPS });
        await refreshUserAndProfile();
        router.replace(ROUTES.DASHBOARD);
        return;
      }

      const org = await createOrganization(user.uid, {
        name: orgName,
        description: orgDescription,
        businessType,
      });

      const ws = await createWorkspace(
        {
          uid: user.uid,
          displayName: displayName.trim() || user.email || 'Owner',
          email: user.email ?? '',
          photoURL: profile?.photoURL ?? user.photoURL,
        },
        {
          organizationId: org.id,
          organizationName: org.name,
          organizationBusinessType: org.businessType,
          name: workspaceName,
          description: workspaceDescription,
        }
      );

      for (const moduleId of selectedModules) {
        await activateWorkspaceModule({
          workspaceId: ws.id,
          organizationId: org.id,
          moduleId,
          activatedBy: user.uid,
        });
      }

      await Promise.all([
        updateUserPreferences(user.uid, {
          theme,
          lastOrganizationId: org.id,
          lastWorkspaceId: ws.id,
        }),
        updateUserProfile(user.uid, {
          onboardingComplete: true,
          onboardingStep: TOTAL_STEPS,
        }),
        logActivity({
          userId: user.uid,
          workspaceId: ws.id,
          organizationId: org.id,
          action: 'workspace.created',
          entityType: 'workspace',
          entityId: ws.id,
          metadata: { workspaceName: ws.name, organizationName: org.name },
        }),
      ]);

      await Promise.all([refreshUserAndProfile(), refreshWorkspaceData()]);
      addToast('success', 'Your Craftline workspace is ready.');
      router.replace(ROUTES.DASHBOARD);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete onboarding. Please check your connection and permissions.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-cl-bg text-cl-text-primary flex flex-col">
      <div className="sticky top-3 z-20 px-4 sm:px-6 w-full">
        <header className="max-w-3xl mx-auto h-14 rounded-2xl cl-liquid-glass px-4 sm:px-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold">
            <BrandLogo className="h-7 w-7" />
            <span className="tracking-[-0.01em] text-base">CRAFTLINE</span>
          </div>
          <span className="font-mono text-xs text-cl-text-secondary tabular-nums">
            Step {step} / {TOTAL_STEPS}
          </span>
        </header>
      </div>

      <main className="relative flex-1 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
        <ThemedBackground variant="horizon" opacityClass="opacity-25" />
        <div className="relative z-10 w-full max-w-xl flex flex-col gap-5">
          <PendingInvitationsPanel
            highlightedInviteId={dismissedInvite ? null : inviteId}
            onClearHighlightedInvite={() => {
              setDismissedInvite(true);
              if (queryInvite) {
                router.replace(ROUTES.ONBOARDING);
              }
            }}
            onAccepted={async () => {
              router.replace(ROUTES.DASHBOARD);
            }}
          />

          {/* Progress indicator */}
          <nav aria-label="Onboarding progress" className="grid grid-cols-5 gap-2">
            {STEP_LABELS.map((label, idx) => {
              const num = idx + 1;
              const isCompleted = num < step;
              const isCurrent = num === step;
              return (
                <div key={label} className="flex flex-col gap-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      isCompleted || isCurrent ? 'bg-cl-primary' : 'bg-cl-border'
                    }`}
                  />
                  <span
                    className={`text-xs truncate ${
                      isCurrent
                        ? 'font-medium text-cl-text-primary'
                        : 'text-cl-text-secondary'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </nav>

          <Card padding="lg" className="cl-material-elevated shadow-cl-lg">
            <form onSubmit={handleNextStep} className="flex flex-col gap-5">
              {error && (
                <div
                  className="rounded-[var(--cl-radius-md)] border border-cl-error/40 bg-cl-error-10 px-3 py-2.5 text-sm text-cl-error"
                  role="alert"
                >
                  {error}
                </div>
              )}

              {step === 1 && (
                <>
                  <CardHeader>
                    <CardTitle className="text-xl">Welcome to Craftline</CardTitle>
                    <CardDescription>
                      Confirm your personal profile details before setting up your organization.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4 pt-2">
                    <Input
                      label="Your full name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Morgan"
                      required
                    />
                    <Input
                      label="Account email"
                      value={user?.email ?? ''}
                      disabled
                      hint="Verified account email."
                    />
                  </CardContent>
                </>
              )}

              {step === 2 && (
                <>
                  <CardHeader>
                    <CardTitle className="text-xl">Create your organization</CardTitle>
                    <CardDescription>
                      Organizations are top-level tenants that isolate your company data and teams.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4 pt-2">
                    <Input
                      label="Business / Organization name"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Acme Operations Ltd."
                      required
                    />
                    <Select
                      label="Business type"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      options={BUSINESS_TYPES.map((t) => ({ value: t, label: t }))}
                    />
                    <Textarea
                      label="Business description (optional)"
                      value={orgDescription}
                      onChange={(e) => setOrgDescription(e.target.value)}
                      placeholder="Brief overview of what your organization does…"
                    />
                  </CardContent>
                </>
              )}

              {step === 3 && (
                <>
                  <CardHeader>
                    <CardTitle className="text-xl">Set up your first workspace</CardTitle>
                    <CardDescription>
                      Workspaces organize modules, members, and activity inside your organization.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4 pt-2">
                    <Input
                      label="Workspace name"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="Main Workspace"
                      required
                    />
                    <Textarea
                      label="Workspace description (optional)"
                      value={workspaceDescription}
                      onChange={(e) => setWorkspaceDescription(e.target.value)}
                      placeholder="Primary operating workspace for our core team"
                    />
                    <Select
                      label="Interface theme"
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as ThemeMode)}
                      options={[
                        { value: 'system', label: 'System default' },
                        { value: 'light', label: 'Light theme' },
                        { value: 'dark', label: 'Dark theme' },
                      ]}
                    />
                  </CardContent>
                </>
              )}

              {step === 4 && (
                <>
                  <CardHeader>
                    <CardTitle className="text-xl">Select initial modules</CardTitle>
                    <CardDescription>
                      Activate the modules you need now. You can add or remove modules anytime.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 pt-2">
                    {MODULE_REGISTRY.slice(0, 4).map((mod) => {
                      const available = mod.status === 'available';
                      const selected = selectedModules.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          disabled={!available}
                          onClick={() => available && toggleModule(mod.id)}
                          className={`flex items-start justify-between gap-3 p-3.5 rounded-[var(--cl-radius-md)] border text-left transition-colors ${
                            !available
                              ? 'border-cl-border opacity-60 cursor-not-allowed bg-cl-bg/40'
                              : selected
                                ? 'border-cl-primary bg-cl-primary-10 cursor-pointer'
                                : 'border-cl-border hover:border-cl-text-secondary cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="h-8 w-8 rounded-[var(--cl-radius-md)] bg-cl-surface border border-cl-border flex items-center justify-center shrink-0">
                              <Users className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-cl-text-primary">
                                  {mod.name}
                                </span>
                                <Badge variant={available ? 'success' : 'default'}>
                                  {available ? 'Available' : 'Coming soon'}
                                </Badge>
                              </div>
                              <p className="text-xs text-cl-text-secondary mt-0.5">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                          {available && (
                            <span
                              className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 border ${
                                selected
                                  ? 'bg-cl-primary border-cl-primary text-white'
                                  : 'border-cl-border'
                              }`}
                            >
                              {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </CardContent>
                </>
              )}

              {step === 5 && (
                <>
                  <CardHeader>
                    <div className="h-10 w-10 rounded-[var(--cl-radius-lg)] bg-cl-success-10 flex items-center justify-center mb-2">
                      <CheckCircle2 className="h-5 w-5 text-cl-success" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-xl">Ready to launch</CardTitle>
                    <CardDescription>
                      Review your setup summary before creating your organization and workspace.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 pt-2 text-sm">
                    <div className="rounded-[var(--cl-radius-md)] border border-cl-border p-3.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-cl-text-secondary flex items-center gap-1.5">
                          <Building2 className="h-4 w-4" aria-hidden="true" /> Organization
                        </span>
                        <span className="font-medium text-cl-text-primary">{orgName} ({businessType})</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-cl-text-secondary flex items-center gap-1.5">
                          <Layers className="h-4 w-4" aria-hidden="true" /> Workspace
                        </span>
                        <span className="font-medium text-cl-text-primary">{workspaceName}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-cl-text-secondary flex items-center gap-1.5">
                          <Blocks className="h-4 w-4" aria-hidden="true" /> Initial modules
                        </span>
                        <span className="font-medium text-cl-text-primary">
                          {selectedModules.length > 0 ? selectedModules.join(', ').toUpperCase() : 'None'}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-cl-border">
                {step > 1 ? (
                  <Button
                    variant="outline"
                    onClick={() => persistStep(step - 1)}
                    disabled={submitting}
                    icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                  >
                    Back
                  </Button>
                ) : (
                  <div />
                )}

                <Button
                  type="submit"
                  loading={submitting}
                  icon={step < TOTAL_STEPS ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : undefined}
                >
                  {step === TOTAL_STEPS ? 'Create workspace & launch' : 'Continue'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </main>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <AuthGuard requireVerified>
      <Suspense fallback={<LoadingScreen message="Loading onboarding…" />}>
        <OnboardingWizard />
      </Suspense>
    </AuthGuard>
  );
}
