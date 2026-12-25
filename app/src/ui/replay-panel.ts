// «Реплеї»: the saved moments with watch, keep and delete.
import './city-button.css';
import './replay.css';
import type { Entry, Library } from '../app/replay-library';
import { playable, type ClipStatus } from '../replay/compat';
import { MAX_CLIPS, MAX_STARRED } from '../replay/retention';
import { pushEscapeLayer } from './escape';

const NOTES: Record<ClipStatus, string> = {
  ok: '',
  changed: 'місто відтоді трохи змінилося',
  unchecked: 'ще не перевірено',
  lost: 'місто перебудували: переглянути вже не можна',
  newer: 'записано новішою версією гри: онови сторінку',
  old: 'записано старою версією гри: переглянути вже не можна',
};

export interface ReplayPanelOptions {
  library: Library;
  watch(id: string): Promise<boolean>;
  saveLast(): Promise<boolean>;
  /** A scene or a knockout is running: nothing can be watched now. */
  busy(): boolean;
  onOpenChange(open: boolean): void;
}

export function createReplayPanel(options: ReplayPanelOptions) {
  const { library } = options;
  const dialog = document.createElement('dialog');
  dialog.id = 'bell-replays';
  dialog.className = 'bell-replays';
  const add = <K extends keyof HTMLElementTagNameMap>(
    parent: HTMLElement,
    tag: K,
    text = '',
    className = '',
  ): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    parent.append(node);
    return node;
  };
  const button = (parent: HTMLElement, text: string, onClick: () => void): HTMLButtonElement => {
    const made = add(parent, 'button', text, 'city-button');
    made.type = 'button';
    made.addEventListener('click', onClick);
    return made;
  };
  add(dialog, 'h2', 'Реплеї');
  const note = add(dialog, 'p', '', 'bell-replays__note');
  const list = add(dialog, 'ul', '', 'bell-replays__list');
  const foot = add(dialog, 'div', '', 'bell-replays__foot');
  const back = button(foot, 'Продовжити', () => dialog.close());
  const keepLast = button(foot, 'Зберегти останні 15 с', () => {
    void options.saveLast().then(async saved => {
      await refresh();
      if (!saved) note.textContent = 'Нема чого зберегти';
    });
  });
  keepLast.id = 'bell-replays-save';
  /** The first press asks, the second one does it. */
  let sure = false;
  const wipe = button(foot, '', () => {
    if (!sure) {
      sure = true;
      wipe.textContent = 'Точно видалити всі?';
      return;
    }
    void library.removeAll().then(refresh);
  });
  wipe.id = 'bell-replays-wipe';

  const row = ({ meta, status }: Entry): void => {
    const item = add(list, 'li');
    item.dataset.status = status;
    const text = add(item, 'div');
    add(text, 'strong', meta.title);
    const when = new Date(meta.created).toLocaleString('uk-UA', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    add(text, 'small', [`${when} · ${meta.seconds} с`, NOTES[status]].filter(Boolean).join(' · '));
    const actions = add(item, 'div', '', 'bell-replays__actions');
    const see = button(actions, 'Дивитися', () => {
      void options.watch(meta.id).then(shown => {
        if (shown) return;
        void refresh().then(() => (note.textContent = 'Зараз не можна — спробуй трохи пізніше'));
      });
    });
    see.disabled = !playable(status) || options.busy();
    const star = button(actions, meta.starred ? '★' : '☆', () => {
      void library.star(meta.id, !meta.starred).then(async done => {
        await refresh();
        if (!done) note.textContent = `Зірочок може бути не більше ${MAX_STARRED}`;
      });
    });
    star.title = meta.starred ? 'Не берегти' : 'Зберегти назавжди';
    star.setAttribute('aria-label', star.title);
    star.setAttribute('aria-pressed', String(meta.starred));
    const bin = button(actions, '🗑', () => void library.remove(meta.id).then(refresh));
    bin.title = 'Видалити';
    bin.setAttribute('aria-label', bin.title);
  };

  async function refresh(): Promise<void> {
    const entries = await library.list();
    const persistent = await library.persistent();
    list.replaceChildren();
    for (const entry of entries) row(entry);
    sure = false;
    wipe.textContent = 'Видалити всі';
    wipe.hidden = entries.length === 0;
    note.textContent = !persistent
      ? 'Браузер не дає сховища: реплеї зникнуть, коли закриєш гру'
      : entries.length === 0
        ? 'Тут з’являться аварії, стрибки, погоні та інші круті моменти'
        : `Зберігаються останні ${MAX_CLIPS}; із зірочкою ★ не видаляються самі`;
  }

  let release: (() => void) | null = null;
  dialog.addEventListener('close', () => {
    release?.();
    release = null;
    (document.activeElement as HTMLElement | null)?.blur();
    options.onOpenChange(false);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);

  return {
    open(): void {
      if (dialog.open) return;
      dialog.showModal();
      release = pushEscapeLayer(() => dialog.close(), true);
      options.onOpenChange(true);
      back.focus({ preventScroll: true });
      void refresh().catch((error: unknown) => (note.textContent = String(error)));
    },
    close: (): void => dialog.close(),
    dispose(): void {
      release?.();
      dialog.remove();
    },
  };
}
