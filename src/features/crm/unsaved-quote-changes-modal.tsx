import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/modal';
import { tr } from '../../i18n/tr';

interface UnsavedQuoteChangesModalProps {
  isEdit: boolean;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onStay: () => void;
}

/** Teklif formundan (yeni/duzenle) kaydedilmemis degisiklikle ayrilmaya calisilinca
 * gosterilir: yeni teklifte "taslak olarak kaydet", duzenlemede "degisiklikleri kaydet"
 * secenegi sunar - bkz. quote-form-page.tsx, useUnsavedChangesGuard. */
export function UnsavedQuoteChangesModal({
  isEdit,
  isSaving,
  onSave,
  onDiscard,
  onStay,
}: UnsavedQuoteChangesModalProps) {
  const texts = tr.crm.quotes.unsavedGuard;
  return (
    <Modal
      title={isEdit ? texts.editTitle : texts.createTitle}
      onClose={onStay}
      width="lg"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            className="mr-auto whitespace-nowrap"
            onClick={onStay}
            disabled={isSaving}
          >
            {texts.stay}
          </Button>
          <Button
            type="button"
            variant="danger"
            className="whitespace-nowrap"
            onClick={onDiscard}
            disabled={isSaving}
          >
            {texts.discard}
          </Button>
          <Button type="button" className="whitespace-nowrap" onClick={onSave} disabled={isSaving}>
            {isEdit ? texts.editSave : texts.createSave}
          </Button>
        </>
      }
    >
      <p className="text-sm text-app-text">{isEdit ? texts.editMessage : texts.createMessage}</p>
    </Modal>
  );
}
