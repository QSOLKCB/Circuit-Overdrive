// SPDX-License-Identifier: Apache-2.0
// bun scripts/inspect-cars.mjs ../FOUNDRY
// Development-only snapshots of the game's own geometry. Nothing is installed
// in the browser, written to disk or loaded from the network.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {GARAGE_CATALOG} from '../src/garage-catalog.js';
import {garageVehicleGeometry} from '../src/garage-geometry.js';
import {bodyTransform,touringMeshes,wheelTransforms} from '../src/touring-car.js';
import {createRace,rideHeight} from '../src/sim.js';
import {rocketRacer,rocketWheel,rocketWheelCenter} from '../src/rocket-scene.js';
import {FIELD} from '../src/field.js';

const inspector={
  repository:'QSOLKCB/FOUNDRY',commit:'366eeb755ec2dfcaad4fa8af287f48352a447064',
  path:'foundry/glb.js',sha256:'38ad1b1673a542dddfe6e574cd76a828dd410f5e33e3b80a0360ff1641165bf2'
};
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function loadInspector(source) {
  if(sha256(source)!==inspector.sha256)throw Error('Expected FOUNDRY '+inspector.commit+' '+inspector.path);
  // Import exactly the checked bytes of this standalone ES module. Bun
  // limits long data URLs and Node's ES module loader does not accept blobs.
  if(!process.versions.bun)return import('data:text/javascript;base64,'+source.toString('base64'));
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{return await import(url);}finally{URL.revokeObjectURL(url);}
}

// One interleaved WebGL batch per mesh. Preserve metres, +Y up, -Z forward.
// As in the vertex shader, normalise the normals. Material factors capture
// paint and wheel tint, not the game's dynamic lighting or shader patterns.
function staticGLB(parts,materials={},instances={}) {
  const gltf={asset:{version:'2.0',generator:'Circuit Overdrive'},scene:0,scenes:[{nodes:[]}],
    buffers:[{byteLength:0}],bufferViews:[],accessors:[],meshes:[],materials:[],nodes:[]};
  const chunks=[];
  for(const [name,v] of Object.entries(parts)) {
    if(!(v instanceof Float32Array)||!v.length||v.length%33||!v.every(Number.isFinite))
      throw Error('Invalid triangle batch '+name);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const data=Buffer.alloc(v.byteLength);
    for(let i=0;i<v.length;i+=11) {
      const length=Math.hypot(v[i+3],v[i+4],v[i+5]);
      if(!length)throw Error('Zero normal in '+name);
      for(let k=0;k<3;k++) {
        min[k]=Math.min(min[k],v[i+k]);
        max[k]=Math.max(max[k],v[i+k]);
      }
      for(let j=0;j<11;j++)data.writeFloatLE(j>=3&&j<6?v[i+j]/length:v[i+j],(i+j)*4);
    }
    const bufferView=gltf.bufferViews.push({buffer:0,byteOffset:gltf.buffers[0].byteLength,
      byteLength:data.length,byteStride:44,target:34962})-1;
    chunks.push(data);
    gltf.buffers[0].byteLength+=data.length;
    const attribute=(byteOffset,type='VEC3',bounds={})=>gltf.accessors.push({
      bufferView,byteOffset,componentType:5126,count:v.length/11,type,...bounds})-1;
    const attributes={POSITION:attribute(0,'VEC3',{min,max}),NORMAL:attribute(12),
      COLOR_0:attribute(24),TEXCOORD_0:attribute(36,'VEC2')};
    const {color=[1,1,1],metalness=0,roughness=1}=materials[name]??{};
    const material=gltf.materials.push({name,doubleSided:true,pbrMetallicRoughness:{
      baseColorFactor:[...color,1],metallicFactor:metalness,roughnessFactor:roughness}})-1;
    const mesh=gltf.meshes.push({name,primitives:[{attributes,material}]})-1;
    for(const matrix of instances[name]??[undefined]){
      gltf.scenes[0].nodes.push(gltf.nodes.push({mesh,matrix:matrix&&Array.from(matrix)})-1);
    }
  }
  const json=Buffer.from(JSON.stringify(gltf)),size=(json.length+3)&~3;
  const buffer=new ArrayBuffer(28+size+gltf.buffers[0].byteLength),out=Buffer.from(buffer);
  out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(size,12);out.write('JSON',16);
  json.copy(out,20);out.fill(32,20+json.length,20+size);
  out.writeUInt32LE(gltf.buffers[0].byteLength,20+size);out.write('BIN\0',24+size);
  let offset=28+size;
  for(const chunk of chunks)offset+=chunk.copy(out,offset);
  return buffer;
}

export function* carSnapshots() {
  for(const {modelId} of GARAGE_CATALOG) {
    yield {id:modelId,profile:'compact',buffer:staticGLB(garageVehicleGeometry(modelId))};
    const fitted=garageVehicleGeometry(modelId,'factory',{tyres:'performance',exhaust:'flow'});
    yield {id:modelId+'-flow',profile:'compact',buffer:staticGLB(fitted)};
  }
  // Rocket racers have a separate hub layout. At spawn all springs are extended.
  const wheel=rocketWheel();
  const hubs=[0,1,2,3].map(i=>[1,0,0,0,0,1,0,0,0,0,1,0,...rocketWheelCenter(i,0),1]);
  for(const driver of FIELD) {
    yield {id:'rocket-'+driver.number,profile:'compact',
      buffer:staticGLB({shell:rocketRacer(driver),wheel},{},{wheel:hubs})};
  }
  // Use the same tick-zero compression and hub transforms as the starting
  // grid, with a level road at the origin. FOUNDRY counts all four instances.
  const pose={...createRace().player.current,x:0,y:rideHeight,z:0,pitch:0,yaw:0,roll:0};
  for(const night of [false,true]) {
    const car=touringMeshes({mesh:v=>v},night);
    const {shell,detail,glass,lamps,projectors,tyre,rim}=car;
    const wheels=wheelTransforms(car.rig,pose,bodyTransform(pose));
    for(const {id,number} of FIELD) {
      const {paint,graphics}=car.liveries[id];
      const parts={shell,detail,glass,lamps,graphics,tyre,rim};
      if(night)parts.projectors=projectors;
      const materials={shell:paint,tyre:car.tyreMaterial,rim:car.rimMaterial};
      yield {id:'touring-'+number+(night?'-night':'-day'),profile:'touring',
        buffer:staticGLB(parts,materials,{tyre:wheels,rim:wheels})};
    }
  }
}

if(import.meta.main) {
  if(process.argv.length!==3)throw Error('Usage: bun scripts/inspect-cars.mjs PATH_TO_FOUNDRY');
  const {inspectGLB,budgetIssues,BUDGETS}=await loadInspector(readFileSync(join(process.argv[2],inspector.path)));
  const budgets={compact:BUDGETS.compact,touring:{...BUDGETS.compact,triangles:4000}};
  const cars=[];
  for(const {id,profile,buffer} of carSnapshots()) {
    const report=inspectGLB(buffer); // Throws on structural or preview admission failure.
    const issues=budgetIssues(report,budgets[profile]);
    if(issues.length)process.exitCode=1;
    cars.push({id,profile,sha256:sha256(new Uint8Array(buffer)),triangles:report.triangles,
      vertices:report.vertices,bytes:report.bytes,issues});
  }
  console.log(JSON.stringify({scope:'Static GLB structure and budgets only',inspector,budgets,cars},null,2));
}
