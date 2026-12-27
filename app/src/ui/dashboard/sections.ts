// The setting tabs that the start screen and the game share.
import { QUALITIES, QUALITY_LABELS, type Quality } from '../../render/quality-levels';
import { isFullscreen, isFullscreenSupported, toggleFullscreen } from '../fullscreen';
import { MOUSE_SPEED, type CameraChoice } from '../preferences';
import type { TimeChoice } from '../../app/day-clock';
import type { PhysicsChoice } from '../../drive/realistic';
import type { WeatherChoice } from '../../weather/state';
import type { SeasonChoice } from '../../season/state';
import { actionRow, choiceRow, element, PERCENT, sliderRow, switchRow, type Row } from './controls';
import { STATS_URL } from '../../stats/address';
import { createHelp, createTouchHelp } from './help';
import type { SettingsPort, TouchChoice } from './settings-port';

export interface Section {
  id: string;
  title: string;
  rows: readonly Row[];
  /** False hides the tab. */
  available?(): boolean;
}

const TIMES: ReadonlyArray<readonly [TimeChoice, string]> = [
  ['day', 'День'],
  ['dusk', 'Вечір'],
  ['night', 'Ніч'],
  ['auto', 'Авто'],
];
const WEATHER: ReadonlyArray<readonly [WeatherChoice, string]> = [
  ['clear', 'Ясно'],
  ['rain', 'Дощ / сніг'],
  ['fog', 'Туман'],
  ['random', 'Мінлива'],
];
const SEASONS: ReadonlyArray<readonly [SeasonChoice, string]> = [
  ['auto', 'За календарем'],
  ['summer', 'Літо'],
  ['winter', 'Зима'],
];
const PHYSICS: ReadonlyArray<readonly [PhysicsChoice, string]> = [
  ['real', 'Реалістична'],
  ['arcade', 'Спрощена'],
];
const CAMERAS: ReadonlyArray<readonly [CameraChoice, string]> = [
  ['first', 'З очей'],
  ['third', 'Ззаду'],
  ['orbit', 'Довкола'],
];
const TOUCH: ReadonlyArray<readonly [TouchChoice, string]> = [
  ['auto', 'Авто'],
  ['on', 'Завжди'],
  ['off', 'Ніколи'],
];
const QUALITY: ReadonlyArray<readonly [Quality | null, string]> = [
  [null, 'Авто'],
  ...QUALITIES.map(q => [q, QUALITY_LABELS[q]] as const),
];

const STATS_NOTE =
  'Раз на 5 хвилин гра надсилає дані про час у грі, місця й події. Ці звіти не містять імен і чату.';

/** Nothing to switch while there is no server for it. */
const statsRows = (port: SettingsPort): Row[] =>
  STATS_URL
    ? [
        switchRow('bell-settings-stats', 'Анонімна статистика', port.stats),
        { element: element('p', 'dash__note', STATS_NOTE), sync: () => undefined },
      ]
    : [];

const FULLSCREEN_NOTE =
  'Щоб грати на iPhone без панелі Safari, оберіть «Поділитися → На головний екран».';

function fullscreenRow(): Row {
  const row = switchRow('bell-settings-fullscreen', 'Повний екран', {
    get: isFullscreen,
    // A refused request fires no fullscreenchange: re-read, so the switch never lies.
    set: () => void toggleFullscreen().then(row.sync),
  });
  return isFullscreenSupported()
    ? row
    : { element: element('p', 'dash__note', FULLSCREEN_NOTE), sync: () => undefined };
}

export interface SharedRows {
  room?: boolean;
  hero?: Row;
  game?: readonly Row[];
  controls?: readonly Row[];
  /** `?hud=0` hides the sound tab; the sound itself keeps playing. */
  sound: boolean;
  /** Restarts a city that cannot change its time of day live; absent before the game. */
  restart?: { needed(): boolean; run(): void };
}

export function createSections(port: SettingsPort, extra: SharedRows): Section[] {
  const time = choiceRow('bell-settings-time', 'Час доби', TIMES, {
    get: port.time.get,
    set(value) {
      port.time.set(value);
      restart.sync();
    },
  });
  const restart: Row = extra.restart
    ? actionRow('bell-settings-restart', 'Почати місто з цим часом', extra.restart.run)
    : { element: element('span', ''), sync: () => undefined };
  restart.sync = () => void (restart.element.hidden = !extra.restart?.needed());
  const help = createHelp();
  return [
    {
      id: 'game',
      title: 'Гра',
      rows: [
        ...(extra.hero ? [extra.hero] : []),
        ...(extra.room
          ? []
          : [
              time,
              restart,
              choiceRow('bell-settings-season', 'Пора року', SEASONS, port.season),
              choiceRow('bell-settings-weather', 'Погода', WEATHER, port.weather),
            ]),
        choiceRow('bell-settings-camera', 'Камера пішки', CAMERAS, port.camera),
        choiceRow('bell-settings-physics', 'Фізика водіння', PHYSICS, port.physics),
        switchRow('bell-settings-minimap', 'Мінікарта в машині', port.minimap),
        switchRow('bell-diag-speed', 'Спідометр', port.speed),
        switchRow('bell-settings-stunts', 'Трюки й турбо (аркада)', port.stunts),
        switchRow('bell-settings-police', 'Поліція', port.police, 'Розшук, шипи й погоня ЗСУ'),
        switchRow(
          'bell-settings-tck',
          'ТЦК',
          port.tck,
          'З поліцією. Перевірки, служба й затримання за жести. За втечу — погоня й вогонь.',
        ),
        switchRow('bell-settings-hunger', 'Голод', port.hunger),
        switchRow('bell-settings-minimal', 'Менше підказок', port.minimal),
        ...(extra.game ?? []),
        ...statsRows(port),
      ],
    },
    {
      id: 'graphics',
      title: 'Графіка',
      rows: [
        choiceRow('bell-settings-quality', 'Якість', QUALITY, port.quality),
        fullscreenRow(),
        switchRow('bell-diag-fps', 'Кадри за секунду', port.fps),
      ],
    },
    {
      id: 'sound',
      title: 'Звук',
      available: () => extra.sound,
      rows: [
        switchRow('bell-settings-sound', 'Звук', port.sound),
        sliderRow('bell-settings-volume', 'Гучність', PERCENT, port.volume),
        switchRow('bell-settings-radio', 'Радіо в машині', port.radio),
        sliderRow('bell-settings-radio-volume', 'Гучність радіо', PERCENT, port.radioVolume),
        switchRow('bell-settings-station', 'Показувати назву станції', port.stationName),
      ],
    },
    {
      id: 'controls',
      title: 'Керування',
      rows: [
        choiceRow('bell-settings-touch', 'Кнопки на екрані', TOUCH, port.touch),
        sliderRow(
          'bell-settings-mouse',
          'Чутливість миші',
          { ...MOUSE_SPEED, format: value => `×${value.toFixed(1)}` },
          port.mouseSpeed,
        ),
        switchRow('bell-settings-invert', 'Інвертувати рух миші по вертикалі', port.invertY),
        createTouchHelp(),
        ...(extra.controls ?? []),
        help,
      ],
    },
  ];
}
