import { el as node, button as action } from '../core/dom.js';

export { node, action };

export const row = (...children) => node('div', { class: 'local-row' }, ...children);
export const field = (label, input) => node('label', { class: 'local-field' }, node('span', {}, label), input);
export const message = (value = '') => node('p', { class: 'local-message', role: 'status' }, value);
export const hint = (value) => node('p', { class: 'local-hint' }, value);
export const info = (title, body) => node('header', { class: 'local-intro' }, node('h2', {}, title), body && hint(body));
export const dateLocale = (locale) => locale === 'id' ? 'id-ID' : 'en-US';
export const uid = () => crypto.randomUUID();
export const timestamp = () => new Date().toISOString();
export const record = (value) => ({ ...value, schemaVersion: 1 });

export function choice(items, selected, changed) {
  const select = node('select', { onchange: changed }, items.map(([value, label]) => node('option', { value: String(value) }, label)));
  select.value = String(selected);
  return select;
}

export function reportError(ctx, status) {
  const text = ctx.t('Couldn’t save on this device. Check available storage and try again.', 'Belum bisa menyimpan di perangkat ini. Periksa ruang penyimpanan lalu coba lagi.');
  if (status) status.textContent = text;
  else ctx.toast(text);
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  node('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text, name) {
  download(new Blob([text], { type: 'text/plain;charset=utf-8' }), name);
}

export function confirmAction(ctx, prompt, label, run) {
  const dialog = node('dialog', { class: 'local-dialog', 'aria-label': prompt });
  const close = () => dialog.close();
  const cancel = action(ctx.t('Cancel', 'Batal'), close, { autofocus: true });
  const confirm = action(label, async () => {
    close();
    try { await run(); } catch { reportError(ctx); }
  }, { class: 'local-primary' });
  dialog.append(node('p', {}, prompt), row(cancel, confirm));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  ctx.root.append(dialog);
  dialog.showModal();
}

export function filePicker(ctx, { accept, multiple = false, onFiles, label }) {
  const input = node('input', { type: 'file', multiple, accept, class: 'local-file-input' });
  input.addEventListener('change', async () => {
    const files = [...input.files];
    try {
      if (files.length) await onFiles(files);
    } catch {
      reportError(ctx);
    } finally {
      input.value = '';
    }
  });
  const trigger = action(label ?? ctx.t('Import files', 'Impor berkas'), () => input.click());
  return node('span', { class: 'local-import' }, input, trigger);
}

export function blobOf(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Canvas export unavailable'));
  }, type));
}

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

export function decodeImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    const finish = (run, value) => {
      URL.revokeObjectURL(url);
      run(value);
    };
    image.onload = () => finish(resolve, image);
    image.onerror = () => finish(reject, new Error('Image decode failed'));
    image.src = url;
  });
}

export async function renderedImage(file, maximum = 2048) {
  const image = await decodeImage(file);
  const ratio = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = node('canvas', {
    width: Math.max(1, Math.round(image.naturalWidth * ratio)),
    height: Math.max(1, Math.round(image.naturalHeight * ratio)),
  });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return blobOf(canvas);
}

export function objectUrls() {
  const urls = new Set();
  return {
    create(blob) {
      const url = URL.createObjectURL(blob);
      urls.add(url);
      return url;
    },
    clear() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    },
  };
}
