import { queuePetWrite } from '../systems/pet-writes.js';
import { el } from '../core/dom.js';
import { capyArt, flowerMark, objectArt } from './art.js';
import { flowers, furniture, itemById, sandboxEnabled, wardrobe } from './catalog.js';
import { commitWithReward, displayError, isItemAvailable, unlockedItems } from './session.js';
import { createGarden, createRoom, editRoom, floors, gardenDecor, gardenLayouts, growth, normalizeOutfit, outfitChange, roomLayouts, slots, tendGarden, walls } from './shared-model.js';
import { board, control, heading, label, live, select, side, split, toolbar } from './util.js';

let sharedQueue = Promise.resolve();

function serializeEdit(operation) {
  const next = sharedQueue.then(operation, operation);
  sharedQueue = next.catch(() => {});
  return next;
}

function shell(ctx, className, view, refresh, tick) {
  const root = el('section', { className: `arc-game ${className}`, tabIndex: -1 });
  const local = el('div', { className: 'game-body' });
  const controller = new AbortController();
  const cleanup = { signal: controller.signal };
  let active = true;
  let paused = false;
  let muted = (ctx.getPrefs?.() ?? ctx.prefs)?.arcadeSound !== true;
  let stopNote;
  let timer;
  const pauseMessage = el('p', { className: 'game-paused', role: 'status', hidden: true },
    ctx.t('Paused. Continue when you’re ready.', 'Dijeda. Lanjutkan saat siap.'));
  const pauseButton = control(ctx, 'pause', ['Pause', 'Jeda'], () => {
    paused = !paused;
    pauseButton.textContent = paused ? ctx.t('Resume', 'Lanjutkan') : ctx.t('Pause', 'Jeda');
    pauseMessage.hidden = !paused;
    local.inert = paused;
    if (paused) halt();
    else { openTimer(); void wake().catch(() => displayError(ctx)); }
  });
  const sound = control(ctx, 'sound', '', async () => {
    muted = !muted;
    showSound();
    if (muted) stopNote?.();
    else await ctx.audio?.start();
    await ctx.savePrefs?.({ arcadeSound: !muted });
  });
  function showSound() {
    sound.textContent = muted ? ctx.t('Sound off', 'Suara mati') : ctx.t('Sound on', 'Suara aktif');
    sound.setAttribute('aria-pressed', String(!muted));
  }
  function play() {
    if (!active || paused || muted || controller.signal.aborted || ctx.signal.aborted) return;
    stopNote?.();
    stopNote = ctx.audio?.note(74, { duration: 0.16, volume: 0.16, timbre: 'wood' });
  }
  if (ctx.id === 'arcade') {
    const options = toolbar(pauseButton, sound);
    options.classList.add('game-system-controls');
    root.append(options, pauseMessage);
  }
  showSound();
  root.append(local);
  ctx.root.replaceChildren(root);
  const redraw = () => {
    if (controller.signal.aborted || ctx.signal.aborted) return;
    const key = local.contains(document.activeElement) ? document.activeElement.dataset.gameControl : null;
    const content = view(redraw, play);
    local.replaceChildren(...(Array.isArray(content) ? content : [content]));
    if (key) {
      const target = [...local.querySelectorAll('[data-game-control]')].find(node => node.dataset.gameControl === key && !node.disabled);
      (target ?? root).focus({ preventScroll: true });
    }
  };
  const wake = async () => {
    if (!active || paused || controller.signal.aborted) return;
    await refresh?.();
    redraw();
  };
  const openTimer = () => {
    if (tick && !timer && active && !paused && !document.hidden) timer = setInterval(() => tick(redraw), 500);
  };
  const halt = () => { clearInterval(timer); timer = undefined; stopNote?.(); stopNote = undefined; };
  document.addEventListener('visibilitychange', () => document.hidden ? halt() : openTimer(), cleanup);
  document.addEventListener('for-poem:catalog', () => { void wake().catch(() => displayError(ctx)); }, cleanup);
  const unsubscribe = ctx.db.subscribe?.(() => { void wake().catch(() => displayError(ctx)); });
  const dispose = () => { controller.abort(); halt(); unsubscribe?.(); };
  ctx.signal.addEventListener('abort', dispose, { once: true, ...cleanup });
  if (ctx.signal.aborted) dispose();
  else {
    redraw();
    openTimer();
  }
  return {
    suspend() { active = false; halt(); },
    resume() { if (controller.signal.aborted) return; active = true; void wake().catch(() => displayError(ctx)); openTimer(); },
    dispose
  };
}

export async function mountGarden(ctx) {
  let state = createGarden(await ctx.db.get('garden', 'main'));
  let cell = 0;
  let decorFrom = null;
  let chosenFlower = flowers[0].id;
  let chosenDecor = gardenDecor[0].id;
  let message = ['Choose a bed, then plant a seed.', 'Pilih petak, lalu tanam benih.'];
  let lastGrowth;
  const refresh = async () => { state = createGarden(await ctx.db.get('garden', 'main')); };
  function edit(action, payload, redraw, play) {
    void serializeEdit(async () => {
      const before = createGarden(await ctx.db.get('garden', 'main'));
      const after = tendGarden(before, action, { ...payload, now: Date.now() });
      if (after === before) return;
      state = after;
      if (action === 'harvest') message = ['A cutting for the vase.', 'Satu tangkai untuk vas.'];
      await commitWithReward(ctx, 'garden', [{ store: 'garden', key: 'main', value: after }], action === 'harvest');
      if (['plant', 'water', 'harvest'].includes(action)) play?.();
      redraw();
    }).catch(() => displayError(ctx));
  }
  function view(redraw, play) {
    const layout = gardenLayouts[state.layout];
    const cells = state.beds[state.layout];
    const selected = cells[cell];
    const amount = growth(selected, Date.now());
    const available = Object.keys(state.cuttings);
    const status = selected?.flower
      ? amount >= 1 ? ['Ready to cut', 'Siap dipanen'] : selected.watered ? ['Watered, still growing', 'Sudah disiram, masih tumbuh'] : ['Growing. Water it to help it along.', 'Sedang tumbuh. Siram agar lebih cepat.']
      : selected?.decor ? gardenDecor.find(item => item.id === selected.decor).label : ['Empty bed', 'Petak kosong'];
    return [
      toolbar(select(ctx, 'beds', ['Beds', 'Bedeng'], gardenLayouts.map((layout, index) => [index, layout.title]), state.layout, value => {
        cell = 0;
        decorFrom = null;
        edit('layout', { layout: Number(value) }, redraw);
      }), control(ctx, 'clear-beds', ['Clear current beds', 'Kosongkan bedeng ini'], () => {
        if (globalThis.confirm(ctx.t('Clear all plants and decorations from these beds?', 'Singkirkan semua tanaman dan hiasan dari bedeng ini?'))) {
          decorFrom = null;
          edit('clear-beds', {}, redraw);
        }
      }, { disabled: !Object.keys(cells).length })),
      split(
        board(ctx, { count: layout.count, columns: layout.columns, prefix: 'bed', label: ['Planting beds', 'Petak tanam'],
          className: 'garden-beds', cells(index, attrs) {
            const record = cells[index];
            const entry = itemById.get(record?.flower) ?? gardenDecor.find(item => item.id === record?.decor);
            const bloom = growth(record, Date.now());
            const text = `${index + 1}. ${entry ? label(ctx, entry.label) : ctx.t('Empty', 'Kosong')}`;
            const art = record?.flower ? (bloom >= 1 ? flowerMark(record.flower) : el('span', { className: 'garden-sprout' }, flowerMark(record.flower))) :
              record?.decor ? objectArt(record.decor, entry.ink) : el('span', { className: 'game-cell-index' }, String(index + 1));
            return control(ctx, `bed-${index}`, art, () => {
              cell = index;
              if (decorFrom !== null && !record) {
                edit('move', { cell, from: decorFrom }, redraw);
                decorFrom = null;
              }
              redraw();
            }, { ...attrs, 'aria-label': text, 'aria-pressed': String(cell === index) });
          } }),
        side(heading(ctx, [`Bed ${cell + 1}`, `Petak ${cell + 1}`]), el('p', {}, label(ctx, status)),
          selected?.flower ? toolbar(
            el('progress', { value: Math.floor(amount * 100), max: 100, 'aria-label': ctx.t('Growth', 'Pertumbuhan') }),
            control(ctx, 'water', ['Water', 'Siram'], () => edit('water', { cell }, redraw, play), { disabled: selected.watered || amount >= 1 }),
            control(ctx, 'harvest', ['Harvest', 'Panen'], () => edit('harvest', { cell }, redraw, play), { disabled: amount < 1 })
          ) : !selected ? toolbar(
            select(ctx, 'seed', ['Seeds', 'Benih'], flowers.map(item => [item.id, item.label]), chosenFlower, value => { chosenFlower = value; }),
            control(ctx, 'plant', ['Plant', 'Tanam'], () => edit('plant', { cell, flower: chosenFlower }, redraw, play)),
            select(ctx, 'decor-choice', ['Decor', 'Hiasan'], gardenDecor.map(item => [item.id, item.label]), chosenDecor, value => { chosenDecor = value; }),
            control(ctx, 'add-decor', ['Place decor', 'Taruh hiasan'], () => edit('decorate', { cell, decor: chosenDecor }, redraw))
          ) : control(ctx, 'move-decor', ['Move decor', 'Pindahkan hiasan'], () => {
            decorFrom = cell;
            message = ['Choose an empty bed for the decoration.', 'Pilih petak kosong untuk hiasan.'];
            redraw();
          }),
          selected ? control(ctx, 'remove', ['Clear bed', 'Kosongkan petak'], () => {
            if (globalThis.confirm(ctx.t('Clear this bed?', 'Kosongkan petak ini?'))) edit('remove', { cell }, redraw);
          }) : null)),
      el('section', { className: 'garden-vase' }, heading(ctx, ['Cut flowers', 'Bunga potong']),
        el('div', { className: 'garden-cuttings' }, state.arrangement.map(id => flowerMark(id))),
        available.length ? toolbar(available.map(id => control(ctx, `vase-${id}`, `${label(ctx, itemById.get(id).label)} · ${state.cuttings[id]}`, () => edit('arrange', { flower: id }, redraw)))) : el('p', {}, ctx.t('Harvest a bloom to make an arrangement.', 'Petik bunga untuk mulai merangkai.')),
        state.arrangement.length ? control(ctx, 'clear-vase', ['Empty vase', 'Kosongkan vas'], () => edit('clear-vase', {}, redraw)) : null),
      live(label(ctx, message))
    ];
  }
  return shell(ctx, 'game-garden', view, refresh, redraw => {
    const now = Date.now();
    const beds = state.beds[state.layout];
    const selected = Math.floor(100 * growth(beds[cell], now) / 5);
    const progressed = Object.values(beds).filter(record => growth(record, now) === 1).length;
    const next = `${selected}:${progressed}`;
    if (next !== lastGrowth) { lastGrowth = next; redraw(); }
  });
}

const slotTitles = {
  hat: ['Hats', 'Topi'], bow: ['Bows', 'Pita'], clothing: ['Clothes', 'Pakaian'], toy: ['Toys', 'Mainan']
};

export async function mountDress(ctx) {
  let unlocked = await unlockedItems(ctx.db);
  let current = normalizeOutfit((await ctx.db.get('pet', 'main'))?.outfitIds);
  let slot = slots[0];
  let preview = null;
  let saving=false;
  let message = ['Pick a piece to try it on.', 'Pilih sesuatu untuk dicoba.'];
  async function refresh() {
    unlocked = await unlockedItems(ctx.db);
    current = normalizeOutfit((await ctx.db.get('pet', 'main'))?.outfitIds);
  }
  function equip(redraw, play) {
    if (!preview||saving) return;
    saving=true;
    const selection = preview;
    void queuePetWrite(async () => {
      const pet = await ctx.db.get('pet', 'main') ?? {};
      const latest = await unlockedItems(ctx.db);
      const outfitIds = outfitChange(pet.outfitIds, selection.slot, selection.id, latest, sandboxEnabled(ctx));
      if (selection.id !== null && outfitIds[selection.slot] !== selection.id) return;
      await commitWithReward(ctx, 'dress-up', [{ store: 'pet', key: 'main', value: { ...pet, outfitIds } }], selection.id !== null);
      current = outfitIds;
      if(preview===selection){preview=null;message=['Outfit saved.', 'Penampilan disimpan.'];}
      document.dispatchEvent(new CustomEvent('for-poem:outfit', { detail: { outfitIds } }));
      play();
      redraw();
    }).catch(() => displayError(ctx)).finally(()=>{saving=false;redraw();});
  }
  function clearOutfit(redraw) {
    if (saving||!globalThis.confirm(ctx.t('Remove all pieces from the current outfit?', 'Lepas semua aksesori yang sedang dipakai?'))) return;
    saving=true;
    void queuePetWrite(async () => {
      const pet = await ctx.db.get('pet', 'main') ?? {};
      const outfitIds = {};
      await ctx.db.set('pet', 'main', { ...pet, outfitIds });
      current = outfitIds;
      preview = null;
      message = ['Outfit cleared.', 'Semua aksesori dilepas.'];
      document.dispatchEvent(new CustomEvent('for-poem:outfit', { detail: { outfitIds } }));
      redraw();
    }).catch(() => displayError(ctx)).finally(()=>{saving=false;redraw();});
  }
  function view(redraw, play) {
    const look = preview ? { ...current, [preview.slot]: preview.id } : current;
    const allowed = preview && (preview.id === null || isItemAvailable(ctx, itemById.get(preview.id), unlocked));
    return split(
      el('div', { className: 'wardrobe-preview' }, capyArt(look), live(label(ctx, message)),
        toolbar(control(ctx, 'equip', ['Wear it', 'Kenakan'], () => equip(redraw, play), { disabled: !allowed||saving }),
          control(ctx, 'discard', ['Cancel preview', 'Batal mencoba'], () => { preview = null; message = ['Preview cleared.', 'Pratinjau dibatalkan.']; redraw(); }, { disabled: !preview }),
          control(ctx, 'clear-outfit', ['Clear outfit', 'Lepas semua aksesori'], () => clearOutfit(redraw), { disabled: !Object.keys(current).length||saving }))),
      side(toolbar(slots.map(id => control(ctx, `slot-${id}`, slotTitles[id], () => { slot = id; redraw(); }, { 'aria-pressed': String(slot === id) }))),
        el('div', { className: 'wardrobe-items' },
          wardrobe.filter(item => item.category === slot).map(item => {
            const available = isItemAvailable(ctx, item, unlocked);
            return control(ctx, `wardrobe-${item.id}`, el('span', { className: 'wardrobe-swatch' }, capyArt({ [slot]: item.id }),
              el('span', {}, label(ctx, item.label)),
              available ? null : el('small', {}, ctx.t('Try on · unlock in Arcade', 'Coba · buka di Arkade'))), () => {
              preview = { id: item.id, slot };
              message = available ? item.label : ['Preview only. Earn this piece in Arcade.', 'Hanya pratinjau. Dapatkan aksesori ini di Arkade.'];
              redraw();
            }, { 'aria-pressed': String(look[slot] === item.id) });
          })),
        control(ctx, 'remove-item', ['Try without', 'Coba tanpa aksesori'], () => { preview = { id: null, slot }; message = ['Preview without this piece.', 'Coba tanpa aksesori ini.']; redraw(); }, { disabled: !look[slot] }))
    );
  }
  return shell(ctx, 'game-dress-up', view, refresh);
}

export async function mountRoom(ctx) {
  let state = createRoom(await ctx.db.get('room', 'main'));
  let unlocked = await unlockedItems(ctx.db);
  let cell = 0;
  let chosen = furniture[0].id;
  let moveFrom = null;
  let notice = ['Pick a square or drag a piece to arrange the room.', 'Pilih petak atau seret perabot untuk menata ruangan.'];
  async function refresh() {
    const undo = state.undo;
    state = createRoom(await ctx.db.get('room', 'main'));
    state.undo = undo;
    unlocked = await unlockedItems(ctx.db);
  }
  function edit(action, payload, redraw, play) {
    void serializeEdit(async () => {
      const current = createRoom(await ctx.db.get('room', 'main'));
      current.undo = state.undo;
      if (action === 'place' && !isItemAvailable(ctx, itemById.get(payload.item), await unlockedItems(ctx.db))) return;
      const next = editRoom(current, action, payload);
      if (next === current) {
        notice = ['Choose a free square first.', 'Pilih petak kosong terlebih dahulu.'];
        redraw();
        return;
      }
      state = next;
      const { undo, ...value } = next;
      void undo;
      const arranged = Object.keys(next.layouts[next.layout]).length >= 3;
      await commitWithReward(ctx, 'room', [{ store: 'room', key: 'main', value }], action === 'place' && arranged);
      notice = arranged ? ['A room worth staying in.', 'Ruangan yang nyaman untuk ditempati.'] : ['Room saved.', 'Ruangan disimpan.'];
      if (['place', 'move', 'rotate'].includes(action)) play?.();
      redraw();
    }).catch(() => displayError(ctx));
  }
  function view(redraw, play) {
    const layout = roomLayouts[state.layout];
    const cells = state.layouts[state.layout];
    const selected = cells[cell];
    const roomClass = `room-plan wall-${state.walls[state.layout]} floor-${state.floors[state.layout]}`;
    const grid = board(ctx, { count: layout.count, columns: layout.columns, prefix: 'room', label: ['Furniture grid', 'Petak perabot'],
      className: roomClass, cells(index, attrs) {
        const record = cells[index];
        return control(ctx, `room-${index}`, record ? el('span', { style: `transform:rotate(${record.rotation * 90}deg)` }, objectArt(record.id)) :
          el('span', { className: 'game-cell-index' }, String(index + 1)), () => {
          cell = index;
          if (moveFrom !== null) {
            edit('move', { from: moveFrom, cell }, redraw, play);
            moveFrom = null;
          }
          redraw();
        }, {
          ...attrs, 'aria-pressed': String(cell === index), draggable: record ? 'true' : null,
          'aria-label': `${index + 1}. ${record ? label(ctx, itemById.get(record.id).label) : ctx.t('Empty', 'Kosong')}`,
          ondragstart(event) { event.dataTransfer.setData('text/room-square', String(index)); },
          ondragover(event) { if (event.dataTransfer.types.includes('text/room-square')) event.preventDefault(); },
          ondrop(event) {
            const source = event.dataTransfer.getData('text/room-square');
            if (!source) return;
            event.preventDefault();
            cell = index;
            edit('move', { from: Number(source), cell }, redraw, play);
          }
        });
      } });
    return [
      toolbar(select(ctx, 'room-layout', ['Room', 'Ruangan'], roomLayouts.map((item, index) => [index, item.title]), state.layout, value => {
        cell = 0; moveFrom = null; edit('layout', { layout: Number(value) }, redraw);
      }), select(ctx, 'wall', ['Wallpaper', 'Kertas dinding'], walls, state.walls[state.layout], value => edit('wall', { item: value }, redraw)),
      select(ctx, 'floor', ['Floor', 'Lantai'], floors, state.floors[state.layout], value => edit('floor', { item: value }, redraw))),
      split(el('div', { className: 'room-frame' }, el('div', { className: `room-wall wall-${state.walls[state.layout]}` }), grid),
        side(heading(ctx, [`Square ${cell + 1}`, `Petak ${cell + 1}`]),
          select(ctx, 'furniture', ['Furniture', 'Perabot'], furniture.filter(item => isItemAvailable(ctx, item, unlocked)).map(item => [item.id, item.label]), chosen, value => { chosen = value; }),
          toolbar(
            control(ctx, 'place', ['Place', 'Taruh'], () => edit('place', { cell, item: chosen }, redraw, play), { disabled: Boolean(selected) }),
            control(ctx, 'rotate', ['Rotate', 'Putar'], () => edit('rotate', { cell }, redraw, play), { disabled: !selected }),
            control(ctx, 'move', ['Move', 'Pindahkan'], () => { moveFrom = cell; notice = ['Choose an empty square.', 'Pilih petak kosong.']; redraw(); }, { disabled: !selected }),
            control(ctx, 'remove', ['Remove', 'Singkirkan'], () => edit('remove', { cell }, redraw), { disabled: !selected })),
          toolbar(control(ctx, 'undo', ['Undo', 'Urung'], () => edit('undo', {}, redraw), { disabled: !state.undo }),
            control(ctx, 'reset', ['Clear room', 'Kosongkan ruangan'], () => {
              if (globalThis.confirm(ctx.t('Clear the furniture from this room?', 'Kosongkan perabot dari ruangan ini?'))) edit('reset', {}, redraw);
            })), live(label(ctx, notice))))
    ];
  }
  return shell(ctx, 'game-room', view, refresh);
}
