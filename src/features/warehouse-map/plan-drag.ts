const CLICK_TOLERANCE_PX = 4;

interface PlanDragHandlers {
  /** Movement since the press, in metres. Not called until it is clearly a drag. */
  onMove: (dx: number, dy: number, event: PointerEvent) => void;
  onEnd?: (moved: boolean, event: PointerEvent) => void;
}

/** Follows a pointer from its press until release, even outside the element it started on. */
export function startPlanDrag(
  start: { clientX: number; clientY: number; pointerId: number },
  metresPerPixel: number,
  { onMove, onEnd }: PlanDragHandlers,
): void {
  let moved = false;

  function handleMove(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    if (!moved && Math.hypot(dx, dy) < CLICK_TOLERANCE_PX) return;
    moved = true;
    onMove(dx * metresPerPixel, dy * metresPerPixel, event);
  }

  function handleEnd(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    window.removeEventListener('pointermove', handleMove);
    window.removeEventListener('pointerup', handleEnd);
    window.removeEventListener('pointercancel', handleEnd);
    onEnd?.(moved || event.type === 'pointercancel', event);
  }

  window.addEventListener('pointermove', handleMove);
  window.addEventListener('pointerup', handleEnd);
  window.addEventListener('pointercancel', handleEnd);
}

/** True when a window-level shortcut must stay out: the user is typing, or a dialog is open. */
export function isKeyForOthers(event: KeyboardEvent): boolean {
  return (
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement ||
    event.target instanceof HTMLSelectElement ||
    document.querySelector('[role="dialog"]') !== null
  );
}
