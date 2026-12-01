'use client';

import {
  Check,
  Coffee,
  Compass,
  Cpu,
  Feather,
  Landmark,
  Layers,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTheme, type ThemeMode } from '@/lib/contexts/theme-context';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { updateUserPreferences } from '@/lib/services/user-service';

interface ThemeOptionMeta {
  value: ThemeMode;
  label: string;
  edition?: string;
  description: string;
  icon: typeof Sun;
  previewBg: string;
  previewSidebar: string;
  previewCard: string;
  previewAccent: string;
  previewText: string;
  previewRadius?: string;
  previewTitleClass?: string;
  previewAtmosphere?: string;
  previewRay?: string;
  previewBadgeText?: string;
  previewGauge?: boolean;
}

const STANDARD_THEME_OPTIONS: ThemeOptionMeta[] = [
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
    value: 'obsidian',
    label: 'Obsidian',
    description: 'Deep charcoal & graphite depth',
    icon: Layers,
    previewBg: 'bg-[#08080a]',
    previewSidebar: 'bg-[#101013]/85 border-r border-white/12',
    previewCard: 'bg-[#151519] border-white/14',
    previewAccent: 'bg-[#d4d4d8]',
    previewText: 'text-[#f4f4f6]',
  },
  {
    value: 'porcelain',
    label: 'Porcelain',
    description: 'Warm ivory & translucent cream',
    icon: Landmark,
    previewBg: 'bg-[#f4efe6]',
    previewSidebar: 'bg-[#f9f5ed]/85 border-r border-[#72624e]/16',
    previewCard: 'bg-[#fbf8f2] border-[#72624e]/16',
    previewAccent: 'bg-[#6e5f4d]',
    previewText: 'text-[#1f1c18]',
  },
  {
    value: 'espresso',
    label: 'Espresso',
    description: 'Roasted walnut & muted bronze',
    icon: Coffee,
    previewBg: 'bg-[#120b08]',
    previewSidebar: 'bg-[#1a110c]/85 border-r border-[#d4a373]/20',
    previewCard: 'bg-[#1e140f] border-[#d4a373]/20',
    previewAccent: 'bg-[#c08652]',
    previewText: 'text-[#f5ede4]',
  },
];

const LUXURY_THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    value: 'atelier',
    label: 'ATELIER',
    edition: 'Editorial World',
    description: 'Volumetric bronze light shafts, obsidian chiaroscuro & editorial serif hierarchy',
    icon: Feather,
    previewBg:
      'bg-[#0b0a09] bg-[radial-gradient(ellipse_at_top_left,rgba(214,184,146,0.24),transparent_62%),radial-gradient(circle_at_bottom_right,rgba(197,155,109,0.12),transparent_58%)]',
    previewAtmosphere:
      'bg-[linear-gradient(to_bottom,rgba(243,238,229,0.03)_0%,transparent_45%)]',
    previewRay:
      'bg-[linear-gradient(114deg,transparent_18%,rgba(214,184,146,0.24)_46%,rgba(197,155,109,0.09)_55%,transparent_76%)]',
    previewSidebar: 'bg-[#141210]/90 border-r border-[#d6b892]/24',
    previewCard: 'bg-[#171512]/92 border-[#d6b892]/28 rounded-[4px]',
    previewAccent: 'bg-[#c59b6d]',
    previewText: 'text-[#f3eee5]',
    previewRadius: 'rounded-[6px]',
    previewTitleClass: 'font-serif tracking-[-0.01em]',
    previewBadgeText: 'Aa · I',
  },
  {
    value: 'epure',
    label: 'ÉPURE',
    edition: 'Luminous Architectural World',
    description: 'Sunlit limestone louvers, architectural travertine grid & soft mineral depth',
    icon: Compass,
    previewBg:
      'bg-[#efeae0] bg-[linear-gradient(to_right,rgba(46,40,34,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(46,40,34,0.07)_1px,transparent_1px)] bg-[length:14px_14px]',
    previewAtmosphere:
      'bg-[radial-gradient(circle_at_78%_18%,rgba(255,252,245,0.72),transparent_62%)]',
    previewRay:
      'bg-[linear-gradient(124deg,transparent_16%,rgba(255,252,246,0.68)_42%,rgba(229,212,184,0.28)_54%,transparent_76%)]',
    previewSidebar: 'bg-[#f7f4ed]/90 border-r border-[#2e2822]/16',
    previewCard: 'bg-[#fcfaf5]/92 border-[#2e2822]/18 rounded-[2px]',
    previewAccent: 'bg-[#2f2a24]',
    previewText: 'text-[#1a1917]',
    previewRadius: 'rounded-[3px]',
    previewTitleClass: 'font-medium tracking-[-0.02em]',
    previewBadgeText: '01 · N',
  },
  {
    value: 'forma',
    label: 'FORMA',
    edition: 'Futuristic Industrial World',
    description: 'Anisotropic brushed metal planes, calibrated titanium beam & mono precision',
    icon: Cpu,
    previewBg:
      'bg-[#0f1215] bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.025)_0px,rgba(255,255,255,0.025)_1px,transparent_1px,transparent_3px)]',
    previewAtmosphere:
      'bg-[radial-gradient(ellipse_at_top_center,rgba(196,181,157,0.14),transparent_64%)]',
    previewRay:
      'bg-[linear-gradient(104deg,transparent_22%,rgba(218,224,230,0.18)_46%,rgba(196,181,157,0.13)_54%,transparent_74%)]',
    previewSidebar: 'bg-[#171a1d]/95 border-r border-[#d6dce2]/18',
    previewCard: 'bg-[#1b1f24]/92 border-[#d6dce2]/20 rounded-[2px]',
    previewAccent: 'bg-[#c4b59d]',
    previewText: 'text-[#eceef0]',
    previewRadius: 'rounded-[3px]',
    previewTitleClass: 'font-mono tracking-[0.05em]',
    previewBadgeText: '01.4',
    previewGauge: true,
  },
];

const ALL_THEME_OPTIONS = [...STANDARD_THEME_OPTIONS, ...LUXURY_THEME_OPTIONS];

function ThemeOptionCard({
  opt,
  selected,
  onSelect,
}: {
  opt: ThemeOptionMeta;
  selected: boolean;
  onSelect: (theme: ThemeMode) => void;
}) {
  const Icon = opt.icon;
  const radiusClass = opt.previewRadius ?? 'rounded-[var(--cl-radius-md)]';

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(opt.value)}
      className={`text-left p-3 rounded-[var(--cl-radius-lg)] border transition-colors cursor-pointer ${
        selected
          ? 'border-cl-primary bg-cl-primary-10/45 ring-2 ring-cl-primary/25'
          : 'border-cl-border bg-cl-bg/40 hover:border-cl-primary/40 hover:bg-cl-surface'
      }`}
    >
      <div
        className={`relative h-20 ${radiusClass} border border-cl-border/70 overflow-hidden mb-3 flex ${opt.previewBg} ${opt.previewText}`}
      >
        {opt.previewAtmosphere && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${opt.previewAtmosphere}`}
          />
        )}
        {opt.previewRay && (
          <div
            aria-hidden="true"
            className={`cl-preview-ray pointer-events-none absolute inset-y-0 -inset-x-6 ${opt.previewRay}`}
          />
        )}
        <div className={`relative z-10 w-7 shrink-0 ${opt.previewSidebar} flex flex-col gap-1.5 p-1.5`}>
          <span className={`h-1.5 w-3.5 rounded-full ${opt.previewAccent}`} />
          <span className="h-1 w-4 rounded-full bg-current opacity-25" />
          <span className="h-1 w-3 rounded-full bg-current opacity-20" />
          <span className="mt-auto h-1 w-3 rounded-full bg-current opacity-15" />
        </div>
        <div className="relative z-10 flex-1 p-2 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[10px] leading-none truncate ${opt.previewTitleClass ?? 'font-medium'}`}>
              {opt.previewBadgeText ?? (opt.edition ? 'Aa 01' : '')}
            </span>
            <div className="flex items-center gap-1 ml-auto">
              <span className={`h-1.5 w-1.5 rounded-full ${opt.previewAccent}`} />
              <span className="h-1 w-6 rounded-full bg-current opacity-25" />
            </div>
          </div>
          <div className={`h-6 border ${opt.previewCard} px-1.5 flex items-center justify-between gap-2`}>
            <span className="h-1 w-8 rounded-full bg-current opacity-30" />
            {opt.previewGauge ? (
              <div className="flex items-center gap-0.5" aria-hidden="true">
                <span className={`h-2 w-1 rounded-[1px] ${opt.previewAccent}`} />
                <span className={`h-2 w-1 rounded-[1px] ${opt.previewAccent} opacity-80`} />
                <span className={`h-2 w-1 rounded-[1px] ${opt.previewAccent} opacity-50`} />
                <span className="h-2 w-1 rounded-[1px] bg-current opacity-20" />
              </div>
            ) : (
              <span className={`h-1.5 w-4 rounded-[1px] ${opt.previewAccent} opacity-80`} />
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-cl-text-primary">
          <Icon className="h-3.5 w-3.5 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
          <span>{opt.label}</span>
          {opt.edition && (
            <span className="text-[10px] font-normal text-cl-text-secondary">
              · {opt.edition}
            </span>
          )}
        </span>
        {selected && (
          <span className="h-4 w-4 rounded-full bg-cl-primary-solid text-white inline-flex items-center justify-center shrink-0">
            <Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="text-xs text-cl-text-secondary mt-1">{opt.description}</p>
    </button>
  );
}

export default function AppearanceSettingsPage() {
  const { user } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { addToast } = useToast();

  const activeThemeLabel =
    ALL_THEME_OPTIONS.find((opt) => opt.value === theme)?.label ?? 'System';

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
    <div className="flex flex-col gap-6">
      <Card padding="lg">
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Choose how Craftline looks across your workspace without altering or resetting any live
            business data. Active theme:{' '}
            <span className="font-medium text-cl-text-primary">{activeThemeLabel}</span>
            {theme === 'system' ? ` (${resolvedTheme})` : ''}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-cl-text-secondary mb-3">
              Core &amp; Studio Editions
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {STANDARD_THEME_OPTIONS.map((opt) => (
                <ThemeOptionCard
                  key={opt.value}
                  opt={opt}
                  selected={theme === opt.value}
                  onSelect={handleThemeChange}
                />
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-cl-border">
            <div className="mb-3">
              <p className="text-xs font-medium uppercase tracking-wider text-cl-text-secondary">
                Luxury Editions
              </p>
              <p className="text-xs text-cl-text-secondary mt-0.5">
                Editorial, architectural, and precision industrial systems crafted for focused enterprise workflows.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {LUXURY_THEME_OPTIONS.map((opt) => (
                <ThemeOptionCard
                  key={opt.value}
                  opt={opt}
                  selected={theme === opt.value}
                  onSelect={handleThemeChange}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
