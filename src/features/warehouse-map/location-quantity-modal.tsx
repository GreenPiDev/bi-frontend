import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { DecimalField } from '../../components/ui/decimal-field';
import { Modal } from '../../components/ui/modal';
import { parseDecimalInput } from '../../lib/decimal-input';
import { tr } from '../../i18n/tr';

const strings = tr.crm.warehouseMap.quantityModal;
const FORM_ID = 'location-quantity-form';

const isBlank = (text: string) => text.trim() === '';

function createSchema(max: number, unit: string) {
  return z.object({
    // Optional: many tenants only track where things are, not how many (V97).
    quantity: z
      .string()
      .refine((text) => {
        if (isBlank(text)) return true;
        const value = parseDecimalInput(text);
        return value > 0 && Math.abs(Math.round(value * 1000) - value * 1000) < 1e-6;
      }, strings.invalid)
      .refine(
        (text) => isBlank(text) || parseDecimalInput(text) <= max + 1e-9,
        max > 0 ? strings.tooMuch(tr.crm.warehouseMap.quantity(max, unit)) : strings.noRoom,
      ),
  });
}

type FormValues = z.infer<ReturnType<typeof createSchema>>;

interface LocationQuantityModalProps {
  mode: 'add' | 'edit';
  /** Product name and slot, shown under the title. */
  subtitle: string;
  unit: string;
  /** Stock of the product in this warehouse. */
  stock: number;
  /** Amount already in the product's other slots. */
  elsewhere: number;
  /** null: the field starts empty. */
  initialQuantity: number | null;
  isPending: boolean;
  /** null: no amount entered. */
  onSubmit: (quantity: number | null) => void;
  onClose: () => void;
}

/** Asks how much of a product goes into one slot; the slots together cannot exceed the stock. */
export function LocationQuantityModal({
  mode,
  subtitle,
  unit,
  stock,
  elsewhere,
  initialQuantity,
  isPending,
  onSubmit,
  onClose,
}: LocationQuantityModalProps) {
  const available = Math.max(0, stock - elsewhere);
  const amount = (value: number) => tr.crm.warehouseMap.quantity(value, unit);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(createSchema(available, unit)),
    defaultValues: {
      quantity: initialQuantity === null ? '' : String(initialQuantity).replace('.', ','),
    },
  });

  return (
    <Modal
      title={mode === 'add' ? strings.addTitle : strings.editTitle}
      subtitle={subtitle}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>
            {strings.cancel}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isPending}>
            {isPending ? strings.saving : mode === 'add' ? strings.add : strings.save}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        className="flex flex-col gap-3"
        onSubmit={handleSubmit((values) =>
          onSubmit(isBlank(values.quantity) ? null : parseDecimalInput(values.quantity)),
        )}
      >
        <Controller
          control={control}
          name="quantity"
          render={({ field }) => (
            <DecimalField
              label={`${strings.label} (${unit})`}
              autoFocus
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              ref={field.ref}
              error={errors.quantity?.message}
              hint={
                stock <= 0
                  ? strings.noStock
                  : available <= 0
                    ? strings.noneAvailable(amount(stock))
                    : strings.available(amount(available), amount(stock), amount(elsewhere))
              }
            />
          )}
        />
        <p className="text-xs text-app-muted">{strings.optional}</p>
      </form>
    </Modal>
  );
}
