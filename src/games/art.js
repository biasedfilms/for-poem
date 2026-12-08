import { itemById } from './catalog.js';

const ns = 'http://www.w3.org/2000/svg';
const stroke = '#593f39';

export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(key, value);
  node.append(...children.flat(Infinity).filter(Boolean));
  return node;
}

export const path = (d, fill, ink = stroke, width = 1.5) => svg('path', { d, fill, stroke: ink, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
export const oval = (cx, cy, rx, ry, fill, ink = 'none') => svg('ellipse', { cx, cy, rx, ry, fill, stroke: ink, 'stroke-width': 1.4 });
export const rect = (x, y, width, height, fill, rx = 0, ink = 'none') => svg('rect', { x, y, width, height, fill, rx, stroke: ink, 'stroke-width': 1.4 });
export const circle = (x, y, r, fill, ink) => oval(x, y, r, r, fill, ink);
export const illustration = (viewBox, ...children) => svg('svg', { viewBox, 'aria-hidden': 'true', focusable: 'false' }, children);

export function flowerMark(id, size = 64) {
  const ink = itemById.get(id)?.ink ?? '#c38092';
  const petals = { poppy: 4, cosmos: 8, iris: 3, violet: 5, aster: 12, daisy: 11, marigold: 10 }[id] ?? 5;
  const head = id === 'tulip'
    ? path('M16 29Q12 21 17 12L24 18L31 10L39 17L46 12Q51 33 32 38Q22 38 16 29Z', ink)
    : svg('g', { transform: 'translate(32 24)' },
      Array.from({ length: petals }, (_, index) => svg('ellipse', {
        cx: 0, cy: id === 'daisy' || id === 'aster' ? -11 : -10, rx: petals > 8 ? 4 : 6.5, ry: 10,
        transform: `rotate(${index * 360 / petals})`, fill: ink, stroke, 'stroke-width': 0.65
      })),
      circle(0, 0, petals > 8 ? 7.5 : 5, '#e9bd6d', stroke));
  const flower = illustration('0 0 64 72',
    path('M31 64Q39 50 32 29', 'none', '#58734d', 2.6),
    path('M34 56Q18 53 16 43Q31 43 34 56ZM34 51Q51 48 50 39Q37 40 34 51Z', '#849a70', '#58734d', 1.2),
    head);
  flower.setAttribute('width', size);
  flower.setAttribute('height', size);
  return flower;
}

// All wardrobe pieces share the same body, head and floor coordinate system.
export function outfitLayer(outfitIds = {}, slot) {
  const ink = key => {
    const item = itemById.get(outfitIds?.[key]);
    return item?.category === key ? item.ink : undefined;
  };
  const outfit = svg('g', {class:'capy-outfit'});
  if ((!slot || slot === 'clothing') && ink('clothing')) {
    const id=outfitIds.clothing;
    const color=ink('clothing');
    if(id==='coat-post') outfit.append(path('M58 48L94 71L91 76L55 54Z',color),rect(78,61,23,17,color,3,stroke),path('M79 64Q89 73 100 64M89 69V73','none',stroke,1));
    else {
      const shape=id==='coat-rain'?'M58 43Q79 42 96 54Q105 63 104 77Q82 85 55 77L49 66Z':'M58 47Q77 43 94 55Q100 62 102 73Q83 82 54 76L50 65Z';
      outfit.append(path(shape,color,stroke,1.65),path('M61 53Q76 49 92 57','none','#fff3dd',1.25));
      if(id==='coat-cardigan') outfit.append(path('M61 51L65 74M71 55L73 72','none','#f8e5df',1.3),circle(67,59,1.4,stroke),circle(69,66,1.4,stroke));
      else outfit.append(path('M76 63L92 62L91 71Q84 74 77 71Z','none','#fff0d6',1.3));
    }
  }
  if ((!slot || slot === 'bow') && ink('bow')) outfit.append(path('M53 63Q42 54 41 64Q42 70 53 67Q64 74 67 65Q66 56 53 63Z',ink('bow')),circle(53,65,3.1,'#fff0ce',stroke));
  if ((!slot || slot === 'hat') && ink('hat')) {
    const shape={
      'cap-paper':'M22 29L19 14L28 18L34 10L41 17L49 10L56 16L62 12L58 30Z',
      'cap-berry':'M20 28Q15 18 27 13Q49 5 61 19Q65 28 54 30Z',
      'cap-sage':'M17 29L23 24L26 13Q41 8 55 13L59 24L66 29Q45 35 17 29Z',
      'cap-pond':'M15 29L23 23L29 12Q43 7 55 13L60 23L68 29Q43 35 15 29Z',
      'cap-adventure':'M22 28Q20 13 39 12Q54 12 58 26L68 29Q61 34 42 29Z'
    }[outfitIds.hat];
    if(shape){
      const hat=svg('g',{transform:'translate(7 -4) scale(.86)'},path(shape,ink('hat'),stroke,1.7),path('M25 26Q41 24 56 27','none','#fff0ce',1.1));
      if(outfitIds.hat==='cap-berry')hat.append(path('M39 13Q38 7 45 8','none','#63805b',2));
      outfit.append(hat);
    }
  }
  if ((!slot || slot === 'toy') && ink('toy')) {
    const form={ 'toy-pear':'M9 2Q19 6 19 14Q18 21 8 20Q0 19 0 14Q1 9 9 2Z', 'toy-pillow':'M16 2Q6 3 9 12Q13 20 21 14Q18 23 9 22Q-3 19 0 11Q2 1 16 2Z', 'toy-kite':'M8 0L19 10L9 20L0 10Z', 'toy-runner':'M5 5Q-1 9 3 15Q7 22 16 19Q24 15 18 8Q13-1 5 5Z', 'toy-bubbles':'M9 14A7 7 0 1 1 10 14L15 24L12 25Z' }[outfitIds.toy];
    const detail={ 'toy-pear':'M9 3L12 0', 'toy-pillow':'M5 9Q2 15 7 18', 'toy-kite':'M8 0L9 20L3 25L6 29M0 10L19 10', 'toy-runner':'M8 8L8 10M14 11L14 13M7 15L7 17', 'toy-bubbles':'M13 8A4 4 0 1 1 5 8A4 4 0 1 1 13 8' }[outfitIds.toy];
    if(form)outfit.append(svg('g',{transform:'translate(100 77) scale(.65)'},svg('g',{class:'capy-toy'},path(form,ink('toy')),path(detail,'none',stroke,1))));
  }
  return outfit;
}

// Relaxed Classic: low, rounded capybara with a broad blunt muzzle and compact paws.
// The shared coordinate system stays stable for existing clothing and animation.
export function capyArt(outfitIds = {}, attributes = {}) {
  const fur='#e2a875', shade='#c78b60', cocoa='#987052', line='#684630';
  const seated=['sit','eat','bath'].includes(attributes['data-character-pose']);
  const headOffset=seated?'translate(7 -6)':undefined;
  const scene=illustration('0 0 120 104',
    svg('ellipse',{cx:61,cy:92,rx:47,ry:3.5,fill:'#80634f',opacity:.17}),
    svg('g',{class:'capy-far-feet'},
      path('M43 77Q53 78 58 83L56 89Q52 93 41 91L36 90Q34 87 39 85Z',shade,line,1.45),
      path('M91 77Q101 78 103 85L107 88Q108 91 101 92H89Q85 90 88 86Z',shade,line,1.45)),
    // Broad barrel-shaped body, no tail, with a relaxed low centre of gravity.
    path(seated?'M49 36Q60 27 73 36Q89 44 100 63Q111 83 99 89Q87 94 72 90L48 90Q34 88 32 76Q32 64 42 51Z':'M42 41Q54 30 68 32Q84 31 96 41Q109 49 112 66Q115 81 104 87Q98 91 82 90L50 89Q34 87 29 76Q24 63 34 51Z',fur,line,1.65),
    path(seated?'M86 45Q97 55 102 69Q108 83 98 88Q92 91 79 89Q97 81 95 68Q93 54 86 45Z':'M97 44Q110 53 111 67Q114 79 103 86Q96 90 81 88Q102 82 102 67Q102 56 97 44Z',shade,'none'),
    path(seated?'M71 38Q82 43 86 49M88 54L91 57':'M63 37Q78 34 89 40M69 41L74 39M92 48L96 50','none','#edbb8d',1.2),
    svg('g',{transform:seated?'translate(10 7) scale(.83 .95)':undefined},outfitLayer(outfitIds,'clothing')),
    svg('g',{class:'capy-near-paw'},
      path('M39 65Q41 74 35 82L27 86Q23 89 28 91Q34 94 45 91Q51 90 51 85L53 76',fur,line,1.5),
      path('M34 83Q40 86 48 85L51 85Q51 91 44 92H29Q23 90 27 86Z',cocoa,line,1.05),
      path('M30 88L28 91M35 88L33 92M40 88L39 92','none',line,.95)),
    svg('g',{class:'capy-near-foot'},
      path('M92 63Q79 64 77 75Q75 83 85 87L78 89Q74 92 81 94H98Q103 92 101 87L98 82',fur,line,1.5),
      path('M85 86Q91 88 99 86L101 90Q101 94 96 94H81Q74 92 78 89Z',cocoa,line,1.05),
      path('M82 91L80 93M87 91L85 94M92 91L90 94','none',line,.95)),
    svg('g',{transform:headOffset},svg('g',{class:'capy-head'},
      path('M35 26Q30 20 35 16Q40 12 45 19L46 23',shade,line,1.45),
      // A capybara's head is a tall blunt block, not a projecting canine snout.
      path('M61 27Q67 33 66 43L64 51Q60 60 54 65Q49 70 38 68L26 67Q15 67 9 59Q5 53 6 43Q6 35 12 29Q21 21 36 22Q49 19 57 23Z',fur,'none'),
      path('M54 65Q49 70 38 68L26 67Q15 67 9 59Q5 53 6 43Q6 35 12 29Q21 21 36 22Q49 19 57 23Q64 26 66 34','none',line,1.65),
      // Small rounded ears and high-set eyes stay recognizable at icon sizes.
      svg('g',{class:'capy-ear'},
        path('M54 29Q51 22 55 18Q60 13 66 17Q71 21 67 27L63 30',fur,line,1.55),
        path('M57 25Q56 20 60 19Q64 17 65 21Q65 24 61 26L61 23Z',shade,line,.85)),
      path('M8 39Q13 32 22 33Q30 34 33 42Q36 53 30 60Q25 65 17 63Q8 61 6 51Q5 44 8 39Z',cocoa,line,1.15),
      path('M11 38Q15 36 20 37','none','#cfa17d',1.45),
      oval(13,43,1.65,1.1,line),
      path('M14 46Q12 53 15 58Q19 62 23 58Q27 61 31 57','none',line,1.15),
      svg('g',{class:'capy-eye'},path('M42 35Q46 38 50 35','none',line,1.75)),
      oval(48,43,4.2,2.3,'#d99476'),
      path('M31 25L35 24M52 49L54 47','none','#edbb8d',1.1),
      svg('g',{transform:seated?'translate(0 4)':undefined},outfitLayer(outfitIds,'hat')))),
    svg('g',{transform:headOffset},outfitLayer(outfitIds,'bow')),
    outfitLayer(outfitIds,'toy'));
  for(const [key,value] of Object.entries(attributes))scene.setAttribute(key,value);
  return scene;
}

export function capySticker() {
  const arch='M17 69A43 43 0 0 1 103 69';
  const cloud='M5 79Q2 71 11 68Q10 59 21 59Q30 56 35 65Q45 62 49 71Q54 81 43 85H13Q5 85 5 79Z';
  return illustration('0 0 120 104',
    path(arch,'none','#fffaf0',19),path(arch,'none','#ae8fc5',15),
    path('M21 69A39 39 0 0 1 99 69','none','#a8d7e2',7),
    path('M26 69A34 34 0 0 1 94 69','none','#eda7b9',5),
    path('M31 69A29 29 0 0 1 89 69','none','#f6d28a',4),
    svg('g',{transform:'translate(17 20) scale(.74)'},capyArt({}, {width:120,height:104})),
    svg('g',{transform:'translate(0 15) scale(.78)'},path(cloud,'#f1f8fa','#fffaf0',6),path(cloud,'#f1f8fa','#7c9da8',1.4),path('M22 75Q29 82 34 74','none','#a8c6cf',1.4)),
    svg('g',{transform:'translate(75 16) scale(.8)'},path(cloud,'#f1f8fa','#fffaf0',6),path(cloud,'#f1f8fa','#7c9da8',1.4),path('M22 75Q29 82 34 74','none','#a8c6cf',1.4)));
}

export function fishArt(ink = '#c18b70', pattern = 0) {
  return illustration('0 0 64 48', path('M46 25L59 12L56 26L59 36L45 30', ink), path('M7 26Q17 9 33 13Q47 15 51 26Q42 36 24 36Q13 34 7 26Z', ink),
    path('M23 15L32 8L39 15M25 35L33 41L39 35', ink),
    circle(16, 24, 2.4, stroke),
    [0, 1, 2].map(index => pattern % 2 ? circle(28 + index * 5, 19 + index % 2 * 6, 1.8, '#f3d3a2') : path(`M${27 + index * 5} 19q6 7 0 12`, 'none', '#f3d3a2', 1.4)));
}

export function objectArt(id, fallback) {
  const ink = itemById.get(id)?.ink ?? fallback ?? '#bd987e';
  let image;
  if (['fern', 'vase'].includes(id)) {
    image = [path('M22 31H43L40 53H25Z', ink), path('M32 32Q35 17 31 8M32 29Q26 17 15 19Q19 28 32 29ZM33 26Q37 13 48 12Q46 24 33 26Z', '#809570', '#52674c')];
  } else if (['lamp', 'garden-lantern', 'lantern'].includes(id)) {
    image = [path('M32 30V51M25 51H40', 'none'), path('M17 31L23 15H40L47 31Z', ink), path('M23 27H42', 'none', '#ffe4a3')];
  } else if (['loveseat', 'armchair', 'bed', 'cushion'].includes(id)) {
    image = [rect(12, 42, 41, 9, '#8b614c', 3, stroke), rect(17, 18, 31, 24, ink, 8, stroke), rect(8, 29, 13, 17, ink, 5, stroke), rect(43, 29, 13, 17, ink, 5, stroke), rect(21, 35, 22, 10, ink, 4, stroke)];
  } else if (['low-table', 'desk', 'stool'].includes(id)) {
    image = [path('M18 34L15 51M46 34L49 51', 'none', stroke, 3.5), rect(11, 24, 42, 12, ink, 5, stroke), path('M16 33H47', 'none', '#f3cead')];
  } else if (['shelf', 'screen'].includes(id)) {
    image = [rect(13, 11, 39, 44, ink, 3, stroke), path('M16 27H49M16 42H49M28 13V52M39 13V52', 'none', '#f7ded0')];
  } else if (['mirror', 'print-pond', 'clock'].includes(id)) {
    image = [oval(32, 30, 18, 21, ink, stroke), oval(32, 30, 14, 17, '#cae2d8', stroke), path(id === 'clock' ? 'M32 21V31L38 36' : 'M23 34L29 21M31 38L39 21', 'none', '#fdf7ec', 2)];
  } else if (['basket', 'gravel', 'garden-stone', 'fruit-bowl', 'water-dish', 'oranges'].includes(id)) {
    image = [oval(32, 33, 22, 9, ink, stroke), path('M11 34Q18 55 32 53Q48 53 54 34Q35 47 11 34Z', ink)];
    if (['fruit-bowl', 'oranges'].includes(id)) image.push(circle(24, 29, 7, '#df9e50', stroke), circle(37, 27, 8, '#e8a952', stroke));
  } else if (id === 'duck') {
    image = [oval(34, 38, 21, 12, '#d8bd77', stroke), circle(43, 24, 11, '#e7ca84', stroke),
      path('M51 23L62 26L51 30Z', '#cb8a57'), circle(46, 22, 2, stroke), path('M19 40Q27 47 37 39', 'none')];
  } else if (id === 'petals') {
    image = [path('M28 30Q9 12 21 15Q42 19 28 30Z', '#d295a3'),
      path('M34 41Q41 19 53 26Q54 41 34 41Z', '#bf8296'), path('M21 48Q9 32 26 34Q36 37 21 48Z', '#e2a8ad')];
  } else if (id === 'scoop') {
    image = [oval(22, 37, 15, 12, '#bf9b78', stroke), path('M25 31L50 11Q56 7 58 13Q59 16 53 19L31 38Z', '#bd956c'),
      oval(21, 36, 9, 6, '#e2c393', stroke)];
  } else if (['towels', 'rug', 'mat', 'robe'].includes(id)) {
    image = [path('M14 22L45 17L53 43L22 49Z', ink), path('M18 26L47 22M21 43L51 38', 'none', '#fff1dd', 2)];
  } else if (id === 'gramophone' || id === 'music-stand') {
    image = [path('M26 39V49M16 50H47M36 41L17 23L15 14L47 18L47 34Z', ink), oval(18, 20, 10, 7, '#e2b77e', stroke)];
  } else {
    image = [rect(10, 25, 44, 24, ink, 5, stroke), rect(10, 24, 44, 8, ink, 3, stroke), path('M29 35H35', 'none')];
  }
  return illustration('0 0 64 64', image);
}

export const scenes = [
  { title: ['Paper boats', 'Perahu kertas'], sky: '#edc9bf', land: '#92a48b', water: '#82afb0', ink: '#884c58', kind: 'pond' },
  { title: ['A late café', 'Kafe sore'], sky: '#f2c9a5', land: '#c3a384', water: '#ac8177', ink: '#815545', kind: 'cafe' },
  { title: ['Violet windows', 'Jendela ungu'], sky: '#c8bed9', land: '#8f8daa', water: '#8183ac', ink: '#69516f', kind: 'room' },
  { title: ['The orchard trail', 'Jalan kebun buah'], sky: '#ecd3a8', land: '#a6ae7d', water: '#789477', ink: '#735d45', kind: 'trail' },
  { title: ['Letters at dusk', 'Surat kala senja'], sky: '#e5b5ac', land: '#ad8f88', water: '#8d8ba0', ink: '#975969', kind: 'post' },
  { title: ['Steam and citrus', 'Uap dan jeruk'], sky: '#c9d9c5', land: '#a0af98', water: '#80aba5', ink: '#526b64', kind: 'spring' }
];

export function scenicArt(index, viewBox = '0 0 480 320') {
  const scene = scenes[index] ?? scenes[0];
  const { sky, land, water, ink } = scene;
  const mountain = path('M0 146Q70 70 139 138Q210 68 292 131Q387 68 480 133V248H0Z', land, 'none');
  const grounds = path('M0 198Q91 144 195 190T480 178V320H0Z', water, 'none');
  const sun = circle(116 + (index * 48) % 300, 66 + index % 3 * 6, 28, '#fff0cc');
  const lines = Array.from({ length: 10 }, (_, position) => {
    const x = 12 + (position * 133) % 405;
    const y = 216 + (position * 19) % 90;
    return path(`M${x} ${y}q15 -4 36 0`, 'none', '#fff2d1', 2);
  });
  const sprigs = Array.from({ length: 8 }, (_, position) => {
    const x = 14 + (position * 43 + 37) % 440;
    const y = 184 + (position * 29 + 9) % 35;
    return svg('g', { transform: `translate(${x} ${y})` },
      path('M0 13Q1 5 2 0M0 13Q-5 8-7 7M0 13Q8 3 10 4', 'none', ink, 2),
      circle(2, 0, 3.4, '#ebbd87'));
  });
  let object;
  switch (scene.kind) {
    case 'cafe':
      object = [rect(148, 111, 189, 113, '#ead0a8', 3, ink), path('M126 123L163 79H320L355 123Z', ink),
        path('M155 124H331L347 150H138Z', '#c07f7c', ink, 2), rect(174, 156, 60, 48, '#eadfb8', 1, ink),
        rect(257, 154, 54, 70, '#a16e59', 2, ink), path('M204 157V203M174 180H234', 'none', ink, 2),
        path('M151 132L143 148M178 126L174 148M210 126L209 148M240 126V148M270 126L274 148M306 125L312 148', 'none', '#ead2a6', 4)];
      break;
    case 'room':
      object = [rect(131, 65, 226, 170, '#e2c9d6', 10, ink), rect(156, 87, 176, 120, '#887eaf', 7, ink),
        circle(270, 129, 20, '#f1d49a'), path('M242 85V206M156 150H333M115 237H369', 'none', ink, 6),
        rect(199, 216, 67, 36, '#b47d92', 11, ink), rect(194, 237, 76, 23, '#b47d92', 6, ink)];
      break;
    case 'trail':
      object = [path('M198 320Q357 262 252 202Q221 187 251 163Q186 184 203 208Q255 262 76 320Z', '#e1c598', 'none'),
        [113, 326, 382].map((x, i) => svg('g', { transform: `translate(${x} ${160 + i % 2 * 19})` },
          path('M0 18V-37M0 2L21 -15M0 -5L-19 -24', 'none', ink, 7),
          oval(-15, -35, 27, 23, '#718c68', ink), oval(12, -46, 29, 28, '#a1a668', ink),
          circle(4, -46, 5, '#e4a065'), circle(32, -44, 5, '#da8b6e')))];
      break;
    case 'post':
      object = [path('M199 233H278L264 226H204Z', '#be9f8e', 'none'), rect(224, 164, 22, 73, '#ac7969', 2, ink),
        path('M183 174V133Q183 110 208 110H278Q301 114 301 138V174Z', '#b8636f', ink, 2),
        rect(215, 130, 52, 34, '#f2d9b1', 3, ink), path('M215 132L239 149L267 132', 'none', ink, 2),
        path('M292 132V100H319V113H293', '#e2a56b', ink, 2)];
      break;
    case 'spring':
      object = [oval(244, 223, 135, 49, '#b7ae95', ink), oval(244, 223, 116, 33, '#a4c9be', ink),
        [179, 254, 296].map((x, i) => circle(x, 212 + i * 4, 9, '#eab569', ink)),
        [199, 245, 289].map((x, i) => path(`M${x} ${189 - i * 6}q-17 -18 0 -32t0 -29`, 'none', '#f0ead4', 5))];
      break;
    default:
      object = [path('M157 224L183 220L190 185L218 216L253 211L249 225L235 240H177Z', '#fff1d1', ink, 2),
        path('M183 221L235 240L218 216M190 185L192 223', 'none', ink, 2),
        path('M316 261L333 244L360 254L379 248L372 260L353 271H326Z', '#e6b8b2', ink, 2)];
  }
  return illustration(viewBox, rect(0, 0, 480, 320, sky),
    sun, path('M26 81Q53 74 79 81M359 94Q390 85 420 93', 'none', '#fff4d9', 3),
    mountain, grounds, lines, sprigs, object,
    path('M0 314Q77 291 119 310M440 307Q462 307 480 296', 'none', ink, 2));
}
