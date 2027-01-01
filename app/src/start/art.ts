// The illustration behind the start and the loading screen, one picture per orientation.
import './art.css';
import landscapeUrl from './start-bg.webp';
import portraitUrl from './start-bg-portrait.webp';
import type { Town } from '../app/town';
import { publicUrl } from '../render/public-url';

/** Two sources, one download: the browser fetches only the one that matches the screen. */
export function createArt(town: Town): HTMLPictureElement {
  const { cover } = town;
  const picture = document.createElement('picture');
  const portrait = document.createElement('source');
  portrait.media = '(orientation: portrait)';
  portrait.srcset = cover ? publicUrl(cover.portrait) : portraitUrl;
  const image = document.createElement('img');
  image.className = 'city-art';
  image.alt = '';
  image.draggable = false;
  picture.append(portrait, image);
  image.src = cover ? publicUrl(cover.landscape) : landscapeUrl;
  return picture;
}
