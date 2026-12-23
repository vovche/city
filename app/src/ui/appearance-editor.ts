// Roblox-like appearance editor (Ukrainian UI): colour swatches, hair styles,
// one-tap presets and a live 3D preview. Changes apply to the own avatar at
// once through onPreview; onCommit persists and reconnects so others see them.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import {
  APPEARANCE_HAIRS,
  APPEARANCE_PANTS,
  APPEARANCE_SHIRTS,
  APPEARANCE_SKINS,
  APPEARANCE_PRESETS,
  appearanceFromIndices,
  normalizeAppearance,
  randomAppearance,
  type AppearanceIndices,
} from '../render/avatars/appearance';
import { buildHumanoid, type Humanoid } from '../render/avatars/avatar';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface AppearanceEditor {
  readonly element: HTMLElement;
  open(): void;
  close(): void;
  toggle(): void;
  set(next: AppearanceIndices): void;
  dispose(): void;
}

interface EditorCallbacks {
  initial: AppearanceIndices;
  /** live change: repaint the own avatar, no reconnect */
  onPreview?: (next: AppearanceIndices) => void;
  /** explicit save: persist and reconnect so remote players see the new look */
  onCommit?: (next: AppearanceIndices) => void;
  /** deterministic body variant previewed by the editor (own player body) */
  bodyIndex?: number;
  /** the panel was opened/closed (the game shows the own body while editing) */
  onOpen?: () => void;
  onClose?: () => void;
}

const HAIR_NAMES = ['Класика', 'Їжачок', 'Довге', 'Кепка', 'Лисий'] as const;
const PREVIEW_HEIGHT_M = 1.6;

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
  let current = normalizeAppearance(callbacks.initial);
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
  panel.append(title);

  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'bell-appearance__preview';
  previewCanvas.width = 240;
  previewCanvas.height = 200;
  panel.append(previewCanvas);

  const controls = document.createElement('div');
  panel.append(controls);
  mountHud(panel, 'right', { order: -1 });

  // Live preview: a small scene of its own, created on first open so the page
  // keeps a single canvas (and a single Engine) until the editor is used.
  let engine: Engine | null = null;
  let previewScene: Scene | null = null;
  let previewBody: Humanoid | null = null;
  const repaintPreview = (): void => {
    if (!previewScene) return;
    previewBody?.dispose();
    previewBody = buildHumanoid(
      previewScene,
      'editor-preview',
      PREVIEW_HEIGHT_M,
      appearanceFromIndices(current),
      current.hair,
      callbacks.bodyIndex ?? 0,
    );
    previewBody.root.position.set(0, 0.85, 0);
    previewBody.pose({ phase: 0.6, swing: 0, time: 1 });
  };
  const ensurePreview = (): void => {
    if (engine) return;
    const owned = new Engine(previewCanvas, true);
    engine = owned;
    const scene = new Scene(owned);
    scene.useRightHandedSystem = true;
    previewScene = scene;
    new HemisphericLight('editor-light', new Vector3(0, 1, 0.4), scene);
    // Avatars face -Z, so the preview camera sits in front of the character.
    const camera = new UniversalCamera('editor-camera', new Vector3(0, 1.1, -2.4), scene);
    camera.setTarget(new Vector3(0, 0.85, 0));
    repaintPreview();
  };
  const renderPreview = (): void => {
    if (previewBody) previewBody.root.rotation.y += engine!.getDeltaTime() / 1600;
    previewScene?.render();
  };

  const emit = (): void => {
    repaintPreview();
    callbacks.onPreview?.({ ...current });
  };

  const swatchRow = (
    label: string,
    colors: readonly string[],
    lane: 'shirt' | 'pants' | 'skin',
  ): HTMLElement => {
    const group = document.createElement('div');
    group.className = 'bell-appearance__group';
    const caption = document.createElement('p');
    caption.className = 'bell-appearance__label';
    caption.textContent = label;
    group.append(caption);
    const row = document.createElement('div');
    row.className = 'bell-appearance__row';
    colors.forEach((color, index) => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'bell-appearance__swatch';
      swatch.style.background = color;
      swatch.setAttribute('aria-label', `${label} ${index + 1}`);
      swatch.setAttribute('aria-pressed', String(current[lane] === index));
      swatch.addEventListener('click', () => {
        current = { ...current, [lane]: index };
        refresh();
        emit();
      });
      row.append(swatch);
    });
    group.append(row);
    return group;
  };

  const choiceRow = (label: string, names: readonly string[], lane: 'hair'): HTMLElement => {
    const group = document.createElement('div');
    group.className = 'bell-appearance__group';
    const caption = document.createElement('p');
    caption.className = 'bell-appearance__label';
    caption.textContent = label;
    group.append(caption);
    const row = document.createElement('div');
    row.className = 'bell-appearance__row';
    names.forEach((name, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'bell-appearance__choice';
      option.textContent = name;
      option.setAttribute('aria-pressed', String(current[lane] === index));
      option.addEventListener('click', () => {
        current = { ...current, [lane]: index };
        refresh();
        emit();
      });
      row.append(option);
    });
    group.append(row);
    return group;
  };

  const footer = document.createElement('div');
  footer.className = 'bell-appearance__footer';
  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'bell-button';
  commit.textContent = 'Показати всім зараз';
  commit.addEventListener('click', () => callbacks.onCommit?.({ ...current }));
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'bell-button bell-appearance__ghost';
  closeButton.textContent = 'Закрити';
  closeButton.addEventListener('click', () => editor.close());
  footer.append(commit, closeButton);

  const presetsRow = (): HTMLElement => {
    const group = document.createElement('div');
    group.className = 'bell-appearance__group';
    const caption = document.createElement('p');
    caption.className = 'bell-appearance__label';
    caption.textContent = 'Готові образи';
    group.append(caption);
    const row = document.createElement('div');
    row.className = 'bell-appearance__row';
    for (const preset of APPEARANCE_PRESETS) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'bell-appearance__choice';
      option.textContent = preset.name;
      option.addEventListener('click', () => {
        current = { ...preset.indices };
        refresh();
        emit();
      });
      row.append(option);
    }
    const random = document.createElement('button');
    random.type = 'button';
    random.className = 'bell-appearance__choice';
    random.textContent = 'Випадково';
    random.addEventListener('click', () => {
      current = randomAppearance();
      refresh();
      emit();
    });
    row.append(random);
    group.append(row);
    return group;
  };

  const refresh = (): void => {
    controls.replaceChildren(
      swatchRow('Сорочка', APPEARANCE_SHIRTS, 'shirt'),
      swatchRow('Штани', APPEARANCE_PANTS, 'pants'),
      swatchRow('Шкіра', APPEARANCE_SKINS, 'skin'),
      choiceRow('Зачіска', HAIR_NAMES.slice(0, APPEARANCE_HAIRS.length), 'hair'),
      presetsRow(),
      footer,
    );
  };
  refresh();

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
    set(next) {
      current = normalizeAppearance(next);
      refresh();
      if (engine) repaintPreview();
    },
    dispose() {
      editor.close();
      disposed = true;
      previewBody?.dispose();
      previewBody = null;
      previewScene?.dispose();
      previewScene = null;
      engine?.dispose();
      engine = null;
      unmountHud(panel);
    },
  };
  return editor;
}
