// Run with Node and Playwright from 08_release. Each browser context has only fixture data.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function verify(browser, theme) {
  const remote = process.argv[2];
  const app = new URL(remote || 'http://localhost:8800/');
  const page = await browser.newPage({viewport:{width:theme==='white'?393:320,height:720},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const u = new URL(route.request().url());
    if (u.origin !== app.origin) return route.abort();
    if (remote) return route.continue();
    return route.fulfill({path:path.join(__dirname,'../miniapp',u.pathname==='/'?'index.html':u.pathname)});
  });
  await page.addInitScript(theme=>{
    const key='gym_redesign_app_v1';
    if (localStorage.getItem(key)) return;
    const now=Date.now(),day=(new Date().getDay()+6)%7;
    const first={id:101,n:'Гребная тяга',g:'Спина',origin:'custom',s:3,r:10,w:55,st:1,d:0,used:true,
      favorite:true,h:[{t:now,w:50}],img:'../equipment/silver/leg-press.webp',cover:'../equipment/silver/smith.webp'};
    const second={id:102,n:first.n,g:first.g,origin:'catalog',catalogId:'exercise:plate-row',equipmentId:'equipment:plate-row',
      s:4,r:12,w:65,st:1,d:0,h:[],type:'machine',location:'Второй этаж',loadMode:'plates'};
    localStorage.setItem('gym_whatsnew_seen','2026-12-13');
    localStorage.setItem(key,JSON.stringify({name:'Test',onboarded:true,redesignTheme:theme,day,filter:'Спина',m:[first,second],
      history:[{mid:101,n:first.n,g:first.g,t:now,w:55,s:3,r:10}],plans:[{id:1,name:'Тяга',items:[101],days:[day],needsReview:false}]}));
  },theme);
  const loc = s=>page.locator(s);
  const state = ()=>page.evaluate(()=>window.GymRedesignCatalog.snapshot());
  const filter = name=>loc('.tg-filters [data-v="'+name+'"]').click();
  const card = id=>loc('.tg-machine-photo[data-v="'+id+'"]');
  const toggle = loc('[data-m="groupVisibility"]');
  const save = loc('.rd-machine-editor [data-m="save"]');
  const snap = async name=>{
    if (process.env.SCREEN_DIR) await page.screenshot({path:path.join(process.env.SCREEN_DIR,theme+'-'+name+'.png')});
  };
  async function edit(id) {
    await card(id).click();
    await loc('#ov.on .rd-medit-open').click();
    await toggle.waitFor();
    await page.waitForTimeout(300);
  }
  async function hide(id) {
    await edit(id);
    assert.equal(await toggle.getAttribute('aria-checked'),'true');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    await save.click();
    await loc('.rd-machine-editor').waitFor({state:'detached'});
    await card(id).waitFor({state:'detached'});
  }
  await page.goto(app.href);
  await filter('Спина');
  const original=await state();
  await edit(101);
  await snap('editor');
  await toggle.click();
  await loc('.rd-medit-cancel').click();
  await loc('.rd-machine-editor').waitFor({state:'detached'});
  await loc('#ov.on .rd-approved-training [data-a=close]').first().click();
  await card(101).waitFor();
  assert.deepEqual((await state()).m,original.m);
  await hide(101);
  await card(102).waitFor();
  await snap('undo');
  await loc('#toast.on [data-a="undo"]').click();
  await card(101).waitFor();
  assert.deepEqual((await state()).m,original.m);
  await hide(101);
  await hide(102);
  await loc('.rd-workout .tg-empty').waitFor();
  await page.reload();
  await filter('Спина');
  await loc('.rd-workout .tg-empty').waitFor();
  const saved=await state();
  assert.deepEqual(saved.m,original.m.map(m=>({...m,hiddenFromGroup:true})));
  assert.deepEqual(saved.plans,original.plans);
  assert.deepEqual(saved.history,original.history);
  for (const tab of ['Избранное','План']) {
    await filter(tab);
    await card(101).waitFor();
    assert.equal(await card(102).count(),0);
  }
  await filter('Спина');
  await loc('.tg-add-machine').click();
  await loc('[data-tab="mine"]').click();
  await page.waitForTimeout(300);
  await snap('mine');
  await loc('[data-e="restoreGroup"][data-id="101"]').click();
  await card(101).waitFor();
  assert.equal(await card(102).count(),0);
  await loc('.tg-add-machine').click();
  await loc('[data-tab="mine"]').click();
  await loc('[data-e="personal"][data-id="102"]').click();
  await loc('#ov.on .rd-medit-open').click();
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await toggle.click();
  await save.click();
  await card(102).waitFor();
  assert.deepEqual((await state()).m,original.m);
  assert.deepEqual(errors,[]);
  console.log(theme,'OK');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try { for(const theme of ['white','black']) await verify(browser,theme); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
