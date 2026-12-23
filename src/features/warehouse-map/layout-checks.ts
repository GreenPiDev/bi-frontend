import type { WarehouseLayoutElement, WarehouseLayoutModel, WarehouseSpace } from '../../lib/api';
import { tr } from '../../i18n/tr';
import {
  cross,
  distanceToSegment,
  isInside,
  isOutside,
  isSimplePolygon,
  isStorage,
  normalizeCode,
  onSegment,
  type Point,
} from './layout-model';

function onBoundary(p: Point, polygon: Point[]): boolean {
  return polygon.some((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return Math.abs(cross(a, b, p)) < 1e-9 && onSegment(a, b, p);
  });
}

/** Sample points of a polygon's boundary: its corners and the middle of each wall. */
function boundarySamples(polygon: Point[]): Point[] {
  return polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
  });
}

/**
 * Same rule as the backend's spacesOverlap: walls cross or one space lies in the other.
 * Spaces may stand side by side sharing a wall (two adjoining buildings).
 */
export function spacesOverlap(a: Point[], b: Point[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      const [p, q] = [a[i], a[(i + 1) % a.length]];
      const [r, s] = [b[j], b[(j + 1) % b.length]];
      const d1 = Math.sign(cross(p, q, r));
      const d2 = Math.sign(cross(p, q, s));
      const d3 = Math.sign(cross(r, s, p));
      const d4 = Math.sign(cross(r, s, q));
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  const strictlyInside = (p: Point, polygon: Point[]) =>
    !onBoundary(p, polygon) && isInside(p, polygon);
  const aSamples = boundarySamples(a);
  const bSamples = boundarySamples(b);
  if (aSamples.some((p) => strictlyInside(p, b))) return true;
  if (bSamples.some((p) => strictlyInside(p, a))) return true;
  return aSamples.every((p) => onBoundary(p, b)) && bSamples.every((p) => onBoundary(p, a));
}

/** "Mekan 2", "Mekan 3"… the first number no space is called yet. */
export function nextSpaceName(spaces: WarehouseSpace[]): string {
  const used = new Set(spaces.map((space) => space.name.trim().toLocaleLowerCase('tr')));
  let number = spaces.length + 1;
  const name = (n: number) => tr.crm.warehouseMap.editor.spaces.defaultName(n);
  while (used.has(name(number).toLocaleLowerCase('tr'))) number += 1;
  return name(number);
}

/** What stands in a space: elements wholly inside it and doors on its walls. */
export function isInSpace(element: WarehouseLayoutElement, outline: Point[]): boolean {
  if (element.type !== 'DOOR') return !isOutside(element, [outline]);
  return outline.some(
    (a, i) => distanceToSegment(element, a, outline[(i + 1) % outline.length]).distance <= 0.3,
  );
}

export type LayoutProblem =
  | { kind: 'outline' }
  | { kind: 'spacesOverlap' }
  | { kind: 'emptyCode'; elementId: string }
  | { kind: 'duplicateCode'; elementId: string; code: string };

/** The first thing that would make the backend reject the plan. */
export function findLayoutProblem(model: WarehouseLayoutModel): LayoutProblem | null {
  const outlines = model.spaces.map((space) => space.outline);
  if (outlines.length === 0 || !outlines.every(isSimplePolygon)) return { kind: 'outline' };
  for (let i = 0; i < outlines.length; i++) {
    for (let j = 0; j < i; j++) {
      if (spacesOverlap(outlines[j], outlines[i])) return { kind: 'spacesOverlap' };
    }
  }
  const seen = new Set<string>();
  for (const element of model.elements.filter(isStorage)) {
    const code = normalizeCode(element.code);
    if (!code) return { kind: 'emptyCode', elementId: element.id };
    if (seen.has(code)) return { kind: 'duplicateCode', elementId: element.id, code: element.code };
    seen.add(code);
  }
  return null;
}
