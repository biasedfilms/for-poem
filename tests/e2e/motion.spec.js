import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const opening = page => page.locator('.opening-overlay');
const launch = (page,id) => page.locator(`.app-grid [data-launch="${id}"]`).click();
const app = (page,id) => page.locator(`.app-window[data-app="${id}"]`);
async function desktop(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await page.getByRole('button',{name:'Open desktop',exact:true}).click();
  await app(page,'music-box').getByRole('button',{name:'Close',exact:true}).click();
  await expect(app(page,'music-box')).toHaveCount(0);
}
async function settle(locator) {
  await locator.evaluate(node=>Promise.allSettled(node.getAnimations({subtree:true}).filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished)));
}

test('first visit completes its cinematic opening and returning visits open directly',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');
  await expect(opening(page)).toBeVisible();
  await expect(page.getByRole('button',{name:'Skip opening',exact:true})).toBeEnabled();
  await expect(opening(page)).toHaveCount(0,{timeout:15000});
  const elapsed=await page.evaluate(()=>performance.getEntriesByName('opening-finished')[0].startTime-performance.getEntriesByName('opening-start')[0].startTime);
  expect(elapsed).toBeGreaterThan(7600);
  expect(elapsed).toBeLessThan(14000);
  await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
  await page.getByRole('button',{name:'Open desktop',exact:true}).click();
  await expect(app(page,'music-box')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region',{name:'Applications'})).toBeVisible();
  await expect(opening(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('opening can be skipped immediately with the keyboard and changes locale without losing focus',async({page})=>{
  await page.goto('/');
  const locale=opening(page).getByRole('button',{name:/Ganti ke Bahasa Indonesia/});
  await locale.press('Enter');
  await expect(opening(page).getByRole('button',{name:'Lewati pembuka',exact:true})).toBeVisible();
  await expect(opening(page).getByRole('button',{name:/Switch to English/})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opening(page)).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Selamat datang di For Poem'})).toBeVisible();
  await expect(page.getByLabel('Beri nama kapibaramu')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button',{name:'Buka desktop',exact:true})).toBeFocused();
});

test('pointer dismissal focuses the onboarding name field after the opening closes',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
  await expect(page.getByLabel('Name your capybara')).toBeFocused();
});

test('opening completion does not steal focus moved during native dialog restoration',async({page})=>{
  await page.goto('/');
  await expect(opening(page)).toBeVisible();
  await page.evaluate(()=>{
    const retained=document.createElement('button');
    retained.textContent='Retained focus';
    retained.id='retained-focus';
    document.querySelector('.shell').append(retained);
    document.querySelector('.opening-overlay').addEventListener('close',()=>{
      window.nameFocusedBeforeNativeCloseHandler=document.activeElement?.matches('[name="petName"]')??false;
      retained.focus();
    });
  });
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.nameFocusedBeforeNativeCloseHandler)).toBe(false);
  await expect(page.locator('#retained-focus')).toBeFocused();
});

test('device reduced motion avoids cinematic travel and respects a live change',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
  await expect(page.getByLabel('Name your capybara')).toBeFocused();
  await expect(opening(page)).toHaveCount(0);
  await expect(page.locator('.shell')).toHaveAttribute('data-reduced-motion','true');
  expect(await page.evaluate(()=>document.getAnimations().filter(animation=>animation.playState==='running').length)).toBe(0);
  await page.getByRole('button',{name:'Open desktop',exact:true}).click();
  await launch(page,'settings');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await app(page,'settings').getByRole('button',{name:'Replay opening',exact:true}).click();
  await expect(opening(page)).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(opening(page)).toHaveCount(0);
  await expect(app(page,'settings')).toBeVisible();
});

for(const viewport of [{width:390,height:844},{width:820,height:1180},{width:844,height:390}]) {
  test(`opening fits ${viewport.width} by ${viewport.height} and survives rotation`,async({page})=>{
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(opening(page)).toBeVisible();
    await expect.poll(()=>opening(page).evaluate(node=>node.getAnimations({subtree:true}).some(animation=>animation.effect.getTiming().duration===7800))).toBe(true);
    await opening(page).evaluate(node=>{
      for(const animation of node.getAnimations({subtree:true}))if(animation.effect.getTiming().iterations!==Infinity){animation.pause();animation.currentTime=6500;}
    });
    const audit=await new AxeBuilder({page}).analyze();
    expect(audit.violations.filter(item=>['critical','serious'].includes(item.impact))).toEqual([]);
    await page.setViewportSize({width:viewport.height,height:viewport.width});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const skip=page.getByRole('button',{name:'Skip opening',exact:true});
    const rect=await skip.boundingBox();
    expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.y+rect.height).toBeLessThanOrEqual(viewport.width);
    await skip.click();
    await expect(opening(page)).toHaveCount(0);
    await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
  });
}

test('replay removes its native animations and supports low power mode',async({page})=>{
  await desktop(page);
  await launch(page,'settings');
  const settings=app(page,'settings');
  await settings.getByRole('combobox',{name:'Rendering quality',exact:true}).selectOption('low');
  for(let index=0;index<6;index++) {
    await settings.getByRole('button',{name:'Replay opening',exact:true}).click();
    await expect(opening(page)).toHaveCount(1);
    expect(await opening(page).locator('.opening-landscape').evaluate(node=>node.getAnimations().length)).toBe(0);
    await page.getByRole('button',{name:'Skip opening',exact:true}).click();
    await expect(opening(page)).toHaveCount(0);
    expect(await page.evaluate(()=>document.getAnimations().filter(animation=>animation.effect?.target?.closest?.('.opening-overlay')).length)).toBe(0);
  }
  await settings.getByRole('combobox',{name:'Motion',exact:true}).selectOption('reduced');
  await settle(settings);
  expect(await settings.evaluate(node=>node.getAnimations({subtree:true}).length)).toBe(0);
});

test('rapid close and reopen preserves the new window and keyboard geometry stays exact',async({page})=>{
  await desktop(page);
  for(let index=0;index<6;index++) {
    await launch(page,'calculator');
    await app(page,'calculator').getByRole('button',{name:'Close',exact:true}).click();
    await launch(page,'calculator');
    await expect(app(page,'calculator')).toHaveCount(1);
    await expect(app(page,'calculator')).toBeVisible();
    await settle(app(page,'calculator'));
    const rect=await app(page,'calculator').boundingBox();
    await page.keyboard.press('Alt+Shift+ArrowRight');
    expect((await app(page,'calculator').boundingBox()).width-rect.width).toBe(16);
    await app(page,'calculator').getByLabel('Expression').fill('7*8');
    await page.keyboard.press('Enter');
    await expect(app(page,'calculator').getByLabel('Expression')).toHaveValue('56');
    await app(page,'calculator').getByRole('button',{name:'Close',exact:true}).click();
    await expect(app(page,'calculator')).toHaveCount(0);
  }
  expect(await page.locator('.app-window').count()).toBe(0);
  expect(await page.evaluate(()=>document.getAnimations().filter(animation=>animation.effect?.target?.closest?.('.app-window')).length)).toBe(0);
});

test('boot still finishes when the pixel landscape cannot load',async({page})=>{
  await page.route('**/art/retro/pond.png',route=>route.abort());
  await page.goto('/');
  await expect(opening(page)).toBeVisible();
  await expect(opening(page)).toHaveCount(0,{timeout:12000});
  await expect(page.getByRole('heading',{name:'Welcome to For Poem'})).toBeVisible();
});

test('mobile window enter can travel and remains within the viewport after settling',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await desktop(page);
  await launch(page,'calculator');
  const frame=app(page,'calculator');
  await settle(frame);
  const box=await frame.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
  await frame.getByLabel('Expression').fill('7*8');
  await frame.getByLabel('Expression').press('Enter');
  await expect(frame.getByLabel('Expression')).toHaveValue('56');
});
