import { action, blobOf, choice, confirmAction, decodeImage, download, field, filePicker, hint, imageTypes, info, message, node, record, reportError, row, timestamp, uid } from './local-ui.js';

const DRAWING_WIDTH = 1000;
const DRAWING_HEIGHT = 640;
const strokeKinds = ['pencil', 'marker', 'eraser'];
const pointLimit = 100_000;
const drawingStore = 'drawings';
const workingDrawing = 'working-draft';
const drawingWrites = new WeakMap();

function safeDrawing(item) {
  if (!item || typeof item.name !== 'string' || !Array.isArray(item.strokes)) return false;
  let total = 0;
  return item.strokes.length <= 600 && item.strokes.every((stroke) => {
    if (!stroke || !strokeKinds.includes(stroke.tool) || !/^#[a-f\d]{6}$/i.test(stroke.color)
      || !Number.isFinite(stroke.width) || stroke.width < 1 || stroke.width > 48 || !Array.isArray(stroke.points)) return false;
    total += stroke.points.length;
    return total <= pointLimit && stroke.points.every((point) => Array.isArray(point) && point.length === 3
      && point.every(Number.isFinite) && point[0] >= 0 && point[0] <= DRAWING_WIDTH && point[1] >= 0 && point[1] <= DRAWING_HEIGHT
      && point[2] >= 0 && point[2] <= 1);
  });
}

export async function mountDrawing(ctx) {
  const { root, db, t } = ctx;
  await drawingWrites.get(db);
  const drawings = new Map((await db.entries(drawingStore)).filter(([, item]) => safeDrawing(item)));
  const draft = drawings.get(workingDrawing);
  drawings.delete(workingDrawing);
  let strokes = draft?.strokes ?? [];
  let redo = [];
  let current = null;
  let pointer = null;
  let drawingId = drawings.has(draft?.drawingId) ? draft.drawingId : undefined;
  let points = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
  let changed = Boolean(draft);
  let editVersion = 0;
  let draftTimer;
  let savedVersion = 0;
  let sheetVersion = 0;
  let savingDrawing = false;
  let keyboardPoint = [DRAWING_WIDTH / 2, DRAWING_HEIGHT / 2, 0.5];
  const status = message();
  const paper = node('canvas', { class: 'local-drawing-canvas', width: DRAWING_WIDTH, height: DRAWING_HEIGHT, tabIndex: 0,
    'aria-label': t('Drawing canvas. Use arrow keys and Space to draw with the keyboard.', 'Kanvas gambar. Gunakan tombol panah dan Spasi untuk menggambar dengan keyboard.') });
  const context = paper.getContext('2d');
  const stage = node('div', { class: 'local-drawing-stage' }, paper, node('span', { class: 'local-drawing-cursor', 'aria-hidden': 'true' }));
  const cursor = stage.lastElementChild;
  const name = node('input', { maxlength: 100, type: 'text', value: draft?.name ?? '', placeholder: t('Untitled drawing', 'Gambar tanpa judul') });
  name.addEventListener('input', markChanged);
  const color = node('input', { type: 'color', value: '#7d4856' });
  const size = node('input', { type: 'range', min: 1, max: 48, value: 7 });
  const tool = choice(strokeKinds.map((kind, index) => [kind, [t('Pencil', 'Pensil'), t('Marker', 'Spidol'), t('Eraser', 'Penghapus')][index]]), 'pencil');
  const saved = choice([], '', (event) => {
    const id = event.target.value;
    if (!id) return;
    if (changed) confirmAction(ctx, t('Open the saved drawing and discard this draft?', 'Buka gambar tersimpan dan buang draf ini?'), t('Open drawing', 'Buka gambar'), () => load(id));
    else load(id);
    saved.value = drawingId ?? '';
  });
  const undoButton = action(t('Undo', 'Urungkan'), undo);
  const redoButton = action(t('Redo', 'Ulangi'), restore);
  function queueWrite(operation) {
    const request = (drawingWrites.get(db) ?? Promise.resolve()).then(operation);
    drawingWrites.set(db, request.catch(() => {}));
    return request;
  }

  function markChanged() {
    changed = true;
    editVersion++;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 350);
  }

  function saveDraft() {
    clearTimeout(draftTimer);
    if (!changed || editVersion === savedVersion) return;
    const version = editVersion;
    const value = record({ name: name.value, strokes: structuredClone(strokes), updatedAt: timestamp() });
    return queueWrite(() => db.set(drawingStore, workingDrawing, { ...value, drawingId })).then(() => {
      savedVersion = version;
    }).catch(() => reportError(ctx, status));
  }

  function discardDraft() {
    clearTimeout(draftTimer);
    queueWrite(() => db.remove(drawingStore, workingDrawing)).catch(() => reportError(ctx, status));
  }

  function renderSaved() {
    saved.replaceChildren(node('option', { value: '' }, t('Choose a saved drawing', 'Pilih gambar tersimpan')),
      ...[...drawings].map(([id, item]) => node('option', { value: id }, item.name)));
    saved.value = drawingId ?? '';
  }

  function drawSegment(stroke, from, to) {
    const erase = stroke.tool === 'eraser';
    context.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    context.strokeStyle = stroke.color;
    context.fillStyle = stroke.color;
    context.globalAlpha = stroke.tool === 'marker' ? 0.4 : 1;
    context.lineWidth = stroke.width * (0.55 + to[2] * 0.85);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    if (!from) {
      context.arc(to[0], to[1], context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(from[0], from[1]);
      context.lineTo(to[0], to[1]);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }

  function drawAll() {
    context.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    for (const stroke of strokes) stroke.points.forEach((point, index) => drawSegment(stroke, stroke.points[index - 1], point));
    undoButton.disabled = !strokes.length;
    redoButton.disabled = !redo.length;
  }

  function load(id) {
    const item = drawings.get(id);
    if (!item) return;
    finish();
    discardDraft();
    sheetVersion++;
    drawingId = id;
    name.value = item.name;
    strokes = structuredClone(item.strokes);
    points = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
    redo = [];
    changed = false;
    renderSaved();
    drawAll();
  }

  function undo() {
    finish();
    const stroke = strokes.pop();
    if (!stroke) return;
    points -= stroke.points.length;
    redo.push(stroke);
    markChanged();
    drawAll();
  }

  function restore() {
    const stroke = redo.pop();
    if (!stroke) return;
    points += stroke.points.length;
    strokes.push(stroke);
    markChanged();
    drawAll();
  }

  function finish() {
    if (current?.points.length) {
      strokes.push(current);
      markChanged();
      redo = [];
      undoButton.disabled = false;
      redoButton.disabled = true;
    }
    current = null;
    pointer = null;
  }

  function add(point) {
    if (!current || points >= pointLimit) return;
    const from = current.points.at(-1);
    current.points.push(point);
    points++;
    drawSegment(current, from, point);
  }

  function start(point, id) {
    if (current || points >= pointLimit || strokes.length >= 600) {
      status.textContent = t('This canvas has reached its stroke limit. Save a copy or undo a few strokes.', 'Kanvas ini mencapai batas goresan. Simpan salinan atau urungkan beberapa goresan.');
      return;
    }
    pointer = id;
    current = { tool: tool.value, width: size.valueAsNumber, color: color.value, points: [] };
    add(point);
  }

  const getPoint = (event) => {
    const rect = paper.getBoundingClientRect();
    return [Math.max(0, Math.min(DRAWING_WIDTH, (event.clientX - rect.left) * DRAWING_WIDTH / rect.width)),
      Math.max(0, Math.min(DRAWING_HEIGHT, (event.clientY - rect.top) * DRAWING_HEIGHT / rect.height)), event.pressure || 0.5];
  };

  async function save() {
    if (savingDrawing) return false;
    finish();
    if (!drawingId && drawings.size >= 30) {
      status.textContent = t('Your drawing drawer is full. Export and remove a drawing to make room.', 'Laci gambarmu penuh. Ekspor lalu hapus satu gambar untuk memberi ruang.');
      return false;
    }
    const id = drawingId ?? uid();
    const version = editVersion;
    const sheet = sheetVersion;
    const value = record({ name: name.value.trim() || t('Untitled drawing', 'Gambar tanpa judul'), strokes: structuredClone(strokes), updatedAt: timestamp() });
    clearTimeout(draftTimer);
    savingDrawing = true;
    try {
      await queueWrite(() => db.commit([
        { store: drawingStore, key: id, value },
        { store: drawingStore, key: workingDrawing, remove: true },
      ]));
      drawings.set(id, value);
      if (sheet !== sheetVersion) {
        renderSaved();
        return true;
      }
      drawingId = id;
      savedVersion = version;
      changed = editVersion !== version;
      if (changed) saveDraft();
      status.textContent = t('Drawing saved on this device.', 'Gambar tersimpan di perangkat ini.');
      renderSaved();
      return true;
    } catch {
      reportError(ctx, status);
      if (changed) saveDraft();
      return false;
    } finally {
      savingDrawing = false;
    }
  }

  async function exportDrawing() {
    finish();
    const output = node('canvas', { width: DRAWING_WIDTH, height: DRAWING_HEIGHT });
    const art = output.getContext('2d');
    art.fillStyle = '#fffcf4';
    art.fillRect(0, 0, output.width, output.height);
    art.drawImage(paper, 0, 0);
    try {
      download(await blobOf(output), `${name.value.trim() || 'drawing'}.png`);
    } catch {
      status.textContent = t('Image export failed.', 'Ekspor gambar gagal.');
    }
  }

  function clear() {
    confirmAction(ctx, t('Clear all strokes on this canvas?', 'Hapus semua goresan di kanvas ini?'), t('Clear canvas', 'Kosongkan kanvas'), () => {
      finish();
      strokes = [];
      redo = [];
      points = 0;
      markChanged();
      drawAll();
    });
  }

  paper.addEventListener('pointerdown', (event) => {
    if (pointer !== null || event.button !== 0) return;
    paper.setPointerCapture(event.pointerId);
    start(getPoint(event), event.pointerId);
  });
  paper.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    const moved = event.getCoalescedEvents?.() ?? [];
    for (const input of moved.length ? moved : [event]) add(getPoint(input));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    paper.addEventListener(type, (event) => { if (pointer === event.pointerId) finish(); });
  }
  paper.addEventListener('keydown', (event) => {
    const vector = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (vector) {
      event.preventDefault();
      keyboardPoint = [Math.max(0, Math.min(DRAWING_WIDTH, keyboardPoint[0] + vector[0] * 12)),
        Math.max(0, Math.min(DRAWING_HEIGHT, keyboardPoint[1] + vector[1] * 12)), 0.5];
      cursor.style.setProperty('--cursor-left', `${100 * keyboardPoint[0] / DRAWING_WIDTH}%`);
      cursor.style.setProperty('--cursor-top', `${100 * keyboardPoint[1] / DRAWING_HEIGHT}%`);
      if (pointer === 'keyboard') add(keyboardPoint);
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) start(keyboardPoint, 'keyboard');
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) restore();
      else undo();
    }
  });
  paper.addEventListener('keyup', (event) => {
    if (event.code === 'Space' && pointer === 'keyboard') finish();
  });
  paper.addEventListener('blur', () => { if (pointer === 'keyboard') finish(); });
  root.append(info(t('Drawing', 'Menggambar'), t('Your 1000 × 640 sheet stays this size when you export it.', 'Gambarmu tetap berukuran 1000 × 640 saat diekspor.')),
    row(field(t('Tool', 'Alat'), tool), field(t('Ink', 'Tinta'), color), field(t('Thickness', 'Ketebalan'), size), undoButton, redoButton),
    stage, row(field(t('Drawing title', 'Judul gambar'), name), action(t('Save drawing', 'Simpan gambar'), save, { class: 'local-primary' }),
      action(t('Export PNG', 'Ekspor PNG'), exportDrawing), action(t('Clear', 'Kosongkan'), clear)),
    row(field(t('Open drawing', 'Buka gambar'), saved), action(t('New sheet', 'Kertas baru'), () => {
      const reset = () => {
        finish();
        discardDraft();
        sheetVersion++;
        drawingId = undefined;
        strokes = [];
        redo = [];
        points = 0;
        changed = false;
        name.value = '';
        status.textContent = '';
        renderSaved();
        drawAll();
      };
      if (changed) confirmAction(ctx, t('Start fresh and discard this draft?', 'Mulai dari awal dan buang draf ini?'), t('New sheet', 'Kertas baru'), reset);
      else reset();
    }), action(t('Delete saved drawing', 'Hapus gambar tersimpan'), () => {
      if (!drawingId) {
        status.textContent = t('Open a saved drawing to delete it.', 'Buka gambar tersimpan untuk menghapusnya.');
        return;
      }
      const id = drawingId;
      confirmAction(ctx, t('Remove this saved drawing?', 'Hapus gambar tersimpan ini?'), t('Delete', 'Hapus'), async () => {
        try {
          await queueWrite(() => db.remove(drawingStore, id));
          drawings.delete(id);
          drawingId = undefined;
          markChanged();
          renderSaved();
        } catch {
          reportError(ctx, status);
        }
      });
    })), status);
  function suspend() {
    finish();
    return saveDraft();
  }
  renderSaved();
  drawAll();
  return { suspend, dispose: suspend };
}

const FRAME_WIDTH = 480;
const FRAME_HEIGHT = 360;
const filters = ['natural', 'warm', 'mono', 'rose'];

function captureFrame(source, filter, width, height, mirrored) {
  const canvas = node('canvas', { width: FRAME_WIDTH, height: FRAME_HEIGHT });
  const art = canvas.getContext('2d', { willReadFrequently: true });
  const ratio = Math.max(FRAME_WIDTH / width, FRAME_HEIGHT / height);
  const w = width * ratio;
  const h = height * ratio;
  if (mirrored) {
    art.translate(FRAME_WIDTH, 0);
    art.scale(-1, 1);
  }
  art.drawImage(source, (FRAME_WIDTH - w) / 2, (FRAME_HEIGHT - h) / 2, w, h);
  if (filter === 'natural') return canvas;
  const image = art.getImageData(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  for (let i = 0; i < image.data.length; i += 4) {
    const [r, g, b] = [image.data[i], image.data[i + 1], image.data[i + 2]];
    const light = r * 0.299 + g * 0.587 + b * 0.114;
    if (filter === 'mono') {
      image.data[i] = light;
      image.data[i + 1] = light;
      image.data[i + 2] = light;
    } else {
      image.data[i] = r * 0.9 + (filter === 'warm' ? 26 : 31);
      image.data[i + 1] = g * 0.9 + (filter === 'warm' ? 16 : 8);
      image.data[i + 2] = b * 0.88 + (filter === 'warm' ? 4 : 27);
    }
  }
  art.putImageData(image, 0, 0);
  return canvas;
}

export function mountPhotoBooth(ctx) {
  const { root, t, signal } = ctx;
  let stream;
  let generation = 0;
  let countdown;
  let waiting = false;
  let permission;
  let frameLimit = 3;
  let frames = [];
  let devices = [];
  let facing = 'user';
  const media = navigator.mediaDevices;
  const status = message();
  const camera = node('video', { autoplay: true, playsInline: true, muted: true, hidden: true, 'aria-label': t('Camera preview', 'Pratinjau kamera') });
  camera.muted = true;
  const primer = node('div', { class: 'local-booth-placeholder' }, hint(t('Enable your camera or choose an image.', 'Aktifkan kamera atau pilih gambar.')));
  const preview = node('div', { class: 'local-booth-preview' }, camera, primer);
  const film = node('div', { class: 'local-film' });
  const deviceMenu = choice([['', t('Default camera', 'Kamera bawaan')]], '', (event) => {
    if (stream) openCamera(event.target.value || undefined);
  });
  const devicesField = field(t('Camera', 'Kamera'), deviceMenu);
  devicesField.hidden = true;
  const count = choice([['0', t('Off', 'Mati')], ['3', t('3 seconds', '3 detik')], ['5', t('5 seconds', '5 detik')]], '0');
  const filter = choice(filters.map((name, idx) => [name, [t('Natural', 'Alami'), t('Warm', 'Hangat'), t('Mono', 'Hitam putih'), t('Rose', 'Merah muda')][idx]]), 'natural', () => {
    preview.dataset.filter = filter.value;
  });
  const cameraButton = action(t('Enable camera', 'Aktifkan kamera'), () => stream || waiting ? stopCamera() : openCamera());
  const capture = action(t('Take picture', 'Ambil foto'), startCapture, { class: 'local-primary', disabled: true });
  const cancel = action(t('Cancel countdown', 'Batalkan hitung mundur'), cancelCountdown, { hidden: true });
  const exportButton = action(t('Download strip', 'Unduh strip'), saveStrip, { disabled: true });

  function cancelCountdown() {
    clearInterval(countdown);
    countdown = undefined;
    cancel.hidden = true;
    status.textContent = '';
    updateControls();
  }

  function stopCamera() {
    generation++;
    permission?.removeEventListener('change', permissionChanged);
    permission = undefined;
    waiting = false;
    cancelCountdown();
    const previous = stream;
    stream = undefined;
    previous?.getTracks().forEach((track) => track.stop());
    camera.pause();
    camera.srcObject = null;
    camera.hidden = true;
    cameraButton.textContent = t('Enable camera', 'Aktifkan kamera');
    cameraButton.disabled = false;
    primer.hidden = false;
    devicesField.hidden = true;
    updateControls();
  }

  function updateControls() {
    capture.disabled = !stream || camera.readyState < 2 || Boolean(countdown) || frames.length >= frameLimit;
    exportButton.disabled = frames.length !== frameLimit;
  }

  function permissionChanged() {
    if (permission?.state !== 'denied') return;
    stopCamera();
    status.textContent = t('Camera access ended.', 'Akses kamera berakhir.');
  }

  async function openCamera(deviceId) {
    if (waiting) return;
    stopCamera();
    if (!media?.getUserMedia) {
      status.textContent = t('Camera access is unavailable. Choose an image instead.', 'Akses kamera tidak tersedia. Pilih gambar sebagai gantinya.');
      return;
    }
    const attempt = generation;
    waiting = true;
    cameraButton.textContent = t('Cancel camera request', 'Batalkan permintaan kamera');
    status.textContent = t('Waiting for camera access…', 'Menunggu akses kamera…');
    let opened;
    try {
      const option = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'user' } };
      opened = await media.getUserMedia({ audio: false, video: { ...option, width: { ideal: 960 }, height: { ideal: 720 } } });
      if (attempt !== generation || signal.aborted || document.hidden || (ctx.isActive && !ctx.isActive())) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = opened;
      navigator.permissions?.query({ name: 'camera' }).then((result) => {
        if (attempt !== generation) return;
        permission = result;
        permission.addEventListener('change', permissionChanged);
      }).catch(() => {});
      const videoTrack = opened.getVideoTracks()[0];
      facing = videoTrack?.getSettings()?.facingMode ?? 'user';
      videoTrack?.addEventListener('ended', () => {
        if (stream !== opened) return;
        stopCamera();
        status.textContent = t('Camera access ended.', 'Akses kamera berakhir.');
      }, { once: true });
      camera.dataset.mirrored = String(facing === 'user');
      camera.srcObject = opened;
      camera.hidden = false;
      primer.hidden = true;
      await camera.play();
      if (attempt !== generation) return;
      cameraButton.textContent = t('Turn off camera', 'Matikan kamera');
      status.textContent = '';
      updateControls();
      devices = (await media.enumerateDevices().catch(() => [])).filter((device) => device.kind === 'videoinput' && device.deviceId);
      if (attempt !== generation) return;
      if (devices.length > 1) {
        deviceMenu.replaceChildren(...devices.map((device, index) => node('option', { value: device.deviceId }, device.label || `${t('Camera', 'Kamera')} ${index + 1}`)));
        deviceMenu.value = videoTrack.getSettings().deviceId ?? '';
        devicesField.hidden = false;
      }
    } catch (error) {
      if (attempt !== generation) return;
      stopCamera();
      status.textContent = error.name === 'NotAllowedError' ? t('Camera access was declined. You can choose an image instead.', 'Akses kamera ditolak. Kamu masih bisa memilih gambar.')
        : t('Couldn’t open a camera. You can choose an image instead.', 'Kamera belum bisa dibuka. Kamu masih bisa memilih gambar.');
    } finally {
      if (attempt === generation) {
        waiting = false;
        cameraButton.disabled = false;
      }
    }
  }

  function addFrame(source, width, height, mirrored = false) {
    if (frames.length >= frameLimit || !width || !height) return;
    try {
      frames.push(captureFrame(source, filter.value, width, height, mirrored));
      render();
    } catch {
      status.textContent = t('The image could not be captured.', 'Gambar belum bisa diambil.');
    }
  }

  function snap() {
    cancelCountdown();
    if (stream && !document.hidden) addFrame(camera, camera.videoWidth, camera.videoHeight, facing === 'user');
  }

  function startCapture() {
    const seconds = Number(count.value);
    if (!seconds) {
      snap();
      return;
    }
    const deadline = Date.now() + seconds * 1000;
    status.textContent = String(seconds);
    cancel.hidden = false;
    countdown = setInterval(() => {
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      if (remaining <= 0) snap();
      else if (status.textContent !== String(remaining)) status.textContent = String(remaining);
    }, 100);
    updateControls();
  }

  async function importPhotos(files) {
    for (const file of files) {
      if (!imageTypes.includes(file.type) || file.size > 12 * 1024 * 1024) {
        status.textContent = t('Choose a supported image under 12 MB.', 'Pilih gambar yang didukung dengan ukuran di bawah 12 MB.');
        continue;
      }
      try {
        const image = await decodeImage(file);
        if (!signal.aborted) addFrame(image, image.naturalWidth, image.naturalHeight);
      } catch {
        status.textContent = t('That image couldn’t be opened.', 'Gambar tersebut belum bisa dibuka.');
      }
    }
  }

  async function saveStrip() {
    if (frames.length !== frameLimit) return;
    const margin = 24;
    const output = node('canvas', { width: FRAME_WIDTH + margin * 2, height: frameLimit * (FRAME_HEIGHT + margin) + margin * 2 });
    const art = output.getContext('2d');
    art.fillStyle = '#fcf5ee';
    art.fillRect(0, 0, output.width, output.height);
    frames.forEach((frame, index) => art.drawImage(frame, margin, margin + index * (FRAME_HEIGHT + margin)));
    art.fillStyle = '#6f4554';
    art.font = '16px serif';
    art.fillText('For Poem', margin, output.height - 15);
    try {
      download(await blobOf(output), 'for-poem-strip.png');
    } catch {
      status.textContent = t('Photo strip export failed.', 'Ekspor strip foto gagal.');
    }
  }

  function render() {
    film.replaceChildren(...Array.from({ length: frameLimit }, (_, index) => {
      const shot = frames[index];
      if (!shot) return node('div', { class: 'local-film-empty' }, String(index + 1));
      shot.setAttribute('aria-label', `${t('Photo', 'Foto')} ${index + 1}`);
      return node('div', { class: 'local-film-frame' }, shot, action(t('Remove', 'Hapus'), () => {
        frames.splice(index, 1);
        render();
      }, { 'aria-label': `${t('Remove photo', 'Hapus foto')} ${index + 1}` }));
    }));
    updateControls();
  }

  for (const type of ['loadeddata', 'canplay']) camera.addEventListener(type, updateControls);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); }, { signal });
  root.append(info(t('Photo Booth', 'Bilik Foto'), t('Make a strip from your camera or local images. Photos stay in this tab until you download them.', 'Buat strip dari kamera atau gambar lokal. Foto tetap di tab ini sampai kamu mengunduhnya.')),
    row(cameraButton, filePicker(ctx, { accept: imageTypes.join(','), multiple: true, onFiles: importPhotos, label: t('Choose local images', 'Pilih gambar lokal') }), devicesField),
    preview, row(field(t('Filter', 'Filter'), filter), field(t('Countdown', 'Hitung mundur'), count),
      field(t('Strip size', 'Ukuran strip'), choice([['3', t('3 photos', '3 foto')], ['4', t('4 photos', '4 foto')]], '3', (event) => {
        const value = Number(event.target.value);
        if (frames.length > value) {
          event.target.value = String(frameLimit);
          status.textContent = t('Remove a photo before switching to three frames.', 'Hapus satu foto sebelum beralih ke tiga bingkai.');
          return;
        }
        frameLimit = value;
        render();
      }))),
    row(capture, cancel, exportButton), status, film,
  );
  render();
  return { suspend: stopCamera, dispose: stopCamera };
}
