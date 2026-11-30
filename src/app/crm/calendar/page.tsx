'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
  CRM_MEETING_TYPES,
  getTodayYmd,
  type CrmMeeting,
  type CrmMeetingStatus,
  type CrmMeetingType,
} from '@/lib/types/crm';
import {
  createMeeting,
  deleteMeeting,
  updateMeeting,
} from '@/lib/services/crm-meetings-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateMeetingInput } from '@/lib/utils/crm-validation';
import { formatDateTime } from '@/lib/utils/format';

function toLocalDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTimeInput(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function CalendarInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const {
    meetings,
    tasks,
    deals,
    accounts,
    contacts,
    tickets,
    members,
    loading,
    error,
    refreshCrmData,
    setMeetings,
  } = useCrmData();

  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedYmd, setSelectedYmd] = useState<string>(() => getTodayYmd());
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmMeeting | null>(null);
  const [title, setTitle] = useState('');
  const [meetingType, setMeetingType] = useState<CrmMeetingType>('discovery');
  const [status, setStatus] = useState<CrmMeetingStatus>('scheduled');
  const [dateStr, setDateStr] = useState(() => getTodayYmd());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:45');
  const [locationOrUrl, setLocationOrUrl] = useState('');
  const [accountId, setAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [ticketId, setTicketId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [attendeeEmailsInput, setAttendeeEmailsInput] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const qpNew = searchParams.get('new');
  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate(getTodayYmd());
      router.replace(ROUTES.CRM.CALENDAR);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => statusFilter === 'all' || m.status === statusFilter);
  }, [meetings, statusFilter]);

  const monthDays = useMemo(() => {
    const year = cursorMonth.getFullYear();
    const month = cursorMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date | null; ymd: string }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ date: null, ymd: `empty-start-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(year, month, day);
      cells.push({ date: dt, ymd: toLocalDateInput(dt) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ date: null, ymd: `empty-end-${cells.length}` });
    }
    return cells;
  }, [cursorMonth]);

  const eventsByYmd = useMemo(() => {
    const map: Record<
      string,
      { meetings: CrmMeeting[]; tasks: typeof tasks; deals: typeof deals }
    > = {};
    function ensure(ymd: string) {
      if (!map[ymd]) map[ymd] = { meetings: [], tasks: [], deals: [] };
      return map[ymd];
    }
    for (const m of filteredMeetings) {
      ensure(toLocalDateInput(m.startAt)).meetings.push(m);
    }
    for (const t of tasks) {
      if (!t.completed && t.dueDate) ensure(t.dueDate).tasks.push(t);
    }
    for (const d of deals) {
      if (d.status === 'open' && d.expectedCloseDate) {
        ensure(d.expectedCloseDate).deals.push(d);
      }
    }
    return map;
  }, [filteredMeetings, tasks, deals]);

  const selectedDayEvents = eventsByYmd[selectedYmd] ?? {
    meetings: [],
    tasks: [],
    deals: [],
  };

  function openCreate(targetYmd = selectedYmd) {
    setEditing(null);
    setTitle('');
    setMeetingType('discovery');
    setStatus('scheduled');
    setDateStr(targetYmd || getTodayYmd());
    setStartTime('10:00');
    setEndTime('10:45');
    setLocationOrUrl('');
    setAccountId('');
    setContactId('');
    setDealId('');
    setTicketId('');
    setAssignedTo(user?.uid ?? '');
    setAttendeeEmailsInput('');
    setDescription('');
    setFormOpen(true);
  }

  function openEdit(m: CrmMeeting) {
    setEditing(m);
    setTitle(m.title);
    setMeetingType(m.meetingType);
    setStatus(m.status);
    setDateStr(toLocalDateInput(m.startAt));
    setStartTime(toLocalTimeInput(m.startAt));
    setEndTime(toLocalTimeInput(m.endAt));
    setLocationOrUrl(m.locationOrUrl);
    setAccountId(m.accountId ?? '');
    setContactId(m.contactId ?? '');
    setDealId(m.dealId ?? '');
    setTicketId(m.ticketId ?? '');
    setAssignedTo(m.assignedTo ?? '');
    setAttendeeEmailsInput(m.attendeeEmails.join(', '));
    setDescription(m.description);
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const startAt = new Date(`${dateStr}T${startTime}:00`);
    const endAt = new Date(`${dateStr}T${endTime}:00`);
    const attendeeEmails = attendeeEmailsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const check = validateMeetingInput({ title, startAt, endAt, attendeeEmails });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid meeting details.');
      return;
    }

    const linkedAcc = accounts.find((a) => a.id === accountId);
    const linkedCon = contacts.find((c) => c.id === contactId);

    setSaving(true);
    try {
      if (editing) {
        await updateMeeting(editing.id, {
          title: title.trim(),
          description: description.trim(),
          meetingType,
          status,
          startAt,
          endAt,
          locationOrUrl: locationOrUrl.trim(),
          attendeeEmails,
          accountId: accountId || null,
          accountName: linkedAcc?.name ?? '',
          contactId: contactId || null,
          contactName: linkedCon?.fullName ?? '',
          dealId: dealId || null,
          ticketId: ticketId || null,
          assignedTo: assignedTo || null,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.meeting.updated',
          entityType: 'crmMeeting',
          entityId: editing.id,
          metadata: { title: title.trim(), status },
        }).catch(() => {});

        setMeetings((prev) =>
          prev
            .map((m) =>
              m.id === editing.id
                ? {
                    ...m,
                    title: title.trim(),
                    description: description.trim(),
                    meetingType,
                    status,
                    startAt,
                    endAt,
                    locationOrUrl: locationOrUrl.trim(),
                    attendeeEmails,
                    accountId: accountId || null,
                    accountName: linkedAcc?.name ?? '',
                    contactId: contactId || null,
                    contactName: linkedCon?.fullName ?? '',
                    dealId: dealId || null,
                    ticketId: ticketId || null,
                    assignedTo: assignedTo || null,
                    updatedAt: new Date(),
                  }
                : m
            )
            .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
        );
        addToast('success', 'Meeting updated.');
      } else {
        const created = await createMeeting({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          title,
          description,
          meetingType,
          status,
          startAt,
          endAt,
          locationOrUrl,
          attendeeEmails,
          accountId: accountId || null,
          accountName: linkedAcc?.name ?? '',
          contactId: contactId || null,
          contactName: linkedCon?.fullName ?? '',
          dealId: dealId || null,
          ticketId: ticketId || null,
          assignedTo: assignedTo || user.uid,
        });

        await Promise.all([
          logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: 'crm.meeting.scheduled',
            entityType: 'crmMeeting',
            entityId: created.id,
            metadata: { title: created.title, startAt: startAt.toISOString() },
          }).catch(() => {}),
          recordCrmActivity({
            organizationId: currentOrganization.id,
            workspaceId: currentWorkspace.id,
            activityType: 'meeting',
            entityType: 'meeting',
            entityId: created.id,
            entityName: created.title,
            subject: `Meeting scheduled: ${created.title}`,
            actorId: user.uid,
            actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
          }).catch(() => {}),
        ]);

        setMeetings((prev) =>
          [...prev, created].sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
        );
        addToast('success', 'Meeting scheduled.');
      }
      setSelectedYmd(dateStr);
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save meeting.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(m: CrmMeeting, nextStatus: CrmMeetingStatus) {
    if (!can('records:update')) return;
    try {
      await updateMeeting(m.id, { status: nextStatus });
      setMeetings((prev) =>
        prev.map((item) =>
          item.id === m.id ? { ...item, status: nextStatus, updatedAt: new Date() } : item
        )
      );
      addToast('success', `Meeting marked as ${nextStatus}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update meeting.');
    }
  }

  async function handleDelete(m: CrmMeeting) {
    if (!can('records:delete')) return;
    try {
      await deleteMeeting(m.id);
      setMeetings((prev) => prev.filter((item) => item.id !== m.id));
      addToast('info', 'Meeting deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete meeting.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading CRM calendar…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load calendar"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  const monthLabel = cursorMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayYmd = getTodayYmd();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Calendar & Meetings
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Customer meetings, task due dates, and deal close milestones in one calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] font-medium cursor-pointer ${
                viewMode === 'month' ? 'bg-cl-primary-10 text-cl-primary-deep' : 'text-cl-text-secondary'
              }`}
            >
              Month Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agenda')}
              className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] font-medium cursor-pointer ${
                viewMode === 'agenda' ? 'bg-cl-primary-10 text-cl-primary-deep' : 'text-cl-text-secondary'
              }`}
            >
              Agenda List
            </button>
          </div>

          <div className="w-36">
            <Select
              aria-label="Filter meetings"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All meetings' },
                { value: 'scheduled', label: 'Scheduled' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
          </div>

          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => openCreate()}>
              Schedule meeting
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      {viewMode === 'month' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Month Grid */}
          <Card padding="md" className="xl:col-span-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-cl-text-primary">{monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const now = new Date();
                    setCursorMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                    setSelectedYmd(todayYmd);
                  }}
                >
                  Today
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Previous month"
                  onClick={() =>
                    setCursorMonth(
                      new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() - 1, 1)
                    )
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Next month"
                  onClick={() =>
                    setCursorMonth(
                      new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() + 1, 1)
                    )
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-cl-text-secondary pb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthDays.map((cell) => {
                if (!cell.date) {
                  return <div key={cell.ymd} className="min-h-[82px] rounded bg-cl-bg/30" />;
                }
                const dayEvents = eventsByYmd[cell.ymd];
                const isSelected = selectedYmd === cell.ymd;
                const isToday = todayYmd === cell.ymd;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => setSelectedYmd(cell.ymd)}
                    className={`min-h-[82px] p-1.5 rounded-[var(--cl-radius-md)] border text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-cl-primary bg-cl-primary-10/60'
                        : 'border-cl-border bg-cl-surface hover:bg-cl-primary-10/20'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums ${
                        isToday ? 'bg-cl-primary-solid text-white' : 'text-cl-text-primary'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    {dayEvents && (
                      <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                        {dayEvents.meetings.slice(0, 2).map((m) => (
                          <span
                            key={m.id}
                            className="block truncate rounded px-1 py-0.5 text-[10px] font-medium bg-cl-primary-10 text-cl-primary-deep"
                          >
                            {m.title}
                          </span>
                        ))}
                        {dayEvents.tasks.slice(0, 1).map((t) => (
                          <span
                            key={t.id}
                            className="block truncate rounded px-1 py-0.5 text-[10px] bg-cl-warning-10 text-cl-warning"
                          >
                            Task: {t.title}
                          </span>
                        ))}
                        {dayEvents.deals.slice(0, 1).map((d) => (
                          <span
                            key={d.id}
                            className="block truncate rounded px-1 py-0.5 text-[10px] bg-cl-success-10 text-cl-success"
                          >
                            Close: {d.title}
                          </span>
                        ))}
                        {dayEvents.meetings.length + dayEvents.tasks.length + dayEvents.deals.length >
                          3 && (
                          <span className="text-[10px] text-cl-text-secondary px-1">
                            +more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Day Inspector */}
          <Card padding="lg" className="xl:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">{selectedYmd}</CardTitle>
                <CardDescription className="text-xs">
                  {selectedDayEvents.meetings.length} meetings · {selectedDayEvents.tasks.length} tasks ·{' '}
                  {selectedDayEvents.deals.length} deal closes
                </CardDescription>
              </div>
              {can('records:create') && (
                <Button size="sm" variant="outline" onClick={() => openCreate(selectedYmd)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              )}
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              {selectedDayEvents.meetings.length === 0 &&
              selectedDayEvents.tasks.length === 0 &&
              selectedDayEvents.deals.length === 0 ? (
                <p className="text-xs text-cl-text-secondary py-6 text-center">
                  No scheduled CRM events on {selectedYmd}.
                </p>
              ) : (
                <>
                  {selectedDayEvents.meetings.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40 flex flex-col gap-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-cl-text-primary">{m.title}</p>
                        <Badge
                          variant={
                            m.status === 'completed'
                              ? 'success'
                              : m.status === 'cancelled'
                                ? 'error'
                                : 'primary'
                          }
                          className="capitalize shrink-0"
                        >
                          {m.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        {toLocalTimeInput(m.startAt)} – {toLocalTimeInput(m.endAt)} ·{' '}
                        {m.meetingType.replace('_', ' ')}
                      </p>
                      {(m.accountName || m.contactName) && (
                        <p className="text-xs text-cl-text-secondary">
                          {[m.accountName, m.contactName].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {m.locationOrUrl && (
                        <p className="text-xs text-cl-primary-deep flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {m.locationOrUrl}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {can('records:update') && m.status === 'scheduled' && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleQuickStatus(m, 'completed')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-cl-success" /> Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleQuickStatus(m, 'cancelled')}
                            >
                              <XCircle className="h-3.5 w-3.5 text-cl-warning" /> Cancel
                            </Button>
                          </>
                        )}
                        {can('records:update') && (
                          <Button size="sm" variant="ghost" onClick={() => openEdit(m)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {can('records:delete') && (
                          <Button size="sm" variant="ghost" onClick={() => void handleDelete(m)}>
                            <Trash2 className="h-3.5 w-3.5 text-cl-error" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}

                  {selectedDayEvents.tasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-warning-10/40 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-cl-text-primary truncate">Task Due: {t.title}</span>
                      <Badge variant="warning" className="capitalize">{t.priority}</Badge>
                    </div>
                  ))}

                  {selectedDayEvents.deals.map((d) => (
                    <div
                      key={d.id}
                      className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-success-10/40 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-cl-text-primary truncate">
                        Expected Close: {d.title}
                      </span>
                      <Badge variant="success">{d.stage}</Badge>
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card padding="none">
          <CardContent className="pt-0">
            {filteredMeetings.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No meetings scheduled"
                description="Schedule discovery calls, product demos, QBRs, and customer follow-ups."
                actionLabel={can('records:create') ? 'Schedule meeting' : undefined}
                onAction={can('records:create') ? () => openCreate() : undefined}
              />
            ) : (
              <ul className="divide-y divide-cl-border">
                {filteredMeetings.map((m) => (
                  <li key={m.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-cl-text-primary">{m.title}</p>
                        <Badge
                          variant={
                            m.status === 'completed'
                              ? 'success'
                              : m.status === 'cancelled'
                                ? 'error'
                                : 'primary'
                          }
                          className="capitalize"
                        >
                          {m.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-cl-text-secondary mt-0.5">
                        {formatDateTime(m.startAt)} · {m.meetingType.replace('_', ' ')}
                        {m.accountName ? ` · ${m.accountName}` : ''}
                        {m.contactName ? ` · ${m.contactName}` : ''}
                        {m.assignedTo ? ` · Owner: ${memberLookup[m.assignedTo] ?? 'Member'}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {can('records:update') && (
                        <Button variant="ghost" size="sm" onClick={() => openEdit(m)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      )}
                      {can('records:delete') && (
                        <Button variant="ghost" size="sm" onClick={() => void handleDelete(m)}>
                          <Trash2 className="h-4 w-4 text-cl-error" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Schedule / Edit Meeting Modal */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit meeting' : 'Schedule CRM meeting'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <Input label="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Meeting type"
              value={meetingType}
              onChange={(e) => setMeetingType(e.target.value as CrmMeetingType)}
              options={CRM_MEETING_TYPES}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CrmMeetingStatus)}
              options={[
                { value: 'scheduled', label: 'Scheduled' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <Input label="Date" type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} required />
            <div className="grid grid-cols-2 gap-2">
              <Input label="Start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              <Input label="End" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
            <Input
              label="Location or video link"
              placeholder="Zoom / Google Meet / Office"
              value={locationOrUrl}
              onChange={(e) => setLocationOrUrl(e.target.value)}
            />
            <Select
              label="Host / Owner"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
            <Select
              label="Related account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="None"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            <Select
              label="Related contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              placeholder="None"
              options={contacts.map((c) => ({ value: c.id, label: c.fullName }))}
            />
            <Select
              label="Related deal"
              value={dealId}
              onChange={(e) => setDealId(e.target.value)}
              placeholder="None"
              options={deals.map((d) => ({ value: d.id, label: d.title }))}
            />
            <Select
              label="Related support case"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              placeholder="None"
              options={tickets.map((t) => ({ value: t.id, label: `${t.ticketNumber}: ${t.subject}` }))}
            />
          </div>
          <Input
            label="External attendee emails (comma separated)"
            placeholder="client@acme.com, vp@acme.com"
            value={attendeeEmailsInput}
            onChange={(e) => setAttendeeEmailsInput(e.target.value)}
          />
          <Textarea label="Agenda / Notes" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save meeting' : 'Schedule meeting'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function CrmCalendarPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading CRM calendar…" />}>
        <CalendarInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
