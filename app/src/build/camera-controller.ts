// Camera half of the editor: owns the altitude-first RTS camera of the city view, its height
// queries and the named bookmarks. The keys themselves stay with the editor update.
import type { RtsCamera, RtsState } from './rts-camera';
import type { HeightAt } from './edit-layers';
import { BOOKMARK_FADE_S, START_ALTITUDE_M, bookmarkById, type BookmarkId } from './city-camera';

export class CameraController {
  readonly rts: RtsCamera;

  constructor(
    rts: RtsCamera,
    private readonly heightAt: HeightAt,
    private readonly topAt = heightAt,
  ) {
    this.rts = rts;
    this.bindTerrain();
  }

  /** A rejected package must restore both callbacks of the shared RTS camera. */
  bindTerrain(): void {
    this.rts.setHeightAt(this.heightAt);
    this.rts.setTopAt?.(this.topAt);
  }

  get radius(): number {
    return this.rts.radius;
  }

  get altitude(): number {
    const value = this.rts.altitude;
    return typeof value === 'number' && Number.isFinite(value) ? value : START_ALTITUDE_M;
  }

  get camera() {
    return this.rts.camera;
  }

  /** Centres the camera on a world point, keeping the zoom (a click on the minimap). */
  moveTo(x: number, z: number): void {
    this.rts.focus(x, z);
  }

  focus(x: number, z: number, altitudeM?: number): void {
    this.rts.focus(x, z, altitudeM);
  }

  goBookmark(id: BookmarkId): void {
    const bookmark = bookmarkById(id);
    this.rts.goAltitude?.(bookmark.altitudeM, BOOKMARK_FADE_S);
  }

  update(dt: number, input: RtsState): void {
    this.rts.update(dt, input);
  }

  dragPan(dxPx: number, dyPx: number): void {
    this.rts.dragPan(dxPx, dyPx);
  }

  dragTilt(dxPx: number, dyPx: number): void {
    this.rts.dragTilt(dxPx, dyPx);
  }

  zoom(notches: number, clientX?: number, clientY?: number): void {
    this.rts.zoom(notches, clientX, clientY);
  }

  groundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    return this.rts.groundPoint(clientX, clientY);
  }

  /** Ground point the camera looks at; the city stream follows x and z. */
  position(): { x: number; z: number } {
    return { x: this.rts.target.x, z: this.rts.target.z };
  }

  dispose(): void {
    this.rts.dispose();
  }
}
