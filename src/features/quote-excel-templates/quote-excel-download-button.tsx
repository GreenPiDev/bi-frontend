import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { CircleIconButton } from '../../components/ui/circle-icon-button';
import { useToast } from '../../components/ui/toast-context';
import { tr } from '../../i18n/tr';
import { ApiError, exportQuoteXlsx } from '../../lib/api';
import { downloadBlob } from '../../lib/download';

/** Teklif detayinda: musteri Excel sablonunun doldurulmus halini indirir (V92). */
export function QuoteExcelDownloadButton({
  quoteId,
  quoteNumber,
}: {
  quoteId: string;
  quoteNumber: string;
}) {
  const toast = useToast();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      downloadBlob(await exportQuoteXlsx(quoteId), `${quoteNumber}.xlsx`);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : tr.quoteExcelTemplates.downloadXlsxFailed,
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <CircleIconButton
      icon={FileSpreadsheet}
      tooltip={tr.quoteExcelTemplates.downloadXlsxTooltip}
      aria-label={tr.quoteExcelTemplates.downloadXlsx}
      disabled={isPending}
      onClick={() => void handleClick()}
    />
  );
}
