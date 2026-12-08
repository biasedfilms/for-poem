import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
test('a waiting update preserves local data and a failed install retains the active shell',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Worker lifecycle tested with Chromium');
  const directory=resolve('dist');
  let revision=1;
  let failAsset=false;
  const server=createServer(async(request,response)=>{
    const url=new URL(request.url,'http://fixture');
    if(url.pathname.startsWith('/api/')){response.writeHead(503,{'Content-Type':'application/json'});response.end('{"code":"unavailable"}');return;}
    const path=resolve(directory,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(!path.startsWith(directory+sep)){response.writeHead(403);response.end();return;}
    try{
      if(failAsset&&url.pathname==='/art/bloom.svg')throw new Error('fixture_asset_failure');
      let body=await readFile(path);
      if(url.pathname==='/sw.js')body=Buffer.from(body.toString().replace(/"version":"[a-f0-9]+"/,`"version":"update-fixture-${revision}"`));
      const extension=Object.keys(types).find(ext=>path.endsWith(ext));
      response.writeHead(200,{'Content-Type':types[extension]??'application/octet-stream','Cache-Control':'no-store'});
      response.end(body);
    }catch{response.writeHead(404);response.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  try{
    await page.goto(origin);
    await page.getByRole('button',{name:'Skip opening',exact:true}).click();
    await page.getByRole('button',{name:'Open desktop'}).click();
    const gift=page.locator('.app-window[data-app="music-box"]');
    await gift.getByRole('button',{name:'Close',exact:true}).click();
    await expect(gift).toHaveCount(0);
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>{}));
    await page.locator('.app-grid [data-launch="settings"]').click();
    const settings=page.locator('.app-window[data-app="settings"]');
    await settings.getByRole('combobox',{name:'Theme',exact:true}).selectOption('garden');
    revision=2;
    await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
    const update=settings.getByRole('button',{name:'Use the new version',exact:true});
    await expect(update).toBeVisible({timeout:15000});
    await update.click();
    await expect(page.locator('.shell')).toHaveAttribute('data-theme','garden');
    await expect.poll(()=>page.evaluate(async()=>{
      const keys=await caches.keys();return keys.some(key=>key==='poem-core-update-fixture-2');
    })).toBe(true);
    revision=3;failAsset=true;
    const result=await page.evaluate(async()=>{
      const registration=await navigator.serviceWorker.getRegistration();
      const failure=new Promise(resolve=>{
        registration.addEventListener('updatefound',()=>{
          const worker=registration.installing;
          worker.addEventListener('statechange',()=>{if(worker.state==='redundant')resolve('failed');});
        },{once:true});
      });
      await registration.update();return failure;
    });
    expect(result).toBe('failed');
    await page.reload();
    await expect(page.getByRole('region',{name:'Applications'})).toBeVisible();
    await expect(page.locator('.shell')).toHaveAttribute('data-theme','garden');
    expect(await page.evaluate(()=>caches.has('poem-core-update-fixture-2'))).toBe(true);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
