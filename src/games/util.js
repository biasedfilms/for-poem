import { button, el } from '../core/dom.js';

export const bound = (n, min, max) => Math.min(max, Math.max(min, n));
export const number = (value, min, max, fallback = min) =>
  typeof value === 'number' && Number.isFinite(value) ? bound(value, min, max) : fallback;
export const integer = (value, min, max, fallback = min) => Math.trunc(number(value, min, max, fallback));
export const choice = (value, choices, fallback = choices[0]) => choices.includes(value) ? value : fallback;
export const idsOnly = (source, allowed, max = allowed.length) =>
  Array.isArray(source) ? [...new Set(source.slice(0, max).filter(id => allowed.includes(id)))] : [];
export const entries = value => value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : [];
export const label = (api, copy) => api.t(...copy);
export const numericKeys = (size) => Array.from({ length: size }, (_, index) => index);

export function seeded(seed, index = 0) {
  let value = Math.imul((seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0, 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function shuffled(values, seed) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(seeded(seed, index) * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function control(api, key, copy, callback, attributes = {}) {
  return button(Array.isArray(copy) ? label(api, copy) : copy, callback, { 'data-game-control': key, ...attributes });
}

export function select(api, key, copy, options, selected, action) {
  return el('label', { className: 'game-field' }, label(api, copy),
    el('select', { 'data-game-control': key, onchange: event => action(event.target.value) },
      options.map(([id, text]) => el('option', { value: id, selected: String(id) === String(selected) }, Array.isArray(text) ? label(api, text) : text))));
}

export const toolbar = (...children) => el('div', { className: 'game-toolbar' }, children);
export const live = message => el('p', { className: 'game-notice', role: 'status' }, message);
export const side = (...children) => el('div', { className: 'game-side' }, children);
export const split = (...children) => el('div', { className: 'game-split' }, children);
export const heading = (api, copy) => el('h3', {}, label(api, copy));

export function arrowGrid(event, size, columnCount, prefix) {
  const current = Number(event.target.dataset.cell);
  const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columnCount, ArrowDown: columnCount }[event.key];
  if (!Number.isInteger(current) || direction === undefined) return false;
  const next = bound(current + direction, 0, size - 1);
  event.currentTarget.querySelector(`[data-game-control="${prefix}-${next}"]`)?.focus();
  return true;
}

export function board(api, { count, columns, prefix, label: title, className = '', arrowNavigation = true, cells }) {
  const node = el('div', {
    className: `game-grid ${className}`,
    role: 'group',
    'aria-label': label(api, title),
    style: `--columns:${columns}`,
    onkeydown(event) { if (arrowNavigation && arrowGrid(event, count, columns, prefix)) { event.preventDefault(); event.stopPropagation(); } }
  });
  for (let cell = 0; cell < count; cell++) node.append(cells(cell, { 'data-cell': cell }));
  return node;
}

export function downloadCanvas(canvas, name, fallback = () => {}) {
  canvas.toBlob(blob => {
    if (!blob) { fallback(); return; }
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
