// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGarage} from '../src/garage.js';
import {MAX_CREDITS} from '../src/garage-catalog.js';
import {freshCareer,awardClassification,validateCareer} from '../src/underground-rules.js';
import {championshipRows,enterEvent,eventBoard,eventURL} from '../src/underground-entry.js';

const win = [5,0,1,2,3,4], second = [0,5,1,2,3,4], last = [0,1,2,3,4,5];
const rank = rounds=>championshipRows(rounds).findIndex(row=>row.driver.id===5)+1;
const state = (career=freshCareer())=>({garage:createGarage(),career});
function finish(origin,id,order=win) {
  const event = eventBoard(origin.career).find(row=>row.id===id);
  const {credits,career} = awardClassification(origin,event,order,rank);
  return {garage:{...origin.garage,credits},career};
}

test('each Nightshift rival unlocks at the displayed REP and pays the bonus only on the first win',()=>{
  for(const [id,driver,need,bonus] of [
    ['luca',4,0,180],['rory',3,12,240],['emi',2,30,320],['kit',1,55,420],['mara',0,90,600]
  ]) {
    const ready = state({...freshCareer(),reputation:need});
    if(need) {
      const short = state({...freshCareer(),reputation:need-1});
      assert.throws(()=>enterEvent(short,id,'race'),/Unavailable/);
      assert.throws(()=>finish(short,id),/locked/);
    }
    const {event} = enterEvent(ready,id,'race');
    assert.deepEqual([event.rivalId,event.environment,event.need,event.bonus],[driver,'night',need,bonus]);
    // Accumulate real classifications for settlement. A lost challenge
    // doesn't consume a bounty. Passing the named driver is sufficient.
    let progress = state();
    while(progress.career.reputation<need) progress=finish(progress,'ridge');
    const lost = finish(progress,id,last);
    assert.equal(lost.career.beaten,0);
    assert.equal(lost.career.last.credits,120);
    const order = last.filter(n=>n!==driver);
    order.push(driver);
    const first = finish(lost,id,order);
    assert.deepEqual(first.career.last,{id,place:5,credits:160+bonus,rep:15,firstWin:true,cupPlace:null});
    assert.equal(first.career.beaten,1<<driver);
    const repeat = finish(first,id);
    assert.deepEqual(repeat.career.last,{id,place:1,credits:460,rep:16,firstWin:false,cupPlace:null});
  }
});

test('a championship tie goes to the last better finish and the next season keeps prior prizes',()=>{
  let s=state();
  assert.throws(()=>enterEvent(s,'cup-2','race'),/Unavailable/);
  for(const [i,order] of [second,win,second,win].entries()) {
    s=finish(s,'cup-'+(i+1),order);
    if(i<3)assert.equal(s.career.last.cupPlace,null);
  }
  const rows=championshipRows(s.career.rounds);
  assert.deepEqual(rows.slice(0,2).map(r=>[r.driver.id,r.points]),[[5,32],[0,32]]);
  assert.deepEqual(s.career.last,{id:'cup-4',place:1,credits:1560,rep:37,firstWin:false,cupPlace:1});
  const interim=finish(s,'crucible');
  assert.deepEqual(interim.career.rounds,s.career.rounds);
  const next=finish(interim,'cup-1',last);
  assert.equal(next.career.cups,1);
  assert.equal(next.garage.credits,interim.garage.credits+120);
  assert.deepEqual(next.career.rounds,[last]);
  assert.throws(()=>awardClassification(next,{kind:'cup',id:'cup-4'},win,rank),/Wrong championship/);
});

test('bad orders are rejected and the receipt reports only headroom at both balance limits',()=>{
  for(const order of [[],win.slice(1),[...win,6],[5,0,1,2,4,4],[5,0,1,2,3,6],[5,0,1,2,3,4.1]])
    assert.throws(()=>finish(state(),'ridge',order));
  const paid=finish(state(),'speedway');
  const career=validateCareer({...paid.career,starts:10000000,reputation:99999997});
  const capped=finish({garage:{...paid.garage,credits:MAX_CREDITS-5},career},'luca');
  assert.equal(capped.garage.credits,MAX_CREDITS);
  assert.equal(capped.career.reputation,99999999);
  assert.deepEqual([capped.career.last.credits,capped.career.last.rep],[5,2]);
  const full=finish(capped,'ridge');
  assert.deepEqual([full.career.last.credits,full.career.last.rep],[0,0]);
  for (const bad of [{beaten:32},{rounds:[win,win,win,win]},{last:{...paid.career.last,cupPlace:1}},
    {last:{...paid.career.last,firstWin:true}},{last:{...paid.career.last,id:'cup-3'}}])
    assert.throws(()=>validateCareer({...paid.career,...bad}));
});

test('event links remain relative to a repository subpath and carry only the event and origin',()=>{
  const origin={...state(),key:'a'.repeat(32)+'.3.2'};
  for(const event of eventBoard(origin.career)){
    const url=new URL(eventURL(origin,event),'https://example.invalid/Circuit-Overdrive/underground.html');
    assert.equal(url.pathname,'/Circuit-Overdrive/'+(event.kind==='derby'?'total-destruction':'index')+'.html');
    assert.deepEqual([...url.searchParams],[['underground',event.id],['origin',origin.key]]);
  }
});
