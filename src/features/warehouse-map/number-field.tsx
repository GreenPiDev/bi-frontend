import { useState } from 'react';
import { DecimalField } from '../../components/ui/decimal-field';
import { parseDecimalInput } from '../../lib/decimal-input';
import { tr } from '../../i18n/tr';

const format = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',');

interface NumberFieldProps {
  label: string;
  name: string;
  value: number;
  min: number;
  max: number;
  integer?: boolean;
  hint?: string;
  onCommit: (value: number) => void;
}

/**
 * Number input that applies every valid value while typing. An invalid text stays in the box
 * with an error and is dropped on blur, so the plan never holds an impossible size.
 */
export function NumberField({
  label,
  name,
  value,
  min,
  max,
  integer,
  hint,
  onCommit,
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const isValid = (text: string) => {
    const parsed = parseDecimalInput(text);
    return parsed >= min && parsed <= max && (!integer || Number.isInteger(parsed));
  };
  return (
    <DecimalField
      label={label}
      name={name}
      hint={hint}
      autoComplete="off"
      value={draft ?? format(value)}
      error={
        draft !== null && !isValid(draft)
          ? tr.crm.warehouseMap.editor.start.invalid(format(min), format(max))
          : undefined
      }
      onValueChange={(text) => {
        setDraft(text);
        if (isValid(text)) onCommit(parseDecimalInput(text));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
