// Local-only controls. Keep one DOM subtree while the editor is rebound to a new package.
import { button, el } from './hud-widgets';
import type { Scope } from './bake-api';
import './bake.css';

export type TourKind = 'drive' | 'walk';
interface Actions {
  bake(scope: Scope): void;
  cancel(): void;
  rollback(): void;
  tour(kind: TourKind): void;
  leave(): void;
  accept(password: string): void;
}
const steps: Record<string, string> = {
  lock: 'Очікування черги',
  inputs: 'Підготовка',
  kit: 'Атлас будинків',
  facades: 'Фасади',
  textures: 'Матеріали',
  ground: 'Поверхні',
  data: 'Розрахунок міста',
  geometry: 'Геометрія',
  merge: 'Об’єднання моделей',
  world: 'Колізії та дороги',
  tiles: 'Тайли',
  check: 'Перевірка тайлів',
  heroes: 'Пам’ятки',
  heightfield: 'Висоти і тіні',
  budget: 'Перевірка бюджету',
  region: 'Околиці',
  index: 'Індекс бюджету',
  revision: 'Перевірка файлів',
  sidecars: 'Підготовка сцени',
  switch: 'Заміна тайлів',
  accept: 'Запис сесії',
};
function action(name: string, label: string, go: () => void, title = '') {
  const node = button(label, go, title);
  node.dataset.bake = name;
  return node;
}
export class BakePanel {
  private readonly root = el('section', 'bell-bake');
  private readonly details = el('details', 'bell-bake__job');
  private readonly state = el('small', '', 'Локально');
  private readonly output = el('p', 'bell-bake__status');
  private readonly progress = el('progress', 'bell-bake__progress');
  private readonly bar = el('section', 'bell-bake-tour');
  private readonly help = el('span', '');
  private readonly speed = el('b', '');
  private readonly ask = el('form', 'bell-bake__accept');
  private readonly password = el('input', '');
  private readonly errors = el('small', '');
  private readonly cancel: HTMLButtonElement;
  private readonly accept: HTMLButtonElement;
  private readonly rollback: HTMLButtonElement;
  private readonly run: HTMLButtonElement[];
  private readonly submit: HTMLButtonElement;
  private readonly back: HTMLButtonElement;

  constructor(a: Actions) {
    this.root.setAttribute('aria-label', 'Локальний перегляд міста');
    const summary = el('summary', '', 'Перебудувати місто');
    summary.dataset.bake = 'open';
    summary.append(this.state);
    const data = action(
      'data',
      'Контури',
      () => a.bake('data'),
      'Показати точні контури забудови на кресленні',
    );
    const full = action(
      'full',
      'Зібрати місто',
      () => a.bake('full'),
      'Підготувати локальний пакет і показати його тут',
    );
    const launch = el('div', 'bell-bake__row');
    launch.append(data, full);
    this.rollback = action(
      'rollback',
      'Попередня карта',
      a.rollback,
      'Повернути попередню геометрію зі збереженням усіх команд',
    );
    this.cancel = action('cancel', 'Скасувати збірку', a.cancel);
    this.accept = action('accept', 'Прийняти…', () => {
      this.ask.hidden = false;
      this.errors.textContent = '';
      this.password.focus();
    });
    this.output.setAttribute('role', 'status');
    this.progress.setAttribute('aria-label', 'Триває перебудова');
    const owner = el('div', 'bell-bake__row');
    owner.append(this.rollback, this.accept);
    this.ask.hidden = true;
    this.password.type = 'password';
    this.password.placeholder = 'Пароль власника';
    this.password.setAttribute('aria-label', 'Пароль власника');
    this.password.autocomplete = 'off';
    this.errors.setAttribute('role', 'alert');
    const confirm = el('div', 'bell-bake__row');
    this.submit = el('button', '', 'Записати файл');
    this.submit.dataset.bake = 'confirm';
    const close = () => {
      this.ask.hidden = true;
      this.password.value = '';
      this.errors.textContent = '';
    };
    this.back = action('back', 'Назад', close);
    confirm.append(this.submit, this.back);
    this.ask.append(
      el(
        'p',
        '',
        'Замінити локальний файл edits.json цією сесією? Публікацію й коміт ви виконуєте окремо.',
      ),
      this.password,
      this.errors,
      confirm,
    );
    this.ask.addEventListener('submit', ev => {
      ev.preventDefault();
      if (!this.submit.disabled) a.accept(this.password.value);
    });
    this.password.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') close();
    });
    this.details.append(summary, launch, this.progress, this.output, this.cancel, owner, this.ask);
    const tours = el('div', 'bell-bake__row');
    const walk = action('walk', 'Пройтися', () => a.tour('walk'));
    const drive = action('drive', 'Їхати', () => a.tour('drive'));
    tours.append(walk, drive);
    this.run = [data, full, walk, drive];
    this.root.append(this.details, tours);
    this.bar.append(this.speed, this.help, action('leave', 'До креслення', a.leave, 'Esc'));
    this.bar.hidden = true;
    document.body.append(this.bar);
    this.render(false, false, false, false);
    this.message('Контури — за пів хвилини. Повна карта — приблизно за 10 хвилин.');
  }
  mount(parent: HTMLElement) {
    const tools = parent.querySelector('.bell-edit__disclosures');
    if (tools) tools.after(this.root);
    else parent.append(this.root);
  }
  message(text: string, error = false) {
    this.output.textContent = text;
    this.output.classList.toggle('bell-bake__error', error);
    if (error) this.details.open = true;
  }
  phase(key: string, seconds: number) {
    const time = Math.floor(seconds / 60) + ' хв ' + Math.floor(seconds % 60) + ' с';
    this.state.textContent = time;
    this.message((steps[key] ?? 'Збірка') + '…');
  }
  render(busy: boolean, canReturn: boolean, canAccept: boolean, accepting: boolean) {
    for (const node of this.run) node.disabled = busy || accepting;
    this.cancel.hidden = this.progress.hidden = !busy;
    this.rollback.hidden = !canReturn;
    this.rollback.disabled = busy || accepting;
    this.accept.hidden = !canAccept;
    this.accept.disabled = busy || accepting;
    this.submit.disabled = this.back.disabled = this.password.disabled = accepting;
    if (!busy) this.state.textContent = canReturn ? 'Перегляд' : 'Локально';
    if ((!canAccept || busy) && !accepting) {
      this.ask.hidden = true;
      this.password.value = '';
    }
  }
  passwordError(text: string) {
    this.errors.textContent = text;
    this.password.select();
  }
  tour(kind: TourKind | null, pick = false) {
    this.bar.hidden = kind === null;
    this.speed.textContent = kind === 'drive' ? 'Авто' : 'Пішки';
    this.help.textContent = pick
      ? 'Оберіть місце на карті або натисніть Enter для центру. Креслення без колізій.'
      : kind === 'drive'
        ? 'W S · газ і гальма    A D · кермо    Shift · швидше'
        : 'W A S D · рух    Миша · огляд    Shift · біг';
    document.body.classList.toggle('bell-bake-pick', !!kind && pick);
    document.body.classList.toggle('bell-bake-onfoot', !!kind && !pick);
  }
  setSpeed(mps: number) {
    const speed = Math.round(Math.abs(mps) * 3.6) + ' км/год';
    if (speed !== this.speed.textContent) this.speed.textContent = speed;
  }
  dispose() {
    this.tour(null);
    this.bar.remove();
    this.root.remove();
  }
}
