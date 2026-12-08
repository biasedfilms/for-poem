import { renderContent } from '../src/services/content.js';
import { contentAssets, publishableLocales, safeExternalLink } from '../src/services/content-format.js';
import { requestJSON } from '../src/services/http.js';

const $ = (id) => document.getElementById(id);
const locales = ['en', 'id'];
const blockTypes = {
  paragraph: ['Paragraph', 'Paragraf'], text: ['Short text', 'Teks singkat'], illustration: ['Illustration', 'Ilustrasi'],
  melody: ['Melody', 'Melodi'], link: ['External link', 'Tautan luar'],
};
const stateNames = { draft: ['Draft', 'Draf'], published: ['Published', 'Terbit'], withdrawn: ['Withdrawn', 'Ditarik'] };
const actionNames = {
  created: ['Created', 'Dibuat'], saved: ['Saved', 'Disimpan'], published: ['Published', 'Diterbitkan'],
  rollback: ['Restored', 'Dipulihkan'], imported: ['Imported', 'Diimpor'],
};
const errorNames = {
  unavailable: ['Studio needs an internet connection and a configured service.', 'Studio memerlukan koneksi internet dan layanan yang sudah diatur.'],
  credentials_denied: ['That password did not match.', 'Kata sandinya tidak cocok.'],
  rate_limited: ['Too many requests. Wait before trying again.', 'Terlalu banyak permintaan. Tunggu sebelum mencoba lagi.'],
  sign_in_required: ['Your session ended. Export any unsaved writing before leaving this page.', 'Sesimu berakhir. Ekspor tulisan yang belum tersimpan sebelum meninggalkan halaman.'],
  revision_conflict: ['A newer revision exists. Export your working copy before reloading.', 'Ada revisi yang lebih baru. Ekspor salinan yang sedang dikerjakan sebelum memuat ulang.'],
  invalid_input: ['Check titles, content blocks and links.', 'Periksa judul, blok konten, dan tautan.'],
  history_limit: ['This draft reached the revision limit. Export it and start a new draft to continue.', 'Draf mencapai batas revisi. Ekspor draf ini dan mulai draf baru untuk melanjutkan.'],
  content_limit: ['Studio reached the draft limit.', 'Studio mencapai batas draf.'],
  payload_too_large: ['That draft or file is too large.', 'Draf atau berkasnya terlalu besar.'],
  already_sent: ['This publication already has a notification attempt.', 'Notifikasi untuk publikasi ini sudah pernah dicoba.'],
};
let language = 'en';
let csrf;
let current;
let list = [];
let revisions = [];
let draft;
let historicalPreview;
let pending;
let savingSoon;
let localVersion = 0;
let savedVersion = 0;
let busy = false;
let pushAvailable = false;
let previewAbort;
const say = (...text) => text[language === 'id' ? 1 : 0];

function node(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(text, callback) {
  const element = node('button', text);
  element.type = 'button';
  element.addEventListener('click', callback);
  return element;
}

function labeled(text, element) {
  const label = node('label');
  label.append(node('span', text), element);
  return label;
}

function selector(values, currentValue) {
  const select = node('select');
  for (const [value, text] of values) {
    const option = node('option', text);
    option.value = value;
    select.append(option);
  }
  select.value = currentValue;
  return select;
}

function message(text, auth = false) {
  $(auth ? 'auth-status' : 'studio-status').textContent = text;
}

function showError(error, auth = false) {
  const copy = errorNames[error?.code] ?? errorNames.unavailable;
  message(say(...copy), auth);
}

const call = (path, options = {}) => requestJSON(`/api/studio${path}`, { csrf, ...options });
const bodyOf = (type) => ({ type, ...(type === 'link' ? { label: '', url: '' }
  : type === 'melody' ? { id: contentAssets.melodies[0] }
    : type === 'illustration' ? { id: contentAssets.illustrations[0] }
      : { text: '' }) });
const newDraft = () => ({ type: 'letter', visibility: 'recipient', locales: {} });

function draftPayload() {
  const result = { type: draft.type, visibility: draft.visibility, locales: {} };
  for (const locale of locales) {
    const entry = draft.locales[locale];
    if (!entry.title.trim() && entry.blocks.every((block) => !block.text?.trim() && !block.label?.trim() && !block.url?.trim() && !block.id)) continue;
    if (!entry.title.trim() || !entry.blocks.length) return null;
    if (entry.blocks.some((block) => (block.type === 'link' ? !block.label?.trim() || !safeExternalLink(block.url.trim()) : 'text' in block && !block.text.trim()))) return null;
    if (entry.blocks.reduce((length, block) => length + (block.text?.length ?? 0), 0) > 12000) return null;
    result.locales[locale] = entry;
  }
  return Object.keys(result.locales).length ? result : null;
}

function titleOf(item) {
  return publishableLocales(item.draft, language)?.title ?? say('Untitled', 'Tanpa judul');
}

function drawList() {
  const filter = $('filter').value;
  const term = $('search').value.trim().toLocaleLowerCase(language);
  const items = list.filter((item) => {
    const text = [...Object.values(item.draft.locales).map((entry) => entry.title), say(item.draft.type === 'letter' ? 'Letter' : 'Surprise', item.draft.type === 'letter' ? 'Surat' : 'Kejutan')].join(' ').toLocaleLowerCase(language);
    return (!filter || filter === item.state) && (!term || text.includes(term));
  });
  const rows = items.map((item) => {
    const row = node('li');
    const control = button(titleOf(item), () => run(() => selectItem(item.id)));
    control.setAttribute('aria-current', String(current?.id === item.id));
    control.append(node('span', say(...stateNames[item.state])));
    row.append(control);
    return row;
  });
  $('items').replaceChildren(...rows);
  const last = list.reduce((time, item) => item.publishedAt && item.publishedAt > time ? item.publishedAt : time, '');
  $('publish-status').textContent = last ? say('Last active publication on ', 'Publikasi aktif terakhir pada ') + new Date(last).toLocaleDateString(language) : say('No active publications.', 'Belum ada publikasi aktif.');
}

function drawControls() {
  $('editor').hidden = !draft;
  $('nothing-selected').hidden = Boolean(draft);
  if (!draft) return;
  $('withdraw').hidden = current?.state !== 'published';
  $('send-notification').hidden = !pushAvailable || current?.state !== 'published';
  $('publish').disabled = busy || !draftPayload();
  $('save').disabled = busy || !draftPayload();
  $('visibility-note').textContent = draft.visibility === 'public'
    ? say('Anyone can read a public letter once it is published.', 'Siapa pun bisa membaca surat publik setelah diterbitkan.')
    : say('A valid recipient session is required to read this letter.', 'Surat ini hanya bisa dibaca dengan sesi penerima yang masih berlaku.');
}

function drawPreview() {
  const output = $('reader');
  previewAbort?.abort();
  previewAbort = new AbortController();
  output.dataset.width = $('preview-width').value;
  output.replaceChildren();
  const previewLocale = $('preview-locale').value;
  const material = historicalPreview?.payload ?? draftPayload();
  const messageNode = $('preview-status');
  if (!material) {
    messageNode.textContent = say('Complete a title and at least one block in either language.', 'Lengkapi judul dan setidaknya satu blok dalam salah satu bahasa.');
    return;
  }
  const fallback = !material.locales[previewLocale];
  const version = historicalPreview?.version;
  messageNode.textContent = [
    version ? `${say('Revision', 'Revisi')} ${version}` : say('Current draft', 'Draf saat ini'),
    fallback ? say('Showing the available translation.', 'Menampilkan terjemahan yang tersedia.') : '',
  ].filter(Boolean).join(' · ');
  renderContent(output, material, previewLocale, { signal: previewAbort.signal });
}

function editableLabel(caption, value, max, update, area = false) {
  const control = node(area ? 'textarea' : 'input');
  control.value = value;
  control.maxLength = max;
  if (area) control.rows = 4;
  control.addEventListener('input', () => {
    update(control.value);
    changed();
  });
  return labeled(caption, control);
}

function drawLocale(locale) {
  const fields = $(`locale-${locale}`).querySelector('.locale-fields');
  const entry = draft.locales[locale];
  const title = editableLabel(say('Title', 'Judul'), entry.title, 120, (value) => { entry.title = value; });
  const blocks = node('div');
  blocks.className = 'blocks';
  for (const [index, block] of entry.blocks.entries()) {
    const type = selector(Object.entries(blockTypes).map(([key, text]) => [key, say(...text)]), block.type);
    type.addEventListener('change', () => {
      entry.blocks[index] = bodyOf(type.value);
      drawLocale(locale);
      changed();
    });
    const row = node('div');
    row.className = 'block';
    row.append(labeled(say('Block type', 'Jenis blok'), type));
    if ('text' in block) row.append(editableLabel(say('Text', 'Teks'), block.text, 6000, (value) => { block.text = value; }, true));
    if (block.type === 'link') row.append(
      editableLabel(say('Link label', 'Label tautan'), block.label, 100, (value) => { block.label = value; }),
      editableLabel(say('HTTPS address', 'Alamat HTTPS'), block.url, 1024, (value) => { block.url = value; }),
    );
    if (block.type === 'melody' || block.type === 'illustration') {
      row.append(node('span', block.type === 'melody' ? say('Music Box melody', 'Melodi Kotak Musik') : say('Music Box flower', 'Bunga Kotak Musik')));
    }
    const controls = node('div');
    controls.className = 'actions';
    const move = button(say('Move up', 'Pindah ke atas'), () => {
      entry.blocks.splice(index, 1);
      entry.blocks.splice(index - 1, 0, block);
      drawLocale(locale);
      changed();
    });
    move.disabled = index === 0;
    controls.append(move, button(say('Remove block', 'Hapus blok'), () => {
      entry.blocks.splice(index, 1);
      drawLocale(locale);
      changed();
    }));
    row.append(controls);
    blocks.append(row);
  }
  const add = button(say('Add block', 'Tambah blok'), () => {
    entry.blocks.push(bodyOf('paragraph'));
    drawLocale(locale);
    changed();
    fields.querySelector('.block:last-child select')?.focus();
  });
  add.disabled = entry.blocks.length >= 24;
  fields.replaceChildren(title, blocks, add);
}

function drawHistory() {
  const entries = revisions.map((revision) => {
    const row = node('li', `${say('Revision', 'Revisi')} ${revision.version} · ${say(...actionNames[revision.action])} · ${new Date(revision.createdAt).toLocaleString(language)}`);
    const controls = node('div');
    controls.className = 'actions';
    controls.append(button(say('Preview', 'Pratinjau'), () => run(async () => {
      historicalPreview = await call(`/content/${current.id}/revisions/${revision.version}`);
      drawPreview();
      $('preview-heading').scrollIntoView({ block: 'nearest' });
    })));
    if (revision.publishable !== false) controls.append(button(say('Restore and publish', 'Pulihkan dan terbitkan'), () => run(async () => {
      const confirmed = confirm(revision.visibility === 'public'
        ? say('Publish this earlier revision publicly? Anyone can read it.', 'Terbitkan revisi lama ini untuk publik? Siapa pun bisa membacanya.')
        : say('Publish this earlier revision for the recipient?', 'Terbitkan revisi lama ini untuk penerima?'));
      if (!confirmed) return;
      await saveDraft();
      const updated = await call(`/content/${current.id}/rollback`, { method: 'POST', revision: current.version, body: { revision: revision.version, confirmVisibility: revision.visibility } });
      await reloadAfterChange(updated, say('Earlier revision published.', 'Revisi lama diterbitkan.'));
    })));
    row.append(controls);
    return row;
  });
  $('revisions').replaceChildren(...entries);
}

function editItem(item) {
  current = item;
  draft = item ? structuredClone(item.draft) : undefined;
  historicalPreview = undefined;
  localVersion = 0;
  savedVersion = 0;
  if (draft) {
    for (const key of locales) draft.locales[key] ??= { title: '', blocks: [] };
    $('type').value = draft.type;
    $('visibility').value = draft.visibility;
    locales.forEach(drawLocale);
    drawPreview();
    drawHistory();
  }
  drawControls();
  drawList();
}

function changed() {
  localVersion++;
  historicalPreview = undefined;
  clearTimeout(savingSoon);
  drawControls();
  drawPreview();
  if (!draftPayload()) {
    message(say('Unsaved changes. Complete the draft or export a working copy.', 'Perubahan belum tersimpan. Lengkapi draf atau ekspor salinan yang sedang dikerjakan.'));
    return;
  }
  message(say('Unsaved changes', 'Perubahan belum tersimpan'));
  savingSoon = setTimeout(() => saveDraft().catch(showError), 950);
}

async function saveDraft() {
  clearTimeout(savingSoon);
  if (pending) await pending;
  if (!draft || localVersion === savedVersion) return;
  const payload = draftPayload();
  if (!payload) throw { code: 'invalid_input' };
  const queuedVersion = localVersion;
  const revision = current.version;
  const id = current.id;
  message(say('Saving…', 'Menyimpan…'));
  pending = call(`/content/${id}`, { method: 'PATCH', revision, body: payload });
  try {
    current = await pending;
    savedVersion = queuedVersion;
    list = list.map((item) => item.id === current.id ? current : item);
    revisions = [{ action: 'saved', createdAt: current.updatedAt, version: current.version, visibility: current.draft.visibility }, ...revisions];
    drawList();
    drawHistory();
    message(localVersion === savedVersion ? say('Draft saved.', 'Draf tersimpan.') : say('Unsaved changes', 'Perubahan belum tersimpan'));
  } finally {
    pending = undefined;
  }
}

async function selectItem(id) {
  if (current?.id === id) return;
  await saveDraft();
  const [item, history] = await Promise.all([call(`/content/${id}`), call(`/content/${id}/revisions`)]);
  revisions = history.revisions;
  editItem(item);
  $('editor-title').tabIndex = -1;
  $('editor-title').focus();
  message('');
}

async function refreshList() {
  ({ items: list } = await call('/content'));
  drawList();
}

async function reloadAfterChange(updated, feedback) {
  await refreshList();
  revisions = updated?.id ? (await call(`/content/${updated.id}/revisions`)).revisions : [];
  editItem(updated?.id ? updated : undefined);
  message(feedback);
}

async function openStudio(session) {
  csrf = session.csrf;
  await refreshList();
  $('workspace').hidden = false;
  $('logout').hidden = false;
  $('sign-in').hidden = true;
  $('password').value = '';
  try {
    pushAvailable = (await requestJSON('/api/push/config')).available;
  } catch {
    pushAvailable = false;
  }
}

function hideInvite() {
  $('invite').value = '';
  $('invite-result').hidden = true;
}

function run(callback) {
  if (busy) return Promise.resolve();
  busy = true;
  drawControls();
  return Promise.resolve().then(callback).catch(showError).finally(() => {
    busy = false;
    drawControls();
  });
}

$('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const control = event.submitter;
  control.disabled = true;
  try {
    const password = $('password').value;
    $('password').value = '';
    await openStudio(await call('/login', { method: 'POST', body: { password } }));
    $('create').focus();
    message('', true);
  } catch (error) {
    showError(error, true);
  } finally {
    control.disabled = false;
  }
});

$('logout').addEventListener('click', () => run(async () => {
  await saveDraft();
  await call('/logout', { method: 'POST', body: {} });
  csrf = undefined;
  list = [];
  revisions = [];
  editItem(undefined);
  hideInvite();
  $('workspace').hidden = true;
  $('logout').hidden = true;
  $('sign-in').hidden = false;
  $('password').focus();
}));
$('language').addEventListener('change', () => {
  language = $('language').value;
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-en][data-id]')) element.textContent = element.dataset[language];
  message(localVersion !== savedVersion ? say('Unsaved changes', 'Perubahan belum tersimpan') : '');
  message('', true);
  drawList();
  drawControls();
  if (draft) {
    locales.forEach(drawLocale);
    drawPreview();
    drawHistory();
  }
});
$('search').addEventListener('input', drawList);
$('filter').addEventListener('change', drawList);
$('preview-locale').addEventListener('change', drawPreview);
$('preview-width').addEventListener('change', drawPreview);
$('preview-draft').addEventListener('click', () => {
  historicalPreview = undefined;
  drawPreview();
  $('preview-heading').scrollIntoView({ block: 'nearest' });
});
$('type').addEventListener('change', () => { draft.type = $('type').value; changed(); });
$('visibility').addEventListener('change', () => { draft.visibility = $('visibility').value; changed(); });
$('draft-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run(saveDraft);
});
$('create').addEventListener('click', () => run(async () => {
  await saveDraft();
  const created = await call('/content', { method: 'POST', body: newDraft() });
  await reloadAfterChange(created, say('New draft created.', 'Draf baru dibuat.'));
  $('locale-en').querySelector('input')?.select();
}));
$('publish').addEventListener('click', () => run(async () => {
  const visibility = draft.visibility;
  const confirmed = confirm(visibility === 'public'
    ? say('Publish this version publicly? Anyone can read or copy it.', 'Terbitkan versi ini untuk publik? Siapa pun bisa membaca atau menyalinnya.')
    : say('Publish this version for the recipient?', 'Terbitkan versi ini untuk penerima?'));
  if (!confirmed) return;
  await saveDraft();
  const updated = await call(`/content/${current.id}/publish`, { method: 'POST', revision: current.version, body: { confirmVisibility: visibility } });
  await reloadAfterChange(updated, say('Published.', 'Diterbitkan.'));
}));
$('withdraw').addEventListener('click', () => run(async () => {
  if (!confirm(say('Withdraw this publication from future reads? Saved copies may still exist.', 'Tarik publikasi ini agar tidak bisa dibaca lagi? Salinan yang sudah disimpan mungkin masih ada.'))) return;
  await saveDraft();
  const updated = await call(`/content/${current.id}/withdraw`, { method: 'POST', revision: current.version, body: { confirm: true } });
  await reloadAfterChange(updated, say('Publication withdrawn.', 'Publikasi ditarik.'));
}));
$('discard').addEventListener('click', () => run(async () => {
  if (!confirm(say('Discard this draft and its unsaved changes?', 'Buang draf ini beserta perubahan yang belum tersimpan?'))) return;
  clearTimeout(savingSoon);
  if (pending) await pending;
  const updated = await call(`/content/${current.id}/discard`, { method: 'POST', revision: current.version, body: { confirm: true } });
  await reloadAfterChange(updated, say('Draft discarded.', 'Draf dibuang.'));
}));
$('invite-button').addEventListener('click', () => run(async () => {
  const result = await call('/invites', { method: 'POST', body: {} });
  $('invite').value = result.invite;
  $('invite-result').hidden = false;
  $('invite').select();
  message(say('One-time code created.', 'Kode sekali pakai dibuat.'));
}));
$('copy-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('invite').value);
    message(say('Code copied.', 'Kode disalin.'));
  } catch {
    $('invite').select();
    message(say('Select and copy the code from this field.', 'Pilih dan salin kode dari kolom ini.'));
  }
});
$('hide-invite').addEventListener('click', () => {
  hideInvite();
  $('invite-button').focus();
});
$('revoke').addEventListener('click', () => run(async () => {
  if (!confirm(say('Revoke unused codes and all current recipient sessions?', 'Cabut kode yang belum dipakai dan semua sesi penerima?'))) return;
  await call('/invites/revoke', { method: 'POST', body: { confirm: true } });
  hideInvite();
  message(say('Recipient access revoked.', 'Akses penerima dicabut.'));
}));
$('send-notification').addEventListener('click', () => run(async () => {
  if (!confirm(say('Send a generic alert for the current publication to eligible subscribers?', 'Kirim pemberitahuan umum tentang publikasi ini ke pelanggan yang memenuhi syarat?'))) return;
  await call('/push/send', { method: 'POST', body: { id: current.id, revision: current.publishedRevision, confirm: true } });
  message(say('Notification delivery attempted.', 'Pengiriman pemberitahuan sudah dicoba.'));
}));
$('export').addEventListener('click', () => run(async () => {
  const writing = structuredClone(draft);
  const history = [];
  let complete = true;
  try {
    for (const entry of revisions) history.push(await call(`/content/${current.id}/revisions/${entry.version}`));
  } catch {
    complete = false;
  }
  const data = { format: 'for-poem-studio', version: 1, drafts: [draftPayload() ?? writing], revisions: history };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = node('a');
  link.href = url;
  link.download = 'for-poem-studio-draft.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  message(complete ? say('Draft and history downloaded.', 'Draf dan riwayat diunduh.') : say('Working copy downloaded. Some saved revisions could not be fetched.', 'Salinan yang sedang dikerjakan diunduh. Sebagian revisi tersimpan belum bisa diambil.'));
}));
$('import-file').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  run(async () => {
    if (file.size > 8 * 1024 * 1024) throw { code: 'payload_too_large' };
    let source;
    try {
      source = JSON.parse(await file.text());
    } catch {
      throw { code: 'invalid_input' };
    }
    if (source?.format !== 'for-poem-studio' || source.version !== 1 || !Array.isArray(source.drafts)) throw { code: 'invalid_input' };
    await call('/import', { method: 'POST', body: { drafts: source.drafts } });
    await refreshList();
    message(say('Drafts imported.', 'Draf diimpor.'));
  });
});
globalThis.addEventListener('beforeunload', (event) => {
  if (localVersion !== savedVersion) event.preventDefault();
});

call('/session').then(openStudio).catch((error) => {
  if (error?.status !== 401) showError(error, true);
});
