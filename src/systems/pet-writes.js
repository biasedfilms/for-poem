// Serialize local pet read/modify/write operations across Care and Wardrobe.
let tail=Promise.resolve();
export function queuePetWrite(operation){
  const next=tail.then(operation,operation);
  tail=next.catch(()=>{});
  return next;
}
