// Original 16 x 16 icon glyphs. All geometry uses whole-pixel coordinates.
const glyphs = {
  letters:['M1 3H15V13H1Z','M2 4L8 9L14 4M2 12L6 8M14 12L10 8'],
  gallery:['M1 2H15V14H1Z','M3 11L6 7L9 10L11 8L13 11V12H3ZM4 4H6V6H4Z'],
  piano:['M1 2H15V14H1Z','M4 3V13M8 3V13M12 3V13M3 3H5V8H3ZM7 3H9V8H7ZM11 3H13V8H11Z'],
  music:['M6 3H14V11H12V5H8V13H6Z','M2 11H7V14H2ZM10 9H14V12H10Z'],
  capybara:['M3 5H5V3H7V5H11V3H13V7H15V12H13V14H3V12H1V8H3Z','M5 8H6V9H5ZM11 8H12V9H11ZM7 11H10V12H7Z'],
  garden:['M7 2H9V10H7ZM2 3H6V5H7V8H4V7H2ZM10 4H14V7H12V9H9V6H10ZM3 10H13V12H12V15H4V12H3Z','M5 12H11'],
  notes:['M3 1H12L14 3V15H3Z','M5 5H11M5 8H11M5 11H9M12 1V4H14'],
  journal:['M3 1H14V15H3L1 13V3Z','M4 2V14M7 5H11M7 8H11M7 11H10'],
  calendar:['M1 3H15V14H1Z','M1 6H15M4 1V5M12 1V5M4 8H6V10H4ZM9 8H11V10H9ZM4 11H6V13H4ZM9 11H11V13H9Z'],
  arcade:['M3 4H13V6H14V9H15V13H12L10 10H6L4 13H1V9H2V6H3Z','M5 6V10M3 8H7M11 6H12V7H11ZM13 8H14V9H13Z'],
  drawing:['M2 10L11 1L15 5L6 14L1 15Z','M9 3L13 7M2 10L6 14M1 15L3 13'],
  'photo-booth':['M1 4H5V2H11V4H15V14H1Z','M5 7H11V12H5Z M6 8H10V11H6Z M12 5H14'],
  focus:['M5 1H11V3H13V5H15V11H13V13H11V15H5V13H3V11H1V5H3V3H5Z','M8 4V8H11'],
  weather:['M2 3H7V5H9V9H7V11H2V9H0V5H2Z M6 9H9V6H13V9H15V13H5V10H6Z','M8 11H13'],
  calculator:['M3 1H13V15H3Z','M5 3H11V6H5Z M5 8H7V10H5Z M9 8H11V10H9Z M5 11H7V13H5Z M9 11H11V13H9Z'],
  files:['M1 3H6L8 5H15V14H1Z','M1 7H15'],
  settings:['M6 1H10V3H12V5H14V7H15V10H13V12H11V14H9V15H6V13H4V11H2V9H1V6H3V4H5V2H6Z','M6 5H10L11 6V10L10 11H6L5 10V6Z'],
  'music-box':['M1 5H15V8H14V14H2V8H1Z M3 2H6L8 5L10 2H13V4L10 5H6L3 4Z','M1 8H15M8 5V14']
};
const colors={letters:'#f5c8d5',gallery:'#f1daa6',piano:'#eee7f7',music:'#c3d9ec',capybara:'#d9ab80',garden:'#c5dbab',notes:'#f5e2a9',journal:'#e6bacc',calendar:'#d8e4f1',arcade:'#d5c7ed',drawing:'#f2c2c8','photo-booth':'#d7c6e5',focus:'#d0e1bf',weather:'#d8eafa',calculator:'#dac7e8',files:'#f2d798',settings:'#ceddd0','music-box':'#f1b8c5'};
export function desktopIcon(name,size=24){
  const paths=glyphs[name];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({viewBox:'0 0 16 16',width:size,height:size,'aria-hidden':'true','shape-rendering':'crispEdges'}))svg.setAttribute(key,value);
  if(!paths)return svg;
  const outline=document.createElementNS(svg.namespaceURI,'path');
  outline.setAttribute('d',paths[0]);outline.setAttribute('fill',colors[name]??'#fff5dc');outline.setAttribute('stroke','currentColor');outline.setAttribute('stroke-width','1');outline.setAttribute('stroke-linejoin','miter');
  const detail=document.createElementNS(svg.namespaceURI,'path');
  detail.setAttribute('d',paths[1]);detail.setAttribute('fill','none');detail.setAttribute('stroke','currentColor');detail.setAttribute('stroke-width','1');
  svg.append(outline,detail);return svg;
}
