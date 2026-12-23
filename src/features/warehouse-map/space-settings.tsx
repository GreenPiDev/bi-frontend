import { PenLine, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { IconActionButton } from '../../components/ui/icon-action-button';
import { TextField } from '../../components/ui/text-field';
import type { WarehouseLayoutModel } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { isInSpace } from './layout-checks';
import type { LayoutUpdate } from './use-layout-history';

const strings = tr.crm.warehouseMap.editor.spaces;

interface SpaceSettingsProps {
  model: WarehouseLayoutModel;
  space: number;
  onChange: (update: LayoutUpdate, mergeKey?: string) => void;
  onRedraw: (space: number) => void;
  /** Called after the space and what stands in it are gone. */
  onRemoved: () => void;
}

/** Name of one space, with "redraw its walls" and "delete it". */
export function SpaceSettings({ model, space, onChange, onRedraw, onRemoved }: SpaceSettingsProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const { name, outline } = model.spaces[space];
  const label = name.trim() || strings.defaultName(space + 1);
  const contents = model.elements.filter((element) => isInSpace(element, outline));

  function remove() {
    const removed = new Set(contents.map((element) => element.id));
    onChange((current) => ({
      ...current,
      spaces: current.spaces.toSpliced(space, 1),
      elements: current.elements.filter((element) => !removed.has(element.id)),
    }));
    setIsRemoving(false);
    onRemoved();
  }

  return (
    <div className="flex items-end gap-1">
      <div className="min-w-0 flex-1">
        <TextField
          label={strings.name}
          name={`space-name-${space}`}
          value={name}
          maxLength={60}
          onChange={(event) => {
            const value = event.target.value;
            onChange(
              (current) => ({
                ...current,
                spaces: current.spaces.with(space, { ...current.spaces[space], name: value }),
              }),
              `space-name-${space}`,
            );
          }}
        />
      </div>
      <IconActionButton
        icon={PenLine}
        iconSize={16}
        tooltip={strings.redraw}
        onClick={() => onRedraw(space)}
      />
      {model.spaces.length > 1 && (
        <IconActionButton
          icon={Trash2}
          iconSize={16}
          variant="danger"
          tooltip={strings.remove}
          onClick={() => setIsRemoving(true)}
        />
      )}
      {isRemoving && (
        <ConfirmModal
          title={strings.removeTitle}
          message={strings.removeMessage(label, contents.length)}
          confirmLabel={strings.removeConfirm}
          onConfirm={remove}
          onCancel={() => setIsRemoving(false)}
        />
      )}
    </div>
  );
}
