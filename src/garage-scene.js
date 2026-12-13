// SPDX-License-Identifier: Apache-2.0
import {LitRenderer} from '../vendor/vanillajs/modules/render-lit/index.js';
import {lookAt} from './camera.js';
import {GARAGE_CATALOG, garageModel} from './garage-catalog.js';
import {GARAGE_BAY_POSITIONS, GARAGE_PREVIEW_POSITION, garageGeometry, garageVehicleGeometry} from './garage-geometry.js';

const material={
  floor:{roughness:.94,pattern:'asphalt',patternScale:.6},
  structure:{roughness:.77},details:{roughness:.48,metalness:.12},lights:{emission:.55,roughness:.45},
  shell:{roughness:.19,metalness:.36},trim:{roughness:.37,metalness:.24},
  glass:{roughness:.12,metalness:.44},lamps:{emission:.28},tyres:{roughness:.95},rims:{roughness:.21,metalness:.65}
};
const LIGHT={ambient:.65,sunDirection:[.38,.85,-.48],sunColor:[.93,.89,.82],
  skyTop:[.075,.13,.18],skyBottom:[.36,.48,.54],fogColor:[.15,.20,.21],fogDensity:0,
  near:.08,far:85,fov:.76,exposure:1.04};
const transform=([x,y,z])=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
const positions=[GARAGE_PREVIEW_POSITION,...GARAGE_BAY_POSITIONS];
const matrices=positions.map(transform);
const shadowVertices=new Float32Array([
  [-1.25,-2.75,0,0],[1.25,-2.75,1,0],[1.25,2.75,1,1],
  [1.25,2.75,1,1],[-1.25,2.75,0,1],[-1.25,-2.75,0,0]
].flatMap(([x,z,u,v])=>[x,.015,z,0,1,0,1,1,1,u,v]));
const shadowMaterial={color:[.025,.035,.04],pattern:'shadow',opacity:.70};
const cameras={front:{eye:[4.35,2.55,-9.3],target:[0,1.05,-4.5]},
  side:{eye:[6.1,1.94,-4.5],target:[0,1.02,-4.5]},
  rear:{eye:[-4.25,2.66,.42],target:[0,1.05,-4.5]},
  bays:{eye:[14,11,-19],target:[0,.65,1.4]}};
export const GARAGE_CAMERAS=Object.freeze(Object.keys(cameras));

// A caller owns the canvas lifecycle: recreate this scene after restoration.
// No animation clock, simulation state or save mutation is owned by the scene.
export function createGarageScene(canvas,pixelRatio=1) {
  const renderer=new LitRenderer(canvas,{profile:'high',pixelRatio});
  try {
    const geometry=garageGeometry();
    const upload=parts=>Object.entries(parts).map(([name,vertices])=>({name,mesh:renderer.mesh(vertices)}));
    const baseKey=modelId=>modelId+':factory:stock:stock';
    const workshop=upload(geometry.workshop),vehicles=new Map(geometry.vehicles.map(({modelId,parts})=>[baseKey(modelId),upload(parts)]));
    const baseKeys=new Set(vehicles.keys());
    const appearance=car=>({tyres:car?.build?.parts.tyres??'stock',exhaust:car?.build?.parts.exhaust??'stock'});
    const variantKey=(modelId,paint,style)=>[modelId,paint,style.tyres,style.exhaust].join(':');
    // Retain the original six stock meshes and at most eighteen variants.
    // Evict only invisible variants; four bays plus the inspection car fit safely.
    function vehicleMeshes(modelId,paintId,style,wanted) {
      const key=variantKey(modelId,paintId,style);
      if(!vehicles.has(key)){
        if(vehicles.size>=24){
          const victim=[...vehicles.keys()].find(key=>!baseKeys.has(key)&&!wanted.has(key));
          if(!victim)throw RangeError('Visible garage variants exceed retained capacity');
          for(const part of vehicles.get(victim))renderer.deleteMesh(part.mesh);vehicles.delete(victim);
        }
        vehicles.set(key,upload(garageVehicleGeometry(modelId,paintId,style)));
      }
      const parts=vehicles.get(key);vehicles.delete(key);vehicles.set(key,parts);return parts;
    }
    const shadow=renderer.mesh(shadowVertices);
    return {
      stats:()=>renderer.stats(),dispose:()=>renderer.dispose(),
      draw({garage=null,modelId=GARAGE_CATALOG[0].modelId,ownedVehicleId=null,camera='front'}={}) {
        if(renderer.lost)return;
        garageModel(modelId);
        if(!GARAGE_CAMERAS.includes(camera))throw RangeError('Unknown garage camera');
        const preset=cameras[camera],rect=canvas.getBoundingClientRect(),aspect=rect.width/Math.max(1,rect.height);
        // Narrow viewports pull back immediately. There is no automatic orbit,
        // camera interpolation, or motion needing a reduced-motion exception.
        const factor=Math.max(1,(camera==='bays' ? .94 : 1.22)/Math.max(.25,aspect));
        const eye=preset.eye.map((v,i)=>preset.target[i]+(v-preset.target[i])*factor);
        renderer.begin(eye,lookAt(eye,preset.target),LIGHT);
        for(const {name,mesh} of workshop)renderer.draw(mesh,{material:material[name]});
        const ids=[modelId,...GARAGE_BAY_POSITIONS.map((_,i)=>garage?.bays[i]?.modelId??null)];
        const inspected=garage?.bays.find(car=>car?.ownedVehicleId===ownedVehicleId&&car.modelId===modelId);
        const paints=[inspected?.build?.parts.paint??'factory',...GARAGE_BAY_POSITIONS.map((_,i)=>garage?.bays[i]?.build?.parts.paint??'factory')];
        const styles=[appearance(inspected),...GARAGE_BAY_POSITIONS.map((_,i)=>appearance(garage?.bays[i]))];
        const wanted=new Set(ids.map((id,i)=>id?variantKey(id,paints[i],styles[i]):null));
        for(let i=0;i<ids.length;i++)if(ids[i])renderer.draw(shadow,{matrix:matrices[i],material:shadowMaterial});
        for(let i=0;i<ids.length;i++) {
          if(!ids[i])continue;
          const parts=vehicleMeshes(ids[i],paints[i],styles[i],wanted);
          if(!parts)throw RangeError('Unknown owned garage model');
          for(const {name,mesh} of parts)renderer.draw(mesh,{matrix:matrices[i],material:material[name]});
        }
      }
    };
  } catch(error) { renderer.dispose();throw error; }
}
