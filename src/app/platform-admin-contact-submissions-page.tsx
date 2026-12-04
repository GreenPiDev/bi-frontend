import { CircleCheck, RotateCcw } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { FormError } from '../components/ui/form-error';
import { IconActionButton } from '../components/ui/icon-action-button';
import { PageHelp } from '../components/ui/page-help';
import { Table, type TableColumn } from '../components/ui/table';
import { useToast } from '../components/ui/toast-context';
import {
  usePlatformContactSubmissionsQuery,
  useSetContactSubmissionHandledMutation,
} from '../features/platform-admin/use-platform-admin';
import { tr } from '../i18n/tr';
import type { ContactSubmissionSummary } from '../lib/api';
import { AppShell } from './app-shell';

const copy = tr.platformAdmin.contactSubmissions;

const dateTimeFormatter = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

function ContactLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="text-app-brand hover:underline">
      {label}
    </a>
  );
}

const INFO_COLUMNS: TableColumn<ContactSubmissionSummary>[] = [
  {
    key: 'createdAt',
    header: copy.columns.createdAt,
    render: (item) => formatDateTime(item.createdAt),
  },
  {
    key: 'source',
    header: copy.columns.source,
    render: (item) => (
      <Badge variant={item.source === 'LANDING_DEMO_REQUEST' ? 'info' : 'neutral'}>
        {copy.source[item.source]}
      </Badge>
    ),
  },
  { key: 'name', header: copy.columns.name, render: (item) => item.name },
  { key: 'company', header: copy.columns.company, render: (item) => item.company ?? '—' },
  {
    key: 'email',
    header: copy.columns.email,
    render: (item) => <ContactLink href={`mailto:${item.email}`} label={item.email} />,
  },
  {
    key: 'phone',
    header: copy.columns.phone,
    render: (item) =>
      item.phone ? (
        <ContactLink href={`tel:${item.phone.replace(/\s/g, '')}`} label={item.phone} />
      ) : (
        '—'
      ),
  },
  {
    key: 'message',
    header: copy.columns.message,
    render: (item) => (
      <p className="max-w-md whitespace-pre-wrap break-words">{item.message ?? '—'}</p>
    ),
  },
];

function buildColumns(
  onToggle: (item: ContactSubmissionSummary) => void,
  pendingId: string | undefined,
): TableColumn<ContactSubmissionSummary>[] {
  return [
    ...INFO_COLUMNS,
    {
      key: 'status',
      header: copy.columns.status,
      render: (item) =>
        item.handledAt ? (
          <Badge variant="success">{copy.status.handled(formatDateTime(item.handledAt))}</Badge>
        ) : (
          <Badge variant="warning">{copy.status.waiting}</Badge>
        ),
    },
    {
      key: 'actions',
      header: copy.columns.actions,
      render: (item) => (
        <IconActionButton
          icon={item.handledAt ? RotateCcw : CircleCheck}
          tooltip={item.handledAt ? copy.markWaiting : copy.markHandled}
          disabled={pendingId === item.id}
          onClick={() => onToggle(item)}
        />
      ),
    },
  ];
}

/** Sadece super admin (PlatformAdminRoute + backend PlatformAdminGuard): tanitim sayfasi
 * "Demo Iste" formu ve suresi dolan demo "Beni arayin" talepleri (modules/contact-submissions). */
export function PlatformAdminContactSubmissionsPage() {
  const query = usePlatformContactSubmissionsQuery();
  const mutation = useSetContactSubmissionHandledMutation();
  const toast = useToast();

  function toggleHandled(item: ContactSubmissionSummary) {
    const handled = !item.handledAt;
    mutation.mutate(
      { id: item.id, handled },
      {
        onSuccess: () => toast.success(handled ? copy.handledSuccess : copy.waitingSuccess),
        onError: () => toast.error(copy.updateError),
      },
    );
  }

  return (
    <AppShell>
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-bold text-app-text">{copy.title}</h1>
        <PageHelp text={tr.help.platformAdminContactSubmissions} />
      </div>
      <p className="mt-1 mb-4 text-sm text-app-muted">{copy.subtitle}</p>
      {query.isError && <FormError message={copy.error} />}
      <Table
        columns={buildColumns(
          toggleHandled,
          mutation.isPending ? mutation.variables.id : undefined,
        )}
        data={query.data ?? []}
        keyField={(item) => item.id}
        isLoading={query.isPending}
        loadingMessage={copy.loading}
        emptyMessage={copy.empty}
        scrollX
      />
    </AppShell>
  );
}
