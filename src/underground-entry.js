// SPDX-License-Identifier: Apache-2.0
import {FIELD,PLAYER_ID} from './field.js';
import {CALENDAR,championshipStandings} from './championship.js';
import {stockVehicleBuild} from './vehicle-builds.js';
import {readOrigin,commitResult} from './underground-save.js';
import {RIVALS,awardClassification,checkedOrder} from './underground-rules.js';
import {track} from './track.js';
import {ridge} from './ridge.js';
import {PENALTY_TICKS, TOTAL_LAPS, stepRace} from './sim.js';
import {DERBY_ARENAS} from './derby-arenas.js';
import {stepDerbyRound} from './derby.js';

const courses = {speedway:track,ridge};
export const championshipRows = rounds => championshipStandings(rounds.map(
  ids=>({classification:ids.map(id=>({id}))})));
const cupRank = rounds => championshipRows(rounds).findIndex(row=>row.driver.id===PLAYER_ID)+1;

export function activeCar(garage) {
  const owned = garage.bays.find(car=>car && car.ownedVehicleId===garage.activeVehicleId);
  const {modelId,build,ownedVehicleId} = owned ??
    {modelId:'cinder-two',build:stockVehicleBuild('cinder-two'),ownedVehicleId:null};
  return Object.freeze({modelId,build,ownedVehicleId});
}

// Only the next round can be entered. A completed season stays visible until
// the next opening flag, even across an abandoned first round of the next cup.
export function eventBoard(career) {
  const i = career.rounds.length % CALENDAR.length, cup = CALENDAR[i];
  return Object.freeze([
    {kind:'race',id:'speedway',name:'Speedway Nights',course:'speedway',environment:'night',seed:151},
    {kind:'race',id:'ridge',name:'Ridge Run',course:'ridge',environment:'day',seed:152},
    {kind:'cup',id:'cup-'+(i+1),name:'Round '+(i+1)+' · '+cup.name,
      course:cup.course.id,environment:i%2?'night':'day',seed:cup.seed},
    ...Object.values(DERBY_ARENAS).map((arena,j)=>({kind:'derby',id:arena.id,
      name:arena.name,arena:arena.id,seed:155+j})),
    ...RIVALS.map(({id,driver,course,bonus,need},j)=>({kind:'rival',id,course,seed:160+j,
      name:FIELD[driver].name,rivalId:driver,environment:'night',bonus,need}))
  ].map(event=>Object.freeze({rivalId:null,need:0,...event})));
}

export function eventURL(origin,event) {
  const page = event.kind==='derby' ? 'total-destruction' : 'index';
  return './'+page+'.html?'+new URLSearchParams({underground:event.id,origin:origin.key});
}

function crossedFinish({course,player,elapsedTicks,entrants,order}) {
  if (entrants[PLAYER_ID]!==player || player.finishTicks!==player.elapsedTicks ||
      player.finishTicks!==elapsedTicks+PENALTY_TICKS*player.recoveries ||
      order.some((row,i)=>row!==entrants[row.id] || row.position!==i+1)) return false;
  if (course.closed) return player.lap===TOTAL_LAPS && player.lapTicks.length===TOTAL_LAPS &&
    player.lapTicks.every(t=>Number.isSafeInteger(t) && t>0) &&
    player.lapTicks.reduce((sum,t)=>sum+t,0)===player.finishTicks;
  return player.nextGate===course.gates.length && player.splitTicks.length===course.gates.length-2 &&
    player.splitTicks.every((t,i,a)=>Number.isSafeInteger(t) && t>(a[i-1] ?? 0) && t<player.finishTicks);
}

// A URL selects a challenge, never a result, purse, driver, build or balance.
// The one-use session keeps the live simulation reference and captures the
// official classification inside the very tick which produced it.
export function enterEvent(origin,id,mode) {
  const event = eventBoard(origin.career).find(item=>item.id===id);
  const derby = mode==='derby';
  if (!event || !['race','derby'].includes(mode) || derby!==(event.kind==='derby') ||
      origin.career.reputation<event.need) throw RangeError('Unavailable career event');
  const car = activeCar(origin.garage);
  let live = null, finish = null, closed = false, driven = 0, ticks = 0;
  const belongs = run => run && run.entry===car && run.seed===event.seed &&
    (derby ? run.world.arena===DERBY_ARENAS[event.arena] : run.course===courses[event.course]);
  function begin(run) {
    if (closed || live || !belongs(run) || (derby ? run.result || run.ticks!==0 :
        run.phase!=='countdown' || run.countdownTicks!==180 || run.elapsedTicks!==0))
      throw RangeError('Expected a new grid for this career entry');
    live = run;
    driven = ticks = 0;
  }
  function abandon() {
    live = finish = null;
  }
  function step(run,command) {
    if (!live || run!==live || closed || finish || !belongs(run) ||
        ticks!==(derby ? run.ticks : run.elapsedTicks) ||
        (derby ? run.result : run.player.finishTicks!==null || !['countdown','racing'].includes(run.phase)))
      throw RangeError('This event is no longer running');
    const driving = derby ? run.scores[PLAYER_ID].eliminatedTick===null : run.phase==='racing';
    const result = derby ? stepDerbyRound(run,command) : stepRace(run,command);
    if (driving && (command.throttle>.05 || command.brake>.05)) driven++;
    ticks = derby ? run.ticks : run.elapsedTicks;
    if (derby && run.result) {
      if (run.result.reason==='technical-stop') finish = {error:'Technical stop. No payout.'};
      else finish = {order:checkedOrder(run.result.standings.map(row=>row.id))};
    } else if (!derby && driving && run.phase==='finished' && crossedFinish(run)) {
      finish = {order:checkedOrder(run.order.map(row=>row.id))};
    }
    return result;
  }
  async function settle(run) {
    if (closed || run!==live || !finish || !belongs(run)) return 'No eligible result. No payout.';
    closed = true; // Includes the interval before a pending Web Lock is granted.
    if (finish.error) return finish.error;
    if (driven<60) return 'Drive for at least one second to qualify. No payout.';
    const {order} = finish;
    const result = await commitResult(origin,snapshot=>awardClassification(snapshot,event,order,cupRank));
    if (!result.accepted) {
      if (result.reason==='verification-failed') return 'Save unverified. Check the last result in The Underground.';
      if (result.reason==='conflict') return 'Garage changed during the event. No payout.';
      return 'No payout. Save unavailable ('+result.reason+'). Check your Garage.';
    }
    const {credits,rep,firstWin,cupPlace} = result.garage.career.last;
    const rival = event.kind==='rival' ? (firstWin ? 'First win bonus included. ' :
      order.indexOf(PLAYER_ID)<order.indexOf(event.rivalId) ? 'Rematch won. ' : 'Rival finished ahead. ') : '';
    return rival+(cupPlace ? 'Championship P'+cupPlace+' · ' : '')+
      '+'+credits+' credits · +'+rep+' REP · Saved';
  }
  return Object.freeze({event,car,begin,abandon,step,settle});
}

export function openUnderground(mode) {
  const params = new URLSearchParams(location.search);
  if (!params.has('underground')) return null; // Practice never reads or writes a career.
  try {
    const origin = readOrigin();
    if (params.size!==2 || params.get('origin')!==origin.key) throw RangeError('Expired entry');
    return enterEvent(origin,params.get('underground'),mode);
  } catch {
    location.replace('./underground.html#expired');
    return null;
  }
}
