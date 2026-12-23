// Minimap of the city builder: the package image, the frame of what the camera sees and the
// window that follows it. A click or drag on it moves the camera.
import { MAP_URL, toMap, windowAt, fromMap } from './minimap';
import type { MapFrame } from './minimap';
import type { Pt } from './geometry';
import type { EditMapState } from './hud-types';
import { el } from './hud-widgets';

/** Side of the piece of the world the minimap shows, metres. */
const MAP_SPAN_M = 2200;

export interface Minimap {
  draw(map: EditMapState): void;
  dispose(): void;
}

export function createMinimap(onMove: (x: number, z: number) => void): Minimap {
  // Minimap: the package image, the camera's view and one dot per change.
  const mapCanvas = el('canvas', 'bell-minimap');
  const MAP_PX = 480;
  mapCanvas.width = MAP_PX;
  mapCanvas.height = MAP_PX;
  const mapImage = new Image();
  mapImage.src = `${MAP_URL}?v=22`;
  const mapLabel = el('div', 'bell-edit__maplabel');
  mapLabel.textContent = 'Карта · 2,2 км';
  document.body.append(mapCanvas, mapLabel);
  let mapFrame: MapFrame | null = null;
  let mapView: readonly Pt[] = [];
  let mapCentre: Pt = [0, 0];
  const drawMap = (): void => {
    const context = mapCanvas.getContext('2d');
    if (!context || !mapFrame) return;
    const win = windowAt(mapFrame, mapCentre[0], mapCentre[1], MAP_SPAN_M);
    context.clearRect(0, 0, MAP_PX, MAP_PX);
    context.fillStyle = '#1b241d';
    context.fillRect(0, 0, MAP_PX, MAP_PX);
    context.fillStyle = 'rgba(0, 0, 0, 0.28)';
    context.fillRect(0, 0, MAP_PX, MAP_PX);
    const at = (x: number, z: number): [number, number] => {
      const [fx, fz] = toMap(win, x, z);
      return [fx * MAP_PX, fz * MAP_PX];
    };
    // The window is a square of the world: the same crop of the image, not stretched.
    const source = (win.size / mapFrame.size) * mapImage.naturalWidth;
    const origin = toMap(mapFrame, win.x0, win.z0);
    if (mapImage.complete && mapImage.naturalWidth > 0)
      context.drawImage(
        mapImage,
        origin[0] * mapImage.naturalWidth,
        origin[1] * mapImage.naturalWidth,
        source,
        source,
        0,
        0,
        MAP_PX,
        MAP_PX,
      );
    if (mapView.length >= 3) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      mapView.forEach(([x, z], i) => {
        const [px, pz] = at(x, z);
        if (i === 0) context.moveTo(px, pz);
        else context.lineTo(px, pz);
      });
      context.closePath();
      context.stroke();
      context.fillStyle = 'rgba(255, 165, 0, 0.22)';
      context.fill();
    }
  };
  mapImage.addEventListener('load', drawMap);
  const mapPointer = (event: PointerEvent): void => {
    if (!mapFrame) return;
    const rect = mapCanvas.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fz = (event.clientY - rect.top) / rect.height;
    if (fx < 0 || fx > 1 || fz < 0 || fz > 1) return;
    const [x, z] = fromMap(windowAt(mapFrame, mapCentre[0], mapCentre[1], MAP_SPAN_M), fx, fz);
    onMove(x, z);
  };
  let mapDragging = false;
  mapCanvas.addEventListener('pointerdown', (event: PointerEvent) => {
    mapDragging = true;
    mapCanvas.setPointerCapture(event.pointerId);
    mapPointer(event);
  });
  mapCanvas.addEventListener('pointermove', (event: PointerEvent) => {
    if (mapDragging) mapPointer(event);
  });
  mapCanvas.addEventListener('pointerup', () => {
    mapDragging = false;
  });
  mapCanvas.addEventListener('pointercancel', () => {
    mapDragging = false;
  });

  return {
    draw(map: EditMapState) {
      mapFrame = map.frame;
      mapView = map.view;
      // The window follows the middle of what the camera sees.
      const seen = map.view;
      mapCentre =
        seen.length > 0
          ? [
              seen.reduce((s, p) => s + p[0], 0) / seen.length,
              seen.reduce((s, p) => s + p[1], 0) / seen.length,
            ]
          : mapCentre;
      drawMap();
    },
    dispose() {
      mapCanvas.remove();
      mapLabel.remove();
    },
  };
}
