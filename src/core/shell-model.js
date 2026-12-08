import { constrain } from './model.js';

// Persist only usable geometry, never the temporary maximized or mobile frame.
export function normalizedBounds(bounds, view) {
  if (!Number.isFinite(view?.w) || !Number.isFinite(view?.h) || view.w<=0 || view.h<=0) return null;
  const b=constrain(bounds??{},view);
  return {x:b.x/view.w,y:b.y/view.h,w:b.w/view.w,h:b.h/view.h};
}
export function restoreBounds(saved, view, fallback) {
  if (!saved || !['x','y','w','h'].every(key=>Number.isFinite(saved[key])) || saved.w<=0 || saved.h<=0) return constrain(fallback,view);
  return constrain({x:saved.x*view.w,y:saved.y*view.h,w:saved.w*view.w,h:saved.h*view.h},view);
}

// Physical geometry rather than assumed row count: works with desktop columns,
// touch rows, translated labels, and breakpoint changes.
export function spatialNeighbor(rects, index, key) {
  const from=rects[index];
  if(!from)return -1;
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[key];
  if(!direction)return -1;
  const [x,y]=direction;
  const center=r=>[r.left+r.width/2,r.top+r.height/2];
  const [fx,fy]=center(from);
  let best=-1, cost=Infinity;
  rects.forEach((r,i)=>{
    if(i===index||r.width<=0||r.height<=0)return;
    const [tx,ty]=center(r);
    const dx=tx-fx,dy=ty-fy;
    const forward=dx*x+dy*y;
    const sideways=Math.abs(dx*y-dy*x);
    if(forward<=1)return;
    const score=forward+sideways*4;
    if(score<cost){best=i;cost=score;}
  });
  return best;
}
