import '../styles/local-apps.css';
import { mountWriting } from './local-writing.js';
import { mountCalendar, mountCalculator } from './local-calendar.js';
import { mountFiles, mountGallery } from './local-assets.js';
import { mountLetters } from './local-letters.js';

const apps = {
  letters: mountLetters,
  notes: mountWriting,
  journal: mountWriting,
  calendar: mountCalendar,
  gallery: mountGallery,
  calculator: mountCalculator,
  files: mountFiles,
};

export async function mount(ctx) {
  ctx.root.replaceChildren();
  ctx.root.classList.add('local-app', `local-${ctx.id}`);
  return apps[ctx.id](ctx);
}
