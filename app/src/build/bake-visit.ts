import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { setHiddenBuildingMask } from '../render/building-mask';
import { setViewSlice } from '../render/view-clip';
import { bindEditorInput } from './build-mode';
import type { Editor } from './editor';
import { createBakeTour, type BakeTour, type TourServices } from './bake-tour';
import type { BakePanel, TourKind } from './bake-panel';

/** While choosing a starting point and looking around, consume input before both the
 * drafting tools and fly camera. The RTS camera stays parked at the original view. */
export class Visit {
  private readonly events = new AbortController();
  private readonly keys = new Set<string>();
  private readonly hidden: AbstractMesh[] = [];
  private readonly view;
  private tour?: BakeTour;
  private pointer?: number;

  constructor(
    private readonly editor: Editor,
    private readonly panel: BakePanel,
    readonly kind: TourKind,
    private readonly services: () => TourServices,
    private readonly leave: (failure?: string) => void,
  ) {
    this.view = editor.viewMode;
    editor.onDispose?.();
    editor.onDispose = null;
    editor.keys = new Set();
    panel.tour(kind, true);
    const options = { capture: true, signal: this.events.signal };
    window.addEventListener('keydown', this.key, options);
    window.addEventListener('keyup', this.key, options);
    window.addEventListener('blur', () => this.keys.clear(), options);
    for (const type of [
      'pointerdown',
      'pointerup',
      'pointermove',
      'pointercancel',
      'mousedown',
      'mouseup',
      'click',
      'contextmenu',
      'wheel',
    ] as const)
      window.addEventListener(type, this.pointerEvent, { ...options, passive: false });
  }

  get pose() {
    return this.tour?.pose();
  }
  update(dt: number) {
    this.tour?.update(dt, this.keys);
    if (this.kind === 'drive' && this.tour) this.panel.setSpeed(this.tour.pose().speed);
  }
  private readonly key = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.code === 'Tab') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keyup') {
      this.keys.delete(e.code);
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Escape') return this.leave();
    if (e.code === 'Enter' && !this.tour) return this.start(this.editor.position());
    this.keys.add(e.code);
  };
  private readonly pointerEvent = (e: MouseEvent) => {
    const { canvas } = this.editor.context;
    if (e.target !== canvas) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!this.tour) {
      if (e.type === 'click' && e.button === 0) {
        const p = this.editor.camera.groundPoint(e.clientX, e.clientY);
        if (p) this.start(p);
      }
      if (e.type === 'contextmenu') this.leave();
      return;
    }
    if (e instanceof PointerEvent) {
      if (e.type === 'pointerdown') {
        this.pointer = e.pointerId;
        canvas.setPointerCapture?.(e.pointerId);
      }
      if (e.type === 'pointerup' || e.type === 'pointercancel') this.pointer = undefined;
      if (e.type === 'pointermove' && (e.pointerType === 'mouse' || this.pointer === e.pointerId))
        this.tour.look(e.movementX, e.movementY);
    }
  };

  private start(point: { x: number; z: number }) {
    const { scene, drive } = this.editor.context;
    const camera = this.editor.camera.camera;
    const p = this.editor.position();
    const yaw = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    try {
      this.tour = createBakeTour(scene, drive, this.kind, { ...point, yaw }, this.services());
    } catch (error) {
      this.leave(error instanceof Error ? error.message : 'Не вдалося розпочати огляд.');
      return;
    }
    this.editor.setViewMode('reality');
    setViewSlice(scene, null);
    setHiddenBuildingMask(scene, []);
    for (const mesh of scene.meshes)
      if (mesh.name.startsWith('edit/') && mesh.isEnabled(false)) {
        this.hidden.push(mesh);
        mesh.setEnabled(false);
      }
    this.panel.tour(this.kind);
  }

  dispose() {
    this.events.abort();
    const { scene, canvas } = this.editor.context;
    if (this.pointer !== undefined && canvas.hasPointerCapture?.(this.pointer))
      canvas.releasePointerCapture(this.pointer);
    this.tour?.dispose();
    this.panel.tour(null);
    if (scene.isDisposed) return;
    for (const mesh of this.hidden) if (!mesh.isDisposed()) mesh.setEnabled(true);
    this.editor.setViewMode(this.view);
    setViewSlice(scene, this.editor.sliceM);
    const quads = [...this.editor.view.hiddenTargets()].flatMap(target => {
      const quad = this.editor.store.bakedOutline(target);
      return quad ? [quad] : [];
    });
    setHiddenBuildingMask(scene, quads);
    this.editor.refresh();
    bindEditorInput(this.editor);
  }
}
