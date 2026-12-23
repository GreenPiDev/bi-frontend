import { Copy, RotateCw, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { TextField } from '../../components/ui/text-field';
import type { WarehouseLayoutElement, WarehouseLayoutModel } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { isOutside, isStorage, normalizeAngle, normalizeCode, outlinesOf } from './layout-model';
import { NumberField } from './number-field';

const strings = tr.crm.warehouseMap.editor.properties;

export type ElementChanges = Partial<
  Pick<WarehouseLayoutElement, 'width' | 'depth' | 'height' | 'rotation' | 'x' | 'y'>
> & { code?: string; levels?: number; bays?: number };

interface ElementPropertiesProps {
  element: WarehouseLayoutElement;
  model: WarehouseLayoutModel;
  onChange: (changes: ElementChanges, mergeKey?: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** Side form for the selected shelf, wall, door… */
export function ElementProperties({
  element,
  model,
  onChange,
  onDuplicate,
  onDelete,
}: ElementPropertiesProps) {
  const storage = isStorage(element) ? element : null;
  const code = normalizeCode(storage?.code ?? '');
  const isDuplicate = model.elements.some(
    (other) => other.id !== element.id && isStorage(other) && normalizeCode(other.code) === code,
  );
  const field = (name: 'width' | 'depth' | 'height' | 'rotation' | 'levels' | 'bays') => ({
    name: `element-${name}`,
    onCommit: (value: number) => onChange({ [name]: value }, `${element.id}-${name}`),
  });

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-bold text-app-text">
        {tr.crm.warehouseMap.typeLabels[element.type]}
      </h2>
      {storage && (
        <TextField
          label={strings.code}
          name="element-code"
          required
          maxLength={20}
          autoComplete="off"
          hint={strings.codeHint}
          value={storage.code}
          error={!code ? strings.codeEmpty : isDuplicate ? strings.codeDuplicate : undefined}
          onChange={(event) => onChange({ code: event.target.value }, `${element.id}-code`)}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={strings.width}
          min={0.05}
          max={200}
          value={element.width}
          {...field('width')}
        />
        <NumberField
          label={strings.depth}
          min={0.05}
          max={200}
          value={element.depth}
          {...field('depth')}
        />
        {element.type !== 'AREA' && (
          <NumberField
            label={strings.height}
            min={0.1}
            max={50}
            value={element.height}
            {...field('height')}
          />
        )}
        <NumberField
          label={strings.rotation}
          min={0}
          max={359}
          value={element.rotation}
          {...field('rotation')}
        />
        {storage && storage.type !== 'AREA' && (
          <NumberField
            label={strings.levels}
            integer
            min={1}
            max={20}
            value={storage.levels}
            {...field('levels')}
          />
        )}
        {storage && (
          <NumberField
            label={storage.type === 'AREA' ? strings.areaBays : strings.bays}
            hint={strings.baysHint}
            integer
            min={1}
            max={30}
            value={storage.bays}
            {...field('bays')}
          />
        )}
      </div>
      {isOutside(element, outlinesOf(model)) && (
        <p className="text-xs text-app-danger">{strings.outside}</p>
      )}
      {storage && storage.type !== 'AREA' && (
        <p className="text-xs text-app-muted">{strings.frontHint}</p>
      )}
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="secondary"
          className="flex items-center justify-center gap-2"
          onClick={() => onChange({ rotation: normalizeAngle(element.rotation + 90) })}
        >
          <RotateCw size={16} />
          {strings.rotate}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="flex items-center justify-center gap-2"
          onClick={onDuplicate}
        >
          <Copy size={16} />
          {strings.duplicate}
        </Button>
        <Button
          type="button"
          variant="danger"
          className="flex items-center justify-center gap-2"
          onClick={onDelete}
        >
          <Trash2 size={16} />
          {strings.delete}
        </Button>
      </div>
    </div>
  );
}
