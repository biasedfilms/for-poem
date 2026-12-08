const catalog = [];

function register(category, rows) {
  return Object.freeze(rows.map(([id, en, indonesian, ink, unlock], order) => {
    const item = Object.freeze({
      id, category, label: [en, indonesian], art: id, ink, anchor: category,
      order, starter: !unlock, unlock, version: 1, license: 'For Poem original vector artwork'
    });
    catalog.push(item);
    return item;
  }));
}

export const hats = register('hat', [
  ['cap-paper','Paper crown','Mahkota kertas','#e6b668'],
  ['cap-berry','Berry beret','Baret beri','#b65871'],
  ['cap-sage','Sage bucket hat','Topi bucket sage','#86a183'],
  ['cap-pond','Pond keeper’s hat','Topi penjaga kolam','#578d91','fishing'],
  ['cap-adventure','Trail cap','Topi penjelajah','#ae8659','adventure']
]);
export const bows = register('bow', [
  ['bow-linen','Linen ribbon','Pita linen','#dfb390'],
  ['bow-plum','Plum ribbon','Pita plum','#8f678f'],
  ['bow-pink','Blush ribbon','Pita merah muda','#dc8ca3'],
  ['bow-garden','Garden bow','Pita kebun','#78a17f','garden'],
  ['bow-flowers','Petal bow','Pita kelopak','#c46f9b','flower-shop']
]);
export const clothing = register('clothing', [
  ['coat-apron','Linen apron','Celemek linen','#e7cc9e'],
  ['coat-cardigan','Sunday cardigan','Kardigan Minggu','#b88c9d'],
  ['coat-rain','Raincoat','Jas hujan','#d8a951'],
  ['coat-cafe','Café apron','Celemek kafe','#84997b','cafe'],
  ['coat-post','Post satchel','Tas pos','#b07858','post-office']
]);
export const toys = register('toy', [
  ['toy-pear','Felt pear','Pir flanel','#9aa968'],
  ['toy-pillow','Moon cushion','Bantal bulan','#e8c77a'],
  ['toy-kite','Paper kite','Layang-layang kertas','#ca8796'],
  ['toy-runner','Trail biscuit','Biskuit lintasan','#cc925a','runner'],
  ['toy-bubbles','Bubble wand','Tongkat gelembung','#70a2a9','hot-springs']
]);

export const furniture = register('furniture', [
  ['low-table','Low table','Meja rendah','#bd8b69'],
  ['lamp','Reading lamp','Lampu baca','#e5b66a'],
  ['loveseat','Loveseat','Sofa dua dudukan','#c58fa6'],
  ['armchair','Armchair','Kursi berlengan','#a9aa81'],
  ['desk','Writing desk','Meja tulis','#ae8063'],
  ['shelf','Bookshelf','Rak buku','#a77965'],
  ['rug','Woven rug','Karpet tenun','#b78388'],
  ['stool','Round stool','Bangku bulat','#c19c72'],
  ['fern','Potted fern','Pakis dalam pot','#789374'],
  ['vase','Stoneware vase','Vas keramik','#a98d8a'],
  ['chest','Keepsake chest','Peti kenangan','#a76d61'],
  ['bed','Daybed','Ranjang panjang','#b69ba8'],
  ['screen','Folding screen','Sekat lipat','#ad9973'],
  ['gramophone','Gramophone','Gramofon','#a86e56'],
  ['basket','Willow basket','Keranjang anyaman','#a67d55'],
  ['clock','Mantel clock','Jam meja','#a57d62'],
  ['print-pond','Pond print','Cetak gambar kolam','#72a39b','jigsaw'],
  ['fruit-bowl','Fruit bowl','Mangkuk buah','#bc7789','merge'],
  ['music-stand','Music stand','Stand partitur','#8c7da6','rhythm'],
  ['mirror','Oval mirror','Cermin oval','#b48977','dress-up'],
  ['cushion','Star cushion','Bantal bintang','#d09864','room']
]);

export const flowers = register('flower', [
  ['cosmos','Cosmos','Kenikir','#b9627f'],
  ['poppy','Poppy','Poppy','#c85d56'],
  ['daisy','Daisy','Daisy','#deb85e'],
  ['aster','Aster','Aster','#9580b1'],
  ['iris','Iris','Iris','#697eb4'],
  ['tulip','Tulip','Tulip','#b55c82'],
  ['violet','Violet','Violet','#75659c'],
  ['marigold','Marigold','Marigold','#d99b47']
]);

export const wardrobe = Object.freeze([...hats, ...bows, ...clothing, ...toys]);
export const catalogItems = Object.freeze([...catalog]);
export const itemById = new Map(catalogItems.map(item => [item.id, item]));
export const rewardByGame = new Map(catalogItems.filter(item => item.unlock).map(item => [item.unlock, item]));
export const sandboxEnabled = ctx => (ctx.getPrefs?.() ?? ctx.prefs)?.gameUnlockAll === true;

export function available(item, unlocked, sandbox = false) {
  return item && (item.starter || sandbox || unlocked.includes(item.id));
}
