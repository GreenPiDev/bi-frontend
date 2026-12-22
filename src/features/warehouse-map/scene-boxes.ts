import type { WarehouseLayoutElement, WarehouseSlot, WarehouseStorageElement } from '../../lib/api';
import { rotatePoint } from './layout-model';

/** Pure geometry of the 3D view: every piece of furniture is a set of plain boxes. */

export type BoxKind = 'post' | 'board' | 'cabinet' | 'area' | 'goods' | 'column' | 'door';

export interface SceneBox {
  kind: BoxKind;
  /** World centre; y is up, the plan's y becomes z. */
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  /** Clockwise degrees seen from above, as on the plan. */
  rotation: number;
}

const POST = 0.05;
const BOARD = 0.04;
/** Goods standing on a floor area are assumed to reach this high. */
const AREA_HEIGHT = 1.2;

/** Height the element takes up in 3D; a floor area has none of its own. */
export function displayHeight(element: WarehouseLayoutElement): number {
  return element.type === 'AREA' ? AREA_HEIGHT : Math.max(element.height, 0.05);
}

interface LocalBox {
  kind: BoxKind;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

function toWorld(element: WarehouseLayoutElement, box: LocalBox): SceneBox {
  const at = rotatePoint({ x: box.x, y: box.z }, element.rotation);
  return { ...box, x: element.x + at.x, z: element.y + at.y, rotation: element.rotation };
}

function localSlot(element: WarehouseStorageElement, slot: Pick<WarehouseSlot, 'level' | 'bay'>) {
  const width = element.width / element.bays;
  const height = displayHeight(element) / element.levels;
  return {
    x: -element.width / 2 + (slot.bay - 0.5) * width,
    y: (slot.level - 0.5) * height,
    z: 0,
    width,
    height,
    depth: element.depth,
  };
}

/** The space one slot takes up. */
export function slotBox(
  element: WarehouseStorageElement,
  slot: Pick<WarehouseSlot, 'level' | 'bay'>,
): SceneBox {
  return toWorld(element, { kind: 'goods', ...localSlot(element, slot) });
}

/** Which slot a point on the element belongs to (`point` is a world position). */
export function slotAt(
  element: WarehouseStorageElement,
  point: { x: number; y: number; z: number },
): WarehouseSlot {
  const local = rotatePoint({ x: point.x - element.x, y: point.z - element.y }, -element.rotation);
  const index = (value: number, count: number) =>
    Math.min(count, Math.max(1, Math.floor(value * count) + 1));
  return {
    elementId: element.id,
    level: index(point.y / displayHeight(element), element.levels),
    bay: index(local.x / element.width + 0.5, element.bays),
  };
}

function shelfFrame(element: WarehouseStorageElement): LocalBox[] {
  const { width, depth, levels, bays } = element;
  const height = displayHeight(element);
  const boxes: LocalBox[] = [];
  const isCabinet = element.type === 'CABINET';
  const boardKind: BoxKind = isCabinet ? 'cabinet' : 'board';
  for (let level = 0; level < levels; level++) {
    const y = (level * height) / levels + BOARD / 2;
    boxes.push({ kind: boardKind, x: 0, y, z: 0, width, height: BOARD, depth });
  }
  if (isCabinet) {
    // Closed sides, back and top; the front stays open so the contents show.
    const side = { kind: 'cabinet' as const, y: height / 2, height };
    boxes.push(
      { kind: 'cabinet', x: 0, y: height - BOARD / 2, z: 0, width, height: BOARD, depth },
      { ...side, x: 0, z: -depth / 2 + BOARD / 2, width, depth: BOARD },
    );
    for (let i = 0; i <= bays; i++) {
      const x = -width / 2 + BOARD / 2 + (i * (width - BOARD)) / bays;
      boxes.push({ ...side, x, z: 0, width: BOARD, depth });
    }
    return boxes;
  }
  for (let i = 0; i <= bays; i++) {
    const x = -width / 2 + POST / 2 + (i * (width - POST)) / bays;
    for (const z of [-depth / 2 + POST / 2, depth / 2 - POST / 2]) {
      boxes.push({ kind: 'post', x, y: height / 2, z, width: POST, height, depth: POST });
    }
  }
  return boxes;
}

/** Boxes for one element. Inner walls are left out: the scene draws those see-through. */
export function elementBoxes(
  element: WarehouseLayoutElement,
  occupied: Pick<WarehouseSlot, 'level' | 'bay'>[] = [],
): SceneBox[] {
  const { width, depth } = element;
  const height = displayHeight(element);
  const solid = (kind: BoxKind): LocalBox => ({
    kind,
    x: 0,
    y: height / 2,
    z: 0,
    width,
    height,
    depth,
  });
  switch (element.type) {
    case 'WALL':
      return [];
    case 'COLUMN':
      return [toWorld(element, solid('column'))];
    case 'DOOR':
      return [toWorld(element, solid('door'))];
    default: {
      const frame: LocalBox[] =
        element.type === 'AREA'
          ? [{ kind: 'area', x: 0, y: 0.01, z: 0, width, height: 0.02, depth }]
          : shelfFrame(element);
      const goods = occupied.map((slot): LocalBox => {
        const space = localSlot(element, slot);
        const goodsHeight = space.height * 0.6;
        return {
          kind: 'goods',
          x: space.x,
          y: space.y - space.height / 2 + BOARD + goodsHeight / 2,
          z: 0,
          width: space.width * 0.7,
          height: goodsHeight,
          depth: depth * 0.7,
        };
      });
      return [...frame, ...goods].map((box) => toWorld(element, box));
    }
  }
}
