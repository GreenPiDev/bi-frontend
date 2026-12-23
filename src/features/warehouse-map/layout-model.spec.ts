import { describe, expect, it } from 'vitest';
import type { WarehouseLayoutModel, WarehouseStorageElement } from '../../lib/api';
import {
  createElement,
  duplicateElement,
  isOutside,
  isSimplePolygon,
  nextCode,
  rectangleOutline,
  setEdgeLength,
  signedArea,
  snapDoorToWall,
  snapToGuides,
} from './layout-model';
import { findLayoutProblem, isInSpace, nextSpaceName, spacesOverlap } from './layout-checks';
import { elementBoxes, slotAt, slotBox } from './scene-boxes';

function shelf(overrides: Partial<WarehouseStorageElement> = {}): WarehouseStorageElement {
  return {
    id: 's1',
    type: 'SHELF',
    code: 'A1',
    x: 5,
    y: 5,
    width: 2,
    depth: 0.6,
    height: 2,
    rotation: 0,
    levels: 4,
    bays: 2,
    ...overrides,
  };
}

function layout(elements: WarehouseLayoutModel['elements'] = []): WarehouseLayoutModel {
  return {
    wallHeight: 4,
    spaces: [{ name: 'Mekan 1', outline: rectangleOutline(20, 10) }],
    elements,
  };
}

/** A second building 5 m to the right of the first one. */
function annex(): { x: number; y: number }[] {
  return rectangleOutline(6, 6).map((p) => ({ x: p.x + 25, y: p.y }));
}

describe('outline geometry', () => {
  it('accepts an L shape and rejects crossing walls', () => {
    const l = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 8 },
      { x: 0, y: 8 },
    ];
    expect(isSimplePolygon(l)).toBe(true);
    expect(signedArea(l)).toBe(56);
    const bowTie = [
      { x: 0, y: 0 },
      { x: 4, y: 4 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ];
    expect(isSimplePolygon(bowTie)).toBe(false);
  });

  it('keeps right angles when a wall length is typed in', () => {
    expect(setEdgeLength(rectangleOutline(20, 10), 0, 25)).toEqual(rectangleOutline(25, 10));
    expect(setEdgeLength(rectangleOutline(20, 10), 1, 12)).toEqual(rectangleOutline(20, 12));
  });

  it('lines a drawn point up with an earlier corner', () => {
    expect(snapToGuides({ x: 7.32, y: 0.17 }, [{ x: 0, y: 0.05 }], 0.2)).toEqual({
      x: 7.3,
      y: 0.05,
    });
  });
});

describe('elements', () => {
  it('numbers codes past the ones in use, ignoring case', () => {
    expect(nextCode('A1', layout([shelf(), shelf({ id: 's2', code: 'a2' })]))).toBe('A3');
    expect(nextCode('Raf', layout())).toBe('Raf1');
  });

  it('duplicates a turned shelf along its own length', () => {
    const original = shelf({ rotation: 90 });
    const copy = duplicateElement(original, layout([original]));
    expect(copy).toMatchObject({ x: 5, y: 7, code: 'A2', rotation: 90 });
    expect(copy.id).not.toBe(original.id);
  });

  it('gives new elements a valid UUID', () => {
    expect(createElement('SHELF', { x: 3, y: 3 }, layout()).id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('puts a door onto the nearest wall, turned along it', () => {
    const door = {
      id: 'd',
      type: 'DOOR' as const,
      x: 19.2,
      y: 4,
      width: 1,
      depth: 0.2,
      height: 2,
      rotation: 0,
    };
    expect(snapDoorToWall(door, [rectangleOutline(20, 10)])).toMatchObject({
      x: 20,
      y: 4,
      rotation: 90,
    });
    // The nearest wall of any space wins.
    expect(snapDoorToWall({ ...door, x: 25.4 }, [rectangleOutline(20, 10), annex()])).toMatchObject(
      { x: 25, rotation: 90 },
    );
  });

  it('flags elements that stick out, but not ones flush with a wall', () => {
    const outlines = [rectangleOutline(20, 10)];
    expect(isOutside(shelf({ x: 1, y: 0.3 }), outlines)).toBe(false);
    expect(isOutside(shelf({ x: 0.5, y: 0.3 }), outlines)).toBe(true);
  });

  it('accepts an element in any space, but not one between two spaces', () => {
    const outlines = [rectangleOutline(20, 10), annex()];
    expect(isOutside(shelf({ x: 27, y: 3 }), outlines)).toBe(false);
    expect(isOutside(shelf({ x: 22.5, y: 3 }), outlines)).toBe(true);
    expect(isInSpace(shelf({ x: 27, y: 3 }), annex())).toBe(true);
    expect(isInSpace(shelf(), annex())).toBe(false);
  });
});

describe('spaces', () => {
  it('lets spaces stand apart or share a wall, but not overlap', () => {
    const main = rectangleOutline(20, 10);
    expect(spacesOverlap(main, annex())).toBe(false);
    expect(
      spacesOverlap(
        main,
        rectangleOutline(5, 10).map((p) => ({ ...p, x: p.x + 20 })),
      ),
    ).toBe(false);
    expect(
      spacesOverlap(
        main,
        rectangleOutline(5, 4).map((p) => ({ ...p, x: p.x + 18 })),
      ),
    ).toBe(true);
    expect(spacesOverlap(main, rectangleOutline(2, 2))).toBe(true);
  });

  it('names a new space after the ones already there', () => {
    expect(nextSpaceName([])).toBe('Mekan 1');
    expect(nextSpaceName([{ name: 'Mekan 2', outline: [] }])).toBe('Mekan 3');
  });
});

describe('findLayoutProblem', () => {
  it('reports what the backend would reject', () => {
    expect(findLayoutProblem(layout([shelf()]))).toBeNull();
    expect(findLayoutProblem({ ...layout(), spaces: [] })).toEqual({ kind: 'outline' });
    expect(
      findLayoutProblem({
        ...layout(),
        spaces: [...layout().spaces, { name: 'B', outline: rectangleOutline(4, 4) }],
      }),
    ).toEqual({ kind: 'spacesOverlap' });
    expect(findLayoutProblem(layout([shelf({ code: ' ' })]))).toMatchObject({ kind: 'emptyCode' });
    expect(findLayoutProblem(layout([shelf(), shelf({ id: 's2', code: 'a1' })]))).toMatchObject({
      kind: 'duplicateCode',
      elementId: 's2',
    });
  });
});

describe('3D boxes', () => {
  it('maps a point inside a slot back to that slot, whatever the rotation', () => {
    for (const rotation of [0, 90, 135, 270]) {
      const element = shelf({ rotation });
      for (const slot of [
        { level: 1, bay: 1 },
        { level: 4, bay: 2 },
      ]) {
        expect(slotAt(element, slotBox(element, slot))).toEqual({ elementId: 's1', ...slot });
      }
    }
  });

  it('puts bay 1 on the left of someone facing the front', () => {
    // The front faces +y (z in 3D), so that person looks towards -y with -x on the left.
    expect(slotBox(shelf(), { level: 1, bay: 1 }).x).toBeLessThan(5);
  });

  it('draws goods only in occupied slots', () => {
    const goods = elementBoxes(shelf(), [{ level: 2, bay: 1 }]).filter((b) => b.kind === 'goods');
    expect(goods).toHaveLength(1);
    expect(goods[0].y).toBeGreaterThan(0.5);
    expect(goods[0].y).toBeLessThan(1);
  });
});
