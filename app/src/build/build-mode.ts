// Both builder routes use one set of tools, panels and file handlers. A local dev
// session can also attach the bake client, which reuses these controls after a swap.
import type { Scene } from '@babylonjs/core/scene';
import { allLayersOn } from '../render/layers';
import { loadDriveSurface, type DriveSurface } from '../drive/drive';
import { createBuildHud } from './hud';
import type { EditHudModel } from './hud-types';
import { attachEditInput } from './edit-input';
import { Editor } from './editor';
import { alignBuildingRows } from './building-rows';
import { readApplied } from './applied';
import {
  LENGTH_MISMATCH_TEXT,
  OLD_PACKAGE_TEXT,
  START_X,
  START_Z,
  type BuildMode,
  type BuildOptions,
} from './editor-types';
import { createRtsCamera, type RtsCamera } from './rts-camera';
import { TOOL_OPTIONS } from './tool-options';
import { DEFAULT_CATEGORY } from './categories';
import { cityViewMode } from '../render/city-view';

export function createEditorControls() {
  let editor: Editor | undefined;
  const hud = createBuildHud({
    save: () => editor?.requestSave(),
    planAction: action => editor?.tools.planAction(action),
    focusIssue: issue => editor?.analysis.focusIssue(issue),
    focusChanges: () => editor?.hudView.focusPlan(false),
    confirmSave: password => editor?.confirmSave(password) ?? 'inactive',
    cancelSave: () => editor?.cancelSave(),
    rotateStep: sign => editor?.rotateStep(sign),
    nudge: (dx, dz) => editor?.nudge(dx, dz),
    focusSelected: () => editor?.focusSelected(),
    resetTransform: () => editor?.resetTransform(),
    resetSize: () => editor?.resetSize(),
    importFile: file => editor?.importFile(file),
    undo: () => editor?.undo(),
    redo: () => editor?.redo(),
    moveTo: (x, z) => editor?.moveTo(x, z),
    setTool: tool => editor?.setTool(tool),
    setCategory: id => editor?.setCategory(id),
    setOption: (key, value) => editor?.setOption(key, value),
    removeSelected: () => editor?.removeSelected(),
    setBaseSize: (length, width) => {
      if (editor && editor.selected >= 0) editor.setBaseSize(editor.selected, length, width);
    },
    setColour: (field, name) => editor?.setColour(field, name),
    patchAdded: patch => {
      const s = editor?.selection;
      if (s?.kind === 'placed') editor?.patchAdded(s.id, patch);
    },
    patchFence: patch => {
      const s = editor?.selection;
      if (s?.kind === 'placed') editor?.patchFence(s.id, patch);
    },
    patchTree: patch => {
      const s = editor?.selection;
      if (s?.kind === 'placed') editor?.patchTree(s.id, patch);
    },
    goBookmark: id => editor?.goBookmark(id),
    setLayer: (id, on) => editor?.setLayer(id, on),
    setSlice: heightM => editor?.setSlice(heightM),
    showAllHidden: () => editor?.showAllHidden(),
    setViewMode: mode => editor?.setViewMode(mode),
  });
  return {
    hud,
    connect(next: Editor) {
      editor = next;
      bindEditorInput(next);
      (globalThis as { __edit?: unknown }).__edit = editor;
      addEventListener('beforeunload', editor.guardUnsaved);
      return editor;
    },
  };
}

export function bindEditorInput(editor: Editor): void {
  const { canvas, rts } = editor.context;
  const input = attachEditInput(canvas, rts, editor);
  editor.keys = input.keys;
  editor.onDispose = input.detach;
}

export async function createBuildMode(options: BuildOptions): Promise<BuildMode> {
  const { scene, canvas } = options;
  const { hud, connect } = createEditorControls();
  const rts = createRtsCamera(scene, canvas);
  rts.focus(START_X, START_Z);
  const problem = readProblem(options.world);
  if (problem !== null) return closedEditor(scene, rts, hud, problem);

  let drive: DriveSurface;
  try {
    drive = await loadDriveSurface(options.driveUrl);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    return closedEditor(scene, rts, hud, `Не вдалося прочитати drive.json: ${text}`);
  }
  const rows = alignBuildingRows(options.world, drive.buildings);
  if (!rows) return closedEditor(scene, rts, hud, LENGTH_MISMATCH_TEXT);
  let applied;
  try {
    // B1 introduced roadIds and the optional sidecar together.
    if (drive.roadIds !== undefined) applied = await readApplied(options.driveUrl);
  } catch (error) {
    return closedEditor(
      scene,
      rts,
      hud,
      'Не вдалося прочитати застосовані зміни. ' + String(error),
    );
  }
  return connect(new Editor({ ...options, ...rows, drive, rts, hud, applied }));
}

/**
 * HUD model of an editor that cannot open: the view switch shows the scene's actual look (no editor
 * plugins are attached, so that is reality), not the editor default.
 */
export function closedEditorModel(scene: Scene, problem: string): EditHudModel {
  return {
    problem,
    plan: null,
    issues: [],
    hasBlueprint: false,
    drafting: false,
    tool: 'select',
    category: DEFAULT_CATEGORY,
    stats: { buildings: 0, roadsKm: 0, changes: 0 },
    options: TOOL_OPTIONS,
    selection: null,
    counts: { buildings: 0, added: 0, fences: 0, trees: 0 },
    conflicts: [],
    groupSize: 0,
    canUndo: false,
    canRedo: false,
    notice: null,
    hint: null,
    unsaved: false,
    saveReview: null,
    altitudeM: 0,
    layers: allLayersOn(),
    hiddenCount: 0,
    sliceM: null,
    viewMode: cityViewMode(scene),
  };
}

/** An editor that only shows why it cannot work; the camera stays an RTS one. */
function closedEditor(
  scene: Scene,
  rts: RtsCamera,
  hud: ReturnType<typeof createBuildHud>,
  problem: string,
): BuildMode {
  hud.render(closedEditorModel(scene, problem));
  return {
    api: {
      category: () => '',
      setCategory: () => {},
      tool: () => '',
      stats: () => null,
      sessionText: () => '',
      session: () => null,
      issues: () => [],
      budget: () => null,
    },
    position: () => ({ x: rts.target.x, z: rts.target.z }),
    goTo: (x, z) => rts.focus(x, z),
    usesEscape: () => false,
    update: () => void (scene.activeCamera = rts.camera),
    dispose: () => {
      hud.dispose();
      rts.dispose();
    },
  };
}

export function readProblem(world: { buildingIds?: unknown }): string | null {
  const ids = world.buildingIds;
  if (!Array.isArray(ids) || ids.length === 0) return OLD_PACKAGE_TEXT;
  // null = a collision row that is not a building (porch, garage): never selectable.
  if (ids.some(id => id !== null && (typeof id !== 'string' || !id)))
    return 'world.json buildingIds: не рядки.';
  return null;
}
