import { createAudio } from '../core/audio.js';
import { publishableLocales, safeExternalLink } from './content-format.js';
import { requestJSON } from './http.js';

const audio = createAudio(() => ({ muted: false, volume: 0.23 }));
const tune = [[64, 0], [67, 0.28], [69, 0.55], [72, 0.83], [69, 1.18], [67, 1.46], [64, 1.8]];

export const readPublicContent = ({ signal, offset = 0 } = {}) => requestJSON(`/api/content/public?offset=${offset}`, { signal, publiclyCacheable: true });
export const readRecipientContent = ({ signal, offset = 0 } = {}) => requestJSON(`/api/content/recipient?offset=${offset}`, { signal });
export const redeemRecipient = (invite, { signal } = {}) => requestJSON('/api/recipient/redeem', { method: 'POST', body: { invite: invite.trim() }, signal });
export const leaveRecipient = (csrf, { signal } = {}) => requestJSON('/api/recipient/logout', { method: 'POST', body: {}, csrf, signal });

export function renderContent(container, item, locale = 'en', { signal, audioService = audio } = {}) {
  const text = publishableLocales(item, locale);
  if (!text) return;
  const document = container.ownerDocument;
  const title = document.createElement('h3');
  title.textContent = text.title;
  container.append(title);
  for (const block of text.blocks ?? []) {
    if (block.type === 'text' || block.type === 'paragraph') {
      const paragraph = document.createElement('p');
      paragraph.className = 'published-paragraph';
      paragraph.textContent = block.text;
      container.append(paragraph);
    }
    if (block.type === 'link') {
      const url = safeExternalLink(block.url);
      if (!url) continue;
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = block.label;
      const paragraph = document.createElement('p');
      paragraph.append(anchor);
      container.append(paragraph);
    }
    if (block.type === 'illustration' && block.id === 'music-box-flower') {
      const figure = document.createElement('figure');
      const print = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      print.setAttribute('viewBox', '0 0 120 100');
      print.setAttribute('width', '120');
      print.setAttribute('height', '100');
      print.setAttribute('aria-hidden', 'true');
      for (const [path, fill] of [
        ['M57 92Q55 66 67 35L70 36Q61 67 61 92Z', '#638568'],
        ['M57 75Q34 76 26 57Q48 53 57 75Z', '#89a687'],
        ['M62 65Q69 52 91 53Q83 69 62 65Z', '#719678'],
        ['M66 21C56 7 70 1 76 14C87 6 98 17 85 24C99 28 93 42 78 35C76 48 60 46 62 34C46 36 46 22 66 21Z', '#d08c99'],
        ['M68 25A7 7 0 1 0 82 25A7 7 0 1 0 68 25', '#e9ba6c'],
      ]) {
        const part = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        part.setAttribute('d', path);
        part.setAttribute('fill', fill);
        print.append(part);
      }
      figure.append(print);
      container.append(figure);
    }
    if (block.type === 'melody' && block.id === 'music-box-theme') {
      const button = document.createElement('button');
      const status = document.createElement('span');
      status.setAttribute('role', 'status');
      button.type = 'button';
      button.textContent = locale === 'id' ? 'Putar melodi' : 'Play melody';
      let stops = [];
      signal?.addEventListener('abort', () => stops.forEach((stop) => stop()), { once: true });
      button.addEventListener('click', async () => {
        stops.forEach((stop) => stop());
        if (await audioService.start() && !signal?.aborted) {
          status.textContent = '';
          stops = tune.map(([note, delay]) => audioService.note(note, { delay, duration: 0.45, volume: 0.28 }));
        } else {
          status.textContent = locale === 'id' ? 'Audio tidak tersedia.' : 'Audio is unavailable.';
        }
      }, { signal });
      container.append(button, status);
    }
  }
}
