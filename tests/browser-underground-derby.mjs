// SPDX-License-Identifier: Apache-2.0
// node tests/browser-underground-derby.mjs http://127.0.0.1:8000/Circuit-Overdrive/
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=new URL('./',process.argv[2]||'http://127.0.0.1:8000/');
const board=new URL('underground.html',base).href;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1080,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
  await page.route('**/*',route=>route.request().url().startsWith(base.href)?route.continue():route.abort());
  const el=id=>page.locator('#'+id);
  const vault=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('circuit-overdrive.garage.v1')));
  const phase=()=>page.locator('body').getAttribute('data-phase');
  // Group up to six real physics ticks per rendered frame. No state writing,
  // private game hooks, synthetic results or direct invocation of settlement.
  await page.addInitScript(()=>{
    if(!location.pathname.endsWith('/total-destruction.html'))return;
    let next,now=0;
    window.requestAnimationFrame=callback=>{next=callback;return 1;};
    window.present=(ticks=0)=>{const frame=next;next=null;frame(now+=ticks*1000/60);};
  });
  await page.goto(base.href);
  await el('enter-proving-ground').focus();
  const menuURL=new URL('src/controller-menu.js',base).href;
  assert.equal(await page.evaluate(async url=>{
    const {menuAction}=await import(url);
    menuAction('down');
    return document.activeElement.id;
  },menuURL),'enter-underground');
  await page.evaluate(async url=>{const {menuAction}=await import(url);menuAction('confirm');},menuURL);
  await page.waitForURL(board);
  const revision=await page.locator('meta[name="game-revision"]').getAttribute('content');
  if(process.env.SOURCE_SHA)assert.equal(revision,process.env.SOURCE_SHA);
  await el('create').click();
  await el('confirm-create').click();
  await el('event-crucible').waitFor();
  await page.goto(new URL('index.html#garage',base).href);
  await el('garage-buy').click();
  await el('garage-confirm').click();
  await page.waitForFunction(()=>document.querySelector('#garage-status').textContent==='SAVED');
  const initial=await vault();
  assert.equal(initial.garage.activeVehicleId,'car-000001');
  await page.goto(board);
  await el('event-crucible').click();
  await page.waitForSelector('body[data-underground="crucible"]');
  const ticket=page.url();
  assert.equal(await el('derby-arena').inputValue(),'crucible');
  assert(await el('derby-arena').isDisabled());
  assert.match(await el('derby-entry').textContent(),/Cinder Two.*car-000001/);
  await page.evaluate(()=>window.present());
  await el('derby-arm').click();
  assert.equal(await phase(),'grid');
  await el('derby-arm').click();
  await page.keyboard.press('Escape');
  assert.equal(await phase(),'paused');
  await el('derby-restart').click();
  assert.equal(await phase(),'grid');
  assert.deepEqual(await vault(),initial);
  await page.setViewportSize({width:480,height:320});
  await el('derby-arm').click();
  assert.equal(await phase(),'countdown');
  await page.keyboard.down('w');
  const run=await page.evaluate(async()=>{
    const gl=document.querySelector('#derby-world').getContext('webgl');
    const pixel=new Uint8Array(4),state=document.body.dataset;
    window.present();
    let frames=0;
    while(state.phase!=='finished'&&frames<1850){
      if(state.phase==='paused')throw Error('Focus lost during a career derby');
      window.present(6);
      if(++frames%12===0){
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    return {ticks:Number(state.tick),reason:state.result,frames};
  });
  await page.keyboard.up('w');
  assert.equal(await phase(),'finished');
  assert.notEqual(run.reason,'technical-stop');
  await page.waitForFunction(()=>!document.getElementById('derby-select').disabled,null,{polling:40});
  assert.match(await el('derby-settlement').textContent(),/Saved/);
  for(const id of ['derby-result-actions','derby-restart','derby-stamp-help'])assert(await el(id).isHidden());
  const saved=await vault(),{career}=saved.garage;
  assert.equal(career.starts,1);
  assert.equal(career.last.id,'crucible');
  assert(career.last.credits>0&&career.last.rep>0);
  assert.equal(saved.garage.credits,initial.garage.credits+career.last.credits);
  assert.equal(saved.garage.revision,initial.garage.revision+1);
  assert.equal(saved.sequence,initial.sequence+1);
  assert.deepEqual(saved.garage.bays,initial.garage.bays);
  await page.setViewportSize({width:1240,height:920});
  await page.evaluate(()=>window.present());
  if(process.env.EVIDENCE_DIR){
    await mkdir(process.env.EVIDENCE_DIR,{recursive:true});
    await page.screenshot({path:join(process.env.EVIDENCE_DIR,'underground-derby.png')});
  }
  await el('derby-select').click();
  await el('receipt').waitFor();
  assert.equal(await el('finishes').textContent(),'1');
  await page.goto(ticket);
  await page.waitForURL(board+'#expired');
  assert.deepEqual(await vault(),saved);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({revision,browser:browser.version(),...run,...career.last}));
} finally {await browser.close();}
