// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRace,startRace,stepRace,recoverCar,resetCar,carRecipe} from '../src/sim.js';
import {compileVehicleBuild,stockUpgradeBuild,stockVehicleBuild} from '../src/vehicle-builds.js';
import {GARAGE_CATALOG} from '../src/garage-catalog.js';
import {track} from '../src/track.js';
import {createStreetDraw} from '../src/scene.js';
import {bodyTransform} from '../src/touring-car.js';
import {driverIntent} from './driver.mjs';

function entryFor(modelId,changes={},ownedVehicleId='car-000001') {
  const build=structuredClone(stockUpgradeBuild(modelId,stockVehicleBuild(modelId)));
  for(const [slot,id] of Object.entries(changes)) {
    build.parts[slot]=id;
    build.inventory[slot].push(id);
  }
  return Object.freeze({modelId,ownedVehicleId,build:compileVehicleBuild(modelId,build).build});
}
function launch(entry,ticks) {
  const race=createRace(701,track,entry);
  startRace(race);
  for(let i=0;i<180+ticks;i++)stepRace(race,{throttle:1});
  return race;
}

test('all six Underground vehicles keep their compiled drive and power-to-weight on the shared contact box',()=>{
  for(const {modelId} of GARAGE_CATALOG) {
    const entry=entryFor(modelId),race=createRace(701,track,entry);
    const {recipe:source}=compileVehicleBuild(modelId,entry.build);
    const {recipe}=race.player.machine.vehicle;
    assert.deepEqual(recipe.chassis,carRecipe.chassis);
    assert.equal(recipe.mass,carRecipe.mass);
    assert.equal(recipe.drive,source.drive);
    assert.equal(recipe.tyres.grip,source.tyres.grip);
    for(const [i,[rpm,nm]] of recipe.engine.torqueCurve.entries()) {
      assert.equal(rpm,source.engine.torqueCurve[i][0]);
      assert(Math.abs(nm/recipe.mass-source.engine.torqueCurve[i][1]/source.mass)<1e-12);
    }
    assert.equal(race.entry,entry);
    assert.throws(()=>{race.entry=null;},TypeError);
    assert(!race.entrants.slice(0,-1).some(r=>r.machine));
  }
  assert.throws(()=>createRace(701,track,{...entryFor('lilt'),build:{}}),TypeError);
  assert.equal(createRace().entry,undefined);
  assert.equal(createRace().player.machine,undefined);
});

test('engine upgrades improve actual launch, paint is cosmetic and restarts and recoveries retain the build',()=>{
  const standard=launch(entryFor('cinder-two'),260);
  const painted=launch(entryFor('cinder-two',{paint:'seafoam'}),260);
  assert.deepEqual(painted.entrants,standard.entrants);
  const entry=entryFor('cinder-two',{engine:'performance',suspension:'adjustable'});
  const race=launch(entry,260);
  assert(race.player.current.speed>standard.player.current.speed);
  assert(race.player.distance>standard.player.distance);
  const machine=race.player.machine;
  assert(recoverCar(race));
  assert.equal(race.player.machine,machine);
  assert(race.player.current.compression.every(c=>c===machine.compression));
  const rival=race.entrants[0],pace=rival.ai.pace;
  assert(resetCar(rival,race.entrants,track));
  assert.equal(rival.ai.pace,pace);
  startRace(race);
  assert.equal(race.entry,entry);
  assert.deepEqual(race.player.machine.vehicle.recipe,machine.vehicle.recipe);
  assert.equal(race.player.recoveries,0);
  assert.equal(race.entrants[0].ai.pace,pace);
  const fresh=createRace(701,track,entry);
  startRace(fresh);
  assert.deepEqual(race.entrants,fresh.entrants);
});

test('Garage mesh follows all four simulated hubs, reuses uploads and only the tail brightens under brakes',()=>{
  for(const {modelId} of GARAGE_CATALOG) {
    const entry=entryFor(modelId,{paint:'oxide',tyres:'performance',exhaust:'flow'});
    const race=launch(entry,8),p=race.player.current;
    const meshes=[],draws=[];
    const draw=createStreetDraw({
      mesh(v) {
        assert(v.length && v.length%33===0 && v.every(Number.isFinite));
        meshes.push(v);
        return v;
      },
      draw(mesh,{matrix,material}){draws.push({mesh,matrix,material});}
    },entry,true);
    const root=bodyTransform(p);
    draw(p,root);
    assert.equal(draws.length,13);
    for(let i=0;i<4;i++) {
      const hub=draws[5+i*2].matrix;
      assert.deepEqual(hub,draws[6+i*2].matrix);
      for(let k=0;k<3;k++)assert(Math.abs(hub[12+k]-race.player.vehicle.wheels[i].position[k])<1e-5);
    }
    const previous=draws.splice(0);
    draw({...p,brake:1},root);
    assert.equal(meshes.length,13);
    assert.equal(previous[3].material.emission,draws[3].material.emission);
    assert(previous[4].material.emission<draws[4].material.emission);
  }
});

test('stock loaner can beat every rival using ordinary keyboard commands on Speedway',{timeout:180000},()=>{
  const entry=entryFor('cinder-two',{},null),race=launch(entry,0);
  while(race.phase==='racing' && race.elapsedTicks<11000)stepRace(race,driverIntent(race.player.current,36,0,track));
  assert.equal(race.phase,'finished');
  assert.equal(race.order[0],race.player);
  assert.equal(race.player.lapTicks.length,3);
  assert.equal(race.player.recoveries,0);
});
