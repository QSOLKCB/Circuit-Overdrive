// SPDX-License-Identifier: Apache-2.0
import {createGarageVault,GARAGE_SLOT} from './garage-vault.js';
import {garageModel} from './garage-catalog.js';
import {createGarageScene} from './garage-scene.js';
import {readOrigin} from './underground-save.js';
import {activeCar,eventBoard,eventURL,championshipRows} from './underground-entry.js';
import {RIVALS,PURSE,CUP_BONUS} from './underground-rules.js';
import {PLAYER_ID,FIELD} from './field.js';
import {CALENDAR} from './championship.js';
import {track} from './track.js';
import {ridge} from './ridge.js';
import {DERBY_ARENAS} from './derby-arenas.js';
import {drawCoursePreview} from './map.js';

const $ = id=>document.getElementById(id);
const node = (tag,text) => {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
};
const fmt = n=>n.toLocaleString('en-US');
const tabs = ['meets','rivals','cup'];
const notice = text=>{ $('notice').textContent=text; $('notice').hidden=false; };
let origin, scene, angle=0;
const canvas=$('preview');

function preview() {
  try {
    scene ??= createGarageScene(canvas,Math.min(2,devicePixelRatio));
    const garage=origin?.garage ?? null;
    const {modelId,ownedVehicleId}=garage ? activeCar(garage) : {modelId:'cinder-two'};
    scene.draw({garage,modelId,ownedVehicleId,camera:['front','rear','side'][angle]});
  } catch {
    $('identity').textContent='Car preview unavailable';
    $('view').disabled=true;
  }
}
$('view').onclick=()=>{angle=(angle+1)%3;preview();};
new ResizeObserver(preview).observe(canvas);
canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
canvas.addEventListener('webglcontextrestored',()=>{scene?.dispose();scene=null;preview();});

function badge(event) {
  if(event.kind==='rival') {
    const number=node('strong','#'+FIELD[event.rivalId].number);
    number.style.setProperty('--paint',FIELD[event.rivalId].color);
    return number;
  }
  const map=document.createElement('canvas');
  map.width=102; map.height=56; map.setAttribute('aria-hidden','true');
  if(event.kind==='derby') {
    const arena=DERBY_ARENAS[event.arena], ctx=map.getContext('2d');
    ctx.translate(51,28);ctx.scale(.78,.78);
    ctx.strokeStyle='#e7f2ed';ctx.lineWidth=4;
    ctx.beginPath();
    for(const [x,z] of arena.boundary)ctx.lineTo(x,z);
    ctx.closePath();ctx.stroke();
    ctx.fillStyle='#ffcc4d';
    for(const car of arena.spawns)ctx.fillRect(car.x-2,car.z-3,4,6);
  } else drawCoursePreview(map,event.course==='speedway'?track:ridge);
  return map;
}

function eventRow(event) {
  const {career}=origin;
  const locked=event.need>career.reputation;
  const row=document.createElement(locked?'div':'a');
  row.id='event-'+event.id;
  row.className='event '+event.kind+(locked?' locked':'');
  if(!locked) row.href=eventURL(origin,event);
  const copy=document.createElement('div');
  const beaten=event.kind==='rival' && (career.beaten & (1<<event.rivalId));
  const venue=event.course==='speedway'?'Speedway':'Redline Ridge';
  const detail=event.kind==='derby'?'Derby · '+DERBY_ARENAS[event.arena].surface :
    event.kind==='rival' ? venue+' · '+(beaten?'Defeated':'Nightshift') :
    (event.course==='speedway'?'3 laps':'Sprint')+' · '+(event.environment==='night'?'Nightshift':'Day');
  copy.append(node('small',detail),node('h3',event.name));
  const reward=document.createElement('div');
  reward.className='prize';
  const bounty=event.kind==='rival'&&!beaten;
  reward.append(node('small',locked?'Unlock':bounty?'Win bonus':beaten?'Rematch':'1st place'),
    node('b',locked?event.need+' REP':(bounty?'+'+event.bonus:PURSE[0])+' CR'));
  row.append(badge(event),copy,reward,node('span',locked?'—':'→'));
  return row;
}

function show(tab) {
  const {career}=origin, rows=eventBoard(career);
  for(const id of tabs)$(id).setAttribute('aria-pressed',String(id===tab));
  const group=rows.filter(event=>tab==='meets'?['race','derby'].includes(event.kind):
    event.kind===(tab==='cup'?'cup':'rival'));
  $('brief').textContent=tab==='meets'?'Every classified finish earns 120–460 credits and 4–16 REP. Free entry.':
    tab==='rivals'?'Finish ahead of your rival for a one-time bonus and 10 extra REP. Rematches pay the regular purse.':
    'Four rounds on the World Overdrive calendar. Earn points at each flag and a final bonus of '+CUP_BONUS.at(-1)+'–'+fmt(CUP_BONUS[0])+' credits.';
  $('events').replaceChildren(...group.map(eventRow));
  $('standings').hidden=tab!=='cup';
  if(tab==='cup') {
    const {rounds,cups}=career;
    const title=rounds.length===4?'Season '+cups+' · Final standings':'Season '+(cups+1)+' · '+rounds.length+' of 4 complete';
    const list=node('ol','');
    championshipRows(rounds).forEach(({driver,points,places},i)=>{
      const item=node('li','');
      if(driver.id===PLAYER_ID)item.className='you';
      item.append(node('b',rounds.length?'P'+(i+1):'—'),node('span',driver.id===PLAYER_ID?'You':driver.name),
        node('span',places.map(p=>'P'+p).join('  ')),node('b',points+' pts'));
      list.append(item);
    });
    $('standings').replaceChildren(node('small',title),list);
  }
}
function board() {
  const {garage,career}=origin, car=activeCar(garage);
  $('first').hidden=true;
  $('pick').hidden=false;
  $('balance').textContent=fmt(garage.credits);
  $('rep').textContent=fmt(career.reputation);
  $('finishes').textContent=fmt(career.starts);
  $('model').textContent=garageModel(car.modelId).displayName;
  if(car.ownedVehicleId) {
    $('identity').textContent='Bay 0'+(1+garage.bays.findIndex(b=>b?.ownedVehicleId===car.ownedVehicleId))+' / Active';
    const upgrades=Object.entries(car.build.parts).filter(([key,value])=>key!=='paint' && value!=='stock');
    $('trim').textContent=upgrades.length?upgrades.length+' fitted upgrade'+(upgrades.length===1?'':'s'):'Stock build';
    $('car-note').textContent='Switch cars or fit parts in The Garage between events. Derby uses your build in a reinforced competition shell.';
  }
  const last=career.last;
  if(last) {
    const event=eventBoard(career).find(e=>e.id===last.id);
    const name=event?.name ?? CALENDAR[Number(last.id.slice(-1))-1].name;
    $('receipt').hidden=false;
    $('receipt').append(node('small','Last finish · P'+last.place+(last.cupPlace?' · Cup P'+last.cupPlace:'')),
      node('b',name),node('span','+'+fmt(last.credits)+' CR · +'+last.rep+' REP'));
  }
  const next=RIVALS.find(r=>r.need>career.reputation);
  $('rep').title=next?'Next rival at '+next.need+' REP':'All rivals unlocked';
  for(const tab of tabs) $(tab).onclick=()=>show(tab);
  show(last?.id.startsWith('cup-')?'cup':RIVALS.some(r=>r.id===last?.id)?'rivals':'meets');
}

// Empty-slot onboarding uses the same explicit prepare and confirm as the
// Garage. It never offers to overwrite an invalid, older or existing save.
function onboard(error) {
  const vault=createGarageVault();
  const state=vault.load();
  if(state.reason!=='empty') {
    $('welcome').textContent='Garage unavailable';
    $('welcome-copy').textContent=error.message;
    vault.dispose();
    return;
  }
  $('welcome-copy').textContent='Start with 2,400 credits and a free loaner. Race for upgrades, challenge five rivals and chase the four-round championship.';
  $('create').hidden=false;
  const dialog=$('confirm');
  $('create').onclick=()=>{
    const plan=vault.prepareReset();
    if(!plan.accepted || vault.view.state!==null) {notice('Garage changed. Reload to continue.');return;}
    dialog.returnValue='cancel';
    dialog.onclose=async()=>{
      if(dialog.returnValue!=='create') {vault.cancel();return;}
      $('create').disabled=true;
      const result=await vault.confirm(plan.ticket);
      if(result.accepted)location.replace('./underground.html');
      else notice('Could not confirm the save. Reload to check your Garage.');
    };
    dialog.showModal();
  };
}

try {origin=readOrigin();} catch(error){onboard(error);}
if(origin) board();
if(location.hash==='#expired')notice('That entry has expired. Choose an event for your current Garage.');
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('storage',event=>{
  if(event.key===GARAGE_SLOT || event.key===null)location.reload();
});
