// Appearance editor (Ukrainian UI): who the player is, clothes, head and things in four tabs, ready
// looks and a live 3D preview that can be turned by dragging.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { createPlayerFigure, type PlayerFigure } from '../render/avatars/player-figure';
import { normalizeLook, type PlayerLook } from '../render/avatars/player-look';
import { createLookControls } from './appearance-controls';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface AppearanceEditor {
  readonly element: HTMLElement;
  open(): void;
  close(): void;
  toggle(): void;
  dispose(): void;
}

interface EditorCallbacks {
  initial: PlayerLook;
  /** Every choice: dress the own body and save. */
  onChange?: (next: PlayerLook) => void;
  /** the panel was opened/closed (the game shows the own body while editing) */
  onOpen?: () => void;
  onClose?: () => void;
}

const PREVIEW_HEIGHT_M = 1.66;
const TURN_PER_PX = 0.012;
const TURN_PER_S = 0.45;
const MAX_STEP_S = 0.1;

/**
 * Codes the game reads globally: movement and jump, tool/light/camera toggles, the help sheet.
 * While the editor is open none of them may reach the game, including the handlers that live
 * outside the input module (HUD, App).
 */
const GAME_KEY_CODES: ReadonlySet<string> = new Set(
  [
    'KeyW KeyA KeyS KeyD ArrowUp ArrowDown ArrowLeft ArrowRight',
    'Space ShiftLeft ShiftRight KeyE KeyR KeyF KeyQ',
    'KeyG KeyV KeyX KeyH KeyU Slash Backquote',
    'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8',
  ]
    .join(' ')
    .split(' '),
);

/** A focused field (the chat box, a future form) owns its keys; the editor must not steal them. */
function isFieldTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function createAppearanceEditor(callbacks: EditorCallbacks): AppearanceEditor {
  let current = normalizeLook(callbacks.initial);
  let opened = false;
  let disposed = false;
  let releaseEscape: (() => void) | null = null;

  const panel = document.createElement('div');
  panel.id = 'bell-appearance';
  panel.className = 'bell-hud-panel bell-appearance';
  panel.hidden = true;

  const title = document.createElement('h2');
  title.className = 'bell-appearance__title';
  title.textContent = 'Зовнішність';
  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'bell-appearance__preview';
  previewCanvas.width = 512;
  previewCanvas.height = 440;
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'bell-button';
  closeButton.textContent = 'Готово';
  closeButton.addEventListener('click', () => editor.close());
  const footer = document.createElement('div');
  footer.className = 'bell-appearance__footer';
  footer.append(closeButton);
  const controls = createLookControls(current, next => {
    const newBody = next.body !== current.body;
    current = next;
    figure?.setLook(next);
    figure?.act(newBody ? 'wave' : 'thumbs_up');
    callbacks.onChange?.({ ...next });
  });
  panel.append(title, previewCanvas, controls, footer);
  mountHud(panel, 'right', { order: -1 });

  // Live preview: a small scene of its own, created on first open so the page
  // keeps a single canvas (and a single Engine) until the editor is used.
  let engine: Engine | null = null;
  let previewScene: Scene | null = null;
  let figure: PlayerFigure | null = null;
  let grabbedAt: number | null = null;
  const ensurePreview = (): void => {
    if (engine) return;
    engine = new Engine(previewCanvas, true);
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.8, 0.88, 0.95, 1);
    previewScene = scene;
    new HemisphericLight('editor-light', new Vector3(0, 1, 0.3), scene).intensity = 0.75;
    new DirectionalLight('editor-sun', new Vector3(0.6, -0.8, 1), scene).intensity = 0.5;
    // The body faces -Z, so the camera stands in front of it.
    const camera = new UniversalCamera('editor-camera', new Vector3(0, 1.15, -2.75), scene);
    camera.setTarget(new Vector3(0, 0.86, 0));
    figure = createPlayerFigure(scene, 'editor-preview', PREVIEW_HEIGHT_M);
    figure.root.position.y = PREVIEW_HEIGHT_M / 2;
    figure.root.rotation.y = 0.35;
    figure.setLook(current);
  };
  const renderPreview = (): void => {
    if (!figure) return;
    const dt = Math.min(MAX_STEP_S, engine!.getDeltaTime() / 1000);
    if (grabbedAt === null) figure.root.rotation.y += dt * TURN_PER_S;
    figure.step({ dt, metres: 0, airborne: false }, 0);
    previewScene?.render();
  };
  previewCanvas.addEventListener('pointerdown', event => {
    grabbedAt = event.clientX;
    previewCanvas.setPointerCapture(event.pointerId);
  });
  previewCanvas.addEventListener('pointermove', event => {
    if (grabbedAt === null || !figure) return;
    figure.root.rotation.y += (event.clientX - grabbedAt) * TURN_PER_PX;
    grabbedAt = event.clientX;
  });
  for (const end of ['pointerup', 'pointercancel'] as const)
    previewCanvas.addEventListener(end, () => (grabbedAt = null));

  /**
   * Keyboard owner while the panel is open: every game key is swallowed before the game
   * listeners see it. Escape is escape.ts business.
   */
  const keydown = (event: KeyboardEvent): void => {
    if (!opened || isFieldTarget(event.target)) return;
    // Browser shortcuts (reload, devtools, tab switching) stay the browser's.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!GAME_KEY_CODES.has(event.code)) return;
    event.stopPropagation();
    // Space/Enter on a focused editor button stays the browser's button activation.
    const insidePanel = event.target instanceof Node && panel.contains(event.target);
    if (!insidePanel) event.preventDefault();
  };

  const editor: AppearanceEditor = {
    element: panel,
    open() {
      if (disposed || opened) return;
      ensurePreview();
      opened = true;
      // Capture phase: the game's own window listeners (input, HUD) must not
      // also act on a key that belongs to the editor.
      addEventListener('keydown', keydown, true);
      panel.hidden = false;
      document.body.classList.add('bell--look');
      releaseEscape = pushEscapeLayer(editor.close);
      engine!.runRenderLoop(renderPreview);
      callbacks.onOpen?.();
    },
    close() {
      const wasOpen = opened;
      opened = false;
      removeEventListener('keydown', keydown, true);
      panel.hidden = true;
      document.body.classList.remove('bell--look');
      releaseEscape?.();
      releaseEscape = null;
      // A second WebGL loop is costly on a weak device: it runs only while the panel is open.
      engine?.stopRenderLoop();
      if (wasOpen) callbacks.onClose?.();
    },
    toggle() {
      if (panel.hidden) editor.open();
      else editor.close();
    },
    dispose() {
      editor.close();
      disposed = true;
      figure?.dispose();
      figure = null;
      previewScene?.dispose();
      previewScene = null;
      engine?.dispose();
      engine = null;
      unmountHud(panel);
    },
  };
  return editor;
}
