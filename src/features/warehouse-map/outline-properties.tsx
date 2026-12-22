import { Button } from '../../components/ui/button';
import type { WarehouseLayoutModel } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { distance, setEdgeLength } from './layout-model';
import { NumberField } from './number-field';
import type { LayoutUpdate } from './use-layout-history';

const strings = tr.crm.warehouseMap.editor.properties;

interface OutlinePropertiesProps {
  model: WarehouseLayoutModel;
  selection: { kind: 'wall' | 'corner'; index: number } | null;
  onChange: (update: LayoutUpdate, mergeKey?: string) => void;
  onDeleteCorner: () => void;
  onRedraw: () => void;
}

/** Side form for the building itself: a wall, a corner, or the room as a whole. */
export function OutlineProperties({
  model,
  selection,
  onChange,
  onDeleteCorner,
  onRedraw,
}: OutlinePropertiesProps) {
  const { outline } = model;
  if (selection?.kind === 'wall') {
    const { index } = selection;
    const from = outline[index];
    const to = outline[(index + 1) % outline.length];
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-base font-bold text-app-text">{strings.wallTitle}</h2>
        <NumberField
          key={index}
          label={strings.wallLength}
          name="wall-length"
          min={0.1}
          max={500}
          value={distance(from, to)}
          onCommit={(length) =>
            onChange(
              (current) => ({
                ...current,
                outline: setEdgeLength(current.outline, index, length),
              }),
              `wall-${index}`,
            )
          }
        />
      </div>
    );
  }
  if (selection?.kind === 'corner') {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-base font-bold text-app-text">{strings.cornerTitle}</h2>
        <Button
          type="button"
          variant="danger"
          disabled={outline.length <= 3}
          onClick={onDeleteCorner}
        >
          {strings.deleteCorner}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-bold text-app-text">{strings.title}</h2>
      <NumberField
        label={strings.wallHeight}
        name="wall-height"
        min={1}
        max={50}
        value={model.wallHeight}
        onCommit={(wallHeight) =>
          onChange((current) => ({ ...current, wallHeight }), 'wall-height')
        }
      />
      <p className="text-xs text-app-muted">{strings.hint}</p>
      <Button type="button" variant="secondary" onClick={onRedraw}>
        {strings.redraw}
      </Button>
    </div>
  );
}
