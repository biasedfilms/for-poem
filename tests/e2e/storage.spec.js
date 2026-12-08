import { test, expect } from '@playwright/test';
async function enter(page){
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await page.getByRole('button',{name:'Open desktop'}).click();
  const gift=page.locator('.app-window[data-app="music-box"]');
  await gift.getByRole('button',{name:'Close',exact:true}).click();
  await expect(gift).toHaveCount(0);
}
test('a failed note write reports an error and can be retried without losing the draft',async({page})=>{
  await enter(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  const notes=page.locator('.app-window[data-app="notes"]');
  await notes.getByRole('button',{name:'New note',exact:true}).click();
  await notes.getByRole('textbox',{name:'Note',exact:true}).fill('Safe quota fixture');
  await notes.getByRole('button',{name:'Save now',exact:true}).click();
  await expect(notes.getByText('Saved on this device.',{exact:true})).toBeVisible();
  await page.evaluate(()=>{
    window.originalPut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='privateNotes')throw new DOMException('Fixture quota limit','QuotaExceededError');
      return window.originalPut.apply(this,args);
    };
  });
  await notes.getByRole('textbox',{name:'Note',exact:true}).fill('Safe quota fixture changed');
  await notes.getByRole('button',{name:'Save now',exact:true}).click();
  await expect(notes.getByText('Couldn’t save on this device. Check available storage and try again.',{exact:true})).toBeVisible();
  await expect(notes.getByRole('textbox',{name:'Note',exact:true})).toHaveValue('Safe quota fixture changed');
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.originalPut;delete window.originalPut;});
  await notes.getByRole('button',{name:'Save now',exact:true}).click();
  await expect(notes.getByText('Saved on this device.',{exact:true})).toBeVisible();
  await notes.getByRole('button',{name:'Close',exact:true}).click();
  await expect(notes).toHaveCount(0);
  await page.reload();
  await page.locator('.app-grid [data-launch="notes"]').click();
  await notes.getByRole('button',{name:'Safe quota fixture changed',exact:true}).click();
  await expect(notes.getByRole('textbox',{name:'Note',exact:true})).toHaveValue('Safe quota fixture changed');
});
test('a saved preference propagates to another tab and malformed backups are rejected before restore',async({page,context})=>{
  await enter(page);
  const second=await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('region',{name:'Applications'})).toBeVisible();
  await page.locator('.app-grid [data-launch="settings"]').click();
  const settings=page.locator('.app-window[data-app="settings"]');
  await settings.getByRole('combobox',{name:'Theme',exact:true}).selectOption('lavender');
  await expect(second.locator('.shell')).toHaveAttribute('data-theme','lavender');
  await settings.getByText('Device backup',{exact:true}).click();
  await settings.getByLabel('Choose a For Poem backup',{exact:true}).setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'for-poem-backup',version:1,records:{gallery:[['invalid',{type:'album',name:{}}]]}}))});
  await expect(settings.getByRole('alert')).toContainText('This backup could not be opened.');
  await expect(settings.getByRole('button',{name:'Restore selected data',exact:true})).toHaveCount(0);
  await second.close();
});
test('the IndexedDB upgrade creates missing stores and preserves an existing local note',async({page})=>{
  await page.goto('/offline.html');
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const operation=indexedDB.open('for-poem',1);
    operation.onupgradeneeded=()=>operation.result.createObjectStore('privateNotes');
    operation.onerror=()=>reject(operation.error);
    operation.onsuccess=()=>{
      const db=operation.result;
      const transaction=db.transaction('privateNotes','readwrite');
      transaction.objectStore('privateNotes').put({version:1,text:'Safe migration fixture',position:0,color:'cream',updatedAt:'2026-12-07T00:00:00Z'},'migration-fixture');
      transaction.oncomplete=()=>{db.close();resolve();};
      transaction.onerror=()=>reject(transaction.error);
    };
  }));
  await enter(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  const notes=page.locator('.app-window[data-app="notes"]');
  await notes.getByRole('button',{name:'Safe migration fixture',exact:true}).click();
  await expect(notes.getByRole('textbox',{name:'Note',exact:true})).toHaveValue('Safe migration fixture');
  const stores=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const operation=indexedDB.open('for-poem');operation.onerror=()=>reject(operation.error);
    operation.onsuccess=()=>{const db=operation.result;const names=Array.from(db.objectStoreNames);db.close();resolve(names);};
  }));
  expect(stores).toEqual(expect.arrayContaining(['privateNotes','preferences','privateJournal','privateBlobs','syncLocal']));
});
test('stale Files tabs cannot create duplicate sibling folders',async({page,context})=>{
  await enter(page);
  await page.locator('.app-grid [data-launch="files"]').click();
  const first=page.locator('.app-window[data-app="files"]');
  await first.getByRole('button',{name:'New folder',exact:true}).waitFor();
  const secondPage=await context.newPage();await secondPage.goto('/');
  await secondPage.locator('.app-grid [data-launch="files"]').click();
  const second=secondPage.locator('.app-window[data-app="files"]');
  await second.getByRole('button',{name:'New folder',exact:true}).waitFor();
  for(const app of [first,second]){
    await app.getByRole('button',{name:'New folder',exact:true}).click();
    const dialog=app.getByRole('dialog');
    await dialog.getByRole('textbox',{name:'Name',exact:true}).fill('Shared fixture folder');
    await dialog.getByRole('button',{name:'Save',exact:true}).click();
  }
  await expect(second.getByRole('dialog').getByText('Choose a valid name that is available in this folder.')).toBeVisible();
  await secondPage.reload();await secondPage.locator('.app-grid [data-launch="files"]').click();
  await expect(second.getByRole('button',{name:'Shared fixture folder',exact:true})).toHaveCount(1);
  await secondPage.close();
});
