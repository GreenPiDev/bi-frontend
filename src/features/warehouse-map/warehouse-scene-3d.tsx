import { useEffect, useRef, useState } from 'react';
import type { WarehouseLayoutModel, WarehouseSlot } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { WarehouseScene, type SceneHover } from './warehouse-scene';

const strings = tr.crm.warehouseMap;

function supportsWebGl(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

export interface WarehouseScene3dProps {
  model: WarehouseLayoutModel;
  occupied: WarehouseSlot[];
  highlighted: WarehouseSlot[];
  selected: { elementId: string; slot: WarehouseSlot | null } | null;
  /** The camera flies here whenever this object changes. */
  focus: WarehouseSlot | null;
  onSelect: (slot: WarehouseSlot) => void;
  onHover: (target: SceneHover | null, clientX: number, clientY: number) => void;
}

/** 3D view of the warehouse. Default export so the page can load three.js on demand. */
export default function WarehouseScene3d({
  model,
  occupied,
  highlighted,
  selected,
  focus,
  onSelect,
  onHover,
}: WarehouseScene3dProps) {
  const [isSupported] = useState(supportsWebGl);
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<WarehouseScene | null>(null);

  // Effects run top to bottom, so the scene exists by the time the later ones fill it.
  useEffect(() => {
    if (!containerRef.current) return;
    const scene = new WarehouseScene(containerRef.current);
    sceneRef.current = scene;
    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.onSelect = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.onHover = onHover;
  }, [onHover]);

  useEffect(() => {
    sceneRef.current?.frameAll(model);
  }, [model]);

  useEffect(() => {
    sceneRef.current?.setModel(model, occupied);
  }, [model, occupied]);

  useEffect(() => {
    sceneRef.current?.setHighlight(highlighted);
  }, [model, highlighted]);

  useEffect(() => {
    sceneRef.current?.setSelection(selected);
  }, [model, selected]);

  useEffect(() => {
    if (focus) sceneRef.current?.focusSlot(focus);
  }, [focus]);

  if (!isSupported) {
    return <p className="p-6 text-sm text-app-muted">{strings.webglMissing}</p>;
  }
  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        role="img"
        aria-label={strings.sceneAria}
        className="absolute inset-0"
      />
      <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-app-muted">
        {strings.sceneHint}
      </p>
    </div>
  );
}
