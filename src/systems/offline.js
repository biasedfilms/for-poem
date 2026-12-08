export const installEvent = { current:null };
if(typeof window!=='undefined'){
  addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent.current=event;});
  addEventListener('appinstalled',()=>{installEvent.current=null;});
}
let starting;
export function startOffline() {
  if(!import.meta.env.PROD||!('serviceWorker' in navigator))return Promise.resolve(null);
  starting??=navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>null);
  return starting;
}
export async function workerRequest(type) {
  const registration=await startOffline();
  if(!registration?.active){
    if(!registration)throw new Error('offline_unavailable');
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('offline_unavailable')),6000))]);
  }
  return new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();reject(new Error('offline_timeout'));},25000);
    channel.port1.onmessage=event=>{
      clearTimeout(timer);channel.port1.close();
      if(event.data.error)reject(new Error('offline_unavailable'));
      else resolve(event.data);
    };
    registration.active.postMessage({type},[channel.port2]);
  });
}
export function isPackReady() {
  return workerRequest('arcadeStatus').then(info=>info.ready).catch(()=>false);
}
