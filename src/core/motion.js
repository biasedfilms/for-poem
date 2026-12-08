const ease = {
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  travel: 'cubic-bezier(0.77, 0, 0.175, 1)',
  sheet: 'cubic-bezier(0.32, 0.72, 0, 1)'
};

export function createMotion({ shell, getPrefs }) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  const targets = new WeakMap();
  const listeners = new AbortController();
  let keyboard = false;
  const reduced = () => media.matches || getPrefs().motion === 'reduced';
  const lowPower = () => shell.dataset.rendering === 'low';

  function cancel(node) { targets.get(node)?.cancel(); }
  function animate(node, frames, options = {}) {
    if (!node) return Promise.resolve();
    cancel(node);
    if (!node.animate || reduced() || keyboard || document.hidden) return Promise.resolve();
    let animation;
    try { animation = node.animate(frames, {
      duration: lowPower() ? 180 : 440,
      easing: ease.out,
      fill: 'both',
      ...options,
      ...(lowPower()?{duration:Math.min(options.duration??180,180),delay:0}:{})
    }); } catch { return Promise.resolve(); }
    targets.set(node, animation);
    active.add(animation);
    return animation.finished.catch(() => {}).then(() => {
      active.delete(animation);
      if (targets.get(node) === animation) targets.delete(node);
      animation.cancel();
    });
  }
  function enter(node, mobile = false) {
    const frames = lowPower() ? [{ opacity: 0 }, { opacity: 1 }]
      : mobile ? [{ opacity: .5, transform: 'translateY(22px)' }, { opacity: 1, transform: 'translateY(0)' }]
        : [{ opacity: 0, transform: 'translateY(14px) scale(.965)' }, { opacity: 1, transform: 'translateY(-2px) scale(1)',offset:.8 }, { opacity: 1, transform: 'none' }];
    return animate(node, frames, { duration: lowPower() ? 180 : mobile ? 260 : 240, easing: mobile ? ease.sheet : ease.out });
  }
  function leave(node, mobile = false, anchor) {
    let transform = mobile ? 'translateY(20px)' : 'translateY(8px) scale(.985)';
    if (anchor && !mobile && !lowPower()) {
      const start = node.getBoundingClientRect();
      const destination = anchor.getBoundingClientRect();
      const x = Math.max(-80, Math.min(80, destination.x + destination.width/2 - start.x - start.width/2));
      transform = `translate(${x}px, 32px) scale(.96)`;
    }
    return animate(node, lowPower() ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform }], { duration: lowPower() ? 130 : 190 });
  }
  function bounds(node, before) {
    const after = node.getBoundingClientRect();
    if (!before.width || !after.width || !before.height || !after.height) return;
    const transform = `translate(${before.x-after.x}px,${before.y-after.y}px) scale(${before.width/after.width},${before.height/after.height})`;
    return animate(node, [{ transform, transformOrigin:'0 0' }, { transform:'none', transformOrigin:'0 0' }], { duration: 280, easing: ease.out });
  }
  function revealApp(root) {
    const content = root.firstElementChild;
    if (content) animate(content, [{ opacity: 0, transform:'translateY(6px)' }, { opacity: 1, transform:'translateY(0)' }], { duration: 220, delay: 30 });
  }
  function revealHome() {
    const nodes = [shell.querySelector('.scene'), shell.querySelector('.launcher'), shell.querySelector('.dock')];
    nodes.filter(Boolean).forEach((node,index) => {
      animate(node, [{ opacity: 0, transform:'translateY(10px)' }, { opacity: 1, transform:'translateY(0)' }], { duration: 420, delay:index*65 });
    });
    if(!lowPower()) [...shell.querySelectorAll('.app-grid .app-glyph')].forEach((node,index)=>animate(node,[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:280,delay:180+index*24}));
  }
  function preferencesChanged() {
    shell.dataset.reducedMotion = String(reduced());
    if (reduced() || lowPower()) for (const animation of active) animation.cancel();
  }
  function visibilityChanged() {
    shell.dataset.documentHidden = String(document.hidden);
    for (const animation of active) {
      if (document.hidden) animation.cancel();
    }
  }
  document.addEventListener('pointerdown', () => { keyboard = false; }, { capture:true, signal:listeners.signal });
  document.addEventListener('keydown', () => { keyboard = true; }, { capture:true, signal:listeners.signal });
  document.addEventListener('visibilitychange', visibilityChanged, { signal:listeners.signal });
  document.addEventListener('toggle', event => {
    const target = event.target;
    if (!shell.contains(target) || !target.open || target.classList.contains('opening-overlay')) return;
    if (target.tagName === 'DIALOG') enter(target, matchMedia('(max-width:760px)').matches);
    if (target.tagName === 'DETAILS') {
      [...target.children].slice(1, 4).forEach(child => animate(child, [{ opacity:0, transform:'translateY(-4px)' }, { opacity:1, transform:'translateY(0)' }], { duration:320 }));
    }
  }, { capture:true, signal:listeners.signal });
  media.addEventListener('change', preferencesChanged, { signal:listeners.signal });
  preferencesChanged();
  visibilityChanged();
  return {
    animate, cancel, enter, leave, bounds, revealApp, revealHome, reduced, preferencesChanged,
    dispose() { listeners.abort(); for (const animation of active) animation.cancel(); active.clear(); }
  };
}
