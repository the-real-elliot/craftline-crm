'use client';

import { Monitor, Moon, Sun, Check, Layers, Anchor, Coffee } from 'lucide-react';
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
  previewSidebar: string;
  previewCard: string;
  previewAccent: string;
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Match your device preference',
    icon: Monitor,
    previewBg: 'bg-gradient-to-r from-[#fbfbfe] to-[#0b101b]',
    previewSidebar: 'bg-gradient-to-b from-[#f0f0f8] to-[#111827]',
    previewCard: 'bg-white/80 border-[#dedeff]/60',
    previewAccent: 'bg-[#433bff]',
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Clean daytime surface palette',
    icon: Sun,
    previewBg: 'bg-[#fbfbfe]',
    previewSidebar: 'bg-[#f0f0f8]',
    previewCard: 'bg-white border-[#dedeff]/60',
    previewAccent: 'bg-[#433bff]',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare slate surface palette',
    icon: Moon,
    previewBg: 'bg-[#0b101b]',
    previewSidebar: 'bg-[#0b101b]',
    previewCard: 'bg-[#111827] border-[#94a3b4]/20',
    previewAccent: 'bg-[#6366f1]',
  },
  {
    value: 'graphite',
    label: 'Graphite',
    description: 'Premium charcoal enterprise theme',
    icon: Layers,
    previewBg: 'bg-[#1a1a1f]',
    previewSidebar: 'bg-[#1a1a1f]',
    previewCard: 'bg-[#22222a] border-[#b4b4c8]/14',
    previewAccent: 'bg-[#818cf8]',
  },
  {
    value: 'midnight',
    label: 'Midnight',
    description: 'Sophisticated navy enterprise theme',
    icon: Anchor,
    previewBg: 'bg-[#060d1a]',
    previewSidebar: 'bg-[#060d1a]',
    previewCard: 'bg-[#0d1a2e] border-[#60a5fa]/20',
    previewAccent: 'bg-[#60a5fa]',
  },
  {
    value: 'warmStone',
    label: 'Warm Stone',
    description: 'Premium warm neutral palette',
    icon: Coffee,
    previewBg: 'bg-[#f5f0e8]',
    previewSidebar: 'bg-[#ede5d6]',
    previewCard: 'bg-[#faf7f2] border-[#92400e]/14',
    previewAccent: 'bg-[#92400e]',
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
      addToast('warning', 'Theme applied locally; unable to sync preferences.');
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
                {/* Mini preview */}
                <div
                  className={`h-16 rounded-[var(--cl-radius-md)] border border-cl-border/60 overflow-hidden mb-3 flex ${opt.previewBg}`}
                >
                  {/* Sidebar strip */}
                  <div className={`w-6 shrink-0 ${opt.previewSidebar} border-r border-white/10 flex flex-col gap-1 p-1`}>
                    <span className={`h-1 w-3 rounded-full ${opt.previewAccent} opacity-80`} />
                    <span className="h-1 w-3 rounded-full bg-current opacity-20" />
                    <span className="h-1 w-3 rounded-full bg-current opacity-20" />
                  </div>
                  {/* Content area */}
                  <div className="flex-1 p-1.5 flex flex-col gap-1 justify-between">
                    <div className="flex items-center gap-1">
                      <span className={`h-1.5 w-1.5 rounded-full ${opt.previewAccent}`} />
                      <span className="h-1 w-8 rounded-full bg-current opacity-25" />
                    </div>
                    <div className={`h-5 rounded-[4px] border ${opt.previewCard}`} />
                  </div>
                </div>

                {/* Label row */}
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
