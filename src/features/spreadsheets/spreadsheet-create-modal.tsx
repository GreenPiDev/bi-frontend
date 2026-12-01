import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { FormError } from '../../components/ui/form-error';
import { Modal } from '../../components/ui/modal';
import { TextField } from '../../components/ui/text-field';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, type SpreadsheetDetail } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { useCreateBlankSpreadsheetMutation } from './use-spreadsheets';

const texts = tr.spreadsheets.create;

const createFormSchema = z.object({
  name: z.string().trim().min(1, texts.nameRequired).max(200, texts.nameTooLong),
});
type CreateFormValues = z.infer<typeof createFormSchema>;

interface SpreadsheetCreateModalProps {
  onClose: () => void;
  onCreated: (spreadsheet: SpreadsheetDetail) => void;
}

/** Dosya yuklemeden, tek bos sayfali yeni bir e-tablo olusturur. */
export function SpreadsheetCreateModal({ onClose, onCreated }: SpreadsheetCreateModalProps) {
  const toast = useToast();
  const createMutation = useCreateBlankSpreadsheetMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateFormValues>({
    resolver: zodResolver(createFormSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = handleSubmit((values) => {
    createMutation.mutate(values.name, {
      onSuccess: (spreadsheet) => {
        toast.success(texts.success);
        onCreated(spreadsheet);
      },
    });
  });

  const errorMessage =
    createMutation.error instanceof ApiError
      ? createMutation.error.message
      : createMutation.error
        ? texts.error
        : undefined;

  return (
    <Modal
      title={texts.title}
      subtitle={texts.subtitle}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {texts.cancel}
          </Button>
          <Button type="submit" form="spreadsheet-create-form" disabled={createMutation.isPending}>
            {createMutation.isPending ? texts.submitting : texts.submit}
          </Button>
        </div>
      }
    >
      <form id="spreadsheet-create-form" onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label={texts.nameLabel}
          placeholder={texts.namePlaceholder}
          autoFocus
          error={errors.name?.message}
          {...register('name')}
        />
        {errorMessage && <FormError message={errorMessage} />}
      </form>
    </Modal>
  );
}
