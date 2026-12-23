// The illustration behind the start and the loading screen, one picture per orientation.
import './art.css';
import landscapeUrl from './start-bg.webp';
import portraitUrl from './start-bg-portrait.webp';

/** Two sources, one download: the browser fetches only the one that matches the screen. */
export function createArt(): HTMLPictureElement {
  const picture = document.createElement('picture');
  const portrait = document.createElement('source');
  portrait.media = '(orientation: portrait)';
  portrait.srcset = portraitUrl;
  const image = document.createElement('img');
  image.className = 'city-art';
  image.alt = '';
  image.draggable = false;
  picture.append(portrait, image);
  image.src = landscapeUrl;
  return picture;
}
