'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Mail, ShieldAlert, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import {
  deleteCurrentAccount,
  resendVerificationEmail,
  sendPasswordReset,
} from '@/lib/services/auth-service';

export default function SecuritySettingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();

  const [sendingReset, setSendingReset] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    <div className="flex flex-col gap-6">
      <Card padding="lg">
        <CardHeader>
          <CardTitle>Email & Password Security</CardTitle>
          <CardDescription>Verification status and password recovery controls.</CardDescription>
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
              <p className="text-sm font-medium text-cl-text-primary">Password reset</p>
              <p className="text-xs text-cl-text-secondary">
                Send a password reset link to your registered email address.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handlePasswordReset}
              loading={sendingReset}
            >
              Send reset link
            </Button>
          </div>
        </CardContent>
      </Card>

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
            Requires re-authentication with your current password.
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
