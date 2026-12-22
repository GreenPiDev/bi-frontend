import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLayoutHistory } from './use-layout-history';

const initial = { wallHeight: 4, outline: [], elements: [] };

describe('useLayoutHistory', () => {
  it('undoes a whole drag in one step and returns the very same saved model', () => {
    const { result } = renderHook(() => useLayoutHistory(initial));
    act(() => result.current.change((m) => ({ ...m, wallHeight: 5 }), 'drag-1'));
    act(() => result.current.change((m) => ({ ...m, wallHeight: 6 }), 'drag-1'));
    expect(result.current.model.wallHeight).toBe(6);
    act(() => result.current.undo());
    expect(result.current.model).toBe(initial);
    act(() => result.current.redo());
    expect(result.current.model.wallHeight).toBe(6);
  });

  it('keeps separate changes as separate steps', () => {
    const { result } = renderHook(() => useLayoutHistory(initial));
    act(() => result.current.change((m) => ({ ...m, wallHeight: 5 })));
    act(() => result.current.change((m) => ({ ...m, wallHeight: 6 })));
    act(() => result.current.undo());
    expect(result.current.model.wallHeight).toBe(5);
  });
});
