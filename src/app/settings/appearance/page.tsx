'use client';

import { Monitor, Moon, Sun, Check } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTheme, type ThemeMode } from '@/lib/contexts/theme-context';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { updateUserPreferences } from '@/lib/services/user-service';

const THEME_OPTIONS: {
  value: ThemeMode;
  label: string;
  description: string;
  icon: typeof Sun;
  previewBg: string;
  previewCard: string;
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Match your device appearance',
    icon: Monitor,
    previewBg: 'bg-gradient-to-r from-[#F7F9FC] via-[#F7F9FC] to-[#0E151C]',
    previewCard: 'bg-white/90 border-[#E2EAF2]',
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Crisp daytime surface palette',
    icon: Sun,
    previewBg: 'bg-[#F7F9FC]',
    previewCard: 'bg-white border-[#E2EAF2]',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare slate surface palette',
    icon: Moon,
    previewBg: 'bg-[#0E151C]',
    previewCard: 'bg-[#16212C] border-[#2A3A4A]',
  },
];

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
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() => handleThemeChange(opt.value)}
                className={`text-left p-3 rounded-[var(--cl-radius-lg)] border transition-all cursor-pointer ${
                  selected
                    ? 'border-cl-primary-deep bg-cl-primary-10/40 ring-2 ring-cl-primary/25'
                    : 'border-cl-border bg-cl-bg/40 hover:border-cl-primary/40 hover:bg-cl-surface'
                }`}
              >
                <div
                  className={`h-16 rounded-[var(--cl-radius-md)] border border-cl-border/80 p-2.5 flex flex-col justify-between mb-3 ${opt.previewBg}`}
                >
                  <div className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-cl-primary-deep" />
                    <span className="h-1.5 w-6 rounded-full bg-cl-primary/40" />
                  </div>
                  <div className={`h-5 rounded-[4px] border ${opt.previewCard}`} />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-cl-text-primary">
                    <Icon className="h-3.5 w-3.5 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
                    {opt.label}
                  </span>
                  {selected && (
                    <span className="h-4 w-4 rounded-full bg-cl-primary-deep text-white inline-flex items-center justify-center">
                      <Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-cl-text-secondary mt-1">{opt.description}</p>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
