// SPDX-License-Identifier: Apache-2.0
import {createRocketScene} from './rocket-scene.js';
import { createHeadlightPass, selectHeadlights } from './headlights.js';
import { LitRenderer } from '../vendor/vanillajs/modules/render-lit/index.js';
import { nightFrame, courseEnvironment } from './environment.js';
import { buildNightWorld, nightStars } from './night-fixtures.js';
import { cross, normalize, multiplyMatrices } from '../vendor/vanillajs/modules/math/index.js';
import { ridgeBatches } from './ridge-scene.js';
import { skywayBatches } from './skyway-scene.js';
import { speedwayBatches } from './speedway.js';
import { bodyTransform, wheelTransforms, touringMeshes } from './touring-car.js';
import { track } from './track.js';
import { carRecipe, rideHeight } from './sim.js';
import { streetCar } from './street-car.js';
import { compileVehicleBuild, stockVehicleBuild } from './vehicle-builds.js';
import { provingVehicleGeometry } from './proving-ground-scene.js';
import { PLAYER_ID } from './field.js';
import { createDrivingEffects } from './effects.js';
import { createChaseCamera, lookAt, showroom } from './camera.js';

const LIGHT = {
  ambient:.49, sunDirection:[-.62,.84,-.44], sunColor:[1,.93,.82],
  skyTop:[.105,.49,.83], skyBottom:[.68,.85,.94], fogColor:[.68,.82,.86], fogDensity:.00125,
  near:.13, far:1650
};
const RIDGE_LIGHT = {...LIGHT, ambient:.54, skyTop:[.13,.40,.63], skyBottom:[.81,.85,.79],
  sunDirection:[-.55,.83,-.30], fogColor:[.68,.76,.74], fogDensity:.00094};
const SKYWAY_LIGHT={...LIGHT,ambient:.58,sunDirection:[-.65,.75,-.28],sunColor:[1,.84,.64],
  skyTop:[.22,.43,.64],skyBottom:[1,.72,.52],fogColor:[.83,.69,.61],fogDensity:.0010};

const shadowMaterial={color:[.025,.037,.045],pattern:'shadow',opacity:.75};
const shadowVertices=new Float32Array([
  [-1.60,-3.02,0,0], [1.60,-3.02,1,0], [1.60,3.02,1,1],
  [1.60,3.02,1,1], [-1.60,3.02,0,1], [-1.60,-3.02,0,0]
].flatMap(([x,z,u,v])=>[x,0,z,0,1,0,1,1,1,u,v]));

function columnMatrix(x,y,z,origin) {
  return [...x,0,...y,0,...z,0,...origin,1];
}

// Test a horizontal frustum against each retained 3D bounding sphere. The sky
// and valley panorama stay in one persistent batch independent of the vehicle.
function visible(bounds,eye,forward,horizontalSlope,far) {
  if(!bounds) return true;
  const x=bounds.x-eye[0], y=bounds.y-eye[1], z=bounds.z-eye[2];
  const depth=x*forward[0]+y*forward[1]+z*forward[2];
  if(depth < -bounds.r || depth > far+bounds.r) return false;
  const lateral=Math.abs(x*forward[2]-z*forward[0])/Math.hypot(forward[0],forward[2]);
  return lateral <= depth*horizontalSlope+bounds.r*Math.hypot(1,horizontalSlope);
}

// Static uploads only. Fit the stock body and its arch centres to the common
// contact footprint. Keep the wheels round and align each to its own strut.
export function createStreetDraw(renderer, entry, night) {
  const {vehicle,build,scaleX,scaleZ} = streetCar(entry,carRecipe);
  const {wheel,suspension} = vehicle.recipe;
  const {paint,tyres,exhaust} = build.parts;
  const geometry = provingVehicleGeometry(entry.modelId,paint,{tyres,exhaust});
  const {recipe:stock} = compileVehicleBuild(entry.modelId,stockVehicleBuild(entry.modelId));
  const reference = .03 + stock.wheel.radius + stock.suspension.restLength
    - stock.mass * 9.81 / (4 * stock.suspension.spring);
  for (const vertices of Object.values(geometry.body)) {
    for (let i=0;i<vertices.length;i+=11) {
      vertices[i] *= scaleX;
      vertices[i+1] += rideHeight - reference;
      vertices[i+2] *= scaleZ;
      const nx=vertices[i+3]/scaleX, ny=vertices[i+4], nz=vertices[i+5]/scaleZ;
      const length=Math.hypot(nx,ny,nz);
      vertices[i+3]=nx/length;
      vertices[i+4]=ny/length;
      vertices[i+5]=nz/length;
    }
  }
  // Split the original lamp batch so brake input brightens only the tail.
  const {lamps} = geometry.body, front=[], rear=[];
  for(let i=0;i<lamps.length;i+=33) {
    (lamps[i+2]<0 ? front : rear).push(...lamps.subarray(i,i+33));
  }
  const body=['shell','trim','glass'].map(name=>({name,mesh:renderer.mesh(geometry.body[name])}));
  const headlights=renderer.mesh(new Float32Array(front)), brakes=renderer.mesh(new Float32Array(rear));
  const wheels=geometry.wheels.map(({tyres,rims})=>({tyres:renderer.mesh(tyres),rims:renderer.mesh(rims)}));
  const materials={
    shell:{roughness:.19,metalness:.36,emission:night ? .26:0},
    trim:{roughness:.37,metalness:.24,emission:night ? .13:0},
    glass:{roughness:.12,metalness:.44}, tyres:{roughness:.95},
    rims:{roughness:.21,metalness:.65,emission:night ? .12:0},
    front:{roughness:.25,emission:night?1.25:.40}
  };
  return function draw(p,root) {
    for(const {name,mesh} of body) renderer.draw(mesh,{matrix:root,material:materials[name]});
    renderer.draw(headlights,{matrix:root,material:materials.front});
    renderer.draw(brakes,{matrix:root,material:{emission:(night ? .88:.48)+1.7*(p.brake??0)}});
    const c=Math.cos(p.wheelSpin),s=Math.sin(p.wheelSpin);
    for(let i=0;i<4;i++) {
      // Yaw the front hubs by -steering before rolling about local +X.
      const angle=i<2?-p.steering:0, u=Math.cos(angle), v=Math.sin(angle);
      const x=(i%2?1:-1)*wheel.track/2, z=(i<2?-1:1)*wheel.wheelbase/2;
      const matrix=multiplyMatrices(root,[u,0,-v,0, v*s,c,u*s,0, v*c,-s,u*c,0, x,rideHeight,z,1]);
      matrix[13] -= suspension.restLength - p.compression[i];
      renderer.draw(wheels[i].tyres,{matrix,material:materials.tyres});
      renderer.draw(wheels[i].rims,{matrix,material:materials.rims});
    }
  };
}

export function createScene(canvas,course=track,pixelRatio=1,environment='day',entry=null) {
  if(course.discipline==='rocket') return createRocketScene(canvas,course,pixelRatio);
  const night=courseEnvironment(course,environment)==='night';
  const skyway=course.id==='skyway';
  const light=skyway ? SKYWAY_LIGHT : night ? nightFrame(course) : course.closed ? LIGHT : RIDGE_LIGHT;
  const renderer=new LitRenderer(canvas,{profile:'high',pixelRatio});
  let world,car,shadow,effects,headlights,stars,drawStreet;
  try {
    const base=skyway ? skywayBatches() : course.closed ? speedwayBatches() : ridgeBatches(course);
    const batches=night ? buildNightWorld(course,base) : base;
    world=batches.map(({vertices,material,bounds})=>({mesh:renderer.mesh(vertices),material,bounds}));
    car=touringMeshes(renderer,night);
    if(entry) drawStreet=createStreetDraw(renderer,entry,night);
    if(night) stars=renderer.mesh(nightStars(course));
    effects=createDrivingEffects(renderer);
    shadow=renderer.mesh(shadowVertices);
    if(night) headlights=createHeadlightPass(renderer.gl,batches);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const graphics={roughness:.30,metalness:.16,emission:night ? .36 : .14};
  const glass={roughness:.16,metalness:.20,opacity:.74,pattern:'glass'};
  const trim={roughness:.37,metalness:.24,emission:night ? .13 : 0};
  const cameraRig=createChaseCamera(course);
  function drawCar(p,livery) {
    const road=course.project(p.x,p.z);
    const shadowRight=normalize(cross(road.normal,[Math.sin(p.yaw),0,Math.cos(p.yaw)]));
    const shadowMatrix=columnMatrix(shadowRight,road.normal,cross(shadowRight,road.normal),
      [p.x,road.y+.032,p.z]);
    renderer.draw(shadow,{matrix:shadowMatrix,material:shadowMaterial});

    const root=bodyTransform(p);
    if(drawStreet && p.id===PLAYER_ID) return drawStreet(p,root);
    renderer.draw(car.shell,{matrix:root,material:livery.paint});
    renderer.draw(car.detail,{matrix:root,material:trim});
    renderer.draw(livery.graphics,{matrix:root,material:graphics});
    if(car.projectors) renderer.draw(car.projectors,{matrix:root,material:{roughness:.25,emission:1.25}});
    renderer.draw(car.lamps,{matrix:root,material:{roughness:.24,emission:(night ? .88 : .48)+1.7*(p.brake??0)}});
    for(const matrix of wheelTransforms(car.rig,p,root)) {
      renderer.draw(car.tyre,{matrix,material:car.tyreMaterial});
      renderer.draw(car.rim,{matrix,material:car.rimMaterial});
    }
    return root;
  }
  const glassDraws=[];
  let lastMode,lastFollow=PLAYER_ID,lastCamera='chase';
  return {
    observe:effects.observe,
    resetEffects:effects.reset,
    draw(poses,{mode='racing',camera='chase',followId=PLAYER_ID,dt=1/60,reducedMotion=false,reducedEffects=false}={}) {
      if(renderer.lost)return;
      const p=poses[followId]??poses[PLAYER_ID];
      if(!p || !Number.isInteger(followId) || followId<0 || followId>=poses.length)
        throw RangeError('Invalid spectator camera target');
      // During paused spectator inspection there is no elapsed presentation
      // time to blend a new preset. Snap the camera without moving the cars.
      if(lastFollow!==followId || (lastCamera!==camera && dt===0) ||
         lastMode==='menu' || (mode==='grid' && lastMode!==mode))cameraRig.reset();
      lastFollow=followId;lastCamera=camera;
      const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      const view=mode==='menu' ? showroom(p,aspect,course) :
        cameraRig.update(p,poses,{camera,dt:mode==='paused'?0:dt,reducedMotion});
      lastMode=mode;
      const orientation=lookAt(view.eye,view.target,view.roll), frame={...light,fov:view.fov};
      renderer.begin(view.eye,orientation,frame);
      if(stars) renderer.draw(stars,{
        matrix:columnMatrix([1,0,0],[0,1,0],[0,0,1],view.eye),
        material:{emission:1.25,opacity:.98}
      });
      const forward=normalize(view.target.map((v,i)=>v-view.eye[i]));
      const horizontalSlope=aspect*Math.tan(view.fov/2);
      for(const row of world) if(visible(row.bounds,view.eye,forward,horizontalSlope,light.far))
        renderer.draw(row.mesh,{material:row.material});

      if(headlights) {
        const sources=selectHeadlights(poses,p,reducedEffects,mode==='menu');
        headlights.draw(sources,view.eye,orientation,frame,
          cell=>visible(cell,view.eye,forward,horizontalSlope,light.far));
      }
      glassDraws.length = 0;
      for (const pose of poses) {
        if (pose.id !== PLAYER_ID && (mode === 'menu' || pose.finished)) continue;
        // Avoid submitting a whole car when its bounding sphere is behind the camera.
        const dx=pose.x-view.eye[0], dy=pose.y-view.eye[1], dz=pose.z-view.eye[2];
        const depth=dx*(view.target[0]-view.eye[0])+dy*(view.target[1]-view.eye[1])+dz*(view.target[2]-view.eye[2]);
        if (depth < -60) continue;
        const matrix = drawCar(pose, car.liveries[pose.id]);
        if(matrix) glassDraws.push({matrix,depth});
      }
      glassDraws.sort((a,b) => b.depth-a.depth);
      for (const {matrix} of glassDraws) renderer.draw(car.glass,{matrix,material:glass});
      if(mode==='racing' || mode==='paused' || mode==='finished') effects.draw(view.eye,forward,reducedEffects);
    },
    dispose(){
      // A restored context has already released the previous generation's handles.
      if(!renderer.lost) headlights?.dispose();
      renderer.dispose();
    }
  };
}
