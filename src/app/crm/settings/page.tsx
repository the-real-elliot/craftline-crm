'use client';

import { useState, type FormEvent } from 'react';
import { Settings, Sliders } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import type { CrmSettings, PipelineStageConfig } from '@/lib/types/crm';
import { saveCrmSettings } from '@/lib/services/crm-settings-service';
import { savePipelineStages } from '@/lib/services/crm-deals-service';
import { logActivity } from '@/lib/services/activity-service';
import { validatePipelineStagesInput } from '@/lib/utils/crm-validation';

function SettingsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();
  const {
    crmSettings,
    stages,
    loading,
    error,
    refreshCrmData,
    setCrmSettings,
    setStages,
  } = useCrmData();

  const [currency, setCurrency] = useState<CrmSettings['currency']>(crmSettings.currency);
  const [fiscalMonth, setFiscalMonth] = useState(String(crmSettings.fiscalYearStartMonth));
  const [closeDays, setCloseDays] = useState(String(crmSettings.defaultDealCloseDays));
  const [autoScore, setAutoScore] = useState(crmSettings.autoScoreLeads);
  const [slaUrgent, setSlaUrgent] = useState(String(crmSettings.slaHours.urgent));
  const [slaHigh, setSlaHigh] = useState(String(crmSettings.slaHours.high));
  const [slaMedium, setSlaMedium] = useState(String(crmSettings.slaHours.medium));
  const [slaLow, setSlaLow] = useState(String(crmSettings.slaHours.low));
  const [industriesInput, setIndustriesInput] = useState(crmSettings.customIndustries.join(', '));
  const [tagsInput, setTagsInput] = useState(crmSettings.customTags.join(', '));
  const [savingSettings, setSavingSettings] = useState(false);

  const [draftStages, setDraftStages] = useState<PipelineStageConfig[]>(stages);
  const [savingStages, setSavingStages] = useState(false);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization || !isAdminOrAbove) return;

    setSavingSettings(true);
    try {
      const saved = await saveCrmSettings(
        currentWorkspace.id,
        currentOrganization.id,
        user.uid,
        {
          currency,
          fiscalYearStartMonth: Number(fiscalMonth),
          defaultDealCloseDays: Number(closeDays),
          autoScoreLeads: autoScore,
          slaHours: {
            urgent: Number(slaUrgent),
            high: Number(slaHigh),
            medium: Number(slaMedium),
            low: Number(slaLow),
          },
          customLeadSources: crmSettings.customLeadSources,
          customIndustries: industriesInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          customTicketCategories: crmSettings.customTicketCategories,
          customTags: tagsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }
      );
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.settings.updated',
        entityType: 'crmSettings',
        entityId: currentWorkspace.id,
        metadata: { currency: saved.currency },
      }).catch(() => {});

      setCrmSettings(saved);
      addToast('success', 'CRM settings saved to Firestore.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save CRM settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveStages(e: FormEvent) {
    e.preventDefault();
    if (!currentWorkspace || !currentOrganization || !isAdminOrAbove) return;

    const check = validatePipelineStagesInput(draftStages);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid pipeline stages.');
      return;
    }

    setSavingStages(true);
    try {
      await savePipelineStages(currentWorkspace.id, currentOrganization.id, draftStages);
      setStages(draftStages);
      addToast('success', 'Pipeline stages and probabilities updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update pipeline.');
    } finally {
      setSavingStages(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading CRM settings…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load CRM settings"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
          CRM Settings & Customization
        </h1>
        <p className="text-sm text-cl-text-secondary mt-1">
          Configure currency, SLA response targets, industries, tags, and pipeline stage probabilities for{' '}
          <span className="font-medium text-cl-text-primary">{currentWorkspace?.name}</span>.
        </p>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="lg" className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-cl-primary-deep" />
              General & SLA Configuration
            </CardTitle>
            <CardDescription>
              Stored per workspace in Firestore (`crmSettings/{currentWorkspace?.id}`).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Workspace currency"
                  value={currency}
                  disabled={!isAdminOrAbove}
                  onChange={(e) => setCurrency(e.target.value as CrmSettings['currency'])}
                  options={[
                    { value: 'USD', label: 'USD ($)' },
                    { value: 'EUR', label: 'EUR (€)' },
                    { value: 'GBP', label: 'GBP (£)' },
                    { value: 'INR', label: 'INR (₹)' },
                    { value: 'CAD', label: 'CAD ($)' },
                    { value: 'AUD', label: 'AUD ($)' },
                  ]}
                />
                <Input
                  label="Fiscal year start month"
                  type="number"
                  min="1"
                  max="12"
                  disabled={!isAdminOrAbove}
                  value={fiscalMonth}
                  onChange={(e) => setFiscalMonth(e.target.value)}
                />
                <Input
                  label="Default deal close (days)"
                  type="number"
                  min="1"
                  max="365"
                  disabled={!isAdminOrAbove}
                  value={closeDays}
                  onChange={(e) => setCloseDays(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-cl-text-primary">
                <input
                  type="checkbox"
                  checked={autoScore}
                  disabled={!isAdminOrAbove}
                  onChange={(e) => setAutoScore(e.target.checked)}
                  className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                />
                Enable automatic deterministic lead scoring (0–100)
              </label>

              <div>
                <p className="text-xs font-semibold text-cl-text-secondary uppercase tracking-wider mb-2">
                  Support Case SLA Targets (hours)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Input
                    label="Urgent"
                    type="number"
                    min="1"
                    max="720"
                    disabled={!isAdminOrAbove}
                    value={slaUrgent}
                    onChange={(e) => setSlaUrgent(e.target.value)}
                  />
                  <Input
                    label="High"
                    type="number"
                    min="1"
                    max="720"
                    disabled={!isAdminOrAbove}
                    value={slaHigh}
                    onChange={(e) => setSlaHigh(e.target.value)}
                  />
                  <Input
                    label="Medium"
                    type="number"
                    min="1"
                    max="720"
                    disabled={!isAdminOrAbove}
                    value={slaMedium}
                    onChange={(e) => setSlaMedium(e.target.value)}
                  />
                  <Input
                    label="Low"
                    type="number"
                    min="1"
                    max="720"
                    disabled={!isAdminOrAbove}
                    value={slaLow}
                    onChange={(e) => setSlaLow(e.target.value)}
                  />
                </div>
              </div>

              <Input
                label="Account industries (comma separated)"
                disabled={!isAdminOrAbove}
                value={industriesInput}
                onChange={(e) => setIndustriesInput(e.target.value)}
              />
              <Input
                label="Suggested CRM tags (comma separated)"
                disabled={!isAdminOrAbove}
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
              />

              {!isAdminOrAbove ? (
                <p className="text-xs text-cl-text-secondary">
                  Only Workspace Owners and Administrators can modify CRM configuration.
                </p>
              ) : (
                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={savingSettings}>
                    Save CRM settings
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card padding="lg" className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-cl-primary-deep" />
              Pipeline Stage Probabilities
            </CardTitle>
            <CardDescription>
              Customize stage labels and win weights (`crmPipelines/{currentWorkspace?.id}`).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveStages} className="flex flex-col gap-3">
              {draftStages.map((s) => (
                <div key={s.id} className="grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-3 text-xs font-mono text-cl-text-secondary">{s.id}</span>
                  <div className="col-span-6">
                    <Input
                      aria-label={`Stage label for ${s.id}`}
                      disabled={!isAdminOrAbove}
                      value={s.label}
                      onChange={(e) =>
                        setDraftStages((prev) =>
                          prev.map((item) =>
                            item.id === s.id ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      required
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      aria-label={`Probability for ${s.id}`}
                      type="number"
                      min="0"
                      max="100"
                      disabled={!isAdminOrAbove}
                      value={String(s.probability ?? 0)}
                      onChange={(e) =>
                        setDraftStages((prev) =>
                          prev.map((item) =>
                            item.id === s.id
                              ? { ...item, probability: Number(e.target.value) }
                              : item
                          )
                        )
                      }
                      required
                    />
                  </div>
                </div>
              ))}
              {isAdminOrAbove && (
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="outline" loading={savingStages}>
                    Save pipeline stages
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CrmSettingsPage() {
  return (
    <CrmModuleGuard>
      <SettingsInner />
    </CrmModuleGuard>
  );
}
