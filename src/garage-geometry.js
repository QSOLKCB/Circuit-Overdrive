// SPDX-License-Identifier: Apache-2.0
// Original, cosmetic showroom geometry. None of these dimensions is a vehicle recipe.
import {box, lettering, quad, triangle} from './geometry.js';
import {GARAGE_CATALOG} from './garage-catalog.js';
import {vehiclePaint,vehiclePart} from './vehicle-parts.js';

const at=(x,y,z)=>[x,y,z], ink=[.055,.075,.083], steel=[.38,.46,.48];
const cream=[.91,.86,.70], amber=[.97,.57,.15], teal=[.15,.49,.49];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const block=(out,x,y,z,w,h,d,color)=>box(out,at,[x,y,z],[w,h,d],color);
const typed=groups=>Object.fromEntries(Object.entries(groups).map(([key,value])=>[key,new Float32Array(value)]));

// Separate authored silhouettes, in +Y up / -Z forward coordinates. These are
// finite presentation recipes selected by built-in catalogue ID, never save data.
const shapes={
  'cinder-two':{length:4.25,width:1.75,deck:.94,roof:1.51,front:-.68,rear:.95,roofFront:-.18,roofRear:.62,radius:.34},
  lilt:{length:3.58,width:1.65,deck:.97,roof:1.65,front:-.67,rear:1.43,roofFront:-.31,roofRear:1.17,radius:.32},
  'evening-line':{length:4.85,width:1.86,deck:.88,roof:1.44,front:-.84,rear:1.63,roofFront:-.29,roofRear:.80,radius:.35},
  'rivet-eight':{length:4.68,width:2.02,deck:1.02,roof:1.51,front:-.60,rear:1.20,roofFront:-.17,roofRear:.79,radius:.38},
  yardhand:{length:4.95,width:1.94,deck:1.13,roof:1.91,front:-1.04,rear:.36,roofFront:-.72,roofRear:.18,radius:.41},
  'glass-comet':{length:4.38,width:1.96,deck:.78,roof:1.28,front:-1.23,rear:1.50,roofFront:-.40,roofRear:.63,radius:.35}
};

const rubber=[.018,.024,.031],chrome=[.81,.86,.88],reflector=[.94,.095,.035];
const shade=(color,gain)=>color.map(channel=>Math.min(1,channel*gain));
// geometry.box uses forward distances. Only the car uses local -Z forward here.
const part=(out,x,y,z,w,h,d,color)=>box(out,(x,y,forward)=>[x,y,-forward],[x,y,-z],[w,h,d],color);

function gradient(out,a,b,c,d,low,high,normal) {
  for(const p of [a,b,c,a,c,d])out.push(...p,...normal,...(p===a||p===b?low:high),p[0],p[2]);
}

function wheel({tyres,rims},x,z,radius,side,style,spokes) {
  const cy=radius+.03;
  const p=(offset,t,r)=>[x+side*offset,cy+Math.cos(t)*radius*r,z+Math.sin(t)*radius*r];
  const face=[side,0,0],finish={stock:chrome,touring:cream,performance:amber,economy:steel}[style];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8,m=(a+b)/2;
    const radial=[0,Math.cos(m),Math.sin(m)];
    quad(tyres,p(-.12,a,1),p(-.12,b,1),p(.12,b,1),p(.12,a,1),rubber,radial);
    quad(tyres,p(.12,a,1),p(.12,b,1),p(.15,b,.91),p(.15,a,.91),[.05,.057,.064],
      [side*.8,.6*radial[1],.6*radial[2]]);
    triangle(tyres,[x+side*.15,cy,z],p(.15,a,.91),p(.15,b,.91),rubber,face);
    quad(rims,p(.154,a,.72),p(.154,b,.72),p(.16,b,.625),p(.16,a,.625),
      shade(chrome,.72+.25*Math.cos(m)),face);
  }
  for(let i=0;i<spokes;i++){
    const a=2*Math.PI*i/spokes,b=2*Math.PI*(i+1)/spokes;
    quad(rims,p(.163,a-.40,.19),p(.163,a+.40,.19),p(.155,a+.22,.66),p(.155,a-.04,.66),finish,face);
    triangle(rims,p(.173,0,0),p(.166,a,.24),p(.166,b,.24),style==='performance'?chrome:steel,face);
  }
}

// A ring of paint, then a dark seal, then a single glazed opening. All three
// meet edge to edge. Two bands of interpolated colour pick up the horizon.
function glazing({shell,trim,glass},frame,paint,normal,split=false) {
  const inset=(corners,t)=>corners.map((point,i)=>point.map((value,j)=>
    value+(corners[(i+2)%4][j]-value)*t));
  const edge=inset(frame,.065),pane=inset(edge,.034);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(shell,frame[i],frame[j],edge[j],edge[i],paint,normal);
    quad(trim,edge[i],edge[j],pane[j],pane[i],rubber,normal);
  }
  const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const point=(u,v)=>lerp(lerp(pane[0],pane[1],u),lerp(pane[3],pane[2],u),v);
  const tones=[[.031,.084,.115],[.23,.42,.51],[.07,.16,.26]];
  for(const [u,w] of split?[[0,.56],[.60,1]]:[[0,1]]){
    for(const [i,a,b] of [[0,0,.72],[1,.72,1]]){
      gradient(glass,point(u,a),point(w,a),point(w,b),point(u,b),tones[i],tones[i+1],normal);
    }
  }
  if(split)quad(trim,point(.56,0),point(.60,0),point(.60,1),point(.56,1),rubber,normal);
}

function cabin(parts,s,paint,accent,id) {
  const {shell,trim}=parts,half=s.width/2,low=half*.84,high=half*(id==='glass-comet'?.63:.71);
  const roofPaint=id==='cinder-two'?accent:paint;
  const roof=(x,z)=>[x,s.roof-.045*Math.abs(x/high),z];
  const normal=(x,y,z)=>[x,y,z].map(v=>v/Math.hypot(x,y,z));
  const rise=s.roof-.045-s.deck;
  for(const side of [-1,1]){
    const x=side*high;
    quad(shell,roof(0,s.roofFront),roof(x,s.roofFront),roof(x,s.roofRear),roof(0,s.roofRear),
      roofPaint,normal(side*.045,high,0));
    glazing(parts,[[side*low,s.deck,s.front],[side*low,s.deck,s.rear],roof(x,s.roofRear),roof(x,s.roofFront)],
      paint,normal(side*rise,low-high,0),id!=='yardhand');
    // The mirror tapers into its leading edge. Its centre follows the sill,
    // while the outer face stays at the original 21.5 cm extension.
    const mirror=s.front+.23;
    part(trim,side*half,s.deck+.072,mirror,.36,.036,.058,rubber);
    const p=(u,y,z)=>[side*(half+u),s.deck+y,mirror+z];
    const back=[p(.019,.045,.06),p(.215,.072,.079),p(.215,.142,.079),p(.019,.152,.06)];
    const front=[p(.025,.078,-.065),p(.183,.078,-.035),p(.183,.113,-.035),p(.025,.113,-.065)];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(trim,front[i],front[j],back[j],back[i],i===0?rubber:paint,
        [[0,-1,0],[side,0,0],[0,1,0],[-side,0,0]][i]);
    }
    quad(trim,...front,paint,[0,0,-1]);
    quad(trim,...back,chrome,[0,0,1]);
  }
  for(const [z,top,dir] of [[s.front,s.roofFront,-1],[s.rear,s.roofRear,1]]){
    triangle(shell,roof(-high,top),roof(high,top),roof(0,top),roofPaint,[0,0,dir]);
    glazing(parts,[[-low,s.deck,z],[low,s.deck,z],roof(high,top),roof(-high,top)],paint,
      normal(0,Math.abs(z-top),dir*rise));
  }
}

// Sweep a shoulder and a lower panel over the actual tyre openings. The flared
// arch returns live in trim so the painted shell preserves its original width.
function coachwork(parts,s,paint,accent,id) {
  const {shell,trim}=parts,L=s.length/2,W=s.width/2,axle=s.length*.29;
  const r=s.radius+.06,hub=s.radius+.03,base=Math.max(.37,hub);
  const nose=s.deck*(id==='glass-comet'?.73:id==='yardhand'?.97:.89),tail=s.deck*(id==='yardhand'?1:.93);
  const stations=[[-L,W*.86,nose,base],[-L+.22,W*.97,s.deck-.043,base]];
  for(const center of [-axle,axle]){
    for(let i=0;i<=8;i++){
      const a=i*Math.PI/8;
      stations.push([center-r*Math.cos(a),W,s.deck,i===0||i===8?base:hub+r*Math.sin(a)]);
    }
  }
  stations.push([L-.22,W*.97,tail+.018,base],[L,W*.86,tail,base]);
  const section=([z,w,h,floor],side)=>{
    const shoulder=Math.max(h-.075,floor+.028);
    return [[side*w,floor,z],[side*w,shoulder,z],[side*.86*w,h,z]];
  };
  const lower=shade(paint,.74),lip=shade(paint,.48);
  for(const side of [-1,1]){
    const normal=[side,0,0];
    for(let i=1;i<stations.length;i++){
      const [a,b,c]=section(stations[i-1],side),[d,e,f]=section(stations[i],side);
      const arch=a[1]>base||d[1]>base;
      quad(shell,b,c,f,e,paint,[side*.6,.8,0]);
      // Use height in body coordinates, so adjacent arch stations share the
      // same tint at their common edge even as the panel tapers to a sliver.
      for(const p of [a,d,e,a,e,b]){
        const tone=shade(paint,.57+.39*(p[1]-base)/(s.deck-base));
        shell.push(...p,...normal,...tone,p[0],p[2]);
      }
      if(arch){
        const flare=p=>[p[0]+side*.113,p[1]-.022,p[2]];
        const inner=p=>[p[0]-side*.135,p[1]-.027,p[2]];
        quad(trim,a,d,flare(d),flare(a),paint,normal);
        quad(trim,flare(a),flare(d),inner(d),inner(a),rubber,[0,-1,0]);
      }else{
        const sill=p=>[p[0]-side*.04,base-.13,p[2]];
        quad(trim,a,d,sill(d),sill(a),lip,normal);
      }
    }
    const band=id==='lilt'||id==='evening-line';
    const line=(z,y,offset=.004)=>[side*(W+offset),y,z],bandY=s.deck-.14,end=axle-r-.015;
    quad(trim,line(-end,bandY-.02),line(end,bandY),line(end,bandY+(band?.05:.019)),
      line(-end,bandY+(band?.03:0)),band?accent:lip,normal);
    if(id==='glass-comet'){
      // A slanted quarter intake behind each door.
      const v=(z,y)=>line(end+z,base+y,.011);
      quad(trim,v(-.272,.045),v(-.044,.073),v(-.025,.204),v(-.142,.173),rubber,normal);
    }
    const door=Math.min(end-(id==='glass-comet'?.306:.04),s.roofRear-.09);
    const seam=y=>line(door,y,.009),edge=y=>line(door+.013,y,.009);
    quad(trim,seam(base),edge(base),edge(s.deck-.075),seam(s.deck-.075),ink,normal);
    part(trim,side*(W+.016),s.deck-.195,door-.155,.029,.032,.18,chrome);
    part(trim,side*(W-.017),base-.106,0,.081,.056,2*end,rubber);
  }
  // The flat centre closes the bonnet and boot, except over the load bed.
  const deck=station=>section(station,1)[2];
  const full=[stations[0],stations[1],stations[2],stations.at(-3),stations.at(-2),stations.at(-1)].map(deck);
  const mirror=([x,y,z])=>[-x,y,z];
  for(let i=1;i<full.length;i++){
    const a=full[i-1],b=full[i];
    if(id==='yardhand'&&i===3)b[2]=.465;
    quad(shell,a,mirror(a),mirror(b),b,paint);
    if(id==='yardhand'&&i===3)break;
  }
  for(const [station,dir] of [[stations[0],-1],[stations.at(-1),1]]){
    const [a,b,c]=section(station,1);
    quad(shell,a,b,mirror(b),mirror(a),lower,[0,0,dir]);
    quad(shell,b,c,mirror(c),mirror(b),paint,[0,0,dir]);
    quad(trim,a,mirror(a),[.04-a[0],base-.13,a[2]],[a[0]-.04,base-.13,a[2]],lip,[0,0,dir]);
  }
  quad(trim,[-W*.8,base-.12,-L],[-W*.8,base-.12,L],[W*.8,base-.12,L],[W*.8,base-.12,-L],rubber,[0,-1,0]);
  return {nose,tail};
}

// Layered fascia recesses share the same bumper envelope. Lens geometry belongs
// to the emissive batch. Bezels, vents and reflectors stay in the trim batch.
function fascia(parts,s,id,{nose,tail},paint,accent) {
  const {trim,lamps}=parts,L=s.length/2,W=s.width/2;
  const slim=id==='evening-line'||id==='glass-comet',truck=id==='yardhand',muscle=id==='rivet-eight';
  const face=(dir,x,y,w,h,color,depth,batch=trim)=>{
    const z=dir*(L+depth);
    quad(batch,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],color,[0,0,dir]);
  };
  for(const dir of [-1,1]){
    const h=dir<0?nose:tail,y=h-(slim?.104:.157),lens=slim?.072:truck?.166:.125;
    const bumper=y-lens/2-.091;
    part(trim,0,bumper,dir*(L+.014),W*1.69,.109,.108,slim?shade(paint,.70):steel);
    face(dir,0,bumper-.017,W*1.65,.037,rubber,.074);
    face(dir,0,y,W*1.65,lens+.06,rubber,.008);
    if(dir<0){
      if(truck||muscle){
        for(let k=-4;k<=4;k++)face(dir,k*W*.071,y,.022,lens*.94,steel,.014);
      }else if(id!=='glass-comet'){
        for(const k of [-1,0,1])face(dir,0,y+k*lens*.29,W*(id==='lilt'?.48:.70),.012,steel,.014);
      }
      face(dir,0,y,.085,.05,accent,.02);
      if(id!=='glass-comet'){
        const intake=bumper-.112;
        face(dir,0,intake,W*(truck?.92:1.15),.093,rubber,.027);
        for(const side of [-1,1])face(dir,side*.678*W,intake,.149,.061,slim?chrome:ink,.022);
      }
    }else{
      part(trim,0,y,L+.038,.386,.136,.096,steel);
      face(dir,0,y,.351,.11,cream,.0875);
      for(let i=0;i<5;i++)face(dir,(i-2)*.05,y,.027,.058,ink,.089);
      if(slim||muscle)part(trim,0,.301,L-.008,W*1.72,.084,.136,rubber);
    }
    for(const side of [-1,1]){
      const color=dir>0?reflector:[.96,.94,.75];
      const dual=muscle||id==='glass-comet'||(dir<0&&id==='cinder-two');
      for(const offset of dual?[-.09,.09]:[0]){
        const x=side*W*(.565+offset),w=W*(dual?.145:.337);
        if(dir<0&&(muscle||id==='cinder-two')){
          // Recessed round driving lamps.
          const edge=i=>[x+Math.cos(i*Math.PI/4)*lens*.5,y+Math.sin(i*Math.PI/4)*lens*.5,-L-.022];
          for(let i=0;i<8;i++)triangle(lamps,[x,y,-L-.022],edge(i),edge(i+1),color,[0,0,-1]);
        }else if(dir<0&&slim){
          const lensPoint=(u,v)=>[x+side*w*u,y+lens*v,-L-.021];
          quad(lamps,lensPoint(-.5,-.5),lensPoint(.37,-.5),lensPoint(.5,.5),lensPoint(-.5,.28),color,[0,0,-1]);
        }else{
          face(dir,x,y,w,lens,shade(color,.62),.019,lamps);
          face(dir,x,y+lens*.13,w*.94,lens*.52,color,.024,lamps);
        }
      }
      face(dir,side*W*.776,y,W*.052,lens,amber,.021,lamps);
    }
  }
}

function equipment({shell,trim},s,id,paint,accent,exhaust) {
  const L=s.length/2;
  if(id==='glass-comet'||id==='evening-line'){
    // Pairs of raked extractors cut into the bonnet just ahead of the cowl.
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const p=(x,z)=>[side*x,s.deck+.005,s.front-.104-i*.068+z];
      quad(trim,p(.27,0),p(.516,-.055),p(.516,-.018),p(.27,.032),rubber,[0,1,0]);
    }
  }
  if(id==='rivet-eight'){
    // Tapered induction scoop, with two graphite bands wrapping the crown.
    const z=-L*.5,point=(x,t,offset=0)=>[x,s.deck+.112-.085*t+offset,z-.48+.96*t];
    quad(shell,point(-.4,0),point(-.4,1),point(.4,1),point(.4,0),paint);
    for(const side of [-1,1]){
      const x=side*.4;
      quad(shell,point(x,0),point(x,1),[x,s.deck,z+.48],[x,s.deck,z-.48],paint,[side,0,0]);
      const stripe=(u,t)=>point(side*u,t,.003);
      quad(trim,stripe(.11,0),stripe(.11,1),stripe(.288,1),stripe(.288,0),accent,[0,1,0]);
    }
    for(const [t,dir] of [[0,-1],[1,1]]){
      quad(trim,point(-.4,t),point(.4,t),[.4,s.deck,z+dir*.48],[-.4,s.deck,z+dir*.48],
        dir<0?rubber:paint,[0,0,dir]);
    }
  }
  if(id==='yardhand'){
    const a=.465,b=L-.11;
    part(trim,0,.767,(a+b)/2,1.59,.105,b-a,rubber);
    for(const side of [-1,1])part(shell,side*.795,1.026,(a+b)/2,.205,.452,b-a,paint);
    part(trim,0,1.043,L-.052,1.532,.414,.114,accent);
    part(shell,0,1.026,a,1.57,.453,.116,paint);
    for(let z=a+.16;z<b;z+=.276)part(trim,0,.821,z,1.36,.018,.031,steel);
  }
  if(id==='glass-comet'){
    for(const side of [-1,1])part(trim,side*.62,.831,L-.204,.054,.294,.142,rubber);
    part(trim,0,.975,L-.172,s.width*.90,.051,.178,accent);
  }
  if(exhaust==='flow'){
    for(const x of [s.width*.30,s.width*.30+.14]){
      const p=(a,r,z)=>[x+r*Math.cos(a),.29+r*Math.sin(a),L+z];
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,b=a+Math.PI/4;
        quad(trim,p(a,.058,-.117),p(b,.058,-.117),p(b,.058,.16),p(a,.058,.16),chrome);
        quad(trim,p(a,.058,.16),p(b,.058,.16),p(b,.044,.16),p(a,.044,.16),steel,[0,0,1]);
        triangle(trim,p(a,.044,.16),p(b,.044,.16),p(0,0,.16),rubber,[0,0,1]);
      }
    }
  }
}

export function garageVehicleGeometry(modelId,paintId='factory',{tyres='stock',exhaust='stock'}={}) {
  vehiclePart('tyres',tyres);vehiclePart('exhaust',exhaust);
  const finish=vehiclePaint(paintId,modelId),s=shapes[modelId],paint=rgb(finish.body),accent=rgb(finish.accent);
  const parts={shell:[],trim:[],glass:[],lamps:[],tyres:[],rims:[]};
  const ends=coachwork(parts,s,paint,accent,modelId);
  cabin(parts,s,paint,accent,modelId);
  fascia(parts,s,modelId,ends,paint,accent);
  equipment(parts,s,modelId,paint,accent,exhaust);
  const spokes={'cinder-two':5,lilt:4,'evening-line':8,'rivet-eight':5,yardhand:6,'glass-comet':7}[modelId];
  for(const side of [-1,1])for(const axle of [-1,1]){
    wheel(parts,side*s.width/2,axle*s.length*.29,s.radius,side,tyres,spokes);
  }
  return typed(parts);
}

export const GARAGE_BAY_POSITIONS=Object.freeze([8.1,2.7,-2.7,-8.1].map(x=>Object.freeze([x,0,4.25])));
export const GARAGE_PREVIEW_POSITION=Object.freeze([0,.14,-4.5]);

export function garageWorkshopGeometry() {
  const floor=[],structure=[],details=[],lights=[];
  block(floor,0,-.16,0,25,.30,25,[.23,.28,.29]);
  for(let x=-12;x<=12;x+=3)block(details,x,.001,0,.016,.01,24,[.17,.21,.22]);
  for(let z=-12;z<=12;z+=3)block(details,0,.002,z,24,.01,.016,[.17,.21,.22]);
  block(structure,0,3.2,9,25,6.4,.4,[.19,.26,.28]);
  for(const x of [-12.4,12.4])block(structure,x,2.7,2,.4,5.4,14,[.24,.31,.32]);
  block(structure,0,1.0,8.76,24.8,2,.08,teal);
  block(details,0,2.04,8.69,24.8,.10,.08,cream);
  for(const x of [-11.8,-5.4,5.4,11.8]) {
    block(structure,x,3.1,8.4,.30,6.2,.50,ink);
    block(details,x,1.0,8.10,.39,1.8,.06,amber);
    for(let y=.28;y<1.8;y+=.40)block(details,x,y,8.06,.40,.14,.07,ink);
    block(lights,x,5.1,7.95,1.8,.12,.32,cream);
  }
  for(const z of [1.6,7.2]) {
    block(structure,0,5.8,z,24.5,.28,.30,ink);
    for(const x of [-8.1,-2.7,2.7,8.1]) {
      block(details,x,5.55,z,3.4,.16,.52,ink);
      block(lights,x,5.45,z,3.15,.04,.36,[.80,.94,.91]);
    }
  }
  // Four marked storage bays, no invisible or decorative owned-car instances.
  GARAGE_BAY_POSITIONS.forEach(([x,,z],i)=>{
    for(const side of [-1,1])block(details,x+side*2.35,.025,z,.07,.022,6.2,cream);
    block(details,x,.025,z-3.1,4.7,.022,.08,cream);
    block(details,x,.025,z+3.1,4.7,.022,.08,cream);
    lettering(details,String(i+1),.23,(a,b)=>[x-a,.043,z-2.8+b],amber);
    block(details,x,3.35,8.69,2.2,.92,.12,ink);
    lettering(lights,'0'+String(i+1),.10,(a,b)=>[x-a,3.12+b,8.61],cream);
  });
  // Display platform has no inventory slot or monetary value.
  block(structure,0,.06,-4.5,4.6,.15,6.7,[.11,.16,.18]);
  for(const x of [-2.24,2.24])block(lights,x,.142,-4.5,.035,.018,6.5,amber);
  for(const z of [-7.77,-1.23])block(lights,0,.142,z,4.50,.018,.035,amber);
  for(let x=-2.1;x<2.1;x+=.35)block(details,x,.15,-7.45,.14,.015,.33,cream);
  // Roller door, cabinets, a workbench and an unoccupied service lift.
  block(details,0,3.28,8.54,7.7,2.35,.20,ink);
  for(let y=2.25;y<4.35;y+=.18)block(details,0,y,8.40,7.35,.11,.07,steel);
  block(structure,8.9,.73,-3.6,4.3,1.46,.80,teal);
  block(details,8.9,1.49,-3.6,4.5,.12,.96,steel);
  for(const x of [7.4,8.4,9.4,10.4])for(const y of [.37,.80,1.22]) {
    block(details,x,y,-4.02,.88,.032,.025,ink);
    block(details,x,y+.10,-4.045,.34,.045,.025,cream);
  }
  for(const x of [-10.5,-7.0]) {
    block(structure,x,1.75,-4.1,.38,3.5,.45,teal);
    block(details,x,.20,-4.1,.8,.35,.9,ink);
    block(details,x,.43,-4.1,.30,.18,4.8,steel);
  }
  block(details,0,5.02,8.65,10.2,.83,.16,ink);
  // The shared bitmap alphabet has no U or W; these original signs stay within
  // its supported glyphs. Full workshop identity is also semantic UI text.
  lettering(lights,'AFTER',.105,(x,y)=>[3.14-x,4.82+y,8.55],amber);
  lettering(lights,'HRS',.105,(x,y)=>[.22-x,4.82+y,8.55],cream);
  lettering(lights,'MOTOR',.105,(x,y)=>[-2.65-x,4.82+y,8.55],cream);
  return typed({floor,structure,details,lights});
}

export function garageGeometry() {
  return {workshop:garageWorkshopGeometry(),vehicles:GARAGE_CATALOG.map(model=>({modelId:model.modelId,
    parts:garageVehicleGeometry(model.modelId)}))};
}
