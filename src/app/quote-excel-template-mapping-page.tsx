import { useLocation, useParams } from 'react-router-dom';
import { AppShell } from './app-shell';
import { BackLink } from '../components/ui/back-link';
import { QuoteExcelTemplateMappingEditor } from '../features/quote-excel-templates/quote-excel-template-mapping-editor';
import { useQuoteExcelTemplateQuery } from '../features/quote-excel-templates/use-quote-excel-templates';
import { tr } from '../i18n/tr';

const texts = tr.quoteExcelTemplates.mapping;

/** /teklif-sablonlari/excel/:id - musteri Excel sablonunun hucre eslemesi (bkz. V92). */
export function QuoteExcelTemplateMappingPage() {
  const { id } = useParams();
  const templateQuery = useQuoteExcelTemplateQuery(id);
  const backTo = (useLocation().state as { from?: string } | null)?.from ?? '/teklif-sablonlari';

  return (
    <AppShell>
      <BackLink to={backTo} label={texts.back} />
      <div className="mt-6 flex flex-col gap-4">
        <h1 className="text-lg font-bold text-app-text">
          {texts.title}
          {templateQuery.data && (
            <span className="ml-2 text-sm font-normal text-app-muted">
              {templateQuery.data.originalFileName}
            </span>
          )}
        </h1>
        {templateQuery.isPending ? (
          <p className="py-10 text-center text-sm text-app-muted">
            {tr.quoteExcelTemplates.loading}
          </p>
        ) : templateQuery.isError || !templateQuery.data ? (
          <p className="py-10 text-center text-sm text-app-danger">{texts.loadError}</p>
        ) : (
          <QuoteExcelTemplateMappingEditor
            key={templateQuery.data.id}
            template={templateQuery.data}
          />
        )}
      </div>
    </AppShell>
  );
}
