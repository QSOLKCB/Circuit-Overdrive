// SPDX-License-Identifier: Apache-2.0
// Serve the game, then run node tests/browser-underground-race.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {driverIntent} from './driver.mjs';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL('./',process.argv[2] || 'http://127.0.0.1:8000/');
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1080,height:720}});
  const failures = [];
  await page.exposeFunction('raceProgress',(tick,position)=>console.error('Underground · tick '+tick+' · P'+position+'/6'));
  page.on('pageerror',e=>failures.push(e.message));
  page.on('requestfailed',r=>failures.push(r.url()));
  page.on('response',r=>{if (r.status() >= 400) failures.push(r.url()+' '+r.status());});
  await page.route('**/*',route=>route.request().url().startsWith(base.href) ? route.continue() : route.abort());
  const button = id=>page.locator('#'+id);
  const phase = ()=>page.locator('body').getAttribute('data-phase');
  const vault = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('circuit-overdrive.garage.v1')));
  await page.goto(new URL('index.html#garage',base).href);
  const revision = await page.locator('meta[name=game-revision]').getAttribute('content');
  if (process.env.SOURCE_SHA) assert.equal(revision,process.env.SOURCE_SHA);
  assert.equal(await vault(),null);
  await button('garage-create').click();
  await button('garage-confirm').click();
  await page.waitForFunction(()=>document.querySelector('#garage-status').textContent==='SAVED');
  const initial = await vault();
  assert.equal(initial.garage.activeVehicleId,null);

  // Use the real clock and controls with deterministic presentation timestamps.
  // This driver never reads or modifies the live simulation state.
  await page.addInitScript({content:'window.drive = ('+driverIntent.toString()+');'});
  await page.addInitScript(()=>{
    if (!new URLSearchParams(location.search).has('underground')) return;
    let next, now=0;
    window.requestAnimationFrame=callback=>{next=callback;return 1;};
    window.present=(ticks=0)=>{
      const draw=next;
      next=null;
      draw(now+=ticks*1000/60);
    };
  });
  await button('garage-underground').click();
  await page.waitForURL(new URL('underground.html',base).href);
  await button('rivals').click();
  assert(await button('event-luca').getAttribute('href'));
  assert.equal(await button('event-rory').getAttribute('href'),null);
  await button('cup').click();
  assert(await button('event-cup-1').isVisible());
  await button('meets').click();
  await button('event-speedway').click();
  await page.waitForSelector('body[data-underground="speedway"][data-phase="grid"]');
  const ticket = page.url();
  assert.match(await button('panel-copy').textContent(),/Loaner.+Cinder Two/);
  await page.evaluate(()=>window.present());
  await button('sound').click();
  await page.keyboard.press('w');
  assert.equal(await phase(),'countdown');
  await page.keyboard.press('Escape');
  assert.equal(await phase(),'paused');
  await button('restart').click();
  assert.equal(await phase(),'grid');
  assert.deepEqual(await vault(),initial);
  await page.setViewportSize({width:480,height:320});
  await page.keyboard.press('ArrowUp');
  assert.equal(await phase(),'countdown');

  const result = await page.evaluate(async()=>{
    const {FixedClock} = await import('./vendor/vanillajs/modules/time/index.js');
    const {createRace,startRace,stepRace} = await import('./src/sim.js');
    const {stockVehicleBuild} = await import('./src/vehicle-builds.js');
    const {track} = await import('./src/track.js');
    const canvas = document.querySelector('#world');
    const gl = canvas.getContext('webgl'), pixel = new Uint8Array(4);
    const text = id=>document.getElementById(id).textContent;
    const shadow = createRace(151,track,{modelId:'cinder-two',build:stockVehicleBuild('cinder-two'),ownedVehicleId:null});
    startRace(shadow);
    window.present();
    for (let i=0;i<180;i++) {
      stepRace(shadow);
      if (i%15===14) window.present(15);
    }
    if (document.body.dataset.phase!=='racing') throw Error('Countdown failed');
    const held = new Set();
    function key(code,pressed) {
      if (held.has(code)===pressed) return;
      if (pressed) held.add(code); else held.delete(code);
      canvas.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
    }
    // As in browser-finish, group up to fifteen genuine simulation ticks per
    // software-rendered frame. Only the independent shadow feeds the driver.
    const advance = FixedClock.prototype.advance;
    FixedClock.prototype.advance = function(elapsed,update) {
      return advance.call(this,elapsed,(...args)=>{
        const cmd=window.drive(shadow.player.current,36,0,track);
        key('KeyW',!!cmd.throttle); key('KeyS',!!cmd.brake);
        key('KeyA',cmd.steer<0); key('KeyD',cmd.steer>0);
        stepRace(shadow,cmd);
        update(...args);
      });
    };
    let frames=0;
    try {
      while (shadow.phase==='racing' && frames<2000) {
        window.present(15);
        if (Number(text('position'))!==shadow.player.position) throw Error('Field position diverged');
        if (++frames%12===0) {
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          await new Promise(resolve=>setTimeout(resolve,0));
        }
        if (frames%120===0) await window.raceProgress(shadow.elapsedTicks,shadow.player.position);
      }
    } finally {
      FixedClock.prototype.advance=advance;
      for (const code of held) key(code,false);
    }
    return {frames,ticks:shadow.elapsedTicks,place:shadow.player.position,
      expected:shadow.order.map(row=>row.id),order:[...document.querySelectorAll('#classification li')].map(row=>Number(row.dataset.id)),
      splits:document.querySelectorAll('#splits li').length};
  });
  assert.equal(await phase(),'finished');
  assert.deepEqual(result.order,result.expected);
  assert.equal(result.splits,3);
  await page.waitForFunction(()=>!document.querySelector('#courses').disabled,null,{polling:30});
  assert(await button('restart').isHidden());
  assert(await button('save-drive').isHidden());
  assert(await button('watch-replay').isHidden());
  const saved = await vault(), {career,credits,revision:garageRevision} = saved.garage;
  const cash = [460,360,280,210,160,120][result.place-1], rep = [16,12,9,7,5,4][result.place-1];
  assert.equal(saved.sequence,initial.sequence+1);
  assert.equal(saved.generation,initial.generation);
  assert.equal(garageRevision,initial.garage.revision+1);
  assert.equal(credits,initial.garage.credits+cash);
  assert.equal(career.starts,1);
  assert.equal(career.reputation,rep);
  assert.deepEqual(career.last,{id:'speedway',place:result.place,credits:cash,rep,firstWin:false,cupPlace:null});
  assert((await button('panel-copy').textContent()).includes('+'+cash+' credits · +'+rep+' REP · Saved'));
  await page.setViewportSize({width:1080,height:720});
  await page.evaluate(()=>{for (let i=0;i<4;i++) window.present(15);});
  if (process.env.EVIDENCE_DIR) {
    await mkdir(process.env.EVIDENCE_DIR,{recursive:true});
    await page.screenshot({path:join(process.env.EVIDENCE_DIR,'underground-finish.png')});
  }
  await button('courses').click();
  await page.waitForURL(new URL('underground.html',base).href);
  assert.equal(await button('finishes').textContent(),'1');
  assert.equal(await button('rep').textContent(),String(rep));
  assert((await button('receipt').textContent()).includes('+'+cash+' CR · +'+rep+' REP'));
  assert.deepEqual(await vault(),saved);
  // A second navigation to the same old event cannot re-open the paid grid.
  await page.goto(ticket,{waitUntil:'commit'});
  await page.waitForURL(new URL('underground.html#expired',base).href);
  assert.deepEqual(await vault(),saved);
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({browser:browser.version(),revision,...result,credits,rep}));
} finally { await browser.close(); }
