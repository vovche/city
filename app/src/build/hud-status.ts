// The file and history controls, diagnostics, help and confirmed download.
import { HELP } from './hud-shortcuts';
import { buildIcon } from './hud-icons';
import { UNPLACED_KINDS } from './issue-markers-style';
import { ISSUE_LABEL, type Issue } from './issues';
import type { EditHudHandlers, EditHudModel } from './hud-types';
import { button, el } from './hud-widgets';

export interface StatusPanel {
  root: HTMLElement;
  render(model: EditHudModel): void;
}

function show(node: HTMLElement, text: string | null) {
  if (node.textContent !== (text ?? '')) node.textContent = text ?? '';
  node.hidden = !text;
}

function fileButton(icon: 'save' | 'open' | 'undo' | 'redo', text: string, click: () => void) {
  const node = button('', click, text);
  node.setAttribute('aria-label', text);
  node.dataset.file = icon;
  node.append(buildIcon(icon));
  if (icon === 'save' || icon === 'open')
    node.append(el('span', '', icon === 'save' ? 'Зберегти' : 'Відкрити'));
  return node;
}

export function createStatusPanel(handlers: EditHudHandlers): StatusPanel {
  const root = el('section', 'bell-edit');
  const mast = el('div', 'bell-edit__mast');
  const title = el('h1', '', 'Охтирка');
  title.prepend(buildIcon('map'));
  const help = el('details', 'bell-edit__help');
  const shortcuts = el('summary', '', 'Клавіші');
  help.append(shortcuts, el('p', '', HELP.join('\n')));
  mast.append(title, el('span', '', 'Містобудівник'));
  const problem = el('p', 'bell-edit__problem');
  const notice = el('p', 'bell-edit__notice');
  notice.setAttribute('role', 'status');
  const row = el('div', 'bell-edit__row');
  const save = fileButton('save', 'Зберегти сесію (Ctrl+S)', handlers.save);
  const file = el('input', '');
  file.type = 'file';
  file.accept = '.edits,.json,application/json';
  file.hidden = true;
  file.addEventListener('change', () => {
    const item = file.files?.[0];
    if (item) handlers.importFile(item);
    file.value = '';
  });
  const open = fileButton('open', 'Відкрити сесію', () => file.click());
  const undo = fileButton('undo', 'Скасувати (Ctrl+Z)', handlers.undo);
  const redo = fileButton('redo', 'Повторити (Ctrl+Y)', handlers.redo);
  row.append(save, open, undo, redo, file);

  const issues = el('details', 'bell-edit__issues');
  const summary = el('summary', '');
  const list = el('div', 'bell-edit__issue-list');
  const conflict = el('p', 'bell-edit__conflict');
  issues.append(summary, conflict, list);
  const tools = el('div', 'bell-edit__disclosures');
  const locate = button(
    'До змін',
    () => {
      issues.open = help.open = false;
      handlers.focusChanges();
    },
    'Показати всі видимі зміни на карті',
  );
  locate.className = 'bell-edit__locate';
  tools.append(issues, locate, help);
  help.addEventListener('toggle', () => {
    if (help.open) issues.open = false;
  });
  issues.addEventListener('toggle', () => {
    if (issues.open) help.open = false;
  });

  const review = el('div', 'bell-edit__review');
  review.hidden = true;
  review.setAttribute('role', 'dialog');
  review.setAttribute('aria-label', 'Збереження сесії');
  const reviewList = el('ul', '');
  const reviewNote = el(
    'p',
    '',
    'Ви завантажите копію всіх правок на цей пристрій. Збереження файла не змінює карту для інших гравців.',
  );
  const passwordLabel = el('label', 'bell-edit__password');
  passwordLabel.htmlFor = 'bell-edit-password';
  const passwordCaption = el('span', '', 'Пароль для збереження');
  const password = el('input', '');
  password.id = 'bell-edit-password';
  password.type = 'password';
  password.autocomplete = 'off';
  password.setAttribute('aria-label', 'Пароль для збереження');
  passwordLabel.append(passwordCaption, password);
  const passwordError = el('p', 'bell-edit__password-error', 'Невірний пароль');
  passwordError.setAttribute('role', 'alert');
  passwordError.hidden = true;
  const reviewRow = el('div', 'bell-edit__row');
  const confirm = button('Завантажити файл', () => tryConfirm());
  confirm.className = 'bell-edit__primary';
  const cancel = button('Назад до редагування', handlers.cancelSave);
  reviewRow.append(confirm, cancel);
  review.append(
    el('strong', '', 'Сесія · okhtyrka.edits'),
    reviewList,
    reviewNote,
    passwordLabel,
    passwordError,
    reviewRow,
  );
  root.append(mast, problem, notice, row, tools, review);

  function tryConfirm(): void {
    if (confirm.disabled) return;
    const result = handlers.confirmSave(password.value);
    if (result === 'bad-password') {
      passwordError.hidden = false;
      password.focus();
      password.select();
      return;
    }
    if (result === 'saved') {
      passwordError.hidden = true;
      password.value = '';
    }
  }
  password.addEventListener('input', () => {
    if (!passwordError.hidden) passwordError.hidden = true;
  });
  password.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      tryConfirm();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      handlers.cancelSave();
    }
  });

  let previous: readonly Issue[] | undefined;
  let wasSaving = false;
  return {
    root,
    render(model) {
      const saving = model.saveReview !== null;
      show(problem, model.problem);
      show(notice, model.notice);
      locate.hidden = !model.hasBlueprint;
      locate.disabled = model.drafting;
      undo.disabled = !model.canUndo || saving;
      redo.disabled = !model.canRedo || saving;
      open.disabled = !!model.problem || saving || model.drafting;
      save.disabled = !!model.problem || saving || model.drafting;
      if (previous !== model.issues) {
        previous = model.issues;
        summary.textContent = previous.length ? 'Проблеми · ' + previous.length : 'Без проблем';
        issues.classList.toggle('bell-edit__issues--warn', previous.length > 0);
        show(
          conflict,
          model.conflicts.length
            ? 'Будинків на дорозі — ' + model.conflicts.length + '. Експорт потребує підтвердження.'
            : null,
        );
        const items = model.issues.map(issue => {
          const node = button(ISSUE_LABEL[issue.kind], () => handlers.focusIssue(issue));
          node.dataset.issue = issue.kind;
          node.append(el('small', '', issue.id + (issue.other ? ' · ' + issue.other : '')));
          node.disabled = UNPLACED_KINDS.has(issue.kind);
          return node;
        });
        list.replaceChildren(
          ...(items.length ? items : [el('p', '', 'У поточних правках проблем не знайдено.')]),
        );
      }
      review.hidden = !saving;
      if (saving && !wasSaving) {
        password.value = '';
        passwordError.hidden = true;
        password.focus();
      }
      wasSaving = saving;
      if (model.saveReview !== null) {
        reviewList.replaceChildren(
          ...(model.saveReview.length
            ? model.saveReview.map(line => el('li', '', line))
            : [el('li', '', 'Змін немає. Файл буде порожнім.')]),
        );
        confirm.disabled = !model.saveReview.length && !model.unsaved;
      }
    },
  };
}
