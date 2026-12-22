import type {
  WarehouseLayoutElement,
  WarehouseLayoutElementType,
  WarehouseLayoutModel,
  WarehouseSlot,
  WarehouseStorageElement,
} from '../../lib/api';

/**
 * Pure geometry of the warehouse plan. Units are metres; x runs right and y runs down the
 * plan (z in 3D). An element's x/y is its centre and `rotation` is clockwise degrees.
 * Its front faces local +y, and bay 1 is the leftmost one for someone facing the front.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const SNAP = 0.1;
const MIN_EDGE = 0.1;

export const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
export const snap = (value: number) => round(Math.round(value / SNAP) * SNAP);
export const normalizeAngle = (degrees: number) => round(((degrees % 360) + 360) % 360) % 360;

export function isStorage(element: WarehouseLayoutElement): element is WarehouseStorageElement {
  return element.type === 'SHELF' || element.type === 'CABINET' || element.type === 'AREA';
}

export function slotKey(slot: WarehouseSlot): string {
  return `${slot.elementId}:${slot.level}:${slot.bay}`;
}

export function rotatePoint(point: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

/** Element-local point (origin at its centre) to plan coordinates. */
export function toPlan(element: WarehouseLayoutElement, local: Point): Point {
  const rotated = rotatePoint(local, element.rotation);
  return { x: element.x + rotated.x, y: element.y + rotated.y };
}

export function elementCorners(element: WarehouseLayoutElement): Point[] {
  const w = element.width / 2;
  const d = element.depth / 2;
  return [
    { x: -w, y: -d },
    { x: w, y: -d },
    { x: w, y: d },
    { x: -w, y: d },
  ].map((corner) => toPlan(element, corner));
}

export function boundsOf(points: Point[]): Bounds {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Positive when the interior lies on the (-dy, dx) side of each edge. */
export function signedArea(points: Point[]): number {
  return (
    points.reduce((sum, p, i) => {
      const next = points[(i + 1) % points.length];
      return sum + p.x * next.y - next.x * p.y;
    }, 0) / 2
  );
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}

function segmentsTouch(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = Math.sign(cross(a, b, c));
  const d2 = Math.sign(cross(a, b, d));
  const d3 = Math.sign(cross(c, d, a));
  const d4 = Math.sign(cross(c, d, b));
  if (d1 !== d2 && d3 !== d4) return true;
  return (
    (d1 === 0 && onSegment(a, b, c)) ||
    (d2 === 0 && onSegment(a, b, d)) ||
    (d3 === 0 && onSegment(c, d, a)) ||
    (d4 === 0 && onSegment(c, d, b))
  );
}

/** Same rule as the backend's isSimplePolygon: has an area and no edge crosses another. */
export function isSimplePolygon(points: Point[]): boolean {
  const n = points.length;
  if (n < 3 || Math.abs(signedArea(points)) < 0.01) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsTouch(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) {
        return false;
      }
    }
  }
  return true;
}

function distanceToSegment(p: Point, a: Point, b: Point): { distance: number; point: Point } {
  const length2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t =
    length2 === 0
      ? 0
      : Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length2));
  const point = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  return { distance: distance(p, point), point };
}

function isInside(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** True when any corner sticks out of the warehouse. Doors sit on the wall, so they never do. */
export function isOutside(element: WarehouseLayoutElement, outline: Point[]): boolean {
  if (element.type === 'DOOR' || outline.length < 3) return false;
  return elementCorners(element).some(
    (corner) =>
      !isInside(corner, outline) &&
      outline.every(
        (a, i) => distanceToSegment(corner, a, outline[(i + 1) % outline.length]).distance > 0.05,
      ),
  );
}

export function rectangleOutline(width: number, depth: number): Point[] {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth },
    { x: 0, y: depth },
  ];
}

/**
 * Snaps a point being drawn: onto the grid, and into line with the given points when it is
 * nearly level with one of them, so right angles come out exact.
 */
export function snapToGuides(raw: Point, guides: Point[], tolerance: number): Point {
  const nearest = (axis: 'x' | 'y') =>
    guides
      .map((g) => g[axis])
      .filter((v) => Math.abs(v - raw[axis]) <= tolerance)
      .sort((a, b) => Math.abs(a - raw[axis]) - Math.abs(b - raw[axis]))[0];
  return { x: nearest('x') ?? snap(raw.x), y: nearest('y') ?? snap(raw.y) };
}

/**
 * Sets the length of wall `index` (corner index → index + 1). The following wall moves along
 * with it, so a right-angled room keeps its right angles.
 */
export function setEdgeLength(outline: Point[], index: number, length: number): Point[] {
  const n = outline.length;
  const a = outline[index];
  const b = outline[(index + 1) % n];
  const current = distance(a, b);
  if (current === 0 || length < MIN_EDGE) return outline;
  const factor = (length - current) / current;
  const dx = (b.x - a.x) * factor;
  const dy = (b.y - a.y) * factor;
  const moved = new Set(n > 3 ? [(index + 1) % n, (index + 2) % n] : [(index + 1) % n]);
  return outline.map((p, i) => (moved.has(i) ? { x: round(p.x + dx), y: round(p.y + dy) } : p));
}

/** Snaps an upright element by its edges (so shelves sit flush), any other by its centre. */
export function snapElement<T extends WarehouseLayoutElement>(element: T): T {
  if (element.rotation % 90 !== 0) {
    return { ...element, x: snap(element.x), y: snap(element.y) };
  }
  const sideways = element.rotation % 180 !== 0;
  const halfX = (sideways ? element.depth : element.width) / 2;
  const halfY = (sideways ? element.width : element.depth) / 2;
  return {
    ...element,
    x: round(snap(element.x - halfX) + halfX),
    y: round(snap(element.y - halfY) + halfY),
  };
}

/** Puts a door onto the nearest outer wall, turned along it, when one is close enough. */
export function snapDoorToWall<T extends WarehouseLayoutElement>(
  door: T,
  outline: Point[],
  reach = 1.5,
): T {
  let best: { distance: number; point: Point; angle: number } | null = null;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const hit = distanceToSegment(door, a, b);
    if (hit.distance <= reach && (!best || hit.distance < best.distance)) {
      best = { ...hit, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    }
  });
  if (!best) return snapElement(door);
  const { point, angle } = best as { point: Point; angle: number };
  return { ...door, x: round(point.x), y: round(point.y), rotation: normalizeAngle(angle) };
}

export function placeElement<T extends WarehouseLayoutElement>(element: T, outline: Point[]): T {
  return element.type === 'DOOR' ? snapDoorToWall(element, outline) : snapElement(element);
}

export const normalizeCode = (code: string) => code.trim().toLocaleUpperCase('tr');

/** "A1" → the first free one of "A2", "A3"…; a code without a number gets one. */
export function nextCode(base: string, model: WarehouseLayoutModel): string {
  const used = new Set(model.elements.filter(isStorage).map((e) => normalizeCode(e.code)));
  const match = /^(.*?)(\d+)$/.exec(base.trim());
  const prefix = match ? match[1] : base.trim();
  let number = match ? Number(match[2]) : 1;
  while (used.has(normalizeCode(`${prefix}${number}`))) number += 1;
  return `${prefix}${number}`;
}

/** UUID v4 without `crypto.randomUUID()`, which is missing on plain-http LAN addresses. */
function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const DEFAULTS = {
  SHELF: { width: 2, depth: 0.6, height: 2, levels: 4, bays: 2, codeBase: 'R1' },
  CABINET: { width: 1, depth: 0.5, height: 2, levels: 4, bays: 1, codeBase: 'D1' },
  AREA: { width: 2, depth: 2, height: 0, levels: 1, bays: 1, codeBase: 'Z1' },
  WALL: { width: 3, depth: 0.15 },
  COLUMN: { width: 0.4, depth: 0.4 },
  DOOR: { width: 1.2, depth: 0.2, height: 2.1 },
} as const;

export function createElement(
  type: WarehouseLayoutElementType,
  at: Point,
  model: WarehouseLayoutModel,
): WarehouseLayoutElement {
  const base = { id: createId(), x: at.x, y: at.y, rotation: 0 };
  if (type === 'SHELF' || type === 'CABINET' || type === 'AREA') {
    const { codeBase, ...size } = DEFAULTS[type];
    const height = Math.min(size.height, model.wallHeight);
    return placeElement(
      { ...base, ...size, height, type, code: nextCode(codeBase, model) },
      model.outline,
    );
  }
  const height =
    type === 'DOOR' ? Math.min(DEFAULTS.DOOR.height, model.wallHeight) : model.wallHeight;
  return placeElement({ ...base, ...DEFAULTS[type], height, type }, model.outline);
}

/** A copy standing right beside the original, so repeating it builds a row of shelves. */
export function duplicateElement(
  element: WarehouseLayoutElement,
  model: WarehouseLayoutModel,
): WarehouseLayoutElement {
  const at = toPlan(element, { x: element.width, y: 0 });
  const copy = { ...element, id: createId(), x: round(at.x), y: round(at.y) };
  return isStorage(copy) ? { ...copy, code: nextCode(copy.code, model) } : copy;
}

export type LayoutProblem =
  | { kind: 'outline' }
  | { kind: 'emptyCode'; elementId: string }
  | { kind: 'duplicateCode'; elementId: string; code: string };

/** The first thing that would make the backend reject the plan. */
export function findLayoutProblem(model: WarehouseLayoutModel): LayoutProblem | null {
  if (!isSimplePolygon(model.outline)) return { kind: 'outline' };
  const seen = new Set<string>();
  for (const element of model.elements.filter(isStorage)) {
    const code = normalizeCode(element.code);
    if (!code) return { kind: 'emptyCode', elementId: element.id };
    if (seen.has(code)) return { kind: 'duplicateCode', elementId: element.id, code: element.code };
    seen.add(code);
  }
  return null;
}
