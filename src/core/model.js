export const themes = ['blush', 'tea', 'lavender', 'garden'];
export const phases = ['morning', 'afternoon', 'evening', 'midnight'];
export const sizes = ['auto', 'low', 'full'];
export const appIds = ['letters','gallery','piano','music','capybara','garden','notes','journal','calendar','arcade','drawing','photo-booth','focus','weather','calculator','files','settings','music-box'];
export const defaultPrefs = {
  version: 1, locale: 'en', theme: 'blush', wallpaper: 'pond', motion: 'auto', phase: 'auto',
  arcadeSound:false, rewardToasts:true, gameUnlockAll:false,
  systemVolume:1, musicVolume:1, instrumentVolume:1, gameVolume:1,
  volume: 0.5, muted: false, systemSound: true, petName: '', companion: true, onboarded: false,
  quality: 'auto', cursor: 'system', startup: 'postcard', soundPack: 'keys',
  widget: 'clock', decor: 'none', decorX:12, decorY:13, decorAngle:0, decorScale:100, palette: '', dock: ['letters','piano','capybara','arcade','settings'],
  order: [...appIds], outfit: ''
};
/** @param {unknown} value @param {string[]} choices @param {string} fallback */
const choice = (value, choices, fallback) => typeof value === 'string' && choices.includes(value) ? value : fallback;
/** @param {unknown} value @param {boolean} fallback */
const flag = (value, fallback) => typeof value === 'boolean' ? value : fallback;
/** @param {unknown} value @param {string[]} fallback */
const ids = (value, fallback) => Array.isArray(value) ? [...new Set(value.filter(id => appIds.includes(id)))] : [...fallback];
/** @param {unknown} input */
export function decodePreferences(input = {}) {
  const data = /** @type {Record<string, unknown>} */ (input && typeof input === 'object' ? input : {});
  /** @param {unknown} value @param {number} min @param {number} max @param {number} fallback */
  const bounded=(value,min,max,fallback)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  return {
    ...defaultPrefs,
    locale: choice(data.locale, ['en','id'], 'en'),
    theme: choice(data.theme, themes, 'blush'),
    wallpaper: choice(data.wallpaper, ['pond','window','hill','paper','plain','local'], 'pond'),
    phase: choice(data.phase, ['auto',...phases], 'auto'),
    motion: choice(data.motion, ['auto','reduced'], 'auto'),
    quality: choice(data.quality, sizes, 'auto'),
    cursor: choice(data.cursor, ['system','crosshair'], 'system'),
    startup: choice(data.startup, ['postcard','quick'], 'postcard'),
    soundPack: choice(data.soundPack, ['keys','wood'], 'keys'),
    widget: choice(data.widget, ['clock','shelf','pet','calendar','focus','weather','notes','garden','none'], 'clock'),
    decor: choice(data.decor, ['none','box','flower','capybara'], 'none'),
    decorX:bounded(data.decorX,5,64,12), decorY:bounded(data.decorY,8,56,13),
    decorAngle:bounded(data.decorAngle,-30,30,0), decorScale:bounded(data.decorScale,70,130,100),
    palette: typeof data.palette === 'string' && /^#[0-9a-f]{6}$/i.test(data.palette) ? data.palette : '',
    systemVolume:bounded(data.systemVolume,0,1,1),musicVolume:bounded(data.musicVolume,0,1,1),instrumentVolume:bounded(data.instrumentVolume,0,1,1),gameVolume:bounded(data.gameVolume,0,1,1),
    volume: typeof data.volume === 'number' && Number.isFinite(data.volume) ? Math.max(0, Math.min(1, data.volume)) : 0.5,
    arcadeSound:flag(data.arcadeSound,false), rewardToasts:flag(data.rewardToasts,true), gameUnlockAll:flag(data.gameUnlockAll,false),
    muted: flag(data.muted, false), systemSound: flag(data.systemSound, defaultPrefs.systemSound),
    companion: flag(data.companion, true), onboarded: flag(data.onboarded, false),
    petName: typeof data.petName === 'string' ? data.petName.trim().slice(0, 24) : '',
    outfit: typeof data.outfit === 'string' && /^[a-z0-9-]{1,32}$/.test(data.outfit) ? data.outfit : '',
    dock: ids(data.dock, defaultPrefs.dock).slice(0, 8),
    order: [...new Set([...ids(data.order, appIds), ...appIds])]
  };
}
/** @param {number} hour */
export function phaseAt(hour) {
  if (hour >= 21 || hour < 5) return 'midnight';
  if (hour >= 17) return 'evening';
  if (hour >= 11) return 'afternoon';
  return 'morning';
}
/** @param {{x:number,y:number,w:number,h:number}} bounds @param {{w:number,h:number}} space */
export function constrain(bounds, space) {
  /** @param {number} value @param {number} minimum @param {number} max */
  const size = (value, minimum, max) => Math.min(max, Math.max(Math.min(minimum, max), Number.isFinite(value) ? value : minimum));
  /** @param {number} value @param {number} max */
  const pos = (value, max) => Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));
  const w = size(bounds.w, 300, space.w);
  const h = size(bounds.h, 240, space.h);
  return { x: pos(bounds.x, space.w - w), y: pos(bounds.y, space.h - h), w, h };
}
/** @type {Record<string, Record<string,string>>} */
const transitions = {
  wrapped: { unwrap: 'open' },
  open: { wind: 'playing', skip: 'letter' },
  playing: { finish: 'letter', stop: 'open', skip: 'letter' },
  letter: { keep: 'kept', replay: 'wrapped' },
  kept: { replay: 'wrapped' }
};
/** @param {string} state @param {string} action */
export const giftNext = (state, action) => transitions[state]?.[action] ?? state;
