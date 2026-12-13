// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGarage} from '../src/garage.js';
import {createGarageVault,GARAGE_SLOT} from '../src/garage-vault.js';
import {serializeVault,parseVault} from '../src/garage-vault-format.js';
import {readOrigin} from '../src/underground-save.js';
import {enterEvent,championshipRows} from '../src/underground-entry.js';
import {CALENDAR,POINTS} from '../src/championship.js';
import {PURSE,CUP_BONUS} from '../src/underground-rules.js';
import {PLAYER_ID,FIELD} from '../src/field.js';
import {createRace,startRace,pauseRace,recoverCar,PENALTY_TICKS,stepRace} from '../src/sim.js';
import {createDerbyRound,DERBY_TICK_LIMIT} from '../src/derby.js';
import {track} from '../src/track.js';
import {ridge} from '../src/ridge.js';
import {driverIntent} from './driver.mjs';

// Only the browser persistence APIs are substitutes. Every classified event
// below drives the public simulation from the grid to an official finish.
function fixture(garage=createGarage()) {
  let raw = serializeVault({version:2,generation:'ab'.repeat(16),sequence:0,
    garage,legacyBackup:null});
  const storage = {
    getItem(key) { assert.equal(key,GARAGE_SLOT); return raw; },
    setItem(key,text) { assert.equal(key,GARAGE_SLOT); raw=text; }
  };
  const locks = {async request(name,options,run) {
    assert.equal(name,GARAGE_SLOT);
    assert.equal(options.mode,'exclusive');
    // A second callback can arrive while a first settlement is awaiting a lock.
    await Promise.resolve();
    return run({name,mode:'exclusive'});
  }};
  const shop = createGarageVault({getStorage:()=>storage,getLocks:()=>locks,eventTarget:null});
  async function buy() {
    const {state}=shop.load();
    const order=shop.prepareTransaction({type:'buy',targetId:'cinder-two',expectedRevision:state.revision});
    assert((await shop.confirm(order.ticket)).accepted);
  }
  async function upgrade() {
    const {state}=shop.load();
    const fit=shop.prepareInstallation({type:'install',ownedVehicleId:state.activeVehicleId,
      slot:'engine',partId:'street',expectedRevision:state.revision,tuning:{spring:0,damper:0,travel:0,finalDrive:0,steering:0}});
    assert((await shop.confirm(fit.ticket)).accepted);
  }
  return {read:()=>readOrigin({storage,locks}),saved:()=>parseVault(raw),buy,upgrade};
}

function raceGrid(entry,course=track) {
  const race=createRace(entry.event.seed,course,entry.car);
  startRace(race);
  return race;
}

function finishRace(entry,race,recover=false) {
  entry.begin(race);
  for(let i=0;i<20000 && race.phase!=='finished';i++) {
    if(recover && i===225) assert.equal(recoverCar(race),true);
    entry.step(race,driverIntent(race.player.current,36,0,race.course));
  }
  assert.equal(race.phase,'finished');
  assert.equal(race.player.finishTicks,race.elapsedTicks+(recover ? PENALTY_TICKS : 0));
  return race.order.map(row=>row.id);
}

function derbyGrid(entry) {
  const {arena,seed}=entry.event;
  const round=createDerbyRound({arena,seed,entry:entry.car});
  entry.begin(round);
  return round;
}

function finishDerby(entry,driveTicks) {
  const round=derbyGrid(entry);
  for(let i=0;i<DERBY_TICK_LIMIT && !round.result;i++)
    entry.step(round,{throttle:i<driveTicks?1:0,brake:0,steer:0});
  assert(round.result);
  assert.notEqual(round.result.reason,'technical-stop');
  return round;
}

test('the four live championship flags pay once, preserve a recovery penalty and score the saved field',async()=>{
  const env=fixture(),history=[];
  const points=FIELD.map(()=>0);
  await env.buy();
  for(const [index,stage] of CALENDAR.entries()) {
    if(index===1) await env.upgrade();
    const origin=env.read(),entry=enterEvent(origin,'cup-'+(index+1),'race');
    const sequence=env.saved().sequence;
    assert.equal(entry.event.seed,stage.seed);
    assert.equal(entry.event.course,stage.course.id);
    assert.equal(entry.car.ownedVehicleId,'car-000001');
    assert.equal(entry.car.build.parts.engine,index===0?'stock':'street');
    const race=raceGrid(entry,stage.course);
    const ids=finishRace(entry,race,index===0);
    history.push(ids);
    ids.forEach((id,i)=>points[id]+=POINTS[i]);
    assert.equal(env.saved().sequence,sequence);
    // Mutable result-screen data must have no authority over either payout.
    race.order.reverse();
    assert.match(await entry.settle({...race}),/No payout/);
    const [flag,duplicate]=await Promise.all([entry.settle(race),entry.settle(race)]);
    assert.match(flag,/Saved/);
    assert.match(duplicate,/No payout/);
    const {garage,career}=env.read();
    assert.equal(garage.revision,origin.garage.revision+1);
    assert.equal(env.saved().sequence,sequence+1);
    assert.deepEqual(garage.bays,origin.garage.bays);
    assert.equal(career.starts,index+1);
    assert.equal(career.cups,index===3?1:0);
    assert.deepEqual(career.rounds,history);
    const table=championshipRows(career.rounds);
    for(const row of table) assert.equal(row.points,points[row.driver.id]);
    const place=ids.indexOf(PLAYER_ID),overall=table.findIndex(row=>row.driver.id===PLAYER_ID);
    assert.equal(career.last.place,place+1);
    assert.equal(career.last.cupPlace,index===3?overall+1:null);
    assert.equal(garage.credits-origin.garage.credits,PURSE[place]+(index===3?CUP_BONUS[overall]:0));
    assert.equal(career.reputation-origin.career.reputation,career.last.rep);
    assert.throws(()=>enterEvent(env.read(),entry.event.id,'race'));
  }
  const next=enterEvent(env.read(),'cup-1','race');
  next.begin(raceGrid(next));
  next.abandon();
  assert.deepEqual(env.read().career.rounds,history);
});

test('a penniless loaner can buy a car after an upset and receives no second bounty on the rematch',async()=>{
  const env=fixture({...createGarage(),credits:0});
  assert.throws(()=>enterEvent(env.read(),'rory','race'),RangeError);
  for(const firstWin of [true,false]) {
    if(!firstWin) await env.buy();
    const origin=env.read(),entry=enterEvent(origin,'luca','race');
    assert.equal(entry.car.ownedVehicleId,firstWin?null:'car-000001');
    const race=raceGrid(entry),ids=finishRace(entry,race);
    const place=ids.indexOf(PLAYER_ID);
    assert(place<ids.indexOf(entry.event.rivalId));
    const result=await entry.settle(race);
    assert.match(result,firstWin?/First win bonus/:/Rematch won/);
    const {garage,career}=env.read();
    assert.equal(career.last.firstWin,firstWin);
    assert.equal(career.beaten,1<<entry.event.rivalId);
    assert.equal(garage.credits-origin.garage.credits,PURSE[place]+(firstWin?180:0));
    assert.equal(garage.revision,firstWin?1:3);
    assert.equal(enterEvent(env.read(),'rory','race').event.id,'rory');
  }
});

test('practice, foreign grids, abandonment, paused starts and fabricated finish screens pay nothing',async()=>{
  const env=fixture(),before=env.saved();
  const origin=env.read(),entry=enterEvent(origin,'speedway','race');
  const practice=createRace(entry.event.seed,track);
  startRace(practice);
  for(const other of [practice,raceGrid(entry,ridge),raceGrid(enterEvent(origin,'speedway','race'))])
    assert.throws(()=>entry.begin(other));
  const first=raceGrid(entry);
  entry.begin(first);
  for(let i=0;i<245;i++) entry.step(first,{throttle:1});
  pauseRace(first);
  assert.match(await entry.settle(first),/No payout/);
  entry.abandon();
  assert.match(await entry.settle(first),/No payout/);
  const second=raceGrid(entry);
  entry.begin(second);
  assert.throws(()=>entry.step(first,{}));
  second.phase='finished';
  assert.throws(()=>entry.step(second,{}));
  assert.match(await entry.settle(second),/No payout/);
  entry.abandon();
  // A caller setting just finishTicks must not be able to turn a second of
  // driving into a win when stepRace subsequently classifies the field.
  const claimed=raceGrid(entry);
  entry.begin(claimed);
  for(let i=0;i<240;i++) entry.step(claimed,{throttle:1});
  assert.equal(claimed.player.lapTicks.length,0);
  claimed.player.finishTicks=claimed.elapsedTicks;
  assert.throws(()=>entry.step(claimed,{throttle:1}),RangeError);
  assert.match(await entry.settle(claimed),/No payout/);
  entry.abandon();
  const bypass=raceGrid(entry);
  entry.begin(bypass);
  for(let i=0;i<181;i++) stepRace(bypass,{});
  assert.throws(()=>entry.step(bypass,{}));
  assert.match(await entry.settle(bypass),/No payout/);
  assert.deepEqual(env.saved(),before);
});

test('a derby pays from the classified field, but idle or sub-second driving never qualifies',async()=>{
  const env=fixture();
  for(const ticks of [0,59,60]) {
    const origin=env.read();
    const entry=enterEvent(origin,ticks===0?'iron-pit':'crucible','derby');
    const round=finishDerby(entry,ticks);
    const result=await entry.settle(round);
    assert.match(await entry.settle(round),/No payout/);
    if(ticks<60) {
      assert.match(result,/No payout/);
      assert.equal(env.read().key,origin.key);
    } else {
      assert.match(result,/Saved/);
      const place=round.result.standings.findIndex(row=>row.id===PLAYER_ID);
      assert.equal(env.read().garage.credits-origin.garage.credits,PURSE[place]);
      assert.equal(env.read().career.last.place,place+1);
      assert.equal(env.saved().sequence,1);
    }
  }
});

test('a finished derby cannot credit a newer garage, even if the same owned car remains selected',async()=>{
  const env=fixture();
  await env.buy();
  const entry=enterEvent(env.read(),'iron-pit','derby');
  const round=finishDerby(entry,DERBY_TICK_LIMIT);
  await env.upgrade();
  const changed=env.saved();
  assert.match(await entry.settle(round),/Garage changed/);
  assert.match(await entry.settle(round),/No payout/);
  assert.deepEqual(env.saved(),changed);
  const fresh=enterEvent(env.read(),'iron-pit','derby');
  assert.equal(fresh.car.build.parts.engine,'street');
  const stopped=derbyGrid(fresh);
  for(let i=0;i<60;i++) fresh.step(stopped,{throttle:1,brake:0,steer:0});
  // Force the real arena containment guard after the participation threshold.
  stopped.world.cars[0].x=1e5;
  fresh.step(stopped,{throttle:1,brake:0,steer:0});
  assert.equal(stopped.result.reason,'technical-stop');
  assert.match(await fresh.settle(stopped),/No payout/);
  assert.deepEqual(env.saved(),changed);
});
