// Short original two-tone signals. Use the shared audio bus and never bypass mute.
export const signals = Object.freeze({
  open:[[79,0,.055],[84,.065,.09]], menu:[[74,0,.045]],
  close:[[76,0,.05],[69,.055,.09]], switch:[[77,0,.06]],
  pet:[[76,0,.065],[79,.075,.10]],
  ready:[[67,0,.12],[72,.10,.13],[76,.20,.14],[79,.30,.20]]
});
export function createSystemSounds(audio,prefs){
  let last=-Infinity;
  let sequence=0;
  return {async play(name){
    const pattern=signals[name];
    const current=prefs();
    if(!pattern||!current.systemSound||current.muted||current.systemVolume<=0||current.volume<=0)return false;
    const now=performance.now();
    if(now-last<65)return false;
    last=now;
    const ticket=++sequence;
    try {
      if(!await audio.start())return false;
      const live=prefs();
      if(ticket!==sequence||live.muted||!live.systemSound||live.systemVolume<=0||live.volume<=0||globalThis.document?.hidden)return false;
      for(const [note,delay,duration] of pattern)audio.note(note,{delay,duration,volume:.11*live.systemVolume,timbre:live.soundPack==='wood'?'wood':'piano'});
      return true;
    } catch {return false;}
  }};
}
