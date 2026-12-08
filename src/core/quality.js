export function monitorQuality({ read, apply }) {
  let timer;
  let frame;
  let quality='balanced';
  let stable=0;
  let slow=0;
  let disposed=false;
  function sample() {
    if(disposed||document.hidden||read()!=='auto')return;
    const deltas=[];
    let previous;
    function step(now) {
      if(disposed||document.hidden||read()!=='auto')return;
      if(previous!==undefined)deltas.push(now-previous);
      previous=now;
      if(deltas.length<48){frame=requestAnimationFrame(step);return;}
      const late=deltas.filter(value=>value>26).length;
      slow=late>=9?slow+1:0;
      stable=late<=2?stable+1:0;
      if(slow>=2) quality='low';
      if(stable>=3) quality=quality==='low'?'balanced':'full';
      apply(quality);
      timer=setTimeout(sample,16000);
    }
    frame=requestAnimationFrame(step);
  }
  function refresh() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    const preferred=read();
    apply(preferred==='auto'?quality:preferred);
    if(!document.hidden&&preferred==='auto')timer=setTimeout(sample,1000);
  }
  document.addEventListener('visibilitychange',refresh);
  refresh();
  return {
    refresh,
    dispose(){disposed=true;clearTimeout(timer);cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',refresh);}
  };
}
