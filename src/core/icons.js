const paths = {
  flower:'<path d="M12 8c-3-6-9-2-5 2-6 0-5 7 0 6-1 5 6 6 6 1 4 4 8-1 5-4 6-2 1-8-3-5 0-5-4-7-6-3"/><circle cx="12" cy="12" r="2"/>',
  letters:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6M4 17l5-5m11 5-5-5"/>',
  gallery:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/>',
  piano:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v8h2v-8m5 0v8h2V4M8 12v8m7-8v8"/>',
  music:'<path d="M9 17V6l11-2v11M9 8l11-2"/><ellipse cx="6" cy="17" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
  capybara:'<path d="M5 11V8c0-3 4-3 5 0h5c0-3 4-3 4 0v4c2 1 3 2 3 4 0 3-4 4-10 4S2 18 2 15c0-2 1-3 3-4Z"/><path d="M8 12h.1m8-.0h.1M11 16h2"/>',
  garden:'<path d="M12 17V9m0 4C6 13 4 8 4 5c6 0 8 4 8 8Zm0 2c1-6 4-8 8-8 0 5-4 8-8 8ZM5 18h14l-2 4H7z"/>',
  notes:'<path d="M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8m-8 4h6"/>',
  journal:'<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 0v18m3-12h6m-6 4h4"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  arcade:'<path d="M8 7h8a5 5 0 0 1 5 4l1 4c1 4-2 5-4 3l-3-3H9l-3 3c-2 2-5 1-4-3l1-4a5 5 0 0 1 5-4Z"/><path d="M7 10v4m-2-2h4m6-1h.1m3 2h.1"/>',
  drawing:'<path d="m5 15-1 5 5-1L20 8l-4-4L5 15Zm9-9 4 4M5 15l4 4"/>',
  'photo-booth':'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/><path d="M18 10h.1"/>',
  focus:'<circle cx="12" cy="13" r="8"/><path d="M10 2h4m-2 3V2m0 7v4l3 2"/>',
  weather:'<path d="M6 13a4 4 0 1 1 6-5m-2-5V1M4 5 2 3m0 8H0m7 9h11a4 4 0 1 0-.5-8 5 5 0 0 0-9 3A2.5 2.5 0 1 0 7 20Z"/>',
  calculator:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8v3H8zm1 7h.1m3-.0h.1m3-.0h.1m-6 4h.1m3 0h.1m3 0h.1"/>',
  files:'<path d="M3 6h7l2 2h9v12H3zM3 11h18"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3 4 0 .7 2.6 2 .9 2.5-1 2 3.5-1.8 2v2l1.8 2-2 3.5-2.5-1-2 .9L14 21h-4l-.7-2.6-2-.9-2.5 1-2-3.5 1.8-2v-2L2.8 9l2-3.5 2.5 1 2-.9Z"/>',
  'music-box':'<path d="M3 10h18v11H3zm-1-4h20v4H2zm10 0v15m0-15C8 6 5 6 5 3s5-2 7 3Zm0 0c4 0 7 0 7-3s-5-2-7 3Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zm13-.5c2 2 2 5 0 7m3-10c4 4 4 9 0 13"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3zm13 0 6 6m0-6-6 6"/>',
  home:'<path d="m2 11 10-8 10 8M5 10v11h14V10M10 21v-6h4v6"/>',
  windows:'<rect x="3" y="6" width="14" height="14" rx="1"/><path d="M7 3h14v13"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  minimize:'<path d="M6 12h12"/>',
  maximize:'<rect x="6" y="6" width="12" height="12" rx="1"/>',
  back:'<path d="m14 6-6 6 6 6"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  sunset:'<path d="M3 17h18M5 21h14M7 14a5 5 0 0 1 10 0M12 3v3M4 7l2 2m14-2-2 2"/>',
  moon:'<path d="M20 15A8 8 0 1 1 9 4c-2 6 5 13 11 11Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
};
export function icon(name, size = 24) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key,value] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':'1.55','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,value);
  svg.innerHTML = paths[name] ?? paths.flower;
  return svg;
}
