// The screen of the hall: a lit card in the world, and over it the video while the player is in
// the hall. Without the video the card says why.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterials } from '../cathedral/materials';
import { createPen } from '../police/draw';
import { createPlayer, type Player } from './player';
import { SCREEN } from './plan';
import { hallVolume, type Point } from './projection';
import { SHOW } from './show';

export interface ScreenSound {
  volume(): number;
  muted(): boolean;
  /** Game sounds step back while the film plays. */
  duck(on: boolean): void;
}

export interface ScreenFrame {
  /** The player is in the hall. */
  watching: boolean;
  /** A panel of the game lies over the picture. */
  covered: boolean;
}

export function createScreen(scene: Scene, root: TransformNode, sound: ScreenSound) {
  const texture = new DynamicTexture('cinema-screen', { width: 1024, height: 576 }, scene, true);
  // The interior's own shader: the town's plugins would paint their haze over a standard one.
  const materials = createMaterials(scene, texture);
  const middle = SCREEN.bottom + SCREEN.height / 2;
  const whole = { u0: 0, v0: 0, u1: 1, v1: 1 };
  const pen = createPen(whole);
  pen.builder.face(
    [SCREEN.u - SCREEN.width / 2, SCREEN.bottom, -SCREEN.v],
    [SCREEN.width, 0, 0],
    [0, SCREEN.height, 0],
    { color: [1, 1, 1], region: whole, glow: true },
    20,
  );
  const mesh = pen.builder.toMesh('cinema-screen', scene);
  mesh.parent = root;
  mesh.material = materials.surface;
  mesh.isPickable = false;

  const draw = (lines: readonly string[]): void => {
    const c = texture.getContext() as CanvasRenderingContext2D;
    c.fillStyle = '#12141c';
    c.fillRect(0, 0, 1024, 576);
    c.textAlign = 'center';
    c.fillStyle = '#e8e4d4';
    lines.forEach((line, i) => {
      c.font = `${i ? 500 : 800} ${i ? 36 : 64}px system-ui, sans-serif`;
      c.fillText(line, 512, 230 + i * 70, 960);
    });
    texture.update(true);
  };
  const idle = (): void => draw([`«${SHOW.title}»`, 'Ласкаво просимо до зали']);
  idle();

  let player: Player | null = null;
  let broken = false;
  let ducked = false;
  const duck = (on: boolean): void => {
    if (on === ducked) return;
    ducked = on;
    sound.duck(on);
  };
  const stop = (): void => {
    player?.dispose();
    player = null;
    duck(false);
  };
  const half = { u: SCREEN.width / 2, y: SCREEN.height / 2 };
  /** Top left, top right, bottom right, bottom left, as seen from the seats. */
  const corners = [
    [-half.u, half.y],
    [half.u, half.y],
    [half.u, -half.y],
    [-half.u, -half.y],
  ] as const;

  /** The corners on the page, or null when the screen is behind the eye. */
  const onPage = (): [Point, Point, Point, Point] | null => {
    const camera = scene.activeCamera;
    const canvas = scene.getEngine().getRenderingCanvas();
    if (!camera || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const view = new Viewport(0, 0, rect.width, rect.height);
    const forward = camera.getForwardRay().direction;
    const eye = camera.globalPosition;
    const points: Point[] = [];
    for (const [du, dy] of corners) {
      const local = new Vector3(SCREEN.u + du, middle + dy, -SCREEN.v);
      const world = Vector3.TransformCoordinates(local, root.getWorldMatrix());
      if (Vector3.Dot(world.subtract(eye), forward) < 0.5) return null;
      const p = Vector3.Project(world, Matrix.IdentityReadOnly, scene.getTransformMatrix(), view);
      points.push([rect.left + p.x, rect.top + p.y]);
    }
    return points as [Point, Point, Point, Point];
  };

  const centre = (): Vector3 =>
    Vector3.TransformCoordinates(new Vector3(SCREEN.u, middle, -SCREEN.v), root.getWorldMatrix());

  return {
    mesh,
    /** Whether the film is on, for the lights and the beam. */
    on: () => player !== null,
    frame({ watching, covered }: ScreenFrame): void {
      if (!watching) {
        if (player || broken) {
          stop();
          broken = false;
          idle();
        }
        return;
      }
      if (broken) return;
      player ??= createPlayer(SHOW.videoId, reason => {
        console.warn(`cinema: ${reason}`);
        broken = true;
        stop();
        draw([
          `«${SHOW.title}»`,
          'Сеанс не почався: YouTube недоступний.',
          'Перевірте інтернет і зайдіть до зали ще раз.',
        ]);
      });
      if (!player) return;
      player.show(covered || document.hidden ? null : onPage());
      const eye = scene.activeCamera?.globalPosition;
      const metres = eye ? Vector3.Distance(eye, centre()) : 0;
      player.volume(hallVolume(sound.volume(), sound.muted(), metres));
      duck(player.playing());
    },
    dispose(): void {
      stop();
      mesh.dispose();
      materials.dispose();
      texture.dispose();
    },
  };
}
