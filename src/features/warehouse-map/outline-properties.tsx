import { Plus } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { WarehouseLayoutModel } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { distance, setEdgeLength } from './layout-model';
import { NumberField } from './number-field';
import { SpaceSettings } from './space-settings';
import type { LayoutUpdate } from './use-layout-history';

const strings = tr.crm.warehouseMap.editor.properties;
const spaceStrings = tr.crm.warehouseMap.editor.spaces;

interface OutlinePropertiesProps {
  model: WarehouseLayoutModel;
  selection: { kind: 'wall' | 'corner'; space: number; index: number } | null;
  onChange: (update: LayoutUpdate, mergeKey?: string) => void;
  onDeleteCorner: () => void;
  /** Redraws the walls of one space. */
  onRedraw: (space: number) => void;
  /** Draws a further space. */
  onAddSpace: () => void;
  onClearSelection: () => void;
}

/** Side form for the building itself: a wall, a corner, or the warehouse as a whole. */
export function OutlineProperties({
  model,
  selection,
  onChange,
  onDeleteCorner,
  onRedraw,
  onAddSpace,
  onClearSelection,
}: OutlinePropertiesProps) {
  const spaceSettings = (space: number) => (
    <SpaceSettings
      key={space}
      model={model}
      space={space}
      onChange={onChange}
      onRedraw={onRedraw}
      onRemoved={onClearSelection}
    />
  );

  if (selection) {
    const { space, index } = selection;
    const outline = model.spaces[space].outline;
    return (
      <div className="flex flex-col gap-4">
        {selection.kind === 'wall' ? (
          <>
            <h2 className="text-base font-bold text-app-text">{strings.wallTitle}</h2>
            <NumberField
              key={`${space}-${index}`}
              label={strings.wallLength}
              name="wall-length"
              min={0.1}
              max={500}
              value={distance(outline[index], outline[(index + 1) % outline.length])}
              onCommit={(length) =>
                onChange(
                  (current) => ({
                    ...current,
                    spaces: current.spaces.with(space, {
                      ...current.spaces[space],
                      outline: setEdgeLength(current.spaces[space].outline, index, length),
                    }),
                  }),
                  `wall-${space}-${index}`,
                )
              }
            />
          </>
        ) : (
          <>
            <h2 className="text-base font-bold text-app-text">{strings.cornerTitle}</h2>
            <Button
              type="button"
              variant="danger"
              disabled={outline.length <= 3}
              onClick={onDeleteCorner}
            >
              {strings.deleteCorner}
            </Button>
          </>
        )}
        <div className="border-t border-app-border pt-4">{spaceSettings(space)}</div>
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
      <div className="flex flex-col gap-3 border-t border-app-border pt-4">
        <h3 className="text-sm font-bold text-app-text">{spaceStrings.title}</h3>
        <p className="text-xs text-app-muted">{spaceStrings.hint}</p>
        {model.spaces.map((_, space) => spaceSettings(space))}
        <Button type="button" variant="secondary" onClick={onAddSpace}>
          <Plus size={16} className="mr-1 inline" />
          {spaceStrings.add}
        </Button>
      </div>
    </div>
  );
}
