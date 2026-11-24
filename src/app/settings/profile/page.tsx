'use client';

import { useState, type FormEvent } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { updateAccountProfile } from '@/lib/services/auth-service';
import { validateDisplayName } from '@/lib/utils/validation';
import { formatDate } from '@/lib/utils/format';

export default function ProfileSettingsPage() {
  const { user, profile, refreshUserAndProfile } = useAuth();
  const { addToast } = useToast();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? user?.displayName ?? '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL ?? user?.photoURL ?? '');
  const [nameError, setNameError] = useState<string | undefined>();
  const [savingProfile, setSavingProfile] = useState(false);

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

  return (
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
  );
}
