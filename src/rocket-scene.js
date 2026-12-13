// SPDX-License-Identifier: Apache-2.0
import {LitRenderer} from '../vendor/vanillajs/modules/render-lit/index.js';
import {add,clamp,length,quatInterpolate,quatMultiply,rotate,subtract} from '../vendor/vanillajs/modules/math/index.js';
import {orbitalBatches} from './orbital-scene.js';
import {box,lettering,quad,triangle} from './geometry.js';
import {FIELD,PLAYER_ID} from './field.js';
import {lookAt} from './camera.js';

const light={ambient:.70,sunDirection:[-.55,.73,-.4],sunColor:[.99,.83,.72],skyTop:[.035,.056,.153],
  skyBottom:[.63,.42,.50],fogColor:[.50,.41,.53],fogDensity:.0012,near:.15,far:1100};
const trim=[.032,.049,.082],metal=[.36,.48,.55],bright=[.93,.96,.84],ice=[.15,.92,1];
const block=(out,x,y,z,w,h,d,color)=>box(out,(x,y,f)=>[x,y,-f],[x,y,-z],[w,h,d],color);

// Match the existing plume bases. A recessed throat, luminous inner ring and
// segmented cowl pick out the two engines even when boost effects are off.
function nozzle(out,x) {
  const p=(a,r,z)=>[x+Math.cos(a)*.218*r,.04+Math.sin(a)*.179*r,z];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    quad(out,p(a,1,1.80),p(b,1,1.80),p(b,.95,2.206),p(a,.95,2.206),i%2?metal:trim);
    quad(out,p(a,.95,2.206),p(b,.95,2.206),p(b,.81,2.206),p(a,.81,2.206),metal,[0,0,1]);
    quad(out,p(a,.81,2.206),p(b,.81,2.206),p(b,.69,2.17),p(a,.69,2.17),trim,[0,0,1]);
    quad(out,p(a,.69,2.17),p(b,.69,2.17),p(b,.52,2.17),p(a,.52,2.17),ice,[0,0,1]);
    triangle(out,p(a,.52,2.17),p(b,.52,2.17),[x,.04,2.12],[.035,.23,.35],[0,0,1]);
  }
}

function canopy(out,corners,normal) {
  const pane=corners.map((p,i)=>p.map((v,k)=>v+.067*(corners[(i+2)%4][k]-v)));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(out,corners[i],corners[j],pane[j],pane[i],trim,normal);
  }
  const [a,b,c,d]=pane;
  const low=[.02,.073,.12],high=[.22,.61,.73];
  for(const p of [a,b,c,a,c,d])out.push(...p,...normal,...(p===a||p===b?low:high),p[0],p[2]);
}

export function rocketRacer(d) {
  const out=[],color=[1,3,5].map(i=>parseInt(d.color.slice(i,i+2),16)/255);
  const shade=color.map(v=>v*.61);
  // Preserve the five original stations. Bevel the shoulders and close both
  // ends of the wedge so the nose, floor and engine bay read as one chassis.
  const hull=[[-2.15,.53,-.12],[-1.45,.81,.14],[-.34,.88,.25],[.87,.86,.22],[1.97,.76,.08]];
  for(let i=1;i<hull.length;i++){
    const [z,w,h]=hull[i-1],[Z,W,H]=hull[i];
    quad(out,[w-.09,h,z],[-w+.09,h,z],[-W+.09,H,Z],[W-.09,H,Z],color);
    for(const side of [-1,1]){
      const wall=[side,0,0];
      quad(out,[side*w,h-.054,z],[side*(w-.09),h,z],[side*(W-.09),H,Z],[side*W,H-.054,Z],color,[.6*side,.8,0]);
      quad(out,[side*w,-.24,z],[side*w,h-.054,z],[side*W,H-.054,Z],[side*W,-.24,Z],shade,wall);
      const stripe=(t,u)=>[side*(w+(W-w)*t)*u,h+(H-h)*t+.007,z+(Z-z)*t];
      quad(out,stripe(0,.68),stripe(0,.78),stripe(1,.78),stripe(1,.68),bright,[0,1,0]);
    }
  }
  for(const [z,w,h] of [hull[0],hull.at(-1)]){
    const n=[0,0,Math.sign(z)];
    quad(out,[-w,-.24,z],[w,-.24,z],[w,h-.054,z],[-w,h-.054,z],trim,n);
    quad(out,[-w,h-.054,z],[w,h-.054,z],[w-.09,h,z],[-w+.09,h,z],color,n);
  }
  block(out,0,-.22,0,1.23,.12,3.80,trim);
  block(out,0,-.227,-2.054,1.30,.064,.212,trim);
  block(out,0,-.212,1.935,1.48,.124,.172,trim);
  for(const side of [-1,1]){
    canopy(out,[[side*.56,.163,-1.16],[side*.60,.17,1.05],[side*.37,.57,.52],[side*.34,.64,-.06]],
      [side*.8,.6,0]);
    const wall=[side,0,0];
    // Front projector clusters, raked cooling ducts and race plates.
    block(out,side*.483,-.098,-2.074,.308,.144,.160,trim);
    for(const offset of [-.066,.066])block(out,side*.483+offset,-.085,-2.157,.104,.056,.006,bright);
    block(out,side*.483,-.143,-2.157,.245,.015,.006,ice);
    block(out,side*.825,-.197,.016,.154,.094,1.66,trim);
    block(out,side*.876,0,-.03,.032,.26,.58,trim);
    lettering(out,String(d.number),.041,(u,v)=>[side*.896,v-.11,-side*u-.03],bright);
    for(const dir of [-1,1])for(let i=0;i<3;i++){
      const point=(z,y)=>[side*.884,y,dir*(.358+.127*i+z)];
      quad(out,point(0,-.117),point(.077,-.117),point(.168,.086),point(.091,.086),trim,wall);
    }
    // Wing pylons carry contrasting upper caps and a thin position light.
    quad(out,[side*.72,.12,1.65],[side*.82,.88,1.43],[side*.82,.82,1.95],[side*.72,.08,1.99],shade,wall);
    block(out,side*.947,.761,1.78,.056,.194,.392,trim);
    block(out,side*.946,.838,1.78,.058,.026,.395,color);
    block(out,side*.505,.176,1.49,.375,.082,.58,trim);
    for(let i=0;i<4;i++)block(out,side*.505,.213,1.30+i*.108,.30,.031,.042,metal);
    nozzle(out,side*.51);
  }
  canopy(out,[[-.56,.163,-1.16],[.56,.163,-1.16],[.34,.64,-.06],[-.34,.64,-.06]],[0,12/13,-5/13]);
  canopy(out,[[-.60,.17,1.05],[.60,.17,1.05],[.37,.57,.52],[-.37,.57,.52]],[0,.8,.6]);
  quad(out,[-.34,.64,-.06],[.34,.64,-.06],[.37,.57,.52],[-.37,.57,.52],color,[0,1,0]);
  lettering(out,String(d.number),.070,(u,v)=>[u,.65-(.48-v)*.07/.58,.42-v],bright);
  block(out,0,.75,1.78,1.87,.09,.34,color);
  block(out,0,.751,1.96,1.84,.046,.025,trim);
  for(const side of [-1,1])block(out,side*.593,.752,1.975,.582,.021,.01,[1,.14,.035]);
  block(out,0,.015,1.99,.498,.122,.056,trim);
  for(let i=-2;i<=2;i++)block(out,.079*i,.017,2.022,.054,.064,.016,[1,.18,.036]);
  return new Float32Array(out);
}

export function rocketWheel() {
  const out=[],rubber=[.025,.03,.042];
  const p=(x,a,r)=>[x,Math.sin(a)*r,Math.cos(a)*r];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    quad(out,p(-.10,a,.32),p(.10,a,.32),p(.10,b,.32),p(-.10,b,.32),rubber);
    for(const side of [-1,1]){
      const x=side*.116,n=[side,0,0];
      quad(out,p(side*.10,a,.32),p(side*.10,b,.32),p(x,b,.284),p(x,a,.284),[.07,.079,.10],n);
      triangle(out,p(x,a,.284),p(x,b,.284),[x,0,0],rubber,n);
      quad(out,p(x*1.025,a,.232),p(x*1.025,b,.232),p(x*1.05,b,.203),p(x*1.05,a,.203),i%4?metal:ice,n);
    }
  }
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=i*Math.PI/3,b=(i+1)*Math.PI/3,x=side*.122,n=[side,0,0];
    quad(out,p(x,a-.32,.048),p(x,a+.32,.048),p(x,a+.26,.215),p(x,a+.013,.215),bright,n);
    triangle(out,p(x*1.02,a,.074),p(x*1.02,b,.074),[side*.13,0,0],ice,n);
  }
  return new Float32Array(out);
}

export function rocketWheelCenter(i,compression) {
  return [i%2 ? .79 : -.79,-.46+compression,i<2 ? -1.29 : 1.29];
}
function plume() {
  const out=[];
  for(const side of [-1,1]) for(let i=0;i<8;i++) {
    const p=a=>[side*.51+.15*Math.cos(a),.04+.10*Math.sin(a),2.20];
    triangle(out,p(i*Math.PI/4),p((i+1)*Math.PI/4),[side*.51,.04,3.7],i%2 ? [.1,.92,.96] : [.53,.72,1]);
  }
  return new Float32Array(out);
}
const matrix=(q,at)=>[...rotate(q,[1,0,0]),0,...rotate(q,[0,1,0]),0,...rotate(q,[0,0,1]),0,...at,1];

export function createRocketCamera() {
  let orientation,previous,follow,preset;
  return (p,{mode,camera,dt,reducedMotion})=>{
    const pos=[p.x,p.y,p.z], q=p.orientation;
    if(mode==='menu') {
      orientation=null;
      const eye=add(pos,rotate(q,[3.7,1.9,-5.8]));
      const target=add(pos,rotate(q,[1.45,.18,.86]));
      return {eye,q:lookAt(eye,target),fov:.79};
    }
    const reset=!orientation || follow!==p.id || length(subtract(pos,previous))>6 || (dt===0 && camera!==preset);
    orientation=reset ? q : quatInterpolate(orientation,q,1-Math.exp(-clamp(dt,0,.12)*14));
    previous=pos; follow=p.id; preset=camera;
    const high=camera==='high',pitch=high ? -.27 : -.16;
    const eye=add(pos,rotate(orientation,[0,high ? 4.7 : 2.30,high ? 10.4 : 7.2]));
    return {eye,q:quatMultiply(orientation,[Math.sin(pitch/2),0,0,Math.cos(pitch/2)]),
      fov:reducedMotion ? .94 : .89+.10*clamp(p.speed/65,0,1)};
  };
}
export function createRocketScene(canvas,course,pixelRatio) {
  const renderer=new LitRenderer(canvas,{profile:'high',pixelRatio});
  try {
    const world=orbitalBatches(course).map(b=>({mesh:renderer.mesh(b.vertices),material:b.material}));
    const cars=FIELD.map(d=>renderer.mesh(rocketRacer(d))),tyre=renderer.mesh(rocketWheel()),jet=renderer.mesh(plume());
    let cameraRig=createRocketCamera(),lastContact=false,landingTicks=0,dodgeTicks=0;
    const resetEffects=()=>{cameraRig=createRocketCamera();lastContact=false;landingTicks=dodgeTicks=0;};
    return {resetEffects,dispose:()=>renderer.dispose(),
      observe(race,reduced) {
        const b=race.player.vehicle;
        if(!reduced && b.grounded && !lastContact && race.player.previousBody?.airTicks>2) landingTicks=9;
        else landingTicks=Math.max(0,landingTicks-1);
        if(!reduced && b.dodgeApplied) dodgeTicks=8; else dodgeTicks=Math.max(0,dodgeTicks-1);
        lastContact=b.grounded;
      },
      draw(poses,{mode='racing',camera='chase',followId=PLAYER_ID,dt=1/60,reducedMotion=false,reducedEffects=false}={}) {
        if(renderer.lost) return;
        const p=poses[followId],view=cameraRig(p,{mode,camera,dt,reducedMotion});
        renderer.begin(view.eye,view.q,{...light,fov:view.fov});
        for(const batch of world) renderer.draw(batch.mesh,{material:batch.material});
        for(const car of poses) {
          if(car.id!==followId && (mode==='menu' || car.finished)) continue;
          const q=car.orientation,pos=[car.x,car.y,car.z],root=matrix(q,pos);
          const flash=car.id===PLAYER_ID && !reducedEffects && (landingTicks||dodgeTicks);
          renderer.draw(cars[car.id],{matrix:root,material:{roughness:.26,metalness:.31,emission:flash ? .38 : car.attached ? .18 : .10}});
          const spin=car.wheelSpin/2;
          for(let i=0;i<4;i++) {
            const steer=i<2 ? -car.steering*.18 : 0;
            const turn=quatMultiply([0,Math.sin(steer),0,Math.cos(steer)],[Math.sin(spin),0,0,Math.cos(spin)]);
            const local=rocketWheelCenter(i,car.compression[i]);
            renderer.draw(tyre,{matrix:matrix(quatMultiply(q,turn),add(pos,rotate(q,local))),material:{roughness:.48,metalness:.16}});
          }
          if(car.boosting && !reducedEffects) renderer.draw(jet,{matrix:root,material:{emission:1.2}});
        }
      }};
  } catch(error) {renderer.dispose();throw error;}
}
