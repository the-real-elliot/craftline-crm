'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Mail, MessageSquare, Phone, StickyNote, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { WordLoader } from '@/components/ui/word-loader';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import type { CrmEntityType, CrmInteraction, CrmInteractionType } from '@/lib/types/crm';
import { deleteInteraction, recordInteraction } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { validateInteractionInput } from '@/lib/utils/crm-validation';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/format';

interface InteractionPanelProps {
  entityType: CrmEntityType;
  entityId: string;
  entityName: string;
  originEntity?: { entityType: CrmEntityType; entityId: string; label?: string };
  interactions: CrmInteraction[];
  memberLookup?: Record<string, string>;
  loading?: boolean;
  onRecorded: (interaction: CrmInteraction) => void;
  onDeleted?: (interactionId: string) => void;
}

const TYPE_ICONS: Record<CrmInteractionType, typeof Phone> = {
  call: Phone,
  meeting: Calendar,
  email: Mail,
  note: StickyNote,
  other: MessageSquare,
};

const TYPE_FILTER_OPTIONS: Array<{ value: 'all' | CrmInteractionType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'call', label: 'Calls' },
  { value: 'meeting', label: 'Meetings' },
  { value: 'email', label: 'Emails' },
  { value: 'note', label: 'Notes' },
];

export function InteractionPanel({
  entityType,
  entityId,
  entityName,
  originEntity,
  interactions,
  memberLookup,
  loading = false,
  onRecorded,
  onDeleted,
}: InteractionPanelProps) {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [type, setType] = useState<CrmInteractionType>('note');
  const [typeFilter, setTypeFilter] = useState<'all' | CrmInteractionType>('all');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const scopedInteractions = useMemo(() => {
    const matched = interactions.filter(
      (i) =>
        (i.entityType === entityType && i.entityId === entityId) ||
        (originEntity !== undefined &&
          i.entityType === originEntity.entityType &&
          i.entityId === originEntity.entityId)
    );
    return matched.sort(
      (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
    );
  }, [interactions, entityType, entityId, originEntity]);

  const entityInteractions = useMemo(() => {
    if (typeFilter === 'all') return scopedInteractions;
    return scopedInteractions.filter((i) => i.type === typeFilter);
  }, [scopedInteractions, typeFilter]);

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
      void recordCrmActivity({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        activityType:
          type === 'call' || type === 'email' || type === 'meeting' ? type : 'note',
        entityType,
        entityId,
        entityName,
        subject: summary.trim(),
        details: details.trim(),
        actorId: user.uid,
        actorName: memberLookup?.[user.uid] ?? user.displayName ?? user.email ?? 'Member',
      }).catch(() => {
        // Non-fatal CRM activity mirror
      });
      setSummary('');
      setDetails('');
      addToast('success', 'Interaction logged.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to record interaction.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(item: CrmInteraction) {
    setDeletingId(item.id);
    try {
      await deleteInteraction(item.id);
      onDeleted?.(item.id);
      addToast('success', 'Interaction removed.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete interaction.');
    } finally {
      setDeletingId(null);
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

      {scopedInteractions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter interactions by type">
          {TYPE_FILTER_OPTIONS.map((opt) => {
            const active = typeFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={`h-7 px-2.5 rounded-[var(--cl-radius-sm)] text-xs font-medium transition-[background-color,color,border-color] duration-150 ${
                  active
                    ? 'bg-cl-surface text-cl-text-primary border border-cl-border shadow-cl-sm'
                    : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface/60 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {loading && scopedInteractions.length === 0 ? (
        <div className="py-4 flex justify-center">
          <WordLoader size="sm" />
        </div>
      ) : entityInteractions.length === 0 ? (
        <p className="text-xs text-cl-text-secondary py-2">
          {scopedInteractions.length === 0
            ? 'No interactions recorded yet.'
            : 'No interactions match this filter.'}
        </p>
      ) : (
        <ul className="divide-y divide-cl-border max-h-64 overflow-y-auto">
          {entityInteractions.map((item) => {
            const Icon = TYPE_ICONS[item.type] ?? MessageSquare;
            const fromOrigin =
              originEntity !== undefined &&
              item.entityType === originEntity.entityType &&
              item.entityId === originEntity.entityId;
            const author = memberLookup?.[item.createdBy];
            return (
              <li key={item.id} className="py-2.5 flex items-start gap-2.5 text-sm">
                <Icon className="h-4 w-4 text-cl-primary-deep mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-medium text-cl-text-primary truncate">{item.summary}</span>
                      {fromOrigin && (
                        <Badge variant="default">
                          {originEntity?.label ?? 'From Lead'}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="text-xs text-cl-text-secondary"
                        title={formatDateTime(item.occurredAt)}
                      >
                        {formatRelativeTime(item.occurredAt)}
                      </span>
                      {can('records:delete') && onDeleted && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          disabled={deletingId === item.id}
                          aria-label={`Delete interaction ${item.summary}`}
                          className="p-1 rounded text-cl-text-muted hover:text-cl-error hover:bg-cl-error-soft transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  {item.details && (
                    <p className="text-xs text-cl-text-secondary mt-0.5 whitespace-pre-wrap">{item.details}</p>
                  )}
                  {author && (
                    <p className="text-[11px] text-cl-text-muted mt-1">Logged by {author}</p>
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
