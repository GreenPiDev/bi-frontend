import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  WarehouseLayoutElement,
  WarehouseLayoutModel,
  WarehouseSlot,
  WarehouseStorageElement,
} from '../../lib/api';
import { boundsOf, isStorage, rotatePoint, signedArea, slotKey, type Point } from './layout-model';
import {
  displayHeight,
  elementBoxes,
  slotAt,
  slotBox,
  type BoxKind,
  type SceneBox,
} from './scene-boxes';

const COLORS: Record<BoxKind, number> = {
  post: 0x2f5fa8,
  board: 0xe0a458,
  cabinet: 0x8a94a6,
  area: 0xf2c14e,
  goods: 0xb98a5a,
  column: 0x8d9096,
  door: 0x1baf7a,
};
const FLOOR_COLOR = 0xd9dce2;
const WALL_COLOR = 0xeef0f4;
const WALL_BASE_COLOR = 0x5b6b81;
const HIGHLIGHT_COLOR = 0xff5a1f;
const SELECTION_COLOR = 0x2a78d6;
const HOVER_COLOR = 0x06b6d4;
const CLICK_TOLERANCE_PX = 5;
const FLIGHT_MS = 900;

function matrixOf(box: Omit<SceneBox, 'kind'>): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(box.x, box.y, box.z),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, THREE.MathUtils.degToRad(-box.rotation), 0),
    ),
    new THREE.Vector3(box.width, box.height, box.depth),
  );
}

function elementBox(element: WarehouseLayoutElement): Omit<SceneBox, 'kind'> {
  const height = displayHeight(element);
  return {
    x: element.x,
    y: height / 2,
    z: element.y,
    width: element.width,
    height,
    depth: element.depth,
    rotation: element.rotation,
  };
}

const allCorners = (model: WarehouseLayoutModel): Point[] =>
  model.spaces.flatMap((space) => space.outline);

function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) node.dispose();
    if (
      node instanceof THREE.Mesh ||
      node instanceof THREE.LineSegments ||
      node instanceof THREE.Sprite
    ) {
      node.geometry.dispose();
      const materials: THREE.Material[] = [node.material].flat();
      for (const material of materials) {
        if (material instanceof THREE.SpriteMaterial) material.map?.dispose();
        material.dispose();
      }
    }
  });
  root.clear();
}

function labelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const font = '600 44px "Plus Jakarta Sans", sans-serif';
  if (context) {
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 36;
    canvas.height = 68;
    context.font = font;
    context.fillStyle = 'rgba(22, 32, 46, 0.85)';
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 16);
    context.fill();
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
  const height = 0.36;
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  return sprite;
}

/**
 * The outer walls as inward-facing planes: the ones between the viewer and the room face
 * away and are not drawn, so the inside is visible from every angle (a doll's house).
 */
function outerWalls(outline: Point[], wallHeight: number): THREE.BufferGeometry {
  const points = signedArea(outline) > 0 ? outline : [...outline].reverse();
  const positions: number[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const h = wallHeight;
    positions.push(a.x, 0, a.y, b.x, 0, b.y, b.x, h, b.y);
    positions.push(a.x, 0, a.y, b.x, h, b.y, a.x, h, a.y);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

interface Flight {
  startedAt: number;
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

export interface SceneHover {
  elementId: string;
  slot: WarehouseSlot | null;
}

/** Imperative three.js view of a warehouse; React only feeds it data (warehouse-scene-3d.tsx). */
export class WarehouseScene {
  onSelect: (slot: WarehouseSlot) => void = () => {};
  /**
   * What is under the pointer, called on every pointer move: an occupied slot's box, a
   * storage element elsewhere (slot null), or nothing.
   */
  onHover: (target: SceneHover | null, clientX: number, clientY: number) => void = () => {};

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  private readonly controls: OrbitControls;
  private readonly building = new THREE.Group();
  private readonly markers = new THREE.Group();
  private readonly selection = new THREE.Group();
  private readonly hoverGroup = new THREE.Group();
  private hoveredKey: string | null = null;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2);
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private storage: WarehouseStorageElement[] = [];
  private pickMesh: THREE.InstancedMesh | null = null;
  /** One invisible box per occupied slot, in the order of `goodsSlots`. */
  private goodsPickMesh: THREE.InstancedMesh | null = null;
  private goodsSlots: WarehouseSlot[] = [];
  private flight: Flight | null = null;
  private needsRender = true;
  private frame = 0;
  private press: { x: number; y: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    // Nothing in the scene moves, so shadows are only redrawn when the model changes.
    this.renderer.shadowMap.autoUpdate = false;
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(
      new THREE.HemisphereLight(0xffffff, 0x9aa3b2, 2),
      this.sun,
      this.sun.target,
      this.building,
      this.markers,
      this.selection,
      this.hoverGroup,
    );

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.reducedMotion;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 1;
    this.controls.addEventListener('change', this.requestRender);
    // Grabbing the scene takes over from a camera flight in progress.
    this.controls.addEventListener('start', this.cancelFlight);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
    this.handleResize();
    this.frame = requestAnimationFrame(this.tick);
  }

  setModel(model: WarehouseLayoutModel, occupied: WarehouseSlot[]): void {
    disposeTree(this.building);
    this.storage = model.elements.filter(isStorage);

    const slotsByElement = new Map<string, WarehouseSlot[]>();
    for (const slot of occupied) {
      const slots = slotsByElement.get(slot.elementId) ?? [];
      if (!slots.some((s) => s.level === slot.level && s.bay === slot.bay)) slots.push(slot);
      slotsByElement.set(slot.elementId, slots);
    }

    this.addShell(model);
    const boxes = model.elements.flatMap((e) => elementBoxes(e, slotsByElement.get(e.id)));
    this.building.add(...this.instancedByKind(boxes));
    this.addInnerWalls(model);
    this.addLabels();
    this.pickMesh = this.createPickMesh();
    if (this.pickMesh) this.building.add(this.pickMesh);
    this.goodsSlots = [...slotsByElement.values()].flat();
    this.goodsPickMesh = this.createGoodsPickMesh();
    if (this.goodsPickMesh) this.building.add(this.goodsPickMesh);
    this.setHovered(null);
    this.placeSun(model);
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  /** Shows the whole warehouse from above one corner. */
  frameAll(model: WarehouseLayoutModel): void {
    const bounds = boundsOf(allCorners(model));
    const target = new THREE.Vector3(
      (bounds.minX + bounds.maxX) / 2,
      0,
      (bounds.minY + bounds.maxY) / 2,
    );
    const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2;
    const distance =
      Math.max(radius, model.wallHeight, 2) * Math.max(2.4, 2.4 / this.camera.aspect);
    this.camera.near = Math.max(0.05, distance / 500);
    this.camera.far = distance * 12;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = distance * 3;
    const direction = new THREE.Vector3(0.45, 0.85, 0.75).normalize();
    this.flight = null;
    this.camera.position.copy(target).addScaledVector(direction, distance);
    this.controls.target.copy(target);
    this.requestRender();
  }

  /** Flies to the front of a slot. */
  focusSlot(slot: WarehouseSlot): void {
    const element = this.storage.find((e) => e.id === slot.elementId);
    if (!element) return;
    const box = slotBox(element, slot);
    const front = rotatePoint({ x: 0, y: 1 }, element.rotation);
    const distance = Math.max(4, element.width * 1.2, displayHeight(element) * 1.4);
    const target = new THREE.Vector3(box.x, box.y, box.z);
    const position = target
      .clone()
      .add(new THREE.Vector3(front.x * distance, distance * 0.65, front.y * distance));
    if (this.reducedMotion) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.requestRender();
      return;
    }
    this.flight = {
      startedAt: performance.now(),
      fromPosition: this.camera.position.clone(),
      toPosition: position,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
    };
  }

  /** Blinking markers, drawn through whatever stands in front of them. */
  setHighlight(slots: WarehouseSlot[]): void {
    disposeTree(this.markers);
    for (const slot of slots) {
      const element = this.storage.find((e) => e.id === slot.elementId);
      if (!element) continue;
      const box = slotBox(element, slot);
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({
          color: HIGHLIGHT_COLOR,
          transparent: true,
          opacity: 0.6,
          depthTest: false,
        }),
      );
      glow.applyMatrix4(matrixOf(box));
      glow.renderOrder = 10;
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.55, 20),
        new THREE.MeshBasicMaterial({
          color: HIGHLIGHT_COLOR,
          depthTest: false,
          transparent: true,
        }),
      );
      arrow.rotation.x = Math.PI;
      arrow.position.set(box.x, displayHeight(element) + 1.1, box.z);
      arrow.userData.baseY = arrow.position.y;
      arrow.renderOrder = 11;
      this.markers.add(glow, arrow);
    }
    this.requestRender();
  }

  setSelection(selected: { elementId: string; slot: WarehouseSlot | null } | null): void {
    disposeTree(this.selection);
    const element = this.storage.find((e) => e.id === selected?.elementId);
    if (element && selected) {
      this.addOutline(this.selection, elementBox(element), SELECTION_COLOR);
      if (selected.slot) {
        this.addOutline(this.selection, slotBox(element, selected.slot), SELECTION_COLOR);
      }
    }
    this.requestRender();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    disposeTree(this.building);
    disposeTree(this.markers);
    disposeTree(this.selection);
    disposeTree(this.hoverGroup);
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private addShell(model: WarehouseLayoutModel): void {
    for (const space of model.spaces) this.addSpaceShell(space.outline, model.wallHeight);
  }

  /** Floor, walls and kerb of one closed space. */
  private addSpaceShell(outline: Point[], wallHeight: number): void {
    if (outline.length < 3) return;
    const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)));
    const floor = new THREE.Mesh(
      new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: FLOOR_COLOR,
        roughness: 0.95,
        side: THREE.DoubleSide,
      }),
    );
    floor.receiveShadow = true;
    const walls = new THREE.Mesh(
      outerWalls(outline, wallHeight),
      new THREE.MeshStandardMaterial({ color: WALL_COLOR, roughness: 0.95 }),
    );
    // A low kerb keeps the footprint readable where a wall is not drawn.
    const kerb = outline.map((a, i): Omit<SceneBox, 'kind'> => {
      const b = outline[(i + 1) % outline.length];
      return {
        x: (a.x + b.x) / 2,
        y: 0.05,
        z: (a.y + b.y) / 2,
        width: Math.hypot(b.x - a.x, b.y - a.y) + 0.12,
        height: 0.1,
        depth: 0.12,
        rotation: THREE.MathUtils.radToDeg(Math.atan2(b.y - a.y, b.x - a.x)),
      };
    });
    this.building.add(floor, walls, this.instanced(kerb, WALL_BASE_COLOR));
  }

  private addInnerWalls(model: WarehouseLayoutModel): void {
    const walls = model.elements.filter((e) => e.type === 'WALL').map(elementBox);
    if (walls.length === 0) return;
    const mesh = this.instanced(walls, WALL_COLOR);
    mesh.material.transparent = true;
    mesh.material.opacity = 0.5;
    mesh.material.depthWrite = false;
    mesh.castShadow = false;
    this.building.add(mesh);
  }

  private addLabels(): void {
    for (const element of this.storage) {
      const sprite = labelSprite(element.code);
      const top = element.type === 'AREA' ? 0.3 : displayHeight(element) + 0.35;
      sprite.position.set(element.x, top, element.y);
      this.building.add(sprite);
    }
  }

  private addOutline(group: THREE.Group, box: Omit<SceneBox, 'kind'>, color: number): void {
    const cube = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    const lines = new THREE.LineSegments(
      new THREE.EdgesGeometry(cube),
      new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }),
    );
    cube.dispose();
    lines.applyMatrix4(matrixOf(box));
    lines.renderOrder = 9;
    group.add(lines);
  }

  /** Outlines the hovered slot's box and tints it, so it is clear which one is meant. */
  private setHovered(target: SceneHover | null): void {
    const key = target?.slot ? slotKey(target.slot) : null;
    if (key === this.hoveredKey) return;
    this.hoveredKey = key;
    disposeTree(this.hoverGroup);
    const element = target?.slot && this.storage.find((e) => e.id === target.elementId);
    if (element && target.slot) {
      const box = slotBox(element, target.slot);
      this.addOutline(this.hoverGroup, box, HOVER_COLOR);
      const tint = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 1.02, 1.02),
        new THREE.MeshBasicMaterial({
          color: HOVER_COLOR,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        }),
      );
      tint.applyMatrix4(matrixOf(box));
      tint.renderOrder = 8;
      this.hoverGroup.add(tint);
    }
    this.requestRender();
  }

  private instanced(boxes: Omit<SceneBox, 'kind'>[], color: number) {
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
      boxes.length,
    );
    boxes.forEach((box, i) => mesh.setMatrixAt(i, matrixOf(box)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private instancedByKind(boxes: SceneBox[]): THREE.InstancedMesh[] {
    const kinds = new Map<BoxKind, SceneBox[]>();
    for (const box of boxes) kinds.set(box.kind, [...(kinds.get(box.kind) ?? []), box]);
    return [...kinds].map(([kind, list]) => this.instanced(list, COLORS[kind]));
  }

  /** One invisible box per storage element; raycasting ignores visibility. */
  private createPickMesh(): THREE.InstancedMesh | null {
    if (this.storage.length === 0) return null;
    const mesh = this.instanced(this.storage.map(elementBox), 0);
    mesh.visible = false;
    return mesh;
  }

  private createGoodsPickMesh(): THREE.InstancedMesh | null {
    const boxes = this.goodsSlots.flatMap((slot) => {
      const element = this.storage.find((e) => e.id === slot.elementId);
      return element ? [slotBox(element, slot)] : [];
    });
    if (boxes.length === 0 || boxes.length !== this.goodsSlots.length) return null;
    const mesh = this.instanced(boxes, 0);
    mesh.visible = false;
    return mesh;
  }

  private placeSun(model: WarehouseLayoutModel): void {
    const bounds = boundsOf(allCorners(model));
    const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 + 1;
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minY + bounds.maxY) / 2;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx + radius * 0.5, radius * 2, cz + radius * 0.8);
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = 0.1;
    camera.far = radius * 5;
    camera.updateProjectionMatrix();
  }

  private readonly requestRender = (): void => {
    this.needsRender = true;
  };

  private readonly cancelFlight = (): void => {
    this.flight = null;
  };

  private readonly handleResize = (): void => {
    const { clientWidth, clientHeight } = this.container;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.press = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const press = this.press;
    this.press = null;
    if (!press || event.button !== 0) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_TOLERANCE_PX) return;
    const goods = this.goodsAt(event);
    if (goods) {
      this.onSelect(goods);
      return;
    }
    const hit = this.pickAt(event, this.pickMesh);
    const element = hit?.instanceId === undefined ? undefined : this.storage[hit.instanceId];
    if (hit && element) this.onSelect(slotAt(element, hit.point));
  };

  /** Shows a pointer over clickable storage elements; skipped while orbiting. */
  private readonly handlePointerMove = (event: PointerEvent): void => {
    const target = event.buttons === 0 ? this.hoverAt(event) : null;
    if (event.buttons === 0) this.renderer.domElement.style.cursor = target ? 'pointer' : '';
    this.setHovered(target);
    this.onHover(target, event.clientX, event.clientY);
  };

  private readonly handlePointerLeave = (event: PointerEvent): void => {
    this.renderer.domElement.style.cursor = '';
    this.setHovered(null);
    this.onHover(null, event.clientX, event.clientY);
  };

  private hoverAt(event: PointerEvent): SceneHover | null {
    const goods = this.goodsAt(event);
    if (goods) return { elementId: goods.elementId, slot: goods };
    const hit = this.pickAt(event, this.pickMesh);
    const element = hit?.instanceId === undefined ? undefined : this.storage[hit.instanceId];
    return element ? { elementId: element.id, slot: null } : null;
  }

  /** The occupied slot whose box is under the pointer. */
  private goodsAt(event: PointerEvent): WarehouseSlot | undefined {
    const hit = this.pickAt(event, this.goodsPickMesh);
    return hit?.instanceId === undefined ? undefined : this.goodsSlots[hit.instanceId];
  }

  private pickAt(
    event: PointerEvent,
    mesh: THREE.InstancedMesh | null,
  ): THREE.Intersection | undefined {
    if (!mesh) return undefined;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      this.camera,
    );
    return this.raycaster.intersectObject(mesh)[0];
  }

  private advanceFlight(now: number): void {
    const flight = this.flight;
    if (!flight) return;
    const t = Math.min(1, (now - flight.startedAt) / FLIGHT_MS);
    const eased = 1 - (1 - t) ** 3;
    this.camera.position.lerpVectors(flight.fromPosition, flight.toPosition, eased);
    this.controls.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
    if (t === 1) this.flight = null;
    this.requestRender();
  }

  private blinkMarkers(now: number): void {
    if (this.reducedMotion || this.markers.children.length === 0) return;
    const wave = (Math.sin(now / 220) + 1) / 2;
    for (const node of this.markers.children) {
      if (!(node instanceof THREE.Mesh)) continue;
      if (typeof node.userData.baseY === 'number') {
        node.position.y = node.userData.baseY + wave * 0.2;
      } else {
        (node.material as THREE.MeshBasicMaterial).opacity = 0.2 + wave * 0.65;
      }
    }
    this.requestRender();
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.advanceFlight(now);
    this.blinkMarkers(now);
    this.controls.update();
    if (!this.needsRender) return;
    this.needsRender = false;
    this.renderer.render(this.scene, this.camera);
  };
}
