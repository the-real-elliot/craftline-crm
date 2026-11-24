'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useTheme, type ThemeMode } from '@/lib/contexts/theme-context';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { updateUserPreferences } from '@/lib/services/user-service';

export default function AppearanceSettingsPage() {
  const { user } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { addToast } = useToast();

  async function handleThemeChange(nextTheme: ThemeMode) {
    setTheme(nextTheme);
    if (!user?.uid) return;
    try {
      await updateUserPreferences(user.uid, { theme: nextTheme });
      addToast('success', 'Theme preference saved.');
    } catch {
      addToast('warning', 'Theme applied locally; unable to sync to Firestore.');
    }
  }

  return (
    <Card padding="lg">
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose how Craftline looks on your device. Currently rendering{' '}
          <span className="font-medium text-cl-text-primary">{resolvedTheme}</span> mode.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-w-sm">
        <Select
          label="Color theme"
          value={theme}
          onChange={(e) => handleThemeChange(e.target.value as ThemeMode)}
          options={[
            { value: 'system', label: 'System default' },
            { value: 'light', label: 'Light theme' },
            { value: 'dark', label: 'Dark theme' },
          ]}
        />
      </CardContent>
    </Card>
  );
}
