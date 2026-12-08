import '../styles/local-apps.css';
import { mountPiano, mountMusic } from './local-audio.js';
import { mountDrawing, mountPhotoBooth } from './local-visual.js';
import { mountFocus, mountWeather } from './local-time.js';

const apps = {
  piano: mountPiano,
  music: mountMusic,
  drawing: mountDrawing,
  'photo-booth': mountPhotoBooth,
  focus: mountFocus,
  weather: mountWeather,
};

export async function mount(ctx) {
  ctx.root.replaceChildren();
  ctx.root.classList.add('local-app', `local-${ctx.id}`);
  return apps[ctx.id](ctx);
}
