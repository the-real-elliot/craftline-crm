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
  previewText: string;
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Match your device appearance',
    icon: Monitor,
    previewBg: 'bg-gradient-to-r from-[#fbfbfe] via-[#fbfbfe] to-[#0b101b]',
    previewSidebar: 'bg-gradient-to-b from-[#ffffff] to-[#111827] border-r border-[#94a3b8]/25',
    previewCard: 'bg-white/85 border-[#94a3b8]/30',
    previewAccent: 'bg-[#433bff]',
    previewText: 'text-[#050315]',
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Clean daytime surface palette',
    icon: Sun,
    previewBg: 'bg-[#fbfbfe]',
    previewSidebar: 'bg-[#ffffff] border-r border-[#2f27ce]/12',
    previewCard: 'bg-[#ffffff] border-[#2f27ce]/14',
    previewAccent: 'bg-[#433bff]',
    previewText: 'text-[#050315]',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare slate surface palette',
    icon: Moon,
    previewBg: 'bg-[#0b101b]',
    previewSidebar: 'bg-[#111827] border-r border-[#94a3b4]/20',
    previewCard: 'bg-[#111827] border-[#94a3b4]/22',
    previewAccent: 'bg-[#6366f1]',
    previewText: 'text-[#f1f5f9]',
  },
  {
    value: 'graphite',
    label: 'Graphite',
    description: 'Charcoal enterprise surface',
    icon: Layers,
    previewBg: 'bg-[#141418]',
    previewSidebar: 'bg-[#1e1e24] border-r border-[#cbd5e1]/18',
    previewCard: 'bg-[#1e1e24] border-[#cbd5e1]/18',
    previewAccent: 'bg-[#6366f1]',
    previewText: 'text-[#f0f0f4]',
  },
  {
    value: 'midnight',
    label: 'Midnight',
    description: 'Navy slate enterprise theme',
    icon: Anchor,
    previewBg: 'bg-[#060d1b]',
    previewSidebar: 'bg-[#0e1a30] border-r border-[#93c5fd]/20',
    previewCard: 'bg-[#0e1a30] border-[#93c5fd]/20',
    previewAccent: 'bg-[#3b82f6]',
    previewText: 'text-[#f0f6ff]',
  },
  {
    value: 'warmStone',
    label: 'Warm Stone',
    description: 'Warm ivory & neutral bronze',
    icon: Coffee,
    previewBg: 'bg-[#f3ede2]',
    previewSidebar: 'bg-[#faf7f0] border-r border-[#785a3a]/18',
    previewCard: 'bg-[#faf7f0] border-[#785a3a]/18',
    previewAccent: 'bg-[#9a5b25]',
    previewText: 'text-[#1f1c18]',
  },
];

export default function AppearanceSettingsPage() {
  const { user } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { addToast } = useToast();

  const activeThemeLabel =
    THEME_OPTIONS.find((opt) => opt.value === theme)?.label ?? 'System';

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
          Choose how Craftline looks across your workspace. Active theme:{' '}
          <span className="font-medium text-cl-text-primary">{activeThemeLabel}</span>
          {theme === 'system' ? ` (${resolvedTheme})` : ''}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() => handleThemeChange(opt.value)}
                className={`text-left p-3 rounded-[var(--cl-radius-lg)] border transition-colors cursor-pointer ${
                  selected
                    ? 'border-cl-primary bg-cl-primary-10/45 ring-2 ring-cl-primary/25'
                    : 'border-cl-border bg-cl-bg/40 hover:border-cl-primary/40 hover:bg-cl-surface'
                }`}
              >
                <div
                  className={`h-16 rounded-[var(--cl-radius-md)] border border-cl-border/70 overflow-hidden mb-3 flex ${opt.previewBg} ${opt.previewText}`}
                >
                  <div
                    className={`w-6 shrink-0 ${opt.previewSidebar} flex flex-col gap-1 p-1.5`}
                  >
                    <span className={`h-1 w-3 rounded-full ${opt.previewAccent}`} />
                    <span className="h-1 w-3 rounded-full bg-current opacity-25" />
                    <span className="h-1 w-2.5 rounded-full bg-current opacity-20" />
                  </div>
                  <div className="flex-1 p-2 flex flex-col justify-between">
                    <div className="flex items-center gap-1">
                      <span className={`h-1.5 w-1.5 rounded-full ${opt.previewAccent}`} />
                      <span className="h-1 w-8 rounded-full bg-current opacity-25" />
                    </div>
                    <div className={`h-5 rounded-[4px] border ${opt.previewCard} px-1.5 flex items-center`}>
                      <span className="h-1 w-7 rounded-full bg-current opacity-25" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-cl-text-primary">
                    <Icon
                      className="h-3.5 w-3.5 text-cl-primary-deep"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {opt.label}
                  </span>
                  {selected && (
                    <span className="h-4 w-4 rounded-full bg-cl-primary-solid text-white inline-flex items-center justify-center">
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
