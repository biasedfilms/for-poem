import { adventure } from './adventure.js';
import { cafe } from './cafe.js';
import { fishing } from './fishing.js';
import { flowerShop } from './flowers.js';
import { jigsaw } from './jigsaw.js';
import { merge } from './merge.js';
import { post } from './post.js';
import { rhythm } from './rhythm.js';
import { runner } from './runner.js';
import { gameDefinition } from './session.js';
import { mountDress, mountGarden, mountRoom } from './shared.js';
import { springs } from './springs.js';

const dress = gameDefinition({
  id: 'dress-up', titleKey: ['Dress-up', 'Ganti Baju'], blurb: ['Try on something from the wardrobe.', 'Coba sesuatu dari lemari pakaian.'], scene: 2,
  instructions: ['Choose a slot, try on an item, then wear it or cancel the preview. The companion uses the same wardrobe.', 'Pilih jenis aksesori, coba, lalu kenakan atau batalkan. Kapibaramu memakai lemari yang sama.'],
  mount: mountDress
});
const garden = gameDefinition({
  id: 'garden', titleKey: ['Gardening', 'Berkebun'], blurb: ['Raise flowers and fill a vase.', 'Tanam bunga dan isi vas.'], scene: 3,
  instructions: ['Pick a bed and plant a seed. Water, harvest, and take the cuttings to the vase. The Garden app shares these beds.', 'Pilih petak dan tanam benih. Siram, panen, lalu masukkan bunga potong ke vas. Aplikasi Kebun memakai petak yang sama.'],
  mount: mountGarden
});
const room = gameDefinition({
  id: 'room', titleKey: ['Room Decorating', 'Menata Ruangan'], blurb: ['Move furniture and change the walls.', 'Pindahkan perabot dan ganti dinding.'], scene: 2,
  instructions: ['Pick a square and place furniture, or move a piece from another square. Furnishings are shared with the companion room.', 'Pilih petak untuk menaruh perabot, atau pindahkan perabot dari petak lain. Perabot juga tampil di ruang kapibara.'],
  mount: mountRoom
});

export const games = Object.freeze([
  fishing, dress, cafe, garden, rhythm, runner, adventure, merge, room, jigsaw, post, springs, flowerShop
]);
export const definitions = Object.freeze(games.filter(game => game.init));
