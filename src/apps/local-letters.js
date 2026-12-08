import demo from '../../templates/PUBLIC_DEMO_CONTENT.json';
import { leaveRecipient, readPublicContent, readRecipientContent, redeemRecipient, renderContent } from '../services/content.js';
import { action, dateLocale, field, hint, info, message, node, record, reportError, row, timestamp } from './local-ui.js';

const PUBLIC_KEY = 'letter-index';
const STATE_STORE = 'lettersLocal';
function validLetter(item, visibility) {
  if (item?.visibility !== visibility || item.type !== 'letter' || typeof item.id !== 'string'
    || !/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(item.id) || !item.locales) return false;
  const translations = Object.entries(item.locales);
  return translations.length > 0 && translations.every(([language, locale]) =>
    ['en', 'id'].includes(language) && typeof locale?.title === 'string' && locale.title.length > 0 && locale.title.length <= 120
    && Array.isArray(locale.blocks) && locale.blocks.length > 0 && locale.blocks.length <= 24
    && locale.blocks.every((block) => {
      if (block?.type === 'text' || block?.type === 'paragraph') return typeof block.text === 'string' && block.text.length <= 6000;
      if (block?.type === 'link') return typeof block.url === 'string' && block.url.length <= 1024 && typeof block.label === 'string' && block.label.length <= 100;
      return ['illustration', 'melody'].includes(block?.type) && typeof block.id === 'string' && block.id.length <= 32;
    }));

}

async function readMailbox(read, visibility, signal) {
  const items = [];
  let csrf;
  for (let offset = 0; offset <= 70; offset += 10) {
    const result = await read({ signal, offset });
    if (!Array.isArray(result.items) || result.items.length > 10) throw new Error('Invalid mailbox page');
    for (const item of result.items) {
      if (item?.type !== 'letter') continue;
      if (!validLetter(item, visibility)) throw new Error('Invalid letter');
      items.push(item);
    }
    csrf = result.csrf ?? csrf;
    if (result.next === null || result.next === undefined) return { items, csrf };
    if (result.next !== offset + 10) throw new Error('Invalid mailbox index');
  }
  return { items, csrf };
}
const starter = [
  ...demo.content,
  {
    id: 'window-seat-demo', type: 'letter', visibility: 'public', revision: 1, credit: 'Mikael Kalesaran',
    locales: {
      en: { title: 'The window seat', blocks: [{ type: 'paragraph', text: 'I left the window seat open. The capybara was going to take it, but I think it fell asleep halfway there.' }] },
      id: { title: 'Tempat dekat jendela', blocks: [{ type: 'paragraph', text: 'Aku sisakan tempat dekat jendela. Tadinya mau diduduki kapibara, tapi sepertinya dia keburu tidur di tengah jalan.' }] },
    },
  },
];

export async function mountLetters(ctx) {
  const { root, db, t } = ctx;
  const cache = await db.get('publicContent', PUBLIC_KEY);
  let publicLetters = Array.isArray(cache?.items) ? cache.items.filter((item) => validLetter(item, 'public')) : [];
  let publicUpdated = typeof cache?.fetchedAt === 'string' ? cache.fetchedAt : '';
  const flags = new Map(await db.entries(STATE_STORE));
  let privateLetters = [];
  let csrf;
  let audience = 'public';
  let archive = false;
  let selected;
  let readerOpen = false;
  let readerAbort;
  const status = message();
  const inbox = node('div', { class: 'local-list local-envelope-list' });
  const reader = node('article', { class: 'local-stationery' });
  const controls = row();
  const footer = hint('');
  const credentialPanel = node('div');
  const archiveButton = action(t('Archive', 'Arsip'), () => {
    archive = !archive;
    selected = null;
    readerOpen = false;
    draw();
  });
  const publicTab = action(t('Public letters', 'Surat publik'), () => switchAudience('public'));
  const privateTab = action(t('Open private letters', 'Buka surat pribadi'), () => {
    switchAudience('recipient');
    refreshPrivate();
  });
  const locale = dateLocale(ctx.locale);

  function switchAudience(mode) {
    audience = mode;
    archive = false;
    selected = null;
    readerOpen = false;
    status.textContent = '';
    draw();
  }

  async function refreshPublic() {
    status.textContent = t('Looking for new letters…', 'Mencari surat baru…');
    refresh.disabled = true;
    try {
      const { items } = await readMailbox(readPublicContent, 'public', ctx.signal);
      const fetchedAt = timestamp();
      await db.set('publicContent', PUBLIC_KEY, record({ items, fetchedAt }));
      publicLetters = items;
      publicUpdated = fetchedAt;
      if (!items.some((item) => item.id === selected) && !starter.some((item) => item.id === selected)) selected = null;
      status.textContent = t('Public letters updated.', 'Surat publik sudah diperbarui.');
    } catch {
      status.textContent = t('Public letters couldn’t be refreshed. Showing the copies available on this device.', 'Surat publik belum bisa diperbarui. Menampilkan salinan yang tersedia di perangkat ini.');
    } finally {
      refresh.disabled = false;
      draw();
    }
  }

  async function refreshPrivate() {
    privateTab.disabled = true;
    status.textContent = t('Looking for private letters…', 'Mencari surat pribadi…');
    try {
      const result = await readMailbox(readRecipientContent, 'recipient', ctx.signal);
      csrf = result.csrf ?? csrf;
      privateLetters = result.items;
      status.textContent = privateLetters.length ? '' : t('No private letters are available yet.', 'Belum ada surat pribadi.');
    } catch (error) {
      privateLetters = [];
      const unauthorized = error.status === 401 || error.status === 403;
      if (unauthorized) csrf = undefined;
      status.textContent = unauthorized
        ? t('Enter a private invitation to open this mailbox.', 'Masukkan undangan pribadi untuk membuka kotak surat ini.')
        : t('The private mailbox is unavailable right now.', 'Kotak surat pribadi sedang tidak tersedia.');
    } finally {
      privateTab.disabled = false;
      draw();
    }
  }

  function activeLetters() {
    if (audience === 'public') {
      const list = new Map(starter.map((item) => [item.id, item]));
      for (const item of publicLetters) list.set(item.id, item);
      return [...list.values()].reverse();
    }
    const saved = [...flags.values()].map((entry) => entry?.saved).filter((item) => validLetter(item, 'recipient'));
    return [...new Map([...saved, ...privateLetters].map((item) => [item.id, item])).values()];
  }

  const keyOf = (item) => `${item.visibility}:${item.id}`;
  const titleOf = (item) => item.locales[ctx.locale]?.title ?? item.locales.en?.title ?? item.locales.id?.title ?? t('Letter', 'Surat');
  const updatedDate = (value) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  };

  async function setFlags(item, changes, updateReader = true) {
    const key = keyOf(item);
    const updated = record({ ...flags.get(key), ...changes });
    try {
      await db.set(STATE_STORE, key, updated);
      flags.set(key, updated);
      if (updateReader) draw();
      else {
        const selectedEnvelope = inbox.querySelector('[aria-pressed="true"] small');
        if (selectedEnvelope) selectedEnvelope.textContent = selectedEnvelope.textContent.replace(t('Unread', 'Belum dibaca'), t('Read', 'Dibaca'));
      }
      return true;
    } catch {
      reportError(ctx, status);
      return false;
    }
  }

  function draw() {
    publicTab.setAttribute('aria-pressed', String(audience === 'public'));
    privateTab.setAttribute('aria-pressed', String(audience === 'recipient'));
    refresh.hidden = audience === 'recipient';
    archiveButton.textContent = archive ? t('Inbox', 'Kotak masuk') : t('Archive', 'Arsip');
    const list = activeLetters().filter((item) => Boolean(flags.get(keyOf(item))?.archived) === archive);
    inbox.replaceChildren(...list.map((item) => {
      const local = flags.get(keyOf(item));
      const lang = Object.keys(item.locales).filter((key) => ['en', 'id'].includes(key)).map((key) => key.toUpperCase()).join(' / ');
      const envelope = action('', () => {
        selected = item.id;
        readerOpen = false;
        draw();
        reader.querySelector('button')?.focus();
      }, { class: 'local-list-item local-envelope', 'aria-pressed': String(item.id === selected) });
      envelope.append(node('strong', {}, titleOf(item)),
        node('small', {}, [local?.read ? t('Read', 'Dibaca') : t('Unread', 'Belum dibaca'), updatedDate(item.publishedAt), lang].filter(Boolean).join(' · ')));
      return envelope;
    }));
    if (!list.length) inbox.append(hint(archive ? t('No archived letters.', 'Belum ada surat di arsip.') : t('No letters in this mailbox.', 'Belum ada surat di kotak ini.')));
    footer.textContent = audience === 'public'
      ? publicUpdated ? `${t('Last checked', 'Terakhir diperiksa')} · ${updatedDate(publicUpdated)}` : t('Starter letters are available offline.', 'Surat pembuka tersedia saat luring.')
      : t('Read and archive status stay on this device.', 'Status baca dan arsip tersimpan di perangkat ini.');
    renderCredential();
    readerAbort?.abort();
    readerAbort = new AbortController();
    reader.replaceChildren();
    const item = list.find((value) => value.id === selected);
    if (!item) {
      reader.append(hint(t('Choose an envelope to read.', 'Pilih amplop untuk dibaca.')));
      return;
    }
    if (!readerOpen) {
      reader.append(node('div', { class: 'local-envelope-fold', 'aria-hidden': 'true' }), node('h3', {}, titleOf(item)),
        action(t('Unfold letter', 'Buka lipatan surat'), () => {
          readerOpen = true;
          draw();
          reader.querySelector('h2, h3')?.focus();
          setFlags(item, { read: true }, false);
        }, { class: 'local-primary' }));
      return;
    }
    const paper = node('div', { class: 'local-letter-paper' });
    renderContent(paper, item, ctx.locale, { signal: readerAbort.signal, audioService: ctx.audio });
    paper.querySelector('h2, h3')?.setAttribute('tabindex', '-1');
    if (item.credit) paper.append(node('p', { class: 'local-signature' }, item.credit));
    reader.append(paper, row(action(t('Fold letter', 'Lipat surat'), () => { readerOpen = false; draw(); }),
      action(archive ? t('Move to inbox', 'Pindahkan ke kotak masuk') : t('Archive letter', 'Arsipkan surat'), async () => {
        if (await setFlags(item, { archived: !archive })) selected = null;
      })));
    if (audience === 'recipient') {
      const saved = flags.get(keyOf(item))?.saved;
      reader.lastElementChild.append(action(saved ? t('Remove saved copy', 'Hapus salinan tersimpan') : t('Save a copy on this device', 'Simpan salinan di perangkat ini'),
        () => setFlags(item, { saved: saved ? null : item })));
    }
  }

  function renderCredential() {
    credentialPanel.hidden = audience !== 'recipient';
    if (credentialPanel.hidden) return;
    if (csrf) {
      credentialPanel.replaceChildren(action(t('Leave private mailbox', 'Keluar dari kotak surat pribadi'), async () => {
        try {
          await leaveRecipient(csrf, { signal: ctx.signal });
          csrf = undefined;
          privateLetters = [];
          switchAudience('public');
        } catch {
          status.textContent = t('Couldn’t sign out yet. Try again when connected.', 'Belum bisa keluar. Coba lagi saat terhubung.');
        }
      }));
      return;
    }
    const input = node('input', { type: 'password', required: true, maxlength: 256, autocomplete: 'off' });
    const submit = node('button', { type: 'submit' }, t('Redeem invitation', 'Gunakan undangan'));
    const form = node('form', { class: 'local-row' }, field(t('Private invitation', 'Undangan pribadi'), input), submit);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const invite = input.value.trim();
      input.value = '';
      submit.disabled = true;
      try {
        const result = await redeemRecipient(invite, { signal: ctx.signal });
        csrf = result.csrf;
        await refreshPrivate();
      } catch {
        status.textContent = t('This invitation could not be opened. Check it and try again.', 'Undangan ini belum bisa dibuka. Periksa kodenya lalu coba lagi.');
      } finally {
        submit.disabled = false;
      }
    });
    credentialPanel.replaceChildren(form);
  }

  const refresh = action(t('Check for letters', 'Periksa surat baru'), refreshPublic);
  controls.append(publicTab, privateTab, archiveButton, refresh);
  root.append(info(t('Letters', 'Surat'), t('Notes folded for when you feel like opening one.', 'Surat terlipat, siap dibuka kapan pun kamu mau.')),
    controls, credentialPanel, node('div', { class: 'local-split' }, inbox, reader), footer, status);
  draw();
  return {
    dispose() {
      privateLetters = [];
      csrf = undefined;
      readerAbort?.abort();
      reader.replaceChildren();
      credentialPanel.replaceChildren();
    },
  };
}
