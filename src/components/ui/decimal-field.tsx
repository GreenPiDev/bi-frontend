import { type ComponentProps, forwardRef } from 'react';
import {
  formatDecimalInputChange,
  formatDecimalTyping,
  skipGroupingSpaceOnDelete,
} from '../../lib/decimal-input';
import { TextField } from './text-field';

type DecimalFieldProps = Omit<
  ComponentProps<typeof TextField>,
  'value' | 'onChange' | 'onKeyDown' | 'type' | 'inputMode'
> & {
  /** The raw text the user typed (may contain grouping spaces and either "." or ","
   * as decimal separator). Parse it with `parseDecimalInput` for live calculations and
   * `normalizeDecimalString` (or the Zod schema's transform) before sending to the API. */
  value: string | undefined;
  onValueChange: (value: string) => void;
};

/**
 * Single UI entry point for decimal number inputs: groups the integer part every
 * 3 digits with a space ("1 234 567,5"), accepts both "." and "," as decimal separator,
 * keeps the caret in place while formatting and skips grouping spaces on delete.
 * All interpretation rules live in `lib/decimal-input.ts`.
 */
export const DecimalField = forwardRef<HTMLInputElement, DecimalFieldProps>(function DecimalField(
  { value, onValueChange, ...props },
  ref,
) {
  return (
    <TextField
      {...props}
      ref={ref}
      type="text"
      inputMode="decimal"
      value={formatDecimalTyping(value ?? '')}
      onChange={(event) => onValueChange(formatDecimalInputChange(event.target))}
      onKeyDown={skipGroupingSpaceOnDelete}
    />
  );
});
