import { icon } from '../core/icons.js';
import { cleanFileName, filePathIncludes } from './local-model.js';
import { action, choice, confirmAction, download, field, filePicker, hint, info, message, node, record, reportError, row, timestamp, uid } from './local-ui.js';

const ROOT = 'root';
const STORE = 'virtualFiles';
const MAX_FILES = 256;
const MAX_IMPORT = 20 * 1024 * 1024;

export async function mountFiles(ctx) {
  const { root, db, t } = ctx;
  const files = new Map((await db.entries(STORE)).filter(([id, file]) => typeof id === 'string' && file && cleanFileName(file.name)
    && (file.type === 'folder' || (file.type === 'file' && file.blob instanceof Blob))));
  let folder = ROOT;
  let selection = null;
  let trash = false;
  let clipboard = null;
  const status = message();
  const path = node('nav', { class: 'local-files-path', 'aria-label': t('Folder path', 'Jalur folder') });
  const browser = node('div', { class: 'local-list local-file-browser' });
  const operations = row();
  const search = node('input', { type: 'search', placeholder: t('Search files…', 'Cari berkas…') });
  const sort = choice([['name', t('Name', 'Nama')], ['date', t('Recently changed', 'Terakhir diubah')], ['type', t('Type', 'Jenis')]], 'name', render);

  const isBelow = (id, target) => {
    try {
      return filePathIncludes(files, id, target);
    } catch {
      return false;
    }
  };
  const isTrashed = (id) => [...files].some(([target, item]) => item.deletedAt && isBelow(id, target));
  const nameUsed = (name, parent, excluding) => [...files].some(([id, item]) =>
    id !== excluding && item.parentId === parent && !item.deletedAt && item.name.toLowerCase() === name.toLowerCase());

  function replaceFiles(entries) {
    files.clear();
    for (const [id, file] of entries) {
      if (typeof id === 'string' && file && cleanFileName(file.name)
        && (file.type === 'folder' || (file.type === 'file' && file.blob instanceof Blob))) files.set(id, file);
    }
    if (folder !== ROOT && !files.has(folder)) folder = ROOT;
  }

  async function commit(changes) {
    try {
      let updated;
      await db.updateStore(STORE, changes.map(([key, value]) => value ? { key, value } : { key, remove: true }), entries => {
        const current = new Map(entries);
        for (const [key] of changes) {
          if (JSON.stringify(files.get(key)) !== JSON.stringify(current.get(key))) throw new Error('files_changed');
        }
        updated = new Map(current);
        for (const [key, value] of changes) {
          if (value) updated.set(key, value);
          else updated.delete(key);
        }
        if (updated.size > MAX_FILES) throw new Error('files_changed');
        const names = new Set();
        for (const [key, value] of updated) {
          if (!value.deletedAt) {
            const nameKey = JSON.stringify([value.parentId, value.name.toLowerCase()]);
            if (names.has(nameKey)) throw new Error('files_changed');
            names.add(nameKey);
          }
          if (value.parentId !== ROOT && updated.get(value.parentId)?.type !== 'folder') throw new Error('files_changed');
          if (filePathIncludes(updated, value.parentId, key)) throw new Error('files_changed');
        }
      });
      replaceFiles(updated);
      render();
      return true;
    } catch (error) {
      if (error.message === 'files_changed') {
        replaceFiles(await db.entries(STORE));
        render();
        status.textContent = t('Files changed in another tab. Check the folder and try again.', 'Berkas berubah di tab lain. Periksa folder lalu coba lagi.');
      } else reportError(ctx, status);
      return false;
    }
  }

  function newName(previous, label, onSave) {
    const dialog = node('dialog', { class: 'local-dialog', 'aria-label': label });
    const input = node('input', { type: 'text', required: true, maxlength: 100, value: previous, autofocus: true });
    const error = message();
    const save = node('button', { type: 'submit', class: 'local-primary' }, t('Save', 'Simpan'));
    const form = node('form', { class: 'local-form' }, field(t('Name', 'Nama'), input), error,
      row(action(t('Cancel', 'Batal'), () => dialog.close()), save));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      save.disabled = true;
      try {
        const name = cleanFileName(input.value);
        if (!name || !(await onSave(name))) {
          error.textContent = t('Choose a valid name that is available in this folder.', 'Pilih nama yang valid dan belum dipakai di folder ini.');
          return;
        }
        dialog.close();
      } finally {
        save.disabled = false;
      }
    });
    dialog.append(form);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  function createFolder() {
    if (files.size >= MAX_FILES) {
      status.textContent = t('This file cabinet is full.', 'Lemari berkas ini penuh.');
      return;
    }
    const parentId = folder;
    newName('', t('New folder', 'Folder baru'), (name) => !nameUsed(name, parentId)
      && commit([[uid(), record({ parentId, name, type: 'folder', updatedAt: timestamp() })]]));
  }

  function rename(id) {
    const item = files.get(id);
    newName(item.name, t('Rename', 'Ubah nama'), (name) => !nameUsed(name, item.parentId, id)
      && commit([[id, { ...item, name, updatedAt: timestamp() }]]));
  }

  async function importFiles(imports) {
    const parentId = folder;
    const changes = [];
    let skipped = 0;
    let importedBytes = 0;
    for (const upload of imports) {
      const name = cleanFileName(upload.name);
      if (!name || nameUsed(name, parentId) || changes.some(([, item]) => item.name.toLowerCase() === name.toLowerCase())
        || upload.size > MAX_IMPORT || importedBytes + upload.size > MAX_IMPORT * 2 || files.size + changes.length >= MAX_FILES) {
        skipped++;
        continue;
      }
      importedBytes += upload.size;
      changes.push([uid(), record({ parentId, name, type: 'file', blob: upload, updatedAt: timestamp() })]);
    }
    if (await commit(changes)) {
      status.textContent = skipped ? t('Some files exceeded the size limit or used a name already in this folder.', 'Sebagian berkas terlalu besar atau namanya sudah dipakai di folder ini.')
        : t('Files imported to this browser.', 'Berkas diimpor ke browser ini.');
    }
  }

  async function paste() {
    const source = clipboard && files.get(clipboard.id);
    if (!source || isTrashed(clipboard.id)) {
      clipboard = null;
      render();
      status.textContent = t('Choose a file or folder to copy or move first.', 'Pilih berkas atau folder untuk disalin atau dipindah dulu.');
      return;
    }
    const { id, mode } = clipboard;
    if (source.type === 'folder' && isBelow(folder, id)) {
      status.textContent = t('Choose a destination outside that folder.', 'Pilih tujuan di luar folder tersebut.');
      return;
    }
    if (mode === 'move') {
      if (nameUsed(source.name, folder, id)) {
        status.textContent = t('An item already has that name here.', 'Sudah ada item dengan nama itu di sini.');
        return;
      }
      if (await commit([[id, { ...source, parentId: folder, updatedAt: timestamp() }]])) clipboard = null;
    } else {
      const tree = [...files].filter(([key]) => isBelow(key, id) && !isTrashed(key));
      if (files.size + tree.length > MAX_FILES) {
        status.textContent = t('There is no room for another copy.', 'Tidak ada ruang untuk salinan lagi.');
        return;
      }
      const keys = new Map(tree.map(([key]) => [key, uid()]));
      let name = source.name;
      let suffix = 1;
      while (nameUsed(name, folder)) name = `${source.name.slice(0, 80)} (${++suffix})`;
      await commit(tree.map(([key, item]) => [keys.get(key), {
        ...item, parentId: key === id ? folder : keys.get(item.parentId),
        name: key === id ? name : item.name, updatedAt: timestamp(),
      }]));
    }
    render();
  }

  async function restore(id) {
    const item = files.get(id);
    const parentId = files.has(item.parentId) && !isTrashed(item.parentId) ? item.parentId : ROOT;
    if (nameUsed(item.name, parentId, id)) {
      newName(item.name, t('Restore as', 'Pulihkan sebagai'), (name) => !nameUsed(name, parentId, id)
        && commit([[id, { ...item, parentId, name, deletedAt: null }]]));
      return;
    }
    await commit([[id, { ...item, parentId, deletedAt: null }]]);
  }

  function showFolder(id) {
    folder = id;
    trash = false;
    selection = null;
    search.value = '';
    render();
  }

  function render() {
    const buttons = [action(t('All files', 'Semua berkas'), () => showFolder(ROOT))];
    if (trash) buttons.push(node('span', {}, t('Trash', 'Sampah')));
    else {
      const ancestors = [];
      const seen = new Set();
      for (let current = folder; files.has(current) && !seen.has(current); current = files.get(current).parentId) {
        seen.add(current);
        const id = current;
        ancestors.unshift(action(files.get(id).name, () => showFolder(id)));
      }
      buttons.push(...ancestors);
    }
    path.replaceChildren(...buttons);
    const query = search.value.trim().toLowerCase();
    const matches = [...files].filter(([id, item]) => (
      trash ? item.deletedAt : !isTrashed(id) && (query || item.parentId === folder)
    ) && item.name.toLowerCase().includes(query));
    matches.sort(([, a], [, b]) => sort.value === 'date' ? String(b.updatedAt).localeCompare(String(a.updatedAt))
      : (sort.value === 'type' ? b.type.localeCompare(a.type) : 0) || a.name.localeCompare(b.name, ctx.locale));
    browser.replaceChildren(...matches.map(([id, item]) => {
      const details = item.type === 'folder' ? t('Folder', 'Folder') : `${Math.max(1, Math.ceil(item.blob.size / 1024))} KB`;
      const mime = item.blob?.type ?? '';
      const graphic = item.type === 'folder' ? 'files' : mime.startsWith('image/') ? 'gallery' : mime.startsWith('audio/') ? 'music' : 'notes';
      const itemButton = action([icon(graphic, 17), node('span', {}, item.name)], () => {
        if (selection === id && item.type === 'folder' && !trash) showFolder(id);
        else {
          selection = id;
          render();
          browser.querySelector(`[data-file-id="${CSS.escape(id)}"]`)?.focus();
        }
      }, { class: 'local-list-item', 'aria-pressed': String(selection === id), 'data-file-id': id });
      const open = item.type === 'folder' && !trash ? action(t('Open folder', 'Buka folder'), () => showFolder(id), {
        'aria-label': `${t('Open folder', 'Buka folder')} ${item.name}`,
      }) : null;
      return node('div', { class: 'local-file-row' }, itemButton, node('small', {}, details), open);
    }));
    if (!matches.length) browser.append(hint(query ? t('No files match.', 'Tidak ada berkas yang cocok.') : t('This folder is empty.', 'Folder ini kosong.')));
    operations.replaceChildren();
    const item = files.get(selection);
    const id = selection;
    if (!trash && clipboard) operations.append(action(clipboard.mode === 'move' ? t('Move here', 'Pindah ke sini') : t('Paste copy', 'Tempel salinan'), paste, { class: 'local-primary' }));
    if (!item || !matches.some(([key]) => key === id)) return;
    if (trash) {
      operations.append(action(t('Restore', 'Pulihkan'), () => restore(id)), action(t('Delete permanently', 'Hapus permanen'), () => {
        confirmAction(ctx, t('Permanently remove this item and its contents?', 'Hapus item ini beserta isinya secara permanen?'), t('Delete', 'Hapus'), () =>
          commit([...files].filter(([key]) => isBelow(key, id)).map(([key]) => [key, null])));
      }));
    } else {
      const copyToClipboard = (mode) => {
        clipboard = { id, mode };
        render();
        status.textContent = t('Open the destination folder, then paste.', 'Buka folder tujuan, lalu tempel.');
      };
      operations.append(action(t('Rename', 'Ubah nama'), () => rename(id)),
        action(t('Copy', 'Salin'), () => copyToClipboard('copy')), action(t('Move', 'Pindah'), () => copyToClipboard('move')),
        action(t('Move to Trash', 'Pindah ke Sampah'), () => commit([[id, { ...item, deletedAt: timestamp() }]])));
      if (item.type === 'file') operations.append(action(t('Download', 'Unduh'), () => download(new Blob([item.blob], { type: 'application/octet-stream' }), item.name)));
    }
  }

  search.addEventListener('input', render);
  root.append(info(t('Files', 'Berkas'), t('This cabinet holds files you import. Each file can be up to 20 MB.', 'Lemari ini berisi berkas yang kamu impor. Ukuran tiap berkas sampai 20 MB.')),
    row(action(t('New folder', 'Folder baru'), createFolder, { class: 'local-primary' }),
      filePicker(ctx, { multiple: true, onFiles: importFiles }),
      action(t('Trash', 'Sampah'), () => { trash = true; selection = null; search.value = ''; render(); })),
    path, row(field(t('Search', 'Cari'), search), field(t('Sort', 'Urutkan'), sort)),
    operations, browser, status);
  render();
  return {
    navigate(intent) {
      if (intent?.action === 'new-folder') {
        if (trash) showFolder(ROOT);
        createFolder();
        return;
      }
      if (typeof intent?.fileId !== 'string') return;
      const id = intent.fileId;
      const item = files.get(id);
      if (!item || isTrashed(id)) {
        status.textContent = t('This local reference is unavailable.', 'Referensi lokal ini tidak tersedia.');
        return;
      }
      if (item.type === 'folder') {
        showFolder(id);
        return;
      }
      showFolder(item.parentId);
      selection = id;
      render();
      browser.querySelector(`[data-file-id="${CSS.escape(id)}"]`)?.focus();
    },
  };
}
