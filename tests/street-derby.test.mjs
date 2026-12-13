// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {createDerbyRound,DERBY_TICK_LIMIT,stepDerbyRound} from '../src/derby.js';
import {createDerbyRecorder} from '../src/derby-replay.js';
import {stepDerbyTick,streetCalibration} from '../src/crash-damage.js';
import {PLAYER_ID} from '../src/field.js';
import {GARAGE_CATALOG} from '../src/garage-catalog.js';
import {stockVehicleBuild,stockUpgradeBuild,validateVehicleBuild} from '../src/vehicle-builds.js';

const gas={throttle:1,brake:0,steer:0};
const grid={arena:'crucible',seed:155,revision:'f'.repeat(40)};
function car(fitted={},modelId='cinder-two'){
  const stock=stockVehicleBuild(modelId);
  if(!Object.keys(fitted).length)return Object.freeze({modelId,ownedVehicleId:'car-000001',build:stock});
  const setup=structuredClone(stockUpgradeBuild(modelId,stock));
  for(const [slot,id] of Object.entries(fitted)){
    setup.parts[slot]=id;
    setup.inventory[slot].push(id);
  }
  return Object.freeze({modelId,ownedVehicleId:'car-000001',build:validateVehicleBuild(modelId,setup)});
}
function run(entry,ticks=60,command=gas){
  const round=createDerbyRound({...grid,entry});
  for(let i=0;i<ticks;i++)stepDerbyRound(round,command);
  return round;
}

test('Underground uses the admitted entry and prevents exporting a stock v6 tape',()=>{
  const entry=car(),round=run(entry,0);
  assert.equal(round.entry,entry);
  assert.throws(()=>{round.entry=car();},TypeError);
  assert.throws(()=>createDerbyRecorder(round),/v6/);
  assert.doesNotThrow(()=>createDerbyRecorder(run(null,0)));
  assert.doesNotThrow(()=>run(Object.freeze({...entry,ownedVehicleId:null}),0));
  for(const invalid of [{...entry},Object.freeze({...entry,ownedVehicleId:'car-000000'}),
    Object.freeze({...entry,recipe:{}}),Object.freeze({...entry,build:{}}),
    Object.freeze({...entry,get build(){assert.fail('read accessor');}})]){
    assert.throws(()=>run(invalid,0),err=>err instanceof TypeError||err instanceof RangeError);
  }
});

test('raw, omitted, repeated and foreign calibrations cannot alter an accepted grid',()=>{
  const a=run(car(),0),b=run(car({engine:'performance'}),0),stock=run(null,0);
  const before=structuredClone(a.world.cars),commands=Array(6).fill(gas);
  assert.throws(()=>streetCalibration(a.world,b.entry),/uncalibrated/);
  for(const options of [undefined,{...a.calibration},b.calibration,{competitive:true,street:{id:PLAYER_ID,drive:Infinity}}]){
    assert.throws(()=>stepDerbyTick(a.world,commands,options),/original derby calibration/);
  }
  assert.throws(()=>stepDerbyTick(stock.world,commands,a.calibration),/original derby calibration/);
  assert.deepEqual(a.world.cars,before);
  assert.equal(a.world.tick,0);
  assert.doesNotThrow(()=>stepDerbyRound(a,gas));
});

test('the compiled powertrain changes actual motion before contact while paint and rival trajectories are independent',()=>{
  const stock=run(car()),start=stock.world.cars[PLAYER_ID].vz;
  const speeds=new Set(GARAGE_CATALOG.map(({modelId})=>run(car({},modelId)).world.cars[PLAYER_ID].vz));
  assert.equal(speeds.size,6);
  for(const part of [{engine:'street'},{intake:'duct'},{exhaust:'flow'},{gearbox:'short'},{finalDrive:'adjustable'}]){
    const field=run(car(part)).world.cars;
    assert(field[PLAYER_ID].vz>start);
    assert.deepEqual(field.slice(0,PLAYER_ID),stock.world.cars.slice(0,PLAYER_ID));
  }
  assert(run(car({gearbox:'long'})).world.cars[PLAYER_ID].vz<start);
  assert.deepEqual(run(car({paint:'midnight'})).world.cars,stock.world.cars);
});

test('steering, grip and suspension affect the driven path with identical inputs',()=>{
  const corner=parts=>run(car(parts),60,{...gas,steer:.65}).world.cars[PLAYER_ID];
  const baseline=corner({});
  assert.notEqual(corner({steering:'quick'}).spin,baseline.spin);
  assert.notEqual(corner({tyres:'performance'}).x,baseline.x);
  assert.notEqual(corner({suspension:'adjustable'}).yaw,baseline.yaw);
});

test('the two Underground grids retain six physical cars through deterministic official results',()=>{
  const entry=car({engine:'performance',steering:'quick',tyres:'performance'});
  function finish(arena,seed){
    const round=createDerbyRound({arena,seed,entry});
    while(!round.result&&round.ticks<DERBY_TICK_LIMIT)stepDerbyRound(round,gas);
    assert(round.result&&round.result.reason!=='technical-stop');
    assert.equal(round.result.standings.length,6);
    assert(round.world.cars.some(body=>body.damage.engine||body.damage.tyres));
    assert.throws(()=>stepDerbyRound(round,gas),/settled/);
    return round.result;
  }
  for(const [arena,seed] of [['crucible',155],['iron-pit',156]]){
    assert.deepEqual(finish(arena,seed),finish(arena,seed));
  }
});
