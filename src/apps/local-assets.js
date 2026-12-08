import { mountFiles } from './local-file-manager.js';
import { action, blobOf, choice, confirmAction, download, field, filePicker, hint, imageTypes, info, message, node, objectUrls, record, renderedImage, reportError, row, uid } from './local-ui.js';

export { mountFiles };

const STORE = 'gallery';
const STUDIO = 'studio';
const IMPORTS = 'imports';
const publicArt = [
  ['window', 'A seat by the window', 'Duduk dekat jendela', 'A capybara watching the rain from a warm windowsill', 'Kapibara melihat hujan dari ambang jendela yang hangat'],
  ['pond', 'At the pond', 'Di tepi kolam', 'A capybara swimming past water lilies', 'Kapibara berenang melewati teratai'],
  ['night', 'A quiet evening', 'Malam yang tenang', 'A resting capybara beneath a crescent moon', 'Kapibara beristirahat di bawah bulan sabit'],
];

function illustration(id) {
  const canvas = node('canvas', { width: 800, height: 520 });
  const art = canvas.getContext('2d');
  const ellipse = (x, y, w, h, color) => {
    art.fillStyle = color;
    art.beginPath();
    art.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    art.fill();
  };
  const rect = (x, y, w, h, color) => {
    art.fillStyle = color;
    art.fillRect(x, y, w, h);
  };
  const animal = (x, y) => {
    ellipse(x, y + 36, 149, 64, '#754e45');
    ellipse(x + 4, y + 25, 143, 64, '#b97855');
    ellipse(x + 91, y - 4, 79, 49, '#bc805a');
    ellipse(x + 152, y + 6, 46, 28, '#b77a55');
    ellipse(x + 57, y - 43, 19, 23, '#9c634d');
    ellipse(x + 59, y - 42, 10, 13, '#da9a83');
    ellipse(x + 109, y - 14, 5, 6, '#4d3435');
    ellipse(x + 178, y - 4, 7, 5, '#61414a');
    ellipse(x + 124, y + 3, 14, 7, '#d38c76');
  };
  if (id === 'window') {
    rect(0, 0, 800, 520, '#eac1bc');
    rect(108, 45, 578, 376, '#935e58');
    rect(119, 57, 556, 353, '#a7b8b5');
    ellipse(316, 358, 380, 120, '#8ea29e');
    ellipse(580, 404, 307, 102, '#6f8989');
    for (let i = 0; i < 26; i++) {
      const x = 136 + (i * 137) % 515;
      const y = 75 + (i * 127) % 252;
      art.strokeStyle = '#d5dfd7';
      art.lineWidth = 2;
      art.beginPath();
      art.moveTo(x, y);
      art.lineTo(x - 11, y + 36);
      art.stroke();
    }
    rect(393, 57, 9, 353, '#986966');
    rect(119, 225, 556, 8, '#986966');
    rect(0, 405, 800, 115, '#d19587');
    ellipse(403, 450, 290, 33, '#b57b73');
    animal(376, 348);
    rect(0, 491, 800, 29, '#bd8174');
  } else if (id === 'pond') {
    rect(0, 0, 800, 520, '#8daf9f');
    ellipse(380, 287, 490, 257, '#64988e');
    ellipse(368, 284, 438, 213, '#76aba0');
    for (let i = 0; i < 18; i++) {
      const x = 40 + (i * 179) % 733;
      const y = 140 + (i * 97) % 335;
      ellipse(x, y, 18 + i % 3 * 8, 2, '#99c2ad');
    }
    animal(371, 236);
    ellipse(385, 330, 222, 21, '#83b5a7');
    ellipse(390, 343, 154, 6, '#96c6b5');
    for (const [x, y] of [[118, 212], [673, 343], [203, 409], [660, 133]]) {
      ellipse(x, y, 53, 14, '#5a846f');
      ellipse(x + 4, y - 6, 37, 10, '#85a97e');
      ellipse(x + 5, y - 17, 18, 10, '#e6a6af');
      ellipse(x + 6, y - 19, 9, 7, '#f4ced0');
    }
  } else {
    rect(0, 0, 800, 520, '#504761');
    ellipse(607, 118, 44, 44, '#f7dfb9');
    ellipse(624, 102, 38, 41, '#504761');
    for (let i = 0; i < 27; i++) ellipse(32 + (i * 139) % 740, 35 + (i * 97) % 235, 1 + i % 3 / 2, 1 + i % 3 / 2, '#d6bfc5');
    ellipse(206, 462, 522, 218, '#77677b');
    ellipse(603, 555, 482, 231, '#625970');
    ellipse(428, 444, 213, 24, '#584e64');
    animal(389, 353);
    for (const [x, y] of [[147, 338], [196, 407], [686, 360], [694, 445], [267, 450]]) {
      rect(x, y - 12, 2, 16, '#aaa792');
      ellipse(x, y - 13, 6, 4, '#d1a9b8');
    }
  }
  return canvas;
}

export async function mountGallery(ctx) {
  const { root, db, t } = ctx;
  const items = new Map((await db.entries(STORE)).filter(([, item]) => item && ['album', 'image'].includes(item.type)));
  const urls = objectUrls();
  const status = message();
  const grid = node('div', { class: 'local-gallery-grid' });
  const tools = row();
  let album = STUDIO;
  let viewer;
  let viewerUrls;
  let disposed = false;
  const albums = () => [[STUDIO, t('Studio illustrations', 'Ilustrasi studio')], [IMPORTS, t('Local imports', 'Impor lokal')],
    ...[...items].filter(([, item]) => item.type === 'album').map(([id, item]) => [id, item.name])];
  const select = choice(albums(), album, (event) => { album = event.target.value; render(); });

  function albumForm(existing) {
    const dialog = node('dialog', { class: 'local-dialog', 'aria-label': t('Album name', 'Nama album') });
    const name = node('input', { required: true, maxlength: 80, value: items.get(existing)?.name ?? '', autofocus: true });
    const error = message();
    const save = node('button', { type: 'submit', class: 'local-primary' }, t('Save album', 'Simpan album'));
    const form = node('form', { class: 'local-form' }, field(t('Album name', 'Nama album'), name), error, row(action(t('Cancel', 'Batal'), () => dialog.close()), save));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const value = name.value.trim();
      if (!value || albums().some(([id, label]) => id !== existing && label.toLowerCase() === value.toLowerCase())) {
        error.textContent = t('Choose a name that is not already used.', 'Pilih nama yang belum dipakai.');
        return;
      }
      if (!existing && albums().length >= 24) {
        error.textContent = t('The album shelf is full.', 'Rak album sudah penuh.');
        return;
      }
      save.disabled = true;
      const id = existing ?? uid();
      const item = record({ type: 'album', name: value });
      try {
        await db.set(STORE, id, item);
        items.set(id, item);
        album = id;
        dialog.close();
        render();
      } catch {
        reportError(ctx, error);
      } finally {
        save.disabled = false;
      }
    });
    dialog.append(form);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  async function importImages(files) {
    const destination = album === STUDIO ? IMPORTS : album;
    let imported = 0;
    let skipped = 0;
    for (const file of files) {
      if (!imageTypes.includes(file.type) || file.size > 12 * 1024 * 1024 || items.size >= 100 || imported >= 12) {
        skipped++;
        continue;
      }
      try {
        const preview = await renderedImage(file, 1400);
        const thumbnail = await renderedImage(preview, 420);
        const id = uid();
        const value = record({ type: 'image', albumId: destination, name: file.name.slice(0, 120), description: '', original: file, preview, thumbnail });
        await db.set(STORE, id, value);
        items.set(id, value);
        imported++;
      } catch {
        skipped++;
      }
      if (ctx.signal?.aborted) return;
    }
    if (imported) album = destination;
    render();
    status.textContent = skipped ? t('Some images could not be imported. Check the format, size and available storage.', 'Sebagian gambar tidak bisa diimpor. Periksa format, ukuran, dan ruang penyimpanan.')
      : t('Images imported on this device.', 'Gambar telah diimpor di perangkat ini.');
  }

  function currentImages() {
    if (album === STUDIO) return publicArt.map(([id, en, indonesia, altEn, altId]) => [id, { name: t(en, indonesia), description: t(altEn, altId), demo: true }]);
    return [...items].filter(([, item]) => item.type === 'image' && item.albumId === album
      && item.preview instanceof Blob && item.thumbnail instanceof Blob);
  }

  function openImage(initialId) {
    const images = currentImages();
    let index = images.findIndex(([id]) => initialId === id);
    let zoom = 1;
    let touchStart;
    if (index < 0) return;
    const dialog = node('dialog', { class: 'local-dialog local-image-viewer', 'aria-label': t('Image viewer', 'Penampil gambar') });
    viewer = dialog;
    viewerUrls = objectUrls();
    const display = node('div', { class: 'local-image-stage' });
    const caption = node('div', { class: 'local-image-caption' });
    const number = node('span', { 'aria-live': 'polite' });
    const previous = action('‹', () => step(-1), { 'aria-label': t('Previous image', 'Gambar sebelumnya') });
    const next = action('›', () => step(1), { 'aria-label': t('Next image', 'Gambar berikutnya') });
    const zoomButton = action('100%', () => {
      zoom = zoom === 1 ? 1.5 : zoom === 1.5 ? 2 : 1;
      paintZoom();
    }, { 'aria-label': t('Change image zoom', 'Ubah pembesaran gambar') });
    const fullScreen = action(t('Full screen', 'Layar penuh'), () => {
      const expanded = dialog.dataset.expanded !== 'true';
      dialog.dataset.expanded = String(expanded);
      fullScreen.textContent = expanded ? t('Exit full screen', 'Keluar dari layar penuh') : t('Full screen', 'Layar penuh');
      fullScreen.setAttribute('aria-pressed', String(expanded));
    }, { 'aria-pressed': 'false' });
    function paintZoom() {
      display.style.setProperty('--viewer-zoom', String(zoom));
      zoomButton.textContent = `${zoom * 100}%`;
    }
    function step(amount) {
      index = (index + amount + images.length) % images.length;
      zoom = 1;
      draw();
    }
    function draw() {
      const [id, item] = images[index];
      viewerUrls.clear();
      const visual = item.demo ? illustration(id) : node('img', { src: viewerUrls.create(item.preview), alt: item.description || item.name });
      if (item.demo) visual.setAttribute('aria-label', item.description);
      display.replaceChildren(visual);
      caption.replaceChildren(node('h3', {}, item.name), item.demo ? hint(item.description) : null);
      number.textContent = `${index + 1} / ${images.length}`;
      previous.disabled = images.length < 2;
      next.disabled = images.length < 2;
      paintZoom();
      caption.append(row(action(t('Download PNG', 'Unduh PNG'), async () => {
        try {
          const blob = item.demo ? await blobOf(illustration(id)) : item.preview;
          download(blob, `${item.name.replace(/\.[^.]+$/, '')}.png`);
        } catch {
          reportError(ctx, status);
        }
      })));
      if (!item.demo) {
        const alt = node('input', { value: item.description, maxlength: 240 });
        caption.append(field(t('Image description', 'Deskripsi gambar'), alt),
          row(action(t('Save description', 'Simpan deskripsi'), async () => {
            const value = { ...item, description: alt.value.trim() };
            try {
              await db.set(STORE, id, value);
              items.set(id, value);
              images[index] = [id, value];
              draw();
            } catch {
              reportError(ctx, status);
            }
          }), action(t('Delete image', 'Hapus gambar'), () => {
            dialog.close();
            confirmAction(ctx, t('Remove this imported image?', 'Hapus gambar impor ini?'), t('Delete', 'Hapus'), async () => {
              try {
                await db.remove(STORE, id);
                items.delete(id);
                render();
              } catch {
                reportError(ctx, status);
              }
            });
          })));
      }
    }
    dialog.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    });
    display.addEventListener('pointerdown', (event) => { if (event.pointerType === 'touch') touchStart = event.clientX; });
    display.addEventListener('pointerup', (event) => {
      const distance = event.clientX - touchStart;
      touchStart = undefined;
      if (Math.abs(distance) > 60 && zoom === 1) step(distance > 0 ? -1 : 1);
    });
    display.addEventListener('pointercancel', () => { touchStart = undefined; });
    dialog.append(row(previous, number, next, zoomButton, fullScreen, action(t('Close', 'Tutup'), () => dialog.close(), { autofocus: true })), display, caption);
    dialog.addEventListener('close', () => {
      viewerUrls?.clear();
      viewerUrls = null;
      viewer = null;
      dialog.remove();
      if (!disposed) render();
    }, { once: true });
    root.append(dialog);
    draw();
    dialog.showModal();
  }

  function render() {
    select.replaceChildren(...albums().map(([value, label]) => node('option', { value }, label)));
    select.value = album;
    urls.clear();
    const pictures = currentImages();
    grid.replaceChildren(...pictures.map(([id, item]) => {
      const trigger = action('', () => openImage(id), { class: 'local-gallery-card', 'aria-label': item.name });
      const image = item.demo ? illustration(id) : node('img', { loading: 'lazy', src: urls.create(item.thumbnail), alt: item.description || item.name });
      trigger.append(image, node('span', {}, item.name));
      return trigger;
    }));
    if (!pictures.length) grid.append(hint(t('Choose photos or illustrations to put here.', 'Pilih foto atau ilustrasi untuk disimpan di sini.')));
    tools.replaceChildren();
    if (items.get(album)?.type !== 'album') return;
    const id = album;
    tools.append(action(t('Rename album', 'Ubah nama album'), () => albumForm(id)),
      action(t('Delete album', 'Hapus album'), () => confirmAction(ctx, t('Remove this album and move its pictures to Local imports?', 'Hapus album ini dan pindahkan gambarnya ke Impor lokal?'), t('Delete', 'Hapus'), async () => {
        const changes = [...items].filter(([, item]) => item.albumId === id).map(([key, item]) => ({ store: STORE, key, value: { ...item, albumId: IMPORTS } }));
        changes.push({ store: STORE, key: id, remove: true });
        try {
          await db.commit(changes);
          for (const change of changes) {
            if (change.remove) items.delete(change.key);
            else items.set(change.key, change.value);
          }
          album = IMPORTS;
          render();
        } catch {
          reportError(ctx, status);
        }
      })));
  }

  root.append(info(t('Gallery', 'Galeri'), t('Original illustrations and images you keep in this browser. Imports can be up to 12 MB each.', 'Ilustrasi orisinal dan gambar yang kamu simpan di browser ini. Ukuran tiap gambar sampai 12 MB.')),
    row(field(t('Album', 'Album'), select), action(t('New album', 'Album baru'), () => albumForm(), { class: 'local-primary' }),
      filePicker(ctx, { accept: imageTypes.join(','), multiple: true, onFiles: importImages, label: t('Import images', 'Impor gambar') })),
    tools, grid, status);
  render();
  return {
    suspend() { viewer?.close(); },
    dispose() {
      disposed = true;
      viewer?.close();
      viewerUrls?.clear();
      urls.clear();
    },
  };
}
