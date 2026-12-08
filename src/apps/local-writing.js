import { action, choice, confirmAction, dateLocale, downloadText, field, hint, info, message, node, record, reportError, row, timestamp, uid } from './local-ui.js';

const colors = ['rose', 'cream', 'moss', 'lilac'];
const moods = ['quiet', 'bright', 'tired', 'tender'];
const writesByDatabase = new WeakMap();
const selectionByDatabase = new WeakMap();

export async function mountWriting(ctx) {
  const { db, root, t } = ctx;
  const journal = ctx.id === 'journal';
  const store = journal ? 'privateJournal' : 'privateNotes';
  let selections = selectionByDatabase.get(db);
  if (!selections) {
    selections = new Map();
    selectionByDatabase.set(db, selections);
  }
  if (!selections.has(store)) selections.set(store, { id: undefined, focus: undefined });
  const selection = selections.get(store);
  if (!writesByDatabase.has(db)) writesByDatabase.set(db, new Map());
  const storeWrites = writesByDatabase.get(db);
  await storeWrites.get(store);
  const entries = new Map((await db.entries(store)).filter(([, item]) => item && typeof item === 'object'
    && (item.title === undefined || typeof item.title === 'string')
    && typeof (journal ? item.body : item.text) === 'string'));
  let selected = selection.id;
  let removed;
  let timer;
  const pending = new Map();
  let writes = Promise.resolve();
  const status = message();
  const listing = node('div', { class: 'local-list' });
  const sheet = node('div', { class: 'local-writing-sheet' });
  const search = node('input', { type: 'search', placeholder: t('Find a word…', 'Cari kata…') });
  const undo = action(t('Undo delete', 'Urungkan hapus'), async () => {
    if (!removed) return;
    const [id, saved] = removed;
    undo.disabled = true;
    try {
      await flush();
      const restored = db.set(store, id, saved);
      storeWrites.set(store, restored.catch(() => {}));
      await restored;
      entries.set(id, saved);
      removed = undefined;
      undo.hidden = true;
      open(id);
    } catch {
      reportError(ctx, status);
    } finally {
      undo.disabled = false;
    }
  }, { hidden: true });
  const bodyOf = (entry) => journal ? entry.body ?? '' : entry.text ?? '';
  const listTitle = (entry) => entry.title?.trim() || bodyOf(entry).trim().split('\n')[0]?.slice(0, 60) || t('Untitled', 'Tanpa judul');
  const dateOf = (entry) => {
    const value = new Date(entry.updatedAt || entry.date);
    return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString(dateLocale(ctx.locale), { month: 'short', day: 'numeric', year: 'numeric' });
  };

  function drawList() {
    const query = search.value.trim().toLocaleLowerCase(dateLocale(ctx.locale));
    const filtered = [...entries].filter(([, item]) => `${item.title ?? ''} ${bodyOf(item)}`.toLocaleLowerCase(dateLocale(ctx.locale)).includes(query));
    filtered.sort(([, first], [, second]) => Number(Boolean(second.pinned)) - Number(Boolean(first.pinned))
      || (journal ? String(second.updatedAt).localeCompare(String(first.updatedAt)) : (first.position ?? 0) - (second.position ?? 0)));
    listing.replaceChildren(...filtered.map(([id, item]) => action(listTitle(item), () => open(id), {
      class: 'local-list-item',
      'aria-pressed': String(selected === id),
      title: dateOf(item),
      'data-color': item.color || 'cream',
    })));
    if (!filtered.length) listing.append(hint(query ? t('No matches.', 'Tidak ada hasil.') : t('Nothing written yet.', 'Belum ada tulisan.')));
  }

  function flush() {
    clearTimeout(timer);
    if (!pending.size) return writes;
    const batch = [...pending];
    pending.clear();
    writes = writes.then(async () => {
      try {
        await db.commit(batch.map(([key, value]) => ({ store, key, value })));
        if (!pending.size) status.textContent = t('Saved on this device.', 'Tersimpan di perangkat ini.');
      } catch {
        for (const [id, draft] of batch) if (entries.get(id) === draft && !pending.has(id)) pending.set(id, draft);
        reportError(ctx, status);
      }
    });
    storeWrites.set(store, writes);
    return writes;
  }

  function update(id, part) {
    const item = record({ ...entries.get(id), ...part, updatedAt: timestamp() });
    entries.set(id, item);
    pending.set(id, item);
    status.textContent = t('Saving…', 'Menyimpan…');
    clearTimeout(timer);
    timer = setTimeout(flush, 350);
    drawList();
  }

  function open(id, focus = false) {
    if (selected !== id) selection.focus = undefined;
    selected = id;
    selection.id = id;
    drawList();
    sheet.replaceChildren();
    const item = entries.get(id);
    if (!item) {
      selected = undefined;
      selection.id = undefined;
      selection.focus = undefined;
      sheet.append(hint(journal ? t('Give today a page, whenever you feel like it.', 'Tulis tentang hari ini kapan pun kamu ingin.') : t('Leave a small thought here.', 'Simpan satu pikiran kecil di sini.')));
      return;
    }
    sheet.dataset.color = item.color || 'cream';
    const title = node('input', { value: item.title ?? '', maxlength: 120, oninput: () => update(id, { title: title.value }) });
    const body = node('textarea', { rows: 10, maxlength: 12_000, value: bodyOf(item), oninput: () => update(id, journal ? { body: body.value } : { text: body.value }) });
    const remove = () => confirmAction(ctx, t('Remove this entry?', 'Hapus tulisan ini?'), t('Delete', 'Hapus'), async () => {
      pending.delete(id);
      try {
        const deletion = writes.then(() => db.remove(store, id));
        storeWrites.set(store, deletion.catch(() => {}));
        await deletion;
        removed = [id, entries.get(id)];
        entries.delete(id);
        undo.hidden = journal;
        open();
      } catch {
        reportError(ctx, status);
      }
    });
    const controls = row(
      action(t('Save now', 'Simpan sekarang'), flush),
      action(t('Export text', 'Ekspor teks'), () => downloadText([title.value, body.value].filter(Boolean).join('\n\n'), journal ? 'journal.txt' : 'note.txt')),
      action(t('Delete', 'Hapus'), remove),
    );
    if (journal) {
      controls.prepend(field(t('Mood', 'Suasana hati'), choice(
        [['', t('No tag', 'Tanpa label')], ...moods.map((mood, index) => [mood, [t('Quiet', 'Tenang'), t('Bright', 'Ceria'), t('Tired', 'Lelah'), t('Tender', 'Hangat')][index]])],
        item.mood ?? '', (event) => update(id, { mood: event.target.value }),
      )));
    } else {
      controls.prepend(
        field(t('Paper color', 'Warna kertas'), choice(
          colors.map((color, index) => [color, [t('Rose', 'Merah muda'), t('Cream', 'Krem'), t('Moss', 'Hijau lumut'), t('Lilac', 'Lila')][index]]),
          item.color ?? 'cream', (event) => {
            sheet.dataset.color = event.target.value;
            update(id, { color: event.target.value });
          },
        )),
        action(item.pinned ? t('Unpin', 'Lepas sematan') : t('Pin', 'Sematkan'), () => {
          update(id, { pinned: !entries.get(id).pinned });
          open(id);
        }),
        ...[-1, 1].map((direction) => {
          const classmates = [...entries]
            .filter(([, entry]) => Boolean(entry.pinned) === Boolean(item.pinned))
            .sort(([, first], [, second]) => (first.position ?? 0) - (second.position ?? 0));
          const current = classmates.findIndex(([key]) => key === id);
          const neighbor = classmates[current + direction];
          const label = direction < 0 ? t('Move up', 'Geser ke atas') : t('Move down', 'Geser ke bawah');
          return action(label, () => {
            const position = entries.get(id).position ?? 0;
            update(id, { position: neighbor[1].position ?? 0 });
            update(neighbor[0], { position });
            open(id);
          }, { disabled: !neighbor });
        }),
      );
    }
    if (journal) {
      const time = new Date(item.date);
      if (!Number.isNaN(time.getTime())) sheet.append(node('time', { dateTime: time.toISOString(), class: 'local-hint' },
        time.toLocaleString(dateLocale(ctx.locale), { dateStyle: 'medium', timeStyle: 'short' })));
    }
    sheet.append(field(t('Title', 'Judul'), title), field(journal ? t('Entry', 'Tulisan') : t('Note', 'Catatan'), body), controls);
    if (focus) body.focus();
    else if (selection.focus?.id === id) {
      const savedFocus = selection.focus;
      const target = savedFocus.field === 'body' ? body
        : savedFocus.field === 'title' ? title
          : savedFocus.field === 'select' ? controls.querySelector('select')
            : undefined;
      selection.focus = undefined;
      target?.focus({ preventScroll: true });
      if (target && Number.isInteger(savedFocus.start) && typeof target.setSelectionRange === 'function') {
        target.setSelectionRange(savedFocus.start, savedFocus.end, savedFocus.direction);
      }
    }
  }

  function preserveEditorFocus() {
    const active = document.activeElement;
    if (!selected || !sheet.contains(active)) {
      selection.focus = undefined;
      return;
    }
    const field = active.tagName === 'TEXTAREA' ? 'body'
      : active.tagName === 'INPUT' ? 'title'
        : active.tagName === 'SELECT' ? 'select'
          : undefined;
    if (!field) {
      selection.focus = undefined;
      return;
    }
    selection.focus = {
      id: selected,
      field,
      start: Number.isInteger(active.selectionStart) ? active.selectionStart : undefined,
      end: Number.isInteger(active.selectionEnd) ? active.selectionEnd : undefined,
      direction: active.selectionDirection ?? undefined,
    };
  }

  function create() {
    if (entries.size >= 500) {
      status.textContent = t('This collection is full. Export or remove an entry to make room.', 'Koleksi ini penuh. Ekspor atau hapus satu tulisan untuk memberi ruang.');
      return;
    }
    const id = uid();
    const date = timestamp();
    const position = Math.max(0, ...[...entries.values()].map((item) => item.position ?? 0)) + 1;
    update(id, journal ? { title: '', body: '', mood: '', date } : { title: '', text: '', color: 'cream', pinned: false, position, createdAt: date });
    open(id, true);
  }

  search.addEventListener('input', drawList);
  root.append(
    info(journal ? t('Journal', 'Jurnal') : t('Notes', 'Catatan'), journal
      ? t('Entries stay in this browser. Anyone with access to this browser profile can read them.', 'Tulisan tersimpan di browser ini. Siapa pun yang bisa membuka profil browser ini dapat membacanya.')
      : t('Your notes stay in this browser.', 'Catatanmu tersimpan di browser ini.')),
    row(action(journal ? t('New entry', 'Tulis jurnal') : t('New note', 'Catatan baru'), create, { class: 'local-primary' }), undo, field(t('Search', 'Cari'), search)),
    node('div', { class: 'local-split' }, listing, sheet),
    status,
  );
  open(selection.id);
  return {
    suspend: flush,
    dispose() {
      preserveEditorFocus();
      return flush();
    },
  };
}
