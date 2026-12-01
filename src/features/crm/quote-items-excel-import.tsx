import { clsx } from 'clsx';
import { ChevronDown, Database, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { type ChangeEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { useToast } from '../../components/ui/toast-context';
import { tr } from '../../i18n/tr';
import {
  ApiError,
  downloadQuoteGroupedItemImportTemplate,
  downloadQuoteItemImportTemplate,
  type QuoteItemImportResult,
  type QuoteItemImportRowError,
  type SpreadsheetSummary,
} from '../../lib/api';
import { downloadBlob } from '../../lib/download';
import { SpreadsheetPickerModal } from '../quote-spreadsheet/spreadsheet-picker-modal';
import { QuoteItemImportErrorsModal } from './quote-item-import-errors-modal';
import { useImportQuoteItemsMutation } from './use-quote-imports';

interface QuoteItemsExcelImportProps {
  /** Backend'in çözümlediği satırlar - `result.format` (backend'in dosya başlıklarından
   * algıladığı şablon) gruplu mu grupsuz mu olduğunu söyler, forma yerleştirmek
   * çağıranın işi. */
  onImported: (result: QuoteItemImportResult) => void;
  /** Verilirse "Kayıtlı e-tablolardan seç" secenegi gosterilir - secilen e-tablo urun
   * satirlari yerine teklifin Excel tablosu olur (bkz. QuoteSpreadsheetCard). */
  onPickSpreadsheet?: (spreadsheet: SpreadsheetSummary) => void;
}

type ImportKind = 'ungrouped' | 'grouped';

const ACCEPTED_FILE_TYPES =
  '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';

const SMALL_BUTTON_CLASS = 'flex items-center gap-1.5 !px-3 !py-1.5 text-xs';

function extractRowErrors(error: unknown): QuoteItemImportRowError[] | null {
  if (!(error instanceof ApiError) || error.code !== 'IMPORT_ROWS_INVALID') return null;
  const details = error.details as { errors?: QuoteItemImportRowError[] } | undefined;
  return details?.errors ?? null;
}

/** Acik menu disina tiklayinca kapatir - export-menu-button.tsx'teki ayni desen. */
function useCloseOnOutsideClick(
  ref: RefObject<HTMLDivElement | null>,
  open: boolean,
  close: () => void,
) {
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [ref, open, close]);
}

/**
 * `/teklifler/yeni` "Ürün Listesi" kartının sağ üstündeki Excel butonları: grupsuz
 * (fiyatlı, bkz. docs/VARSAYIMLAR.md V83) ve gruplu (fiyatsız, grup satırlı, bkz. V86)
 * iki sabit şablon için örnek indirme + içe aktarma. Format katıdır - başlık satırı
 * seçimi/sütun eşleme yok (bkz. bi-backend quote-item-import.format.ts,
 * quote-grouped-item-import.format.ts).
 */
export function QuoteItemsExcelImport({
  onImported,
  onPickSpreadsheet,
}: QuoteItemsExcelImportProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importMutation = useImportQuoteItemsMutation();
  const [downloading, setDownloading] = useState<ImportKind | null>(null);
  const [rowErrors, setRowErrors] = useState<QuoteItemImportRowError[] | null>(null);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const templateMenuRef = useRef<HTMLDivElement>(null);
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const texts = tr.crm.quotes.form.excelImport;

  useCloseOnOutsideClick(templateMenuRef, isTemplateMenuOpen, () => setIsTemplateMenuOpen(false));
  useCloseOnOutsideClick(importMenuRef, isImportMenuOpen, () => setIsImportMenuOpen(false));

  // Kayitli e-tablo secenegi yoksa buton eskisi gibi dogrudan dosya secer.
  function handleImportClick() {
    if (onPickSpreadsheet) setIsImportMenuOpen((open) => !open);
    else fileInputRef.current?.click();
  }

  const importOptions = [
    { key: 'file', icon: Upload, label: texts.importFromFile, description: texts.importTooltip },
    {
      key: 'spreadsheet',
      icon: Database,
      label: texts.importFromSpreadsheet,
      description: texts.importFromSpreadsheetHint,
    },
  ] as const;

  function handleImportOption(key: (typeof importOptions)[number]['key']) {
    setIsImportMenuOpen(false);
    if (key === 'file') fileInputRef.current?.click();
    else setIsPickerOpen(true);
  }

  async function handleDownloadTemplate(kind: ImportKind) {
    setIsTemplateMenuOpen(false);
    setDownloading(kind);
    try {
      const blob =
        kind === 'grouped'
          ? await downloadQuoteGroupedItemImportTemplate()
          : await downloadQuoteItemImportTemplate();
      downloadBlob(
        blob,
        kind === 'grouped' ? texts.groupedTemplateFileName : texts.templateFileName,
      );
    } catch {
      toast.error(texts.templateDownloadFailed);
    } finally {
      setDownloading(null);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Aynı dosya düzeltilip tekrar seçilebilsin diye input her seferinde sıfırlanır.
    event.target.value = '';
    if (!file) return;
    importMutation.mutate(file, {
      onSuccess: (result) => {
        onImported(result);
        const message = result.productList
          ? texts.successWithNewList(
              result.items.length,
              result.createdProductCount,
              result.productList.name,
            )
          : texts.success(result.items.length);
        toast.success(
          result.format === 'GROUPED' ? `${message} ${texts.groupedSuccessHint}` : message,
        );
      },
      onError: (error) => {
        const errors = extractRowErrors(error);
        if (errors && errors.length > 0) {
          setRowErrors(errors);
          return;
        }
        toast.error(error instanceof ApiError ? error.message : texts.failed);
      },
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="relative" ref={templateMenuRef}>
          <Button
            type="button"
            variant="secondary"
            className={SMALL_BUTTON_CLASS}
            disabled={downloading !== null}
            aria-haspopup="menu"
            aria-expanded={isTemplateMenuOpen}
            onClick={() => setIsTemplateMenuOpen((open) => !open)}
          >
            <Download size={14} aria-hidden="true" />
            {texts.templateMenuButton}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={clsx('transition-transform', isTemplateMenuOpen && 'rotate-180')}
            />
          </Button>
          {isTemplateMenuOpen && (
            <div
              role="menu"
              className="animate-export-menu-in absolute top-full right-0 z-20 mt-2 w-72 origin-top-right overflow-hidden rounded-lg border border-app-border bg-app-surface py-1 shadow-lg"
            >
              {(
                [
                  ['ungrouped', texts.templateButton, texts.templateTooltip],
                  ['grouped', texts.groupedTemplateButton, texts.groupedTemplateTooltip],
                ] as const
              ).map(([kind, label, description]) => (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  onClick={() => void handleDownloadTemplate(kind)}
                  className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left hover:bg-app-bg-muted"
                >
                  <FileSpreadsheet size={16} className="mt-0.5 shrink-0 text-app-success" />
                  <span className="flex flex-col">
                    <span className="text-sm font-semibold text-app-text">{label}</span>
                    <span className="text-xs text-app-muted">{description}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative" ref={importMenuRef}>
          <Button
            type="button"
            className={SMALL_BUTTON_CLASS}
            disabled={importMutation.isPending}
            aria-haspopup={onPickSpreadsheet ? 'menu' : undefined}
            aria-expanded={onPickSpreadsheet ? isImportMenuOpen : undefined}
            title={onPickSpreadsheet ? undefined : texts.importTooltip}
            onClick={handleImportClick}
          >
            <Upload size={14} aria-hidden="true" />
            {importMutation.isPending ? texts.importing : texts.importButton}
            {onPickSpreadsheet && (
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={clsx('transition-transform', isImportMenuOpen && 'rotate-180')}
              />
            )}
          </Button>
          {isImportMenuOpen && (
            <div
              role="menu"
              className="animate-export-menu-in absolute top-full right-0 z-20 mt-2 w-80 origin-top-right overflow-hidden rounded-lg border border-app-border bg-app-surface py-1 shadow-lg"
            >
              {importOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="menuitem"
                  onClick={() => handleImportOption(option.key)}
                  className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left hover:bg-app-bg-muted"
                >
                  <option.icon size={16} className="mt-0.5 shrink-0 text-app-primary" />
                  <span className="flex flex-col">
                    <span className="text-sm font-semibold text-app-text">{option.label}</span>
                    <span className="text-xs text-app-muted">{option.description}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {rowErrors && (
        <QuoteItemImportErrorsModal errors={rowErrors} onClose={() => setRowErrors(null)} />
      )}

      {isPickerOpen && onPickSpreadsheet && (
        <SpreadsheetPickerModal
          onClose={() => setIsPickerOpen(false)}
          onSelect={(spreadsheet) => {
            setIsPickerOpen(false);
            onPickSpreadsheet(spreadsheet);
          }}
        />
      )}
    </>
  );
}
