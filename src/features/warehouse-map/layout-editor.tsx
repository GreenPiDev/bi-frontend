import { clsx } from 'clsx';
import { useEffect, useEffectEvent, useMemo, useState, type PointerEvent } from 'react';
import { Button } from '../../components/ui/button';
import type {
  WarehouseLayoutElement,
  WarehouseLayoutElementType,
  WarehouseLayoutModel,
} from '../../lib/api';
import { tr } from '../../i18n/tr';
import { ElementHandles } from './element-handles';
import { ElementProperties, type ElementChanges } from './element-properties';
import {
  boundsOf,
  createElement,
  duplicateElement,
  elementCorners,
  isOutside,
  normalizeAngle,
  outlinesOf,
  placeElement,
  round,
  type Point,
} from './layout-model';
import { OutlineHandles, type EditorSelection } from './outline-handles';
import { OutlineProperties } from './outline-properties';
import { PlanCanvas } from './plan-canvas';
import { isKeyForOthers, startPlanDrag } from './plan-drag';
import { PlanElement } from './plan-element';
import { PlanSpaces } from './plan-spaces';
import type { LayoutUpdate } from './use-layout-history';

const strings = tr.crm.warehouseMap;
const PALETTE: WarehouseLayoutElementType[] = [
  'SHELF',
  'CABINET',
  'AREA',
  'WALL',
  'COLUMN',
  'DOOR',
];
const NUDGE: Record<string, Point> = {
  ArrowLeft: { x: -0.1, y: 0 },
  ArrowRight: { x: 0.1, y: 0 },
  ArrowUp: { x: 0, y: -0.1 },
  ArrowDown: { x: 0, y: 0.1 },
};

interface LayoutEditorProps {
  model: WarehouseLayoutModel;
  selection: EditorSelection;
  onSelect: (selection: EditorSelection) => void;
  onChange: (update: LayoutUpdate, mergeKey?: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Redraws the walls of one space; null draws a new one. */
  onDraw: (space: number | null) => void;
}

/** Drag-and-drop editor for a plan whose outer walls already exist. */
export function LayoutEditor({
  model,
  selection,
  onSelect,
  onChange,
  onUndo,
  onRedo,
  onDraw,
}: LayoutEditorProps) {
  /** Palette item waiting for a click on the plan. */
  const [tool, setTool] = useState<WarehouseLayoutElementType | null>(null);
  const bounds = useMemo(
    () =>
      boundsOf([
        ...model.spaces.flatMap((space) => space.outline),
        ...model.elements.flatMap(elementCorners),
      ]),
    [model],
  );
  const outlines = useMemo(() => outlinesOf(model), [model]);
  const selected =
    selection?.kind === 'element' ? model.elements.find((e) => e.id === selection.id) : undefined;
  // An undo may have removed the selected wall or corner.
  const outlineSelection =
    selection &&
    selection.kind !== 'element' &&
    selection.index < (model.spaces[selection.space]?.outline.length ?? 0)
      ? selection
      : null;

  function changeElement(id: string, changes: ElementChanges, mergeKey?: string) {
    onChange(
      (current) => ({
        ...current,
        elements: current.elements.map((element) =>
          element.id === id ? ({ ...element, ...changes } as WarehouseLayoutElement) : element,
        ),
      }),
      mergeKey,
    );
  }

  function addElement(element: WarehouseLayoutElement) {
    onChange((current) => ({ ...current, elements: [...current.elements, element] }));
    onSelect({ kind: 'element', id: element.id });
  }

  function deleteSelection() {
    if (selected) {
      onChange((current) => ({
        ...current,
        elements: current.elements.filter((element) => element.id !== selected.id),
      }));
      onSelect(null);
    } else if (
      outlineSelection?.kind === 'corner' &&
      model.spaces[outlineSelection.space].outline.length > 3
    ) {
      const { space, index } = outlineSelection;
      onChange((current) => ({
        ...current,
        spaces: current.spaces.with(space, {
          ...current.spaces[space],
          outline: current.spaces[space].outline.toSpliced(index, 1),
        }),
      }));
      onSelect(null);
    }
  }

  function handleElementPointerDown(
    event: PointerEvent,
    element: WarehouseLayoutElement,
    metresPerPixel: number,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    onSelect({ kind: 'element', id: element.id });
    const mergeKey = `move-${event.timeStamp}`;
    startPlanDrag(event, metresPerPixel, {
      onMove: (dx, dy) => {
        const { x, y, rotation } = placeElement(
          { ...element, x: element.x + dx, y: element.y + dy },
          outlines,
        );
        changeElement(element.id, { x, y, rotation }, mergeKey);
      },
    });
  }

  function handleBackgroundClick(point: Point) {
    if (!tool) {
      onSelect(null);
      return;
    }
    addElement(createElement(tool, point, model));
    setTool(null);
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (isKeyForOthers(event)) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) onRedo();
        else onUndo();
      } else if (key === 'y') {
        event.preventDefault();
        onRedo();
      }
      return;
    }
    if (event.key === 'Escape') {
      if (tool) setTool(null);
      else onSelect(null);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelection();
    } else if (selected && NUDGE[event.key]) {
      event.preventDefault();
      const step = NUDGE[event.key];
      changeElement(
        selected.id,
        { x: round(selected.x + step.x), y: round(selected.y + step.y) },
        `nudge-${selected.id}`,
      );
    } else if (selected && key === 'r') {
      changeElement(selected.id, { rotation: normalizeAngle(selected.rotation + 90) });
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-app-muted">{strings.editor.palette}</span>
        {PALETTE.map((type) => (
          <Button
            key={type}
            type="button"
            variant={tool === type ? 'primary' : 'secondary'}
            aria-pressed={tool === type}
            className="px-3 py-1.5"
            onClick={() => setTool(tool === type ? null : type)}
          >
            {strings.typeLabels[type]}
          </Button>
        ))}
        {tool && (
          <p role="status" className="text-sm text-app-muted">
            {strings.editor.placeHint(strings.typeLabels[tool])}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <PlanCanvas
          bounds={bounds}
          crosshair={tool !== null}
          rulers
          className="h-[70vh] min-h-96"
          onBackgroundClick={handleBackgroundClick}
        >
          {(mpp) => (
            // While placing, a click must land on the floor, not on what already stands there.
            <g className={clsx(tool && 'pointer-events-none')}>
              <PlanSpaces spaces={model.spaces} metresPerPixel={mpp} />
              {model.spaces.map((space, i) => (
                <OutlineHandles
                  key={i}
                  space={i}
                  outline={space.outline}
                  metresPerPixel={mpp}
                  selection={selection}
                  onSelect={onSelect}
                  onChange={onChange}
                />
              ))}
              {model.elements.map((element) => (
                <PlanElement
                  key={element.id}
                  element={element}
                  metresPerPixel={mpp}
                  isSelected={element.id === selected?.id}
                  isInvalid={isOutside(element, outlines)}
                  onActivate={() => onSelect({ kind: 'element', id: element.id })}
                  onPointerDown={(event) => handleElementPointerDown(event, element, mpp)}
                />
              ))}
              {selected && (
                <ElementHandles
                  element={selected}
                  metresPerPixel={mpp}
                  onChange={(changes, mergeKey) => changeElement(selected.id, changes, mergeKey)}
                />
              )}
            </g>
          )}
        </PlanCanvas>
        <aside className="rounded-lg border border-app-border bg-app-surface p-4">
          {selected ? (
            <ElementProperties
              key={selected.id}
              element={selected}
              model={model}
              onChange={(changes, mergeKey) => changeElement(selected.id, changes, mergeKey)}
              onDuplicate={() => addElement(duplicateElement(selected, model))}
              onDelete={deleteSelection}
            />
          ) : (
            <OutlineProperties
              model={model}
              selection={outlineSelection}
              onChange={onChange}
              onDeleteCorner={deleteSelection}
              onRedraw={onDraw}
              onAddSpace={() => onDraw(null)}
              onClearSelection={() => onSelect(null)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
