// Curated HTTPS live Ukrainian FM radio stations for Okhtyrka city simulator.

export interface RadioStation {
  id: string;
  name: string;
  frequency: string;
  genre: string;
  url: string;
  fallbackUrl?: string;
}

export const CITY_RADIO_STATIONS: readonly RadioStation[] = [
  {
    id: 'hit-fm',
    name: 'Хіт FM',
    frequency: '96.4 FM',
    genre: 'Поп / Хіти',
    url: 'https://online.hitfm.ua/HitFM',
    fallbackUrl: 'https://online.hitfm.ua/HitFM_HD',
  },
  {
    id: 'radio-roks',
    name: 'Radio ROKS',
    frequency: '103.6 FM',
    genre: 'Рок',
    url: 'https://online.radioroks.ua/RadioROKS',
    fallbackUrl: 'https://online.radioroks.ua/RadioROKS_HD',
  },
  {
    id: 'kiss-fm',
    name: 'Kiss FM',
    frequency: '106.5 FM',
    genre: 'Денс',
    url: 'https://online.kissfm.ua/KissFM_Ukr',
    fallbackUrl: 'https://online.kissfm.ua/KissFM',
  },
  {
    id: 'lux-fm',
    name: 'Люкс FM',
    frequency: '103.1 FM',
    genre: 'Поп',
    url: 'https://icecast.luxnet.ua/lux',
  },
  {
    id: 'melodia-fm',
    name: 'Мелодія FM',
    frequency: '95.2 FM',
    genre: 'Ретро / Лірика',
    url: 'https://online.melodiafm.ua/MelodiaFM',
  },
  {
    id: 'nashe-radio',
    name: 'Наше Радіо',
    frequency: '107.9 FM',
    genre: 'Українські хіти',
    url: 'https://online.nasheradio.ua/NasheRadio',
  },
  {
    id: 'bayraktar',
    name: 'Радіо Байрактар',
    frequency: '102.5 FM',
    genre: 'Український рок',
    url: 'https://online.radiobayraktar.ua/RadioBayraktar',
  },
  {
    id: 'radio-relax',
    name: 'Radio Relax',
    frequency: '101.5 FM',
    genre: 'Спокійна музика',
    url: 'https://online.radiorelax.ua/RadioRelax',
  },
  {
    id: 'radio-jazz',
    name: 'Radio Jazz',
    frequency: '104.6 FM',
    genre: 'Джаз',
    url: 'https://online.radiojazz.ua/RadioJazz',
  },
  {
    id: 'lounge-fm',
    name: 'Lounge FM',
    frequency: '106.0 FM',
    genre: 'Лаунж',
    url: 'https://cast.mediaonline.net.ua/loungefm320',
  },
  {
    id: 'ur1',
    name: 'Українське Радіо',
    frequency: '105.0 FM',
    genre: 'Суспільне / Новини',
    url: 'https://radio.ukr.radio/ur1-mp3',
  },
  {
    id: 'promin',
    name: 'Радіо Промінь',
    frequency: '97.2 FM',
    genre: 'Суспільне / Музика',
    url: 'https://radio.ukr.radio/ur2-mp3',
  },
  {
    id: 'kultura',
    name: 'Радіо Культура',
    frequency: '97.6 FM',
    genre: 'Суспільне / Культура',
    url: 'https://radio.ukr.radio/ur3-mp3',
  },
  {
    id: 'radio-nv',
    name: 'Радіо NV',
    frequency: '96.0 FM',
    genre: 'Новини / Розмови',
    url: 'https://online-radio.nv.ua/radionv.mp3',
  },
  {
    id: 'maximum',
    name: 'Радіо Максимум',
    frequency: '94.2 FM',
    genre: 'Хіти / Рок',
    url: 'https://icecast.luxnet.ua/maximum',
  },
];

/** Validates a user-entered stream URL: HTTPS only (or HTTP on localhost for local tests). */
export function parseCustomRadioUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol === 'https:') return parsed.href;
  if (
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return parsed.href;
  }
  return null;
}
