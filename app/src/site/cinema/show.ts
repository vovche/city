// What «Кнєжа» shows. To change the cartoon, change these lines only; the video must allow
// embedding and come from the rights holder's own channel.
export const SHOW = {
  /** YouTube video id: «Всі серії мультсеріалу "Пес Патрон"», channel @patronthedog. */
  videoId: 'GCnECurqYuk',
  title: 'Пес Патрон',
  note: 'Всі серії мультсеріалу',
  channel: 'Patron The Dog',
} as const;

/** The official still of the video, served with CORS, for posters and billboards. */
export const THUMBNAIL_URL = `https://i.ytimg.com/vi/${SHOW.videoId}/maxresdefault.jpg`;
