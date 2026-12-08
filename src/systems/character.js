import { capyArt, svg, path, oval } from '../games/art.js';

export const poses = Object.freeze({
  idle:{duration:0,loop:true},walk:{duration:3500,loop:true},run:{duration:2100,loop:true},
  curious:{duration:1800},sit:{duration:3200},sleep:{duration:7000,loop:true},
  happy:{duration:2100},held:{duration:5000},eat:{duration:2500},bath:{duration:3300},
  dance:{duration:3700,loop:true},play:{duration:2400},peek:{duration:1700},
  climb:{duration:1700},land:{duration:650},dress:{duration:1900},
  celebrate:{duration:1900},stretch:{duration:1800},sniff:{duration:1500},'gift-delivery':{duration:2100}
});
export const anchors = Object.freeze({head:[45,19],neck:[53,65],body:[78,66],paw:[100,77],pivot:[60,92],bounds:[8,4,115,98]});
export function character(outfitIds={},pose='idle') {
  const safePose=Object.hasOwn(poses,pose)?pose:'idle';
  const art=capyArt(outfitIds,{'data-character-pose':safePose});
  const body=svg('g',{'class':'character-body'});
  const shadow=art.firstChild;
  while(shadow.nextSibling)body.append(shadow.nextSibling);
  art.append(body);
  if(['sleep','happy','eat','bath','celebrate','sit'].includes(safePose)){
    const eye=body.querySelector('.capy-eye');
    eye?.replaceChildren(path(safePose==='sleep'?'M42 35Q46 36.8 50 35':'M42 35Q46 31 50 35','none','#593f39',1.7));
    eye?.setAttribute('class','capy-expression');
  }
  if(['curious','peek','sniff','held','play','walk','run'].includes(safePose)){
    const eye=body.querySelector('.capy-eye');
    eye?.replaceChildren(oval(46,35,1.6,2.05,'#684630'));
  }
  if(safePose==='happy'||safePose==='celebrate')art.append(svg('g',{class:'capy-hearts'},path('M80 20Q74 12 69 18Q64 25 80 33Q96 25 90 18Q86 13 80 20Z','#e3a2a3','#ad6c72',1.2),path('M100 12Q96 7 93 11Q90 15 100 20Q110 15 107 11Q104 7 100 12Z','#f1c4bf','#ad6c72',.85)));
  if(safePose==='sleep')art.append(svg('g',{class:'capy-dream'},path('M72 14H82L72 24H82M88 5H95L88 12H95','none','#816e8e',1.7)));
  if(safePose==='sniff')art.append(svg('g',{class:'capy-scent'},path('M5 35Q1 31 5 27M9 31Q6 27 9 23','none','#987966',1.5)));
  if(safePose==='dance')art.append(svg('g',{class:'capy-notes'},path('M82 20V9L93 6V17M82 12L93 9','none','#94799c',1.7),oval(79.5,20,3.6,2.4,'#94799c'),oval(90.5,17,3.6,2.4,'#94799c')));
  if(safePose==='dress')art.append(svg('g',{class:'capy-sparkles'},path('M79 10V22M73 16H85M96 27V35M92 31H100','none','#bd8c56',1.5)));
  if(safePose==='curious'||safePose==='peek')art.append(path('M80 12Q89 5 92 13Q94 18 86 21V24M86 29V30','none','#89614b',2));
  if(safePose==='eat')body.append(svg('g',{transform:'translate(7 -5)'},svg('g',{class:'capy-snack'},
    path('M5 61Q22 66 43 58Q43 79 23 83Q7 84 5 61Z','#51885d','#624333',1.25),
    path('M8 62Q24 66 40 59Q39 77 23 79Q10 79 8 62Z','#f8e6bb','none'),
    path('M10 62Q24 65 38 60Q37 75 23 77Q12 77 10 62Z','#ec7181','none'),
    oval(17,67,.8,1.4,'#624333'),oval(26,71,.8,1.4,'#624333'),oval(32,65,.8,1.4,'#624333'),
    oval(8,69,2.6,3.7,'#835742','#624333'),oval(40,66,2.7,3.8,'#835742','#624333'))));
  if(safePose==='play'&&!body.querySelector('.capy-toy'))art.append(oval(17,86,10,10,'#b1c2a0'),path('M9 80Q17 88 25 80M17 76V96','none','#68815d',1.5));
  if(safePose==='bath'){
    // Onsen concept: solid wooden tub, quiet waterline and a tiny rubber duck.
    art.append(oval(60,75,53,13,'#b7d6d4','#684630'),
      path('M7 75Q60 94 113 75L106 91Q102 98 60 99Q18 98 14 91Z','#c4936b','#684630',1.5),
      path('M10 78Q60 94 110 78L109 83Q60 98 11 83Z','#a97b5a','#684630',1.1),
      path('M28 86L30 95M44 89L45 97M60 90V98M76 89L75 97M92 86L90 95','none','#855b42',1),
      path('M10 75Q23 79 34 77T58 77T82 77T109 75','none','#f8f7ec',1.6),
      svg('g',{class:'capy-bath-duck'},oval(88,74,9,4.8,'#f1c66c','#865a37'),oval(83,68,4.9,5.4,'#f1c66c','#865a37'),path('M78 68L74 70L79 71Z','#dc9864','#865a37',.8),oval(82,67,0.8,0.9,'#684630')),
      svg('g',{class:'character-bubbles'},oval(19,63,3.3,3.3,'#e1eff1'),oval(74,57,3.8,3.8,'#e1eff1'),oval(98,62,5.5,5.5,'#e1eff1')));
    if(!outfitIds?.hat)body.querySelector('.capy-head')?.append(path('M28 23Q38 15 53 22L56 26Q42 22 30 27Z','#fff6e8','#9a785e',1.2));
  }
  if(safePose==='gift-delivery')body.append(svg('g',{class:'capy-parcel'},path('M3 60H23V81H3Z','#d99a9d'),path('M1 59H25V64H1Z','#efb6bc'),path('M12 59V81M2 66H23','none','#f7d999',3)));
  return art;
}
