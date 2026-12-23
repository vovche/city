import { Editor } from './editor';
import type { BuildMode } from './editor-types';
import {
  acceptBake,
  activateBake,
  runBake,
  packageRoot,
  sha,
  type Scope,
  type BakeJob,
} from './bake-api';
import { BakePanel, type TourKind } from './bake-panel';
import { BakeOutlines } from './bake-outlines';
import { CityRevisions, type CityHost } from './bake-revision';
import { Visit } from './bake-visit';
import type { TourServices } from './bake-tour';
import type { EditSession } from './session';

export { finishSwap } from './bake-revision';

interface Host extends CityHost {
  tourServices(): TourServices;
}

export function connectBake(mode: BuildMode, host: Host): BuildMode {
  if (!(mode instanceof Editor) || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))
    return mode;
  return new LocalBuild(mode, host);
}

const describe = (error: unknown) =>
  error instanceof Error ? error.message : 'Помилка локальної збірки.';

class LocalBuild implements BuildMode {
  private readonly panel: BakePanel;
  private readonly revisions: CityRevisions;
  private outlines?: BakeOutlines;
  private visit?: Visit;
  private running?: AbortController;
  private observed: EditSession;
  private accepting = false;
  private activating = false;
  private disposed = false;
  private latest?: BakeJob;
  private state = 'idle';
  private errorId?: string;
  constructor(
    private editor: Editor,
    private host: Host,
  ) {
    this.observed = editor.session.value;
    this.revisions = new CityRevisions(host, editor);
    this.panel = new BakePanel({
      bake: scope => void this.start(scope),
      cancel: () => this.cancel('Збірку скасовано.'),
      rollback: () => void this.start('rollback'),
      tour: kind => this.enter(kind),
      leave: () => this.leave(),
      accept: password => void this.accept(password),
    });
    this.panel.mount(editor.context.hud.root);
  }

  get api() {
    return {
      ...this.editor.api,
      bake: () => ({
        state: this.state,
        entityId: this.errorId,
        job: this.revisions.active?.id,
        tour: this.visit?.kind,
        pose: this.visit?.pose,
        contours: !!this.outlines,
        canReturn: this.revisions.canReturn,
        worldHash: this.editor.store.worldHash,
      }),
    };
  }
  goTo(x: number, z: number): void {
    this.editor.goTo(x, z);
  }

  usesEscape(): boolean {
    return !!this.visit || this.editor.usesEscape();
  }
  position() {
    return this.visit?.pose ?? this.editor.position();
  }
  update(dt: number) {
    if (this.disposed) return;
    if (this.visit) {
      this.visit.update(dt);
      return;
    }
    this.editor.update(dt);
    this.checkSession();
    this.outlines?.show(this.editor.tools.visible.buildings);
  }
  private checkSession() {
    if (this.observed === this.editor.session.value) return;
    this.observed = this.editor.session.value;
    const had = !!(this.outlines || this.running);
    this.outlines?.dispose();
    this.outlines = undefined;
    this.errorId = undefined;
    if (had) this.cancel('Сесію змінено. Повторіть розрахунок для нових правок.');
    else if (this.state === 'ready' || this.state === 'failed' || this.revisions.active) {
      // Undo/redo can return to the exact baked bytes, even after acceptance or cancellation.
      const matches = this.matchesActive();
      this.state = matches ? 'ready' : 'idle';
      this.panel.message(
        matches
          ? 'Карта відповідає сесії.'
          : 'Правки змінено. Для оновлення карти повторіть збірку.',
      );
    }
    this.render();
  }
  private valid() {
    if (this.editor.drafting || this.editor.session.inChange || this.editor.saveWindowOpen) {
      this.panel.message('Спершу завершіть поточну дію.', true);
      return false;
    }
    return !this.running && !this.accepting && !this.activating && !this.visit && !this.disposed;
  }
  private matchesActive() {
    const job = this.revisions.active;
    return !!job && job.editsSha256 === sha(this.editor.fileText());
  }
  private canAccept() {
    return !!this.latest && this.latest === this.revisions.active && this.matchesActive();
  }
  private render() {
    this.panel.render(
      !!this.running,
      this.revisions.canReturn,
      this.canAccept(),
      this.accepting || this.activating,
    );
  }
  private cancel(reason: string) {
    this.running?.abort();
    this.state = 'cancelled';
    this.panel.message(reason);
  }

  private async start(scope: Scope | 'rollback') {
    if (!this.valid()) return;
    this.checkSession();
    this.errorId = undefined;
    this.editor.store.plan.setBakeError();
    this.editor.refresh();
    const controller = (this.running = new AbortController());
    const signal = controller.signal;
    const started = performance.now();
    const phase = (name: string) => {
      if (!signal.aborted)
        this.panel.phase((this.state = name), (performance.now() - started) / 1000);
    };
    this.render();
    phase(scope === 'rollback' ? 'sidecars' : 'lock');
    try {
      let job: BakeJob | undefined;
      if (scope !== 'rollback') {
        job = await runBake(scope, this.editor.fileText(), signal, s => {
          this.errorId = s.entityId;
          phase(s.phase);
        });
        this.checkSession();
        signal.throwIfAborted();
        if (scope === 'data') {
          const res = await fetch(packageRoot(job.id) + '/contours.json', {
            signal,
            cache: 'no-store',
          });
          if (!res.ok) throw Error('Немає результату розрахунку.');
          const doc: unknown = await res.json();
          this.checkSession();
          signal.throwIfAborted();
          this.outlines ??= new BakeOutlines(this.editor.context.scene, this.editor.store);
          const { added, changed, removed } = this.outlines.draw(doc, job.editsSha256);
          this.panel.message(
            'Нових ' +
              added +
              ' · змінених ' +
              changed +
              ' · зниклих ' +
              removed +
              (added ? '. Зелені контури показують нову забудову.' : '.'),
          );
          this.state = 'contours';
          return;
        }
      }
      const result = await this.revisions.switch(this.editor, job, signal, phase);
      this.editor = result.editor;
      this.observed = this.editor.session.value;
      this.panel.mount(this.editor.context.hud.root);
      this.outlines?.dispose();
      this.outlines = undefined;
      // The scene has committed. From now on the old pointer must survive a lost
      // acknowledgment, and the new package must not be accepted speculatively.
      if (job) {
        this.running = undefined;
        this.activating = true;
        this.render();
        this.panel.message('Підтвердження перегляду…');
        try {
          await activateBake(job);
          this.latest = job;
        } catch {
          this.state = 'ready';
          this.panel.message(
            'Карту відкрито в цій вкладці. Служба не підтвердила перегляд. Для приймання повторіть збірку.',
            true,
          );
          return;
        } finally {
          this.activating = false;
        }
        if (this.disposed) return;
        if (this.observed !== result.snapshot || this.editor.session.value !== result.snapshot) {
          this.state = 'idle';
          this.panel.message(
            'Сесію змінено після оновлення карти. Для нових правок повторіть розрахунок.',
          );
          return;
        }
      }
      this.state = 'ready';
      this.panel.message(
        job
          ? 'Карта готова. Замінено тайлів у сцені — ' +
              result.replaced +
              '. Використано повторно — ' +
              (job.tiles?.reused ?? 0) +
              ' з ' +
              ((job.tiles?.reused ?? 0) + (job.tiles?.rebuilt ?? 0)) +
              '.'
          : 'Повернуто попередню карту. Історія правок збережена.',
      );
    } catch (error) {
      if (!signal.aborted) {
        this.state = 'failed';
        if (this.errorId && !this.disposed) {
          this.editor.store.plan.setBakeError(this.errorId);
          this.editor.refresh();
        }
        this.panel.message(describe(error), true);
      }
    } finally {
      this.running = undefined;
      if (!this.disposed) this.render();
    }
  }
  private async accept(password: string) {
    const job = this.revisions.active;
    if (!job || !this.valid() || !this.canAccept()) return;
    this.accepting = true;
    this.render();
    const bytes = this.editor.fileText();
    try {
      await acceptBake(job, password);
      this.latest = undefined;
      this.editor.savedText = bytes;
      this.editor.refresh();
      this.panel.message('Сесію записано у локальний edits.json.');
    } catch (error) {
      this.panel.passwordError(describe(error));
    } finally {
      this.accepting = false;
      this.render();
    }
  }
  private enter(kind: TourKind) {
    if (!this.valid()) return;
    this.visit = new Visit(
      this.editor,
      this.panel,
      kind,
      () => this.host.tourServices(),
      error => this.leave(error),
    );
  }
  private leave(error?: string) {
    this.visit?.dispose();
    this.visit = undefined;
    if (error) this.panel.message(error, true);
  }
  dispose() {
    this.disposed = true;
    this.running?.abort();
    this.leave();
    this.outlines?.dispose();
    this.panel.dispose();
    this.editor.dispose();
  }
}
