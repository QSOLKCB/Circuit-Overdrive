// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {carSnapshots,loadInspector} from '../scripts/inspect-cars.mjs';
import {GARAGE_CATALOG} from '../src/garage-catalog.js';
import {FIELD} from '../src/field.js';
import {carRecipe} from '../src/sim.js';
import {touringMeshes} from '../src/touring-car.js';

test('unrecognised FOUNDRY code is rejected before import',async()=>{
  await assert.rejects(loadInspector(Buffer.from('throw Error("executed")')),/Expected FOUNDRY/);
});

test('inspection includes stock and fitted cars, Rocket and both touring grids with four wheels',()=>{
  const cars=new Map();
  for(const {id,profile,buffer} of carSnapshots()) {
    const data=Buffer.from(buffer),size=data.readUInt32LE(12);
    assert.equal(data.toString('ascii',0,4),'glTF');
    assert.equal(data.readUInt32LE(8),data.length);
    const model=JSON.parse(data.toString('utf8',20,20+size));
    assert.equal(model.buffers[0].byteLength,data.length-28-size);
    const triangles=model.nodes.reduce((sum,node)=>{
      const {POSITION}=model.meshes[node.mesh].primitives[0].attributes;
      return sum+model.accessors[POSITION].count/3;
    },0);
    assert(triangles>0&&triangles<=(profile==='compact'?2000:4000),id+' triangle budget');
    cars.set(id,model);
  }
  assert.equal(cars.size,2*GARAGE_CATALOG.length+3*FIELD.length);
  for(const {modelId} of GARAGE_CATALOG){
    const bytes=id=>cars.get(id).buffers[0].byteLength;
    assert(bytes(modelId+'-flow')>bytes(modelId),'fitted exhaust is present');
  }
  for(const {number} of FIELD) {
    const {meshes,nodes}=cars.get('rocket-'+number);
    const wheels=nodes.filter(n=>meshes[n.mesh].name==='wheel');
    assert.deepEqual(wheels.map(n=>n.matrix.slice(12,15)),
      [[-.79,-.46,-1.29],[.79,-.46,-1.29],[-.79,-.46,1.29],[.79,-.46,1.29]]);
  }
  const {track,wheelbase,radius}=carRecipe.wheel;
  for(const night of [false,true]) {
    const car=touringMeshes({mesh:v=>v},night);
    for(const {id,number} of FIELD) {
      const {meshes,nodes,materials}=cars.get('touring-'+number+(night?'-night':'-day'));
      assert.equal(meshes.some(m=>m.name==='projectors'),night);
      const body=meshes.find(m=>m.name==='shell').primitives[0];
      assert.deepEqual(materials[body.material].pbrMetallicRoughness.baseColorFactor,[...car.liveries[id].paint.color,1]);
      for(const name of ['tyre','rim']) {
        const hubs=nodes.filter(n=>meshes[n.mesh].name===name);
        assert.equal(hubs.length,4);
        for(const x of [-track/2,track/2])for(const z of [-wheelbase/2,wheelbase/2])
          assert(hubs.some(({matrix:m})=>Math.hypot(m[12]-x,m[13]-radius,m[14]-z)<1e-6));
      }
    }
  }
});
