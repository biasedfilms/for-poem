import { expect,test } from '@playwright/test';
async function desktop(page){
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await page.getByRole('button',{name:'Open desktop',exact:true}).click();
  const gift=page.locator('.app-window[data-app="music-box"]');
  await gift.getByRole('button',{name:'Close',exact:true}).click();
  await expect(gift).toHaveCount(0);
}
test('Start supports search, keyboard dismissal and opening an application',async({page})=>{
  await desktop(page);
  const start=page.getByRole('button',{name:'Start',exact:true});
  await start.click();
  const panel=page.locator('.start-panel');
  await expect(panel).toBeVisible();
  await expect(start).toHaveAttribute('aria-expanded','true');
  await page.getByRole('searchbox',{name:'Find an app'}).fill('calculator');
  await expect(panel.locator('.start-app')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(start).toBeFocused();
  await start.click();
  await page.getByRole('searchbox',{name:'Find an app'}).fill('calculator');
  await page.keyboard.press('Enter');
  await expect(page.locator('.app-window[data-app="calculator"]')).toBeVisible();
  await expect(panel).toBeHidden();
  if((page.viewportSize()?.width??0)>760){
    const task=page.locator('.dock-app[data-launch="calculator"]');
    await task.click();
    await expect(page.locator('.app-window[data-app="calculator"]')).toBeHidden();
    await task.click();
    await expect(page.locator('.app-window[data-app="calculator"]')).toBeVisible();
  }
});
test('all 18 desktop shortcuts remain accessible at narrow sizes',async({page})=>{
  await page.setViewportSize({width:320,height:720});
  await desktop(page);
  await expect(page.locator('.app-grid .app-tile')).toHaveCount(18);
  await page.locator('.start-button').click();
  await expect(page.locator('.start-panel')).toBeVisible();
  await expect(page.locator('.start-list .start-app')).toHaveCount(18);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.start-panel')).toBeHidden();
  await expect(page.getByRole('button',{name:'Open windows',exact:true})).toBeVisible();
});
test('onboarding isolates the desktop, then arrow navigation follows the visible icon grid',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await expect(page.locator('.desktop-home')).toHaveAttribute('inert','');
  await expect(page.locator('.dock')).toHaveAttribute('inert','');
  await page.getByRole('button',{name:'Open desktop',exact:true}).click();
  const gift=page.locator('.app-window[data-app="music-box"]');
  await gift.getByRole('button',{name:'Close',exact:true}).click();
  await expect(gift).toHaveCount(0);
  await expect(page.locator('.desktop-home')).not.toHaveAttribute('inert','');
  const first=page.locator('.app-grid .app-tile').first();
  await first.focus();
  await page.keyboard.press('ArrowDown');
  await expect(first).not.toBeFocused();
  await page.keyboard.press('Home');
  await expect(first).toBeFocused();
});
test('rapid minimize and restore does not hide a restored window',async({page})=>{
  await desktop(page);
  await page.locator('.app-grid [data-launch="calculator"]').click();
  const app=page.locator('.app-window[data-app="calculator"]');
  await expect(app).toBeVisible();
  await page.evaluate(()=>{
    for(let i=0;i<6;i++)document.querySelector('.dock-app[data-launch="calculator"]').click();
  });
  await expect(app).toBeVisible();
  await page.waitForTimeout(400);
  await expect(app).toBeVisible();
  await expect(app).not.toHaveAttribute('inert','');
});
