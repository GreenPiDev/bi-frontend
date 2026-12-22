import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { tr } from '../../i18n/tr';
import { NumberField } from './number-field';

const strings = tr.crm.warehouseMap.editor.start;

interface LayoutStartFormProps {
  onRectangle: (size: { width: number; depth: number; height: number }) => void;
  onDraw: (height: number) => void;
}

/** First step for a warehouse without a plan. */
export function LayoutStartForm({ onRectangle, onDraw }: LayoutStartFormProps) {
  const [width, setWidth] = useState(20);
  const [depth, setDepth] = useState(12);
  const [height, setHeight] = useState(4);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onRectangle({ width, depth, height });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 flex max-w-xl flex-col gap-4 rounded-lg border border-app-border bg-app-surface p-6"
    >
      <div>
        <h2 className="text-base font-bold text-app-text">{strings.title}</h2>
        <p className="mt-1 text-sm text-app-muted">{strings.message}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField
          label={strings.width}
          name="start-width"
          min={1}
          max={200}
          value={width}
          onCommit={setWidth}
        />
        <NumberField
          label={strings.depth}
          name="start-depth"
          min={1}
          max={200}
          value={depth}
          onCommit={setDepth}
        />
        <NumberField
          label={strings.height}
          name="start-height"
          min={1}
          max={50}
          value={height}
          onCommit={setHeight}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{strings.rectangle}</Button>
        <Button type="button" variant="secondary" onClick={() => onDraw(height)}>
          {strings.draw}
        </Button>
      </div>
    </form>
  );
}
