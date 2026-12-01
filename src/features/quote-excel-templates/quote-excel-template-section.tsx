import { Download, Pencil, Trash2, Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { IconActionButton } from '../../components/ui/icon-action-button';
import { Pagination, Table, type TableColumn } from '../../components/ui/table';
import { useToast } from '../../components/ui/toast-context';
import { tr } from '../../i18n/tr';
import {
  ApiError,
  downloadQuoteExcelTemplateFile,
  type QuoteExcelTemplateSummary,
} from '../../lib/api';
import { downloadBlob } from '../../lib/download';
import { hasPermission } from '../auth/permissions';
import { useMeQuery } from '../auth/use-auth';
import {
  useDeleteQuoteExcelTemplateMutation,
  useQuoteExcelTemplatesQuery,
  useUploadQuoteExcelTemplateMutation,
} from './use-quote-excel-templates';

const texts = tr.quoteExcelTemplates;
const PAGE_SIZE = 10;

/** /teklif-sablonlari altinda "Musteri Excel Sablonlari" bolumu: yukle, esle, indir, sil. */
export function QuoteExcelTemplateSection() {
  const navigate = useNavigate();
  const location = useLocation();
  const backState = { from: `${location.pathname}${location.search}` };
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<QuoteExcelTemplateSummary | null>(null);
  const permissions = useMeQuery().data?.permissions;
  const canCreate = hasPermission(permissions, 'quote-templates', 'CREATE');
  const canUpdate = hasPermission(permissions, 'quote-templates', 'UPDATE');
  const canDelete = hasPermission(permissions, 'quote-templates', 'DELETE');
  const templatesQuery = useQuoteExcelTemplatesQuery({ page, pageSize: PAGE_SIZE });
  const uploadMutation = useUploadQuoteExcelTemplateMutation();
  const deleteMutation = useDeleteQuoteExcelTemplateMutation();

  const showError = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
  const openMapping = (template: { id: string }) =>
    navigate(`/teklif-sablonlari/excel/${template.id}`, { state: backState });

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    uploadMutation.mutate(file, {
      onSuccess: (template) => {
        toast.success(texts.uploadSuccess);
        openMapping(template);
      },
      onError: showError,
    });
  }

  async function handleDownload(template: QuoteExcelTemplateSummary) {
    try {
      downloadBlob(await downloadQuoteExcelTemplateFile(template.id), template.originalFileName);
    } catch {
      toast.error(texts.downloadFailed);
    }
  }

  const columns: TableColumn<QuoteExcelTemplateSummary>[] = [
    {
      key: 'name',
      header: texts.nameColumn,
      required: true,
      render: (t) => <span className="font-semibold text-app-text">{t.name}</span>,
    },
    { key: 'file', header: texts.fileColumn, render: (t) => t.originalFileName },
    {
      key: 'status',
      header: texts.statusColumn,
      render: (t) =>
        t.hasItems ? (
          <Badge variant="success">{texts.statusReady}</Badge>
        ) : (
          <Badge variant="warning">{texts.statusNeedsItems}</Badge>
        ),
    },
    {
      key: 'actions',
      header: texts.actionsColumn,
      className: 'w-px',
      required: true,
      render: (t) => (
        <div className="flex items-center gap-1">
          {canUpdate && (
            <IconActionButton
              icon={Pencil}
              tooltip={texts.editTooltip}
              onClick={() => openMapping(t)}
            />
          )}
          <IconActionButton
            icon={Download}
            tooltip={texts.downloadTooltip}
            onClick={() => void handleDownload(t)}
          />
          {canDelete && (
            <IconActionButton
              icon={Trash2}
              tooltip={texts.deleteTooltip}
              variant="danger"
              onClick={() => setDeleting(t)}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="mt-8 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-app-text">{texts.sectionTitle}</h2>
          <p className="mt-1 text-sm text-app-muted">{texts.sectionSubtitle}</p>
        </div>
        {canCreate && (
          <Button
            type="button"
            variant="secondary"
            className="flex items-center gap-1.5"
            disabled={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            {uploadMutation.isPending ? texts.uploading : texts.uploadButton}
          </Button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      <Table
        columns={columns}
        data={templatesQuery.data?.data ?? []}
        keyField={(t) => t.id}
        onRowClick={canUpdate ? openMapping : undefined}
        isLoading={templatesQuery.isPending}
        loadingMessage={texts.loading}
        emptyMessage={texts.empty}
      />
      {templatesQuery.data && templatesQuery.data.meta.totalPages > 1 && (
        <Pagination
          page={templatesQuery.data.meta.page}
          totalPages={templatesQuery.data.meta.totalPages}
          total={templatesQuery.data.meta.total}
          onPageChange={setPage}
          onPrevious={() => setPage((p) => p - 1)}
          onNext={() => setPage((p) => p + 1)}
        />
      )}

      {deleting && (
        <ConfirmModal
          title={texts.deleteConfirmTitle}
          message={texts.deleteConfirm}
          confirmLabel={texts.deleteTooltip}
          isPending={deleteMutation.isPending}
          onConfirm={() =>
            deleteMutation.mutate(deleting.id, {
              onSuccess: () => {
                toast.success(texts.deleteSuccess);
                setDeleting(null);
              },
              onError: showError,
            })
          }
          onCancel={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
