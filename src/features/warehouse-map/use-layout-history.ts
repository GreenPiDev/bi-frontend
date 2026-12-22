import { useCallback, useReducer } from 'react';
import type { WarehouseLayoutModel } from '../../lib/api';

const HISTORY_LIMIT = 100;

interface History {
  past: WarehouseLayoutModel[];
  present: WarehouseLayoutModel;
  future: WarehouseLayoutModel[];
  /** Consecutive changes with the same key (one drag, one text field) undo as one step. */
  mergeKey: string | null;
}

export type LayoutUpdate = (model: WarehouseLayoutModel) => WarehouseLayoutModel;

type Action =
  | { type: 'change'; update: LayoutUpdate; mergeKey: string | null }
  | { type: 'undo' }
  | { type: 'redo' };

export function historyReducer(state: History, action: Action): History {
  switch (action.type) {
    case 'change': {
      const present = action.update(state.present);
      if (present === state.present) return state;
      const merges = action.mergeKey !== null && action.mergeKey === state.mergeKey;
      return {
        past: merges ? state.past : [...state.past, state.present].slice(-HISTORY_LIMIT),
        present,
        future: [],
        mergeKey: action.mergeKey,
      };
    }
    case 'undo': {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
        mergeKey: null,
      };
    }
    case 'redo': {
      const [next, ...future] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future, mergeKey: null };
    }
  }
}

/** Editable layout with undo/redo. */
export function useLayoutHistory(initial: WarehouseLayoutModel) {
  const [state, dispatch] = useReducer(historyReducer, {
    past: [],
    present: initial,
    future: [],
    mergeKey: null,
  });
  const change = useCallback(
    (update: LayoutUpdate, mergeKey: string | null = null) =>
      dispatch({ type: 'change', update, mergeKey }),
    [],
  );
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  return {
    model: state.present,
    change,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
