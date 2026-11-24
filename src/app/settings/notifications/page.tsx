'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { getUserPreferences, updateUserPreferences } from '@/lib/services/user-service';

export default function NotificationSettingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [inAppAlerts, setInAppAlerts] = useState(true);
  const [emailUpdates, setEmailUpdates] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    let mounted = true;
    getUserPreferences(user.uid)
      .then((prefs) => {
        if (!mounted) return;
        setInAppAlerts(prefs.notificationSettings.inAppAlerts);
        setEmailUpdates(prefs.notificationSettings.emailUpdates);
      })
      .catch(() => {
        // Keep defaults
      });
    return () => {
      mounted = false;
    };
  }, [user?.uid]);

  async function handleSave() {
    if (!user?.uid) return;
    setSaving(true);
    try {
      await updateUserPreferences(user.uid, {
        notificationSettings: { inAppAlerts, emailUpdates },
      });
      addToast('success', 'Notification preferences saved.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="lg">
      <CardHeader>
        <CardTitle>Notification Preferences</CardTitle>
        <CardDescription>Control how Craftline delivers workspace and account alerts.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
          <div>
            <span className="text-sm font-medium text-cl-text-primary block">In-app alerts</span>
            <span className="text-xs text-cl-text-secondary">
              Show workspace invitations, module updates, and activity alerts in Craftline.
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
            <span className="text-sm font-medium text-cl-text-primary block">Email updates</span>
            <span className="text-xs text-cl-text-secondary">
              Receive account and security notifications via email.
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
          <Button onClick={handleSave} loading={saving}>
            Save preferences
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
