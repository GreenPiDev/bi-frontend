import { Redo2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppShell } from './app-shell';
import { BackLink } from '../components/ui/back-link';
import { Button } from '../components/ui/button';
import { ConfirmModal } from '../components/ui/confirm-modal';
import { IconActionButton } from '../components/ui/icon-action-button';
import { PageHelp } from '../components/ui/page-help';
import { useToast } from '../components/ui/toast-context';
import { hasPermission } from '../features/auth/permissions';
import { useMeQuery } from '../features/auth/use-auth';
import { LayoutEditor } from '../features/warehouse-map/layout-editor';
import {
  findLayoutProblem,
  nextSpaceName,
  type LayoutProblem,
} from '../features/warehouse-map/layout-checks';
import { rectangleOutline } from '../features/warehouse-map/layout-model';
import { LayoutStartForm } from '../features/warehouse-map/layout-start-form';
import { OutlineDrawing } from '../features/warehouse-map/outline-drawing';
import type { EditorSelection } from '../features/warehouse-map/outline-handles';
import { useLayoutHistory } from '../features/warehouse-map/use-layout-history';
import {
  useSaveWarehouseLayoutMutation,
  useWarehouseMapQuery,
} from '../features/warehouse-map/use-warehouse-map';
import { ApiError, type WarehouseLayoutModel, type WarehouseMap } from '../lib/api';
import { usePageTitle } from '../lib/document-title';
import { useUnsavedChangesGuard } from '../lib/use-unsaved-changes-guard';
import { tr } from '../i18n/tr';

const strings = tr.crm.warehouseMap.editor;
const EMPTY_MODEL: WarehouseLayoutModel = { wallHeight: 4, spaces: [], elements: [] };

const mapPath = (warehouseId: string) => `/envanter?tab=warehouseMap&warehouse=${warehouseId}`;

function problemMessage(problem: LayoutProblem): string {
  if (problem.kind === 'duplicateCode') return strings.problems.duplicateCode(problem.code);
  return strings.problems[problem.kind];
}

function Editor({ map }: { map: WarehouseMap }) {
  const toast = useToast();
  const [version, setVersion] = useState(map.version);
  const [savedModel, setSavedModel] = useState(map.model ?? EMPTY_MODEL);
  const { model, change, undo, redo, canUndo, canRedo } = useLayoutHistory(savedModel);
  const [selection, setSelection] = useState<EditorSelection>(null);
  /** Space whose walls are being drawn; null: a new space. undefined: not drawing. */
  const [drawing, setDrawing] = useState<number | null | undefined>(undefined);
  const isDrawing = drawing !== undefined;
  const [orphans, setOrphans] = useState<{ count: number; products: string[] } | null>(null);
  const saveMutation = useSaveWarehouseLayoutMutation(map.warehouseId);
  const isDirty = model !== savedModel;
  const guard = useUnsavedChangesGuard(isDirty);
  const hasOutline = model.spaces.length > 0;

  function save(force: boolean) {
    const problem = findLayoutProblem(model);
    if (problem) {
      if ('elementId' in problem) setSelection({ kind: 'element', id: problem.elementId });
      toast.error(problemMessage(problem));
      return;
    }
    saveMutation.mutate(
      { baseVersion: version, model, force },
      {
        onSuccess: (saved) => {
          setVersion(saved.version);
          setSavedModel(model);
          setOrphans(null);
          toast.success(strings.saved);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'WAREHOUSE_LAYOUT_REMOVES_LOCATIONS') {
            setOrphans(error.details as { count: number; products: string[] });
            return;
          }
          setOrphans(null);
          toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
        },
      },
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => guard.requestNavigation(mapPath(map.warehouseId))}
        className="cursor-pointer text-sm font-semibold text-app-muted hover:text-app-text hover:underline"
      >
        {'←'} {strings.back}
      </button>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold text-app-text">{strings.title(map.warehouseName)}</h1>
          <PageHelp text={tr.help.warehouseLayoutEditor} />
        </div>
        {(hasOutline || canRedo) && !isDrawing && (
          <div className="flex items-center gap-2">
            {isDirty && <span className="text-xs text-app-muted">{strings.unsaved}</span>}
            <IconActionButton
              icon={Undo2}
              tooltip={strings.undo}
              disabled={!canUndo}
              onClick={undo}
            />
            <IconActionButton
              icon={Redo2}
              tooltip={strings.redo}
              disabled={!canRedo}
              onClick={redo}
            />
            <Button
              type="button"
              disabled={!isDirty || saveMutation.isPending}
              onClick={() => save(false)}
            >
              {saveMutation.isPending ? strings.saving : strings.save}
            </Button>
          </div>
        )}
      </div>

      {isDrawing ? (
        <OutlineDrawing
          model={model}
          space={drawing}
          onCancel={() => setDrawing(undefined)}
          onFinish={(outline) => {
            change((current) => ({
              ...current,
              spaces:
                drawing === null
                  ? [...current.spaces, { name: nextSpaceName(current.spaces), outline }]
                  : current.spaces.with(drawing, { ...current.spaces[drawing], outline }),
            }));
            setSelection(null);
            setDrawing(undefined);
          }}
        />
      ) : hasOutline ? (
        <LayoutEditor
          model={model}
          selection={selection}
          onSelect={setSelection}
          onChange={change}
          onUndo={undo}
          onRedo={redo}
          onDraw={setDrawing}
        />
      ) : (
        <LayoutStartForm
          onRectangle={({ width, depth, height }) =>
            change((current) => ({
              ...current,
              wallHeight: height,
              spaces: [{ name: nextSpaceName([]), outline: rectangleOutline(width, depth) }],
            }))
          }
          onDraw={(height) => {
            change((current) => ({ ...current, wallHeight: height }));
            setDrawing(null);
          }}
        />
      )}

      {orphans && (
        <ConfirmModal
          title={strings.removeLocationsTitle}
          message={strings.removeLocationsMessage(orphans.count, orphans.products.join(', '))}
          confirmLabel={strings.removeLocationsConfirm}
          isPending={saveMutation.isPending}
          onConfirm={() => save(true)}
          onCancel={() => setOrphans(null)}
        />
      )}
      {guard.pendingPath && (
        <ConfirmModal
          title={strings.leaveTitle}
          message={strings.leaveMessage}
          confirmLabel={strings.leaveConfirm}
          onConfirm={guard.confirmNavigation}
          onCancel={guard.cancelNavigation}
        />
      )}
    </>
  );
}

/** /depolar/:id/kroki */
export function WarehouseLayoutEditorPage() {
  const { id = '' } = useParams();
  const meQuery = useMeQuery();
  const mapQuery = useWarehouseMapQuery(id);
  const canEdit = hasPermission(meQuery.data?.permissions, 'warehouses', 'UPDATE');
  usePageTitle(tr.crm.warehouseMap.title);

  // A cached plan may be older than the saved one, so editing waits for a fresh copy.
  if (meQuery.data && canEdit && mapQuery.data && mapQuery.isFetchedAfterMount) {
    return (
      <AppShell>
        <Editor key={id} map={mapQuery.data} />
      </AppShell>
    );
  }
  return (
    <AppShell>
      <BackLink to={mapPath(id)} label={strings.back} />
      <p className="mt-6 text-sm text-app-muted">
        {meQuery.data && !canEdit
          ? strings.noPermission
          : mapQuery.isError
            ? tr.crm.warehouseMap.loadError
            : tr.crm.warehouseMap.loading}
      </p>
    </AppShell>
  );
}
