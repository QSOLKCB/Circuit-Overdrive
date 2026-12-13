// SPDX-License-Identifier: Apache-2.0
// Save data contains driver IDs and integers, never a callback, vehicle recipe
// or unresolved claim. No entry exists in storage for an unfinished event.
import {garageArray, garageInteger, garageRecord} from './garage-data.js';
import {FIELD, PLAYER_ID} from './field.js';
import {MAX_CREDITS} from './garage-catalog.js';

export const RIVALS = Object.freeze([
  {id:'luca', driver:4, need:0, course:'speedway', bonus:180},
  {id:'rory', driver:3, need:12, course:'ridge', bonus:240},
  {id:'emi', driver:2, need:30, course:'speedway', bonus:320},
  {id:'kit', driver:1, need:55, course:'ridge', bonus:420},
  {id:'mara', driver:0, need:90, course:'speedway', bonus:600}
].map(Object.freeze));

const events = new Set(['speedway','ridge','crucible','iron-pit','cup-1','cup-2','cup-3','cup-4',
  ...RIVALS.map(r=>r.id)]);
const limit = 99999999;
const fields = ['version','reputation','starts','beaten','cups','rounds','last'];
export function freshCareer() {
  return Object.freeze({version:1,reputation:0,starts:0,beaten:0,cups:0,rounds:Object.freeze([]),last:null});
}

export function checkedOrder(order) {
  const ids = garageArray(order,FIELD.length,FIELD.length,'Classified field');
  for (const id of ids) garageInteger(id,0,FIELD.length-1,'Classified driver');
  if (new Set(ids).size !== ids.length) throw RangeError('Repeated driver in finish order');
  return Object.freeze(ids);
}

export function validateCareer(value) {
  const c = garageRecord(value,fields,'Underground career');
  if (c.version !== 1) throw RangeError('Unsupported Underground career');
  garageInteger(c.starts,0,limit,'Classified events');
  garageInteger(c.reputation,0,Math.min(limit,c.starts*100),'Reputation');
  garageInteger(c.beaten,0,31,'Defeated rivals');
  garageInteger(c.cups,0,Math.floor(c.starts/4),'Completed championships');
  c.rounds = Object.freeze(garageArray(c.rounds,0,4,'Championship results').map(checkedOrder));
  const complete = c.rounds.length===4;
  const rivalWins = RIVALS.filter(r=>c.beaten & (1<<r.driver));
  if ((complete && !c.cups) || (c.cups && !c.rounds.length) ||
      c.cups*4 + (complete ? 0 : c.rounds.length) + rivalWins.length > c.starts ||
      rivalWins.some(r=>c.reputation<r.need) || c.reputation<c.starts ||
      (c.last===null)!==(c.starts===0)) throw RangeError('Inconsistent career history');
  if (c.last!==null) {
    const row = garageRecord(c.last,['id','place','credits','rep','firstWin','cupPlace'],'Last classification');
    if (!events.has(row.id)) throw RangeError('Unknown Underground event');
    garageInteger(row.place,1,FIELD.length,'Finishing position');
    garageInteger(row.credits,0,1800,'Prize credits');
    garageInteger(row.rep,0,Math.min(100,c.reputation),'Prize reputation');
    const rival = RIVALS.find(r=>r.id===row.id);
    if (typeof row.firstWin!=='boolean' || (row.firstWin &&
        (!rival || !(c.beaten & (1<<rival.driver)) || row.place===FIELD.length))) throw RangeError('Invalid rival bonus');
    if (row.id.startsWith('cup-') && (row.id!=='cup-'+c.rounds.length ||
        c.rounds.at(-1)[row.place-1]!==PLAYER_ID)) throw RangeError('Wrong championship result');
    if (row.id==='cup-4') garageInteger(row.cupPlace,1,FIELD.length,'Championship position');
    else if (row.cupPlace!==null) throw RangeError('Unexpected championship position');
    c.last = Object.freeze(row);
  }
  return Object.freeze(c);
}

// First to sixth. All prizes are local Garage credits, with no buy-in.
export const PURSE = Object.freeze([460,360,280,210,160,120]);
const respect = [16,12,9,7,5,4];
export const CUP_BONUS = Object.freeze([1100,750,520,350,260,180]);

export function awardClassification({garage,career},event,order,cupRank) {
  const ids = checkedOrder(order);
  const place = ids.indexOf(PLAYER_ID)+1;
  const rival = RIVALS.find(r=>r.id===event.id);
  const firstWin = !!rival && !(career.beaten & (1<<rival.driver)) && place-1<ids.indexOf(rival.driver);
  let {beaten,rounds,cups} = career;
  let credits = PURSE[place-1], rep = respect[place-1], cupPlace = null;
  if (rival && career.reputation<rival.need) throw RangeError('Rival locked');
  if (firstWin) { beaten |= 1<<rival.driver; credits += rival.bonus; rep += 10; }
  if (event.kind==='cup') {
    rounds = rounds.length===4 ? [ids] : [...rounds,ids];
    if (event.id!=='cup-'+rounds.length) throw RangeError('Wrong championship round');
    if (rounds.length===4) {
      cupPlace = garageInteger(cupRank(rounds),1,FIELD.length,'Final championship position');
      credits += CUP_BONUS[cupPlace-1];
      rep += 5+respect[cupPlace-1];
      cups++;
    }
  }
  // Never wrap balances or announce more than the wallet can receive.
  credits = Math.min(credits,MAX_CREDITS-garage.credits);
  rep = Math.min(rep,limit-career.reputation);
  const last = {id:event.id,place,credits,rep,firstWin,cupPlace};
  return {credits:garage.credits+credits, career:validateCareer({version:1,starts:career.starts+1,
    reputation:career.reputation+rep,beaten,cups,rounds,last})};
}
