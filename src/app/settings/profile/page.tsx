'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Mail, ShieldAlert, Trash2 } from 'lucide-react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/lib/hooks/use-auth';
import { useTheme, type ThemeMode } from '@/lib/contexts/theme-context';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import {
  deleteCurrentAccount,
  resendVerificationEmail,
  sendPasswordReset,
  updateAccountProfile,
} from '@/lib/services/auth-service';
import { getUserPreferences, updateUserPreferences } from '@/lib/services/user-service';
import { validateDisplayName } from '@/lib/utils/validation';
import { formatDate } from '@/lib/utils/format';

function ProfileSettingsContent() {
  const { user, profile, refreshUserAndProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const router = useRouter();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? user?.displayName ?? '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL ?? user?.photoURL ?? '');
  const [nameError, setNameError] = useState<string | undefined>();
  const [savingProfile, setSavingProfile] = useState(false);

  const [emailUpdates, setEmailUpdates] = useState(true);
  const [inAppAlerts, setInAppAlerts] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [sendingReset, setSendingReset] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    let mounted = true;
    getUserPreferences(user.uid)
      .then((prefs) => {
        if (!mounted) return;
        setEmailUpdates(prefs.notificationSettings.emailUpdates);
        setInAppAlerts(prefs.notificationSettings.inAppAlerts);
      })
      .catch(() => {
        // Non-fatal: keep defaults
      });
    return () => {
      mounted = false;
    };
  }, [user?.uid]);

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const check = validateDisplayName(displayName);
    setNameError(check.error);
    if (!check.valid) return;

    const trimmedPhoto = photoURL.trim();
    if (trimmedPhoto && !/^https?:\/\/.+/i.test(trimmedPhoto)) {
      addToast('error', 'Profile image URL must start with http:// or https://');
      return;
    }

    setSavingProfile(true);
    try {
      await updateAccountProfile({
        displayName,
        photoURL: trimmedPhoto || null,
      });
      await refreshUserAndProfile();
      addToast('success', 'Profile updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleThemeChange(nextTheme: ThemeMode) {
    setTheme(nextTheme);
    if (!user?.uid) return;
    try {
      await updateUserPreferences(user.uid, { theme: nextTheme });
      addToast('success', 'Theme preference saved.');
    } catch {
      addToast('warning', 'Theme applied locally, but could not sync to Firestore.');
    }
  }

  async function handleSavePreferences() {
    if (!user?.uid) return;
    setSavingPrefs(true);
    try {
      await updateUserPreferences(user.uid, {
        notificationSettings: { emailUpdates, inAppAlerts },
      });
      addToast('success', 'Account preferences saved.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handlePasswordReset() {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendPasswordReset(user.email);
      addToast('success', `Password reset link sent to ${user.email}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSendingReset(false);
    }
  }

  async function handleResendVerification() {
    setSendingVerify(true);
    try {
      await resendVerificationEmail();
      addToast('success', 'Verification email sent.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setSendingVerify(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDeleteError(null);

    if (!deletePassword) {
      setDeleteError('Current password is required.');
      return;
    }
    if (deleteConfirmText !== 'DELETE') {
      setDeleteError('Type DELETE to confirm account deletion.');
      return;
    }

    setDeletingAccount(true);
    try {
      await deleteCurrentAccount(deletePassword);
      setDeleteDialogOpen(false);
      addToast('success', 'Your account has been permanently deleted.');
      router.replace(ROUTES.HOME);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="min-h-screen bg-cl-bg text-cl-text-primary py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={ROUTES.DASHBOARD}
              className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary transition-colors"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div>
              <h1 className="text-xl font-semibold">Account Settings</h1>
              <p className="text-sm text-cl-text-secondary">
                Manage your personal profile, security, and preferences.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => logout()}>
            Sign out
          </Button>
        </div>

        {/* Profile Information */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Personal Profile</CardTitle>
            <CardDescription>Your identity across Craftline organizations and workspaces.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="flex items-center gap-4 pb-2">
                <Avatar
                  src={photoURL || profile?.photoURL || user?.photoURL}
                  name={displayName || user?.email || 'User'}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cl-text-primary truncate">
                    {displayName || 'Unnamed user'}
                  </p>
                  <p className="text-xs text-cl-text-secondary truncate">{user?.email}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
                      {user?.emailVerified ? 'Email verified' : 'Pending verification'}
                    </Badge>
                    {profile && (
                      <span className="text-xs text-cl-text-secondary">
                        Joined {formatDate(profile.createdAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Input
                label="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                error={nameError}
                required
              />

              <Input
                label="Profile image URL (optional)"
                type="url"
                placeholder="https://example.com/avatar.png"
                hint="External image URL. File uploads are not enabled on the Spark plan."
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
              />

              <div className="flex justify-end">
                <Button type="submit" loading={savingProfile}>
                  Save profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Email & Security */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Email & Security</CardTitle>
            <CardDescription>Authentication status and password management.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b border-cl-border">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-cl-text-secondary" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-cl-text-primary">{user?.email}</p>
                  <p className="text-xs text-cl-text-secondary">
                    {user?.emailVerified
                      ? 'Your email address is verified.'
                      : 'Verify your email to unlock full workspace access.'}
                  </p>
                </div>
              </div>
              {user?.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-cl-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                </span>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResendVerification}
                  loading={sendingVerify}
                >
                  Send verification email
                </Button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-cl-text-primary">Password</p>
                <p className="text-xs text-cl-text-secondary">
                  Send a password reset link to your email address.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handlePasswordReset}
                loading={sendingReset}
              >
                Send password reset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Appearance & Preferences */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Preferences & Appearance</CardTitle>
            <CardDescription>Customize your theme and notification defaults.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Select
              label="Theme"
              value={theme}
              onChange={(e) => handleThemeChange(e.target.value as ThemeMode)}
              options={[
                { value: 'system', label: 'System default' },
                { value: 'light', label: 'Light theme' },
                { value: 'dark', label: 'Dark theme' },
              ]}
            />

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div>
                <span className="text-sm font-medium text-cl-text-primary block">
                  In-app alerts
                </span>
                <span className="text-xs text-cl-text-secondary">
                  Show workspace and module notifications inside Craftline.
                </span>
              </div>
              <input
                type="checkbox"
                checked={inAppAlerts}
                onChange={(e) => setInAppAlerts(e.target.checked)}
                className="h-4 w-4 accent-[var(--cl-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div>
                <span className="text-sm font-medium text-cl-text-primary block">
                  Email updates
                </span>
                <span className="text-xs text-cl-text-secondary">
                  Receive account and security notifications by email.
                </span>
              </div>
              <input
                type="checkbox"
                checked={emailUpdates}
                onChange={(e) => setEmailUpdates(e.target.checked)}
                className="h-4 w-4 accent-[var(--cl-primary)]"
              />
            </label>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={handleSavePreferences} loading={savingPrefs}>
                Save preferences
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Danger Zone: Account Deletion */}
        <Card padding="lg" className="border-cl-error/40">
          <CardHeader>
            <CardTitle className="text-cl-error flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Delete Account
            </CardTitle>
            <CardDescription>
              Permanently remove your Craftline account and personal profile data.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-cl-text-secondary">
              This action is irreversible and requires re-authentication with your current password.
            </p>
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setDeleteDialogOpen(true)}
            >
              Delete account
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete your account"
        description="Enter your current password and type DELETE to permanently remove your account."
      >
        <form onSubmit={handleDeleteAccount} className="flex flex-col gap-4">
          {deleteError && (
            <div
              className="rounded-[var(--cl-radius-md)] border border-cl-error/40 bg-cl-error-10 px-3 py-2 text-sm text-cl-error"
              role="alert"
            >
              {deleteError}
            </div>
          )}

          <Input
            label="Current password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            disabled={deletingAccount}
            required
          />

          <Input
            label="Type DELETE to confirm"
            type="text"
            placeholder="DELETE"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            disabled={deletingAccount}
            required
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deletingAccount}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={deletingAccount}>
              Permanently delete
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function ProfileSettingsPage() {
  return (
    <AuthGuard>
      <ProfileSettingsContent />
    </AuthGuard>
  );
}
