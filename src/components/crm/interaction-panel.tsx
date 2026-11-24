'use client';

import { useState, type FormEvent } from 'react';
import { Calendar, Mail, MessageSquare, Phone, StickyNote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import type { CrmEntityType, CrmInteraction, CrmInteractionType } from '@/lib/types/crm';
import { recordInteraction } from '@/lib/services/crm-interactions-service';
import { validateInteractionInput } from '@/lib/utils/crm-validation';
import { formatRelativeTime } from '@/lib/utils/format';

interface InteractionPanelProps {
  entityType: CrmEntityType;
  entityId: string;
  entityName: string;
  interactions: CrmInteraction[];
  onRecorded: (interaction: CrmInteraction) => void;
}

const TYPE_ICONS: Record<CrmInteractionType, typeof Phone> = {
  call: Phone,
  meeting: Calendar,
  email: Mail,
  note: StickyNote,
  other: MessageSquare,
};

export function InteractionPanel({
  entityType,
  entityId,
  entityName,
  interactions,
  onRecorded,
}: InteractionPanelProps) {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [type, setType] = useState<CrmInteractionType>('note');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const entityInteractions = interactions.filter(
    (i) => i.entityType === entityType && i.entityId === entityId
  );

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateInteractionInput({ summary });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid interaction summary.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await recordInteraction({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        entityType,
        entityId,
        entityName,
        type,
        summary,
        details,
        createdBy: user.uid,
      });
      onRecorded(created);
      setSummary('');
      setDetails('');
      addToast('success', 'Interaction logged.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to record interaction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {can('records:create') && (
        <form onSubmit={handleAdd} className="flex flex-col gap-3 p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Select
              label="Type"
              value={type}
              onChange={(e) => setType(e.target.value as CrmInteractionType)}
              options={[
                { value: 'call', label: 'Call' },
                { value: 'meeting', label: 'Meeting' },
                { value: 'email', label: 'Email (Logged)' },
                { value: 'note', label: 'Note' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <div className="sm:col-span-2">
              <Input
                label="Summary"
                placeholder="e.g. Discovery call regarding Q4 rollout"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                required
              />
            </div>
          </div>
          <Textarea
            label="Details (optional)"
            placeholder="Manual notes from this interaction…"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={submitting}>
              Log interaction
            </Button>
          </div>
        </form>
      )}

      {entityInteractions.length === 0 ? (
        <p className="text-xs text-cl-text-secondary py-2">No interactions recorded yet.</p>
      ) : (
        <ul className="divide-y divide-cl-border max-h-60 overflow-y-auto">
          {entityInteractions.map((item) => {
            const Icon = TYPE_ICONS[item.type] ?? MessageSquare;
            return (
              <li key={item.id} className="py-2.5 flex items-start gap-2.5 text-sm">
                <Icon className="h-4 w-4 text-cl-primary-deep mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-cl-text-primary truncate">{item.summary}</span>
                    <span className="text-xs text-cl-text-secondary shrink-0">
                      {formatRelativeTime(item.occurredAt)}
                    </span>
                  </div>
                  {item.details && (
                    <p className="text-xs text-cl-text-secondary mt-0.5">{item.details}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
